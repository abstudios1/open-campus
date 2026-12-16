// Live check of the relay server (TURN) from this computer, on the real
// internet. Not part of `npm test`, which never leaves the computer.
//  1. each relay address in src/config.js gives the browser a relay route
//  2. two people in the app who are ONLY allowed to use the relay still hear
//     each other
//
//   npm run build && node scripts/check-turn-live.cjs
const {chromium} = require('playwright')
const {spawn} = require('node:child_process')
const http = require('node:http')

const PORT = 4173
const URL_BASE = `http://localhost:${PORT}/`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
async function waitFor(fn, ms = 20000) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250) }
  return false
}
const up = () => new Promise(resolve => http.get(URL_BASE, r => { r.resume(); resolve(true) }).on('error', () => resolve(false)))

;(async () => {
  // start the built site and the local meeting-point server if they aren't running
  const helpers = []
  if (!(await up())) {
    helpers.push(spawn(process.execPath, [__dirname + '/relay.mjs'], {stdio: 'ignore'}))
    helpers.push(spawn(process.execPath, [require.resolve('vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--base', '/'], {stdio: 'ignore'}))
    await waitFor(up, 15000)
  }
  const stop = () => helpers.forEach(h => { try { h.kill() } catch {} })
  process.on('exit', stop)

  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await page.goto(`${URL_BASE}?campus=turn-live&turn=on`)
  const servers = await page.evaluate(() => window.__campus.turn())
  if (!servers.length) {
    console.log('NOTE no relay server is set up in src/config.js, so there is nothing to check. Calls connect directly only.')
    await browser.close()
    stop()
    process.exit(0)
  }
  console.log(`The app has ${servers.flatMap(s => s.urls).length} relay addresses set up.`)

  // 1. every address on its own: does the browser get a relay route from it?
  let routes = 0
  for (const s of servers) {
    for (const url of [].concat(s.urls)) {
      const r = await page.evaluate(async ({url, s}) => {
        const pc = new RTCPeerConnection({iceServers: [{urls: url, username: s.username, credential: s.credential}], iceTransportPolicy: 'relay'})
        const t0 = performance.now()
        try {
          pc.createDataChannel('x')
          const found = new Promise(resolve => {
            pc.onicecandidate = e => {
              if (e.candidate && / typ relay /.test(e.candidate.candidate)) resolve(e.candidate.candidate.split(' ')[4])
              else if (!e.candidate) resolve(null)
            }
            pc.onicecandidateerror = e => { if (e.errorCode >= 300) console.log(`relay ${url}: ${e.errorCode} ${e.errorText}`) }
            setTimeout(() => resolve(null), 12000)
          })
          await pc.setLocalDescription(await pc.createOffer())
          const ip = await found
          return {ok: !!ip, ms: Math.round(performance.now() - t0)}
        } finally { pc.close() }
      }, {url, s})
      if (r.ok) routes++
      console.log(`${r.ok ? 'PASS' : 'NOTE'} ${url} ${r.ok ? `gave a relay route in ${r.ms} ms` : `gave no relay route (${r.ms} ms)`}`)
    }
  }
  check(routes > 0, `at least one relay address works from here (${routes} do)`)
  await ctx.close()

  // 2. the real app, relay only
  const url = `${URL_BASE}?campus=turn-live-${Date.now()}&relay=ws://localhost:8787&attrelay=ws://localhost:1&turn=on&ice=relay`
  const pages = []
  for (const [name, x] of [['Ana', 20], ['Ben', 22]]) {
    const c = await browser.newContext({permissions: ['camera', 'microphone']})
    const p = await c.newPage()
    await p.goto(url)
    await p.fill('#in-name', name)
    await p.click('#join-btn')
    await p.waitForSelector('#app:not([hidden])')
    await p.evaluate(x => window.__campus.teleport('hq', x, 14), x)
    pages.push(p)
  }
  const [a, b] = pages
  const idOf = (p, n) => p.evaluate(n => [...window.__campus.others.values()].find(o => o.name === n)?.id, n)
  const hears = async (p, n) => { const id = await idOf(p, n); return !!id && p.evaluate(id => window.__campus.voice().hearing.some(h => h.id === id && h.live), id) }
  const t0 = Date.now()
  const ok = await waitFor(async () => (await hears(a, 'Ben')) && (await hears(b, 'Ana')), 45000)
  check(ok, `in the app, two people who may only use the relay hear each other${ok ? ` (after ${((Date.now() - t0) / 1000).toFixed(1)} s)` : ''}`)
  if (ok) {
    const route = await a.evaluate(async id => {
      const pc = window.__campus.conn(id)
      const stats = [...(await pc.getStats()).values()]
      const pick = stats.find(s => s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded')
      const c = id => stats.find(s => s.id === id)
      const l = c(pick?.localCandidateId), r = c(pick?.remoteCandidateId)
      return {local: l?.candidateType, remote: r?.candidateType, via: l?.relayProtocol, rtt: pick?.currentRoundTripTime}
    }, await idOf(a, 'Ben'))
    check(route.local === 'relay' && route.remote === 'relay', `the call goes through the relay (route: ${route.local} to ${route.remote}, over ${route.via}, round trip ${Math.round((route.rtt || 0) * 1000)} ms)`)
    // sound really arrives: the count of received audio packets keeps growing
    const id = await idOf(a, 'Ben')
    const count = () => a.evaluate(async id => [...(await window.__campus.conn(id).getStats()).values()].filter(s => s.type === 'inbound-rtp' && s.kind === 'audio').reduce((n, s) => n + (s.packetsReceived || 0), 0), id)
    const n1 = await count()
    await sleep(3000)
    const n2 = await count()
    check(n2 > n1 + 50, `sound keeps arriving through the relay (${n2 - n1} audio packets in 3 s)`)
  }
  await browser.close()
  stop()
  console.log(failures ? '\nThe relay server did NOT pass the live check.' : '\nThe relay server passed the live check.')
  process.exit(failures ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })
