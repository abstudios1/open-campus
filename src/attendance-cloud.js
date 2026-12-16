// ---------------------------------------------------------------------------
//  Shared team attendance record (free, no server, no sign-up)
//
//  Each person's check-ins for a day are published as one small, signed and
//  encrypted message ("Nostr event") to a few free public Nostr relays. Everyone
//  in the same campus reads them back, so the whole team's record is shared,
//  even for people who are offline or in another office.
//
//  Good to know:
//  - Free public relays usually keep data for a long time but promise nothing.
//    We write to several at once; people can still download CSV copies.
//  - Records are encrypted with a key made from the app id, campus name and
//    campus password (see config.js). Set a campus password to keep strangers
//    from reading them. Anyone in the campus can read the team record.
//  - Names are what people type in the lobby; nobody is verified.
//  - Use your own relays with `attendanceRelays` in config.js, or add
//    ?attrelay=wss://your.relay to the URL.
// ---------------------------------------------------------------------------
import {generateSecretKey, getPublicKey, finalizeEvent} from 'nostr-tools/pure'
import {SimplePool} from 'nostr-tools/pool'

const KIND = 30078 // "application data", one replaceable record per person per day
const KEEP_DAYS = 62
const DEFAULT_RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://nostr.mom']

const enc = new TextEncoder()
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
const unhex = h => Uint8Array.from(h.match(/../g).map(b => parseInt(b, 16)))
const b64 = u8 => btoa(String.fromCharCode(...u8))
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const sha256 = async s => crypto.subtle.digest('SHA-256', enc.encode(s))

function secretKey() {
  let k = null
  try { k = localStorage.getItem('oc-attend-key') } catch {}
  if (!k || !/^[0-9a-f]{64}$/.test(k)) {
    k = hex(generateSecretKey())
    try { localStorage.setItem('oc-attend-key', k) } catch {}
  }
  return unhex(k)
}

/**
 * Connects to the shared record.
 *   onUpdate()  is called whenever records change.
 * Returns {publish(day, record), records(), status(), close()}
 */
export async function startCloud({appId, campusId, password = '', relays, onUpdate}) {
  const urls = [...new Set((relays?.length ? relays : DEFAULT_RELAYS).filter(u => /^wss?:\/\//.test(u)))]
  const tag = hex(await sha256(`open-campus-attendance|${appId}|${campusId}`)).slice(0, 32)
  const aes = await crypto.subtle.importKey('raw', await sha256(`oc-attend|${appId}|${campusId}|${password}`), 'AES-GCM', false, ['encrypt', 'decrypt'])
  const sk = secretKey()
  const myPub = getPublicKey(sk)
  const pool = new SimplePool()
  const recs = new Map() // `${pubkey}:${day}` -> {pubkey, day, name, company, shifts, at, mine}
  let eose = false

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

  const clean = v => ({
    name: String(v?.name || 'Someone').slice(0, 40),
    company: String(v?.company || '').slice(0, 40),
    shifts: (Array.isArray(v?.shifts) ? v.shifts : []).slice(0, 50)
      .filter(s => s && typeof s.in === 'number' && (s.out == null || (typeof s.out === 'number' && s.out >= s.in)))
      .map(s => ({in: s.in, out: s.out ?? null}))
  })

  async function onEvent(ev) {
    const d = ev.tags.find(t => t[0] === 'd')?.[1] || ''
    const day = d.slice(tag.length + 1)
    if (!d.startsWith(tag + ':') || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return
    const key = `${ev.pubkey}:${day}`
    const old = recs.get(key)
    if (old && old.at >= ev.created_at) return
    let v
    try { v = clean(await decrypt(ev.content)) } catch { return } // other campus / wrong password
    const cur = recs.get(key)
    if (cur && cur.at >= ev.created_at) return
    recs.set(key, {pubkey: ev.pubkey, day, ...v, at: ev.created_at, mine: ev.pubkey === myPub})
    if (eose) onUpdate?.()
  }

  const since = Math.floor(Date.now() / 1000) - KEEP_DAYS * 86400
  const sub = pool.subscribeMany(urls, {kinds: [KIND], '#t': [tag], since}, {
    onevent: ev => { onEvent(ev) },
    oneose: () => { eose = true; setTimeout(() => onUpdate?.(), 50) },
    maxWait: 8000
  })
  setTimeout(() => { if (!eose) { eose = true; onUpdate?.() } }, 8000)

  let lastAt = 0
  async function publish(day, record) {
    // created_at must grow, or relays keep the older copy
    const at = Math.max(Math.floor(Date.now() / 1000), lastAt + 1)
    lastAt = at
    const v = clean(record)
    const ev = finalizeEvent({
      kind: KIND, created_at: at,
      tags: [['d', `${tag}:${day}`], ['t', tag]],
      content: await encrypt(v)
    }, sk)
    recs.set(`${myPub}:${day}`, {pubkey: myPub, day, ...v, at, mine: true})
    onUpdate?.()
    const results = await Promise.allSettled(pool.publish(urls, ev, {maxWait: 8000}))
    return results.filter(r => r.status === 'fulfilled').length
  }

  return {
    publish,
    records: () => [...recs.values()],
    status: () => {
      const st = pool.listConnectionStatus()
      return {connected: urls.filter(u => st.get(u) || st.get(u + '/')).length, total: urls.length, loaded: eose}
    },
    close: () => { sub.close(); pool.close(urls) }
  }
}
