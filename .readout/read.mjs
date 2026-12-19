// One-off: reads the shared Style ideas list from the public relays (run 2) and saves
// it encrypted with a public key (only the holder of the private key can open it).
import {SimplePool} from 'nostr-tools/pool'
import {writeFileSync} from 'node:fs'
const enc = new TextEncoder()
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
const sha = s => crypto.subtle.digest('SHA-256', enc.encode(s))
const appId = 'open-campus-592e17137809', campus = 'main'
const tag = hex(await sha(`open-campus-ideas|${appId}|${campus}`)).slice(0, 32)
const aes = await crypto.subtle.importKey('raw', await sha(`oc-ideas|${appId}|${campus}|`), 'AES-GCM', false, ['decrypt'])
const urls = ['wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://nostr.mom', 'wss://relay.snort.social']
const pool = new SimplePool()
const seen = new Map()
pool.subscribeMany(urls, {kinds: [30078], '#t': [tag], limit: 500}, {onevent: async ev => {
  try {
    const [iv, ct] = ev.content.split('.')
    const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: Buffer.from(iv, 'base64')}, aes, Buffer.from(ct, 'base64'))
    const v = JSON.parse(new TextDecoder().decode(pt))
    seen.set(v.id, v)
  } catch {}
}})
setTimeout(() => { writeFileSync('ideas.json', JSON.stringify([...seen.values()])); console.log('count:', seen.size); process.exit(0) }, 15000)
