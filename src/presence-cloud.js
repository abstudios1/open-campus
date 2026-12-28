// ---------------------------------------------------------------------------
//  Who's online, across the whole campus (free, no server, no sign-up)
//
//  Each place (office, city) is its own small peer-to-peer group, so on their
//  own people only see who is in the same place. To list everyone who is
//  online anywhere, each person also posts a tiny "I'm here" note (where they
//  are, refreshed every minute) to the same free Nostr relays the attendance
//  record uses. Notes are encrypted with the campus key (appId + campus name +
//  campus password), so only people in this campus can read them.
//  A note older than STALE_S seconds counts as offline.
// ---------------------------------------------------------------------------
import {generateSecretKey, getPublicKey, finalizeEvent} from 'nostr-tools/pure'
import {savePool} from './save-pool.js'
import {SAVE_RELAYS} from './relays.js'

const KIND = 30078 // replaceable "application data": one note per person
const BEAT_S = 60
const STALE_S = 150

const enc = new TextEncoder()
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
const unhex = h => Uint8Array.from(h.match(/../g).map(b => parseInt(b, 16)))
const b64 = u8 => btoa(String.fromCharCode(...u8))
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const sha256 = async s => crypto.subtle.digest('SHA-256', enc.encode(s))

function secretKey() {
  let k = null
  try { k = localStorage.getItem('oc-presence-key') } catch {}
  if (!k || !/^[0-9a-f]{64}$/.test(k)) {
    k = hex(generateSecretKey())
    try { localStorage.setItem('oc-presence-key', k) } catch {}
  }
  return unhex(k)
}

/** This browser's own id in the list (also shared with people in the same place, to avoid listing someone twice). */
export function presenceId() {
  try { return getPublicKey(secretKey()).slice(0, 16) } catch { return '' }
}

/**
 * startPresence({appId, campusId, password, relays, onUpdate})
 * Returns {set(info), poke(), leave(), list(), close()}. `info` is {name, color, company, map, copy, x, y, away}.
 */
export async function startPresence({appId, campusId, password = '', relays, onUpdate}) {
  const urls = [...new Set((relays?.length ? relays : SAVE_RELAYS).filter(u => /^wss?:\/\//.test(u)))]
  const tag = hex(await sha256(`open-campus-presence|${appId}|${campusId}`)).slice(0, 32)
  const aes = await crypto.subtle.importKey('raw', await sha256(`oc-presence|${appId}|${campusId}|${password}`), 'AES-GCM', false, ['encrypt', 'decrypt'])
  const sk = secretKey()
  const myPub = getPublicKey(sk)
  const pool = savePool() // shared: never close it here
  const people = new Map() // pubkey -> {pid, at, ...info}

  async function encrypt(obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, aes, enc.encode(JSON.stringify(obj))))
    return b64(iv) + '.' + b64(ct)
  }
  async function decrypt(s) {
    const [iv, ct] = String(s).split('.')
    const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(iv)}, aes, unb64(ct))
    return JSON.parse(new TextDecoder().decode(pt))
  }
  const num = v => (Number.isFinite(v) ? Math.round(v) : 0)
  const clean = v => ({
    name: String(v?.name || 'Someone').slice(0, 24),
    color: /^#[0-9a-f]{6}$/i.test(v?.color) ? v.color : '#8a8fa8',
    company: String(v?.company || '').slice(0, 40),
    map: String(v?.map || '').slice(0, 80),
    copy: num(v?.copy),
    x: num(v?.x), y: num(v?.y),
    away: !!v?.away,
    off: !!v?.off
  })

  async function onEvent(ev) {
    if (ev.pubkey === myPub) return
    if (ev.tags.find(t => t[0] === 'd')?.[1] !== tag) return
    const old = people.get(ev.pubkey)
    if (old && old.at >= ev.created_at) return
    let v
    try { v = clean(await decrypt(ev.content)) } catch { return } // other campus / wrong password
    const cur = people.get(ev.pubkey)
    if (cur && cur.at >= ev.created_at) return
    people.set(ev.pubkey, {pid: ev.pubkey.slice(0, 16), ...v, at: ev.created_at})
    onUpdate?.()
  }

  const sub = pool.subscribeMany(urls, {kinds: [KIND], '#t': [tag], since: Math.floor(Date.now() / 1000) - STALE_S}, {
    onevent: ev => { onEvent(ev) },
    maxWait: 8000
  })

  let info = null
  let lastAt = 0
  let sentKey = ''
  async function send(force) {
    if (!info) return
    const key = JSON.stringify({...info, x: 0, y: 0}) // steps alone wait for the next beat
    const now = Math.floor(Date.now() / 1000)
    if (!force && key === sentKey && now - lastAt < BEAT_S) return
    sentKey = key
    const at = Math.max(now, lastAt + 1) // created_at must grow, or relays keep the older copy
    lastAt = at
    const ev = finalizeEvent({kind: KIND, created_at: at, tags: [['d', tag], ['t', tag]], content: await encrypt(clean(info))}, sk)
    await Promise.allSettled(pool.publish(urls, ev, {maxWait: 8000}))
  }
  let pending = null
  let pokedAt = 0
  const beat = setInterval(() => { send(); onUpdate?.() }, 5000)

  return {
    /** Updates where I am; sent at once when it changes (a few seconds apart at most), and every minute anyway. */
    set(next) {
      info = next
      if (!pending) pending = setTimeout(() => { pending = null; send() }, 1500)
    },
    /**
     * Sends my note again now (at most every 10 seconds). Someone who sees my
     * name but is not connected to me can then tell within seconds that I am
     * really here, instead of waiting for my next once-a-minute note.
     */
    poke() {
      const now = Date.now()
      if (now - pokedAt < 10000) return
      pokedAt = now
      send(true)
    },
    /** Says goodbye (best effort) so I drop off other people's lists straight away. */
    leave() {
      if (info) { info = {...info, off: true}; send(true) }
    },
    list() {
      const now = Date.now() / 1000
      return [...people.values()].filter(p => !p.off && now - p.at < STALE_S)
    },
    close() { clearInterval(beat); clearTimeout(pending); sub.close() }
  }
}
