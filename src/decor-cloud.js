// ---------------------------------------------------------------------------
//  Saves decorations on free public Nostr relays (the same kind of free
//  service the team attendance record uses), so a decorated office still looks
//  the same tomorrow, for people who were not online when it was decorated.
//
//  One small encrypted record per place per person who decorated it; the
//  newest record of a place wins. Encrypted with a key made from the app id,
//  campus name and campus password, like attendance-cloud.js.
// ---------------------------------------------------------------------------
import {generateSecretKey, finalizeEvent} from 'nostr-tools/pure'
import {SimplePool} from 'nostr-tools/pool'

const KIND = 30078
const DEFAULT_RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://nostr.mom']

const enc = new TextEncoder()
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
const unhex = h => Uint8Array.from(h.match(/../g).map(b => parseInt(b, 16)))
const sha256 = async s => crypto.subtle.digest('SHA-256', enc.encode(s))
function b64(u8) {
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000))
  return btoa(s)
}
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))

function secretKey() {
  let k = null
  try { k = localStorage.getItem('oc-decor-key') } catch {}
  if (!k || !/^[0-9a-f]{64}$/.test(k)) {
    k = hex(generateSecretKey())
    try { localStorage.setItem('oc-decor-key', k) } catch {}
  }
  return unhex(k)
}

/**
 * onRecord(mapId, record) is called for every record found (old and new).
 * Returns {publish(mapId, record) -> number of relays that saved it, close()}
 */
export async function startDecorCloud({appId, campusId, password = '', relays, onRecord}) {
  const urls = [...new Set((relays?.length ? relays : DEFAULT_RELAYS).filter(u => /^wss?:\/\//.test(u)))]
  const tag = hex(await sha256(`open-campus-decor|${appId}|${campusId}`)).slice(0, 32)
  const aes = await crypto.subtle.importKey('raw', await sha256(`oc-decor|${appId}|${campusId}|${password}`), 'AES-GCM', false, ['encrypt', 'decrypt'])
  const sk = secretKey()
  const pool = new SimplePool()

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

  const sub = pool.subscribeMany(urls, {kinds: [KIND], '#t': [tag], limit: 1000}, {
    onevent: async ev => {
      const d = ev.tags.find(t => t[0] === 'd')?.[1] || ''
      if (!d.startsWith(tag + ':') || ev.content.length > 200000) return
      const mapId = d.slice(tag.length + 1)
      let rec
      try { rec = await decrypt(ev.content) } catch { return } // other campus / wrong password
      if (rec && rec.m === mapId) onRecord(mapId, rec)
    },
    maxWait: 8000
  })

  let lastAt = 0
  async function publish(mapId, record) {
    const at = Math.max(Math.floor(Date.now() / 1000), lastAt + 1)
    lastAt = at
    const ev = finalizeEvent({
      kind: KIND, created_at: at,
      tags: [['d', `${tag}:${mapId}`], ['t', tag]],
      content: await encrypt({...record, m: mapId})
    }, sk)
    const results = await Promise.allSettled(pool.publish(urls, ev, {maxWait: 8000}))
    return results.filter(r => r.status === 'fulfilled').length
  }

  return {publish, close: () => { sub.close(); pool.close(urls) }}
}
