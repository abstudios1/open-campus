// A tiny in-memory Nostr relay for tests (saved records: attendance,
// decorations, logos). Not for real use: it forgets everything on exit.
//   node scripts/nostr-relay.mjs   -> ws://localhost:7447  (PORT to change)
import {WebSocketServer} from 'ws'

const port = Number(process.env.PORT || 7447)
const wss = new WebSocketServer({port})
const events = []
const matches = (f, e) =>
  (!f.kinds || f.kinds.includes(e.kind)) &&
  (!f.authors || f.authors.includes(e.pubkey)) &&
  (!f.ids || f.ids.includes(e.id)) &&
  (!f.since || e.created_at >= f.since) &&
  Object.keys(f).filter(k => k[0] === '#').every(k => e.tags.some(t => t[0] === k.slice(1) && f[k].includes(t[1])))

wss.on('connection', ws => {
  ws.subs = new Map()
  ws.on('message', raw => {
    let m
    try { m = JSON.parse(raw) } catch { return }
    if (m[0] === 'EVENT') {
      const e = m[1]
      // replaceable records (kind 30000-39999) keep only the newest per author + d tag
      if (e.kind >= 30000 && e.kind < 40000) {
        const d = e.tags.find(t => t[0] === 'd')?.[1]
        for (let i = events.length - 1; i >= 0; i--) {
          const o = events[i]
          if (o.kind === e.kind && o.pubkey === e.pubkey && o.tags.find(t => t[0] === 'd')?.[1] === d) events.splice(i, 1)
        }
      }
      if (!(e.kind >= 20000 && e.kind < 30000)) events.push(e)
      ws.send(JSON.stringify(['OK', e.id, true, '']))
      for (const c of wss.clients) for (const [id, fs] of c.subs) if (fs.some(f => matches(f, e))) c.send(JSON.stringify(['EVENT', id, e]))
    } else if (m[0] === 'REQ') {
      const fs = m.slice(2)
      ws.subs.set(m[1], fs)
      for (const e of events) if (fs.some(f => matches(f, e))) ws.send(JSON.stringify(['EVENT', m[1], e]))
      ws.send(JSON.stringify(['EOSE', m[1]]))
    } else if (m[0] === 'CLOSE') ws.subs.delete(m[1])
  })
})
console.log(`Test Nostr relay on ws://localhost:${port}`)
