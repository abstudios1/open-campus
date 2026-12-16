// A tiny TURN client, just enough to ask a relay server for a relay route the
// way a browser does (an "Allocate" request with a login). Used by the health
// check to see that the relay server answers and accepts the app's login.
//   node scripts/turn-probe.mjs turn:host:port USERNAME PASSWORD
import dgram from 'node:dgram'
import net from 'node:net'
import tls from 'node:tls'
import {lookup} from 'node:dns/promises'
import {createHash, createHmac, randomBytes} from 'node:crypto'
import {pathToFileURL} from 'node:url'

const MAGIC = 0x2112a442
const A = {USERNAME: 0x0006, INTEGRITY: 0x0008, ERROR: 0x0009, LIFETIME: 0x000d, REALM: 0x0014, NONCE: 0x0015, RELAYED: 0x0016, TRANSPORT: 0x0019}
const ALLOCATE = 0x0003
const REFRESH = 0x0004

function attr(type, value) {
  const b = Buffer.alloc(4 + value.length + (4 - value.length % 4) % 4)
  b.writeUInt16BE(type, 0)
  b.writeUInt16BE(value.length, 2)
  value.copy(b, 4)
  return b
}
function header(type, length, tid) {
  const h = Buffer.alloc(20)
  h.writeUInt16BE(type, 0)
  h.writeUInt16BE(length, 2)
  h.writeUInt32BE(MAGIC, 4)
  tid.copy(h, 8)
  return h
}
// Builds a request; with `auth` it is signed (long-term credentials, RFC 8489).
function build(type, attrs, auth) {
  const tid = randomBytes(12)
  let body = Buffer.concat(attrs)
  if (auth) {
    body = Buffer.concat([body, attr(A.USERNAME, Buffer.from(auth.username)), attr(A.REALM, Buffer.from(auth.realm)), attr(A.NONCE, Buffer.from(auth.nonce))])
    const key = createHash('md5').update(`${auth.username}:${auth.realm}:${auth.credential}`).digest()
    const mac = createHmac('sha1', key).update(Buffer.concat([header(type, body.length + 24, tid), body])).digest()
    body = Buffer.concat([body, attr(A.INTEGRITY, mac)])
  }
  return {tid, buf: Buffer.concat([header(type, body.length, tid), body])}
}
function parse(buf) {
  if (buf.length < 20 || buf.readUInt32BE(4) !== MAGIC) return null
  const size = 20 + buf.readUInt16BE(2)
  if (buf.length < size) return null
  const attrs = {}
  for (let o = 20; o + 4 <= size;) {
    const len = buf.readUInt16BE(o + 2)
    attrs[buf.readUInt16BE(o)] = buf.subarray(o + 4, o + 4 + len)
    o += 4 + len + (4 - len % 4) % 4
  }
  const e = attrs[A.ERROR]
  return {type: buf.readUInt16BE(0), tid: buf.subarray(8, 20), attrs, size, error: e ? {code: (e[2] & 7) * 100 + e[3], reason: e.subarray(4).toString()} : null}
}
function relayedAddress(v) {
  if (!v || v.length < 8 || v[1] !== 1) return v ? 'an IPv6 address' : ''
  const port = v.readUInt16BE(2) ^ (MAGIC >>> 16)
  const m = Buffer.alloc(4)
  m.writeUInt32BE(MAGIC)
  return [...v.subarray(4, 8)].map((b, i) => b ^ m[i]).join('.') + ':' + port
}

// turn:host:port[?transport=udp|tcp] or turns:host:port
export function parseTurnUrl(url) {
  const m = /^(turns?):([^:?]+)(?::(\d+))?(?:\?transport=(udp|tcp))?$/i.exec(url)
  if (!m) throw new Error('not a TURN address: ' + url)
  const secure = m[1].toLowerCase() === 'turns'
  return {host: m[2], port: Number(m[3]) || (secure ? 5349 : 3478), via: secure ? 'tls' : (m[4] || 'udp').toLowerCase()}
}

// One connection to the server: send a request, get the matching answer.
async function open({host, port, via}, timeoutMs) {
  const waiting = new Map() // transaction id -> resolve
  const got = buf => {
    const msg = parse(buf)
    const w = msg && waiting.get(msg.tid.toString('hex'))
    if (w) { waiting.delete(msg.tid.toString('hex')); w(msg) }
    return msg
  }
  let send, close
  if (via === 'udp') {
    const {address} = await lookup(host, {family: 4})
    const sock = dgram.createSocket('udp4')
    sock.on('message', got)
    sock.on('error', () => {})
    send = buf => sock.send(buf, port, address)
    close = () => { try { sock.close() } catch {} }
  } else {
    const sock = await new Promise((resolve, reject) => {
      const s = via === 'tls' ? tls.connect({host, port, servername: host}) : net.connect({host, port})
      const t = setTimeout(() => { s.destroy(); reject(new Error('could not connect in time')) }, timeoutMs)
      s.once(via === 'tls' ? 'secureConnect' : 'connect', () => { clearTimeout(t); resolve(s) })
      s.once('error', err => { clearTimeout(t); reject(err) })
    })
    let pending = Buffer.alloc(0)
    sock.on('data', d => {
      pending = Buffer.concat([pending, d])
      for (let msg; (msg = got(pending));) pending = pending.subarray(msg.size)
    })
    sock.on('error', () => {})
    send = buf => sock.write(buf)
    close = () => sock.destroy()
  }
  const request = (type, attrs, auth) => new Promise((resolve, reject) => {
    const {tid, buf} = build(type, attrs, auth)
    const timers = []
    const done = fn => v => { timers.forEach(clearTimeout); waiting.delete(tid.toString('hex')); fn(v) }
    waiting.set(tid.toString('hex'), done(resolve))
    timers.push(setTimeout(done(reject), timeoutMs, new Error('no answer in time')))
    send(buf)
    // UDP can lose a packet: ask again a couple of times
    if (via === 'udp') for (const ms of [500, 1500, 3500]) if (ms < timeoutMs) timers.push(setTimeout(() => send(buf), ms))
  })
  return {request, close}
}

// Asks `url` for a relay route with this login. Resolves with
// {ok, ms, relayed} or {ok: false, ms, error}.
export async function probeTurn(url, {username, credential}, timeoutMs = 8000) {
  const t0 = Date.now()
  let conn
  try {
    conn = await open(parseTurnUrl(url), timeoutMs)
    const want = [attr(A.TRANSPORT, Buffer.from([17, 0, 0, 0]))] // a UDP relay route, what calls use
    let res = await conn.request(ALLOCATE, want)
    let auth
    for (let tries = 0; res.error && [401, 438].includes(res.error.code) && tries < 2; tries++) {
      auth = {username, credential, realm: String(res.attrs[A.REALM] || ''), nonce: String(res.attrs[A.NONCE] || '')}
      res = await conn.request(ALLOCATE, want, auth)
    }
    if (res.error) throw new Error(`the server said ${res.error.code} ${res.error.reason}`.trim())
    if (res.type !== 0x0103) throw new Error('unexpected answer from the server')
    const relayed = relayedAddress(res.attrs[A.RELAYED])
    // be a good guest: give the route back straight away
    if (auth) await conn.request(REFRESH, [attr(A.LIFETIME, Buffer.alloc(4))], auth).catch(() => {})
    return {ok: true, ms: Date.now() - t0, relayed}
  } catch (err) {
    return {ok: false, ms: Date.now() - t0, error: err?.message || String(err)}
  } finally {
    conn?.close()
  }
}

// A plain "are you there?" (STUN Binding) that needs no login. Relay servers
// answer it too, so it tells "can't reach the server" from "login refused".
export async function stunPing(url, timeoutMs = 5000) {
  let conn
  try {
    conn = await open(parseTurnUrl(url), timeoutMs)
    const res = await conn.request(0x0001, [])
    return res.type === 0x0101
  } catch { return false } finally { conn?.close() }
}

// Why did every relay address fail? Looks up each server name and checks that
// this computer can reach a well-known public STUN server at all, so a network
// problem here isn't mistaken for a broken relay. Resolves with
// {networkOk, lines: [plain sentences]}.
export async function diagnose(urls) {
  const lines = []
  const hosts = [...new Set(urls.map(u => parseTurnUrl(u).host))]
  for (const host of hosts) {
    try {
      const found = await lookup(host, {all: true})
      lines.push(`${host} is at ${found.map(a => a.address).join(', ')}`)
    } catch (err) {
      lines.push(`the name ${host} was not found (${err.code || err.message})`)
    }
    const reach = []
    for (const u of urls.filter(u => parseTurnUrl(u).host === host)) reach.push(`${u.replace(/^turns?:[^:]+:/, '').replace('?transport=', ' ')}${/^turns:/.test(u) ? ' tls' : ''}: ${(await stunPing(u)) ? 'reachable' : 'no answer'}`)
    lines.push(`plain reachability of ${host} (no login) on ${reach.join('; ')}`)
  }
  const udp = await stunPing('turn:stun.cloudflare.com:3478') || await stunPing('turn:stun.l.google.com:19302')
  const tcp = await new Promise(resolve => {
    const sock = net.connect({host: 'github.com', port: 443})
    const done = ok => { sock.destroy(); resolve(ok) }
    sock.once('connect', () => done(true))
    sock.once('error', () => done(false))
    setTimeout(done, 5000, false)
  })
  lines.push(`this computer's own network: UDP ${udp ? 'works' : 'is blocked or failing'}, TCP ${tcp ? 'works' : 'is blocked or failing'} (tested against well-known public servers)`)
  return {networkOk: udp || tcp, lines}
}

// Run by hand: check a relay server.
//   node scripts/turn-probe.mjs turn:host:port USERNAME PASSWORD
//   node scripts/turn-probe.mjs turn:host:port --secret SHARED_SECRET
// Without arguments, `node scripts/health-check.mjs` checks the ones in src/config.js.
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [url, a, b] = process.argv.slice(2)
  if (!url || !a || !b) { console.log('Usage: node scripts/turn-probe.mjs turn:host:port USERNAME PASSWORD   (or: --secret SHARED_SECRET)'); process.exit(2) }
  const login = a === '--secret' ? await (await import('../src/turn.js')).secretLogin(b, 1) : {username: a, credential: b}
  const r = await probeTurn(url, login)
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${url} (${r.ms} ms) ${r.ok ? 'relay route ' + r.relayed : r.error}`)
  if (!r.ok) for (const line of (await diagnose([url])).lines) console.log('  ' + line)
  process.exit(r.ok ? 0 : 1)
}
