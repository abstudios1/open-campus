// Automated test for keeping voice alive: two people talk; then one side's
// connection is cut (like a phone switching from Wi-Fi to mobile data) and the
// voice must come back by itself; then the microphone is taken away (like a
// phone call) and must come back too. Also checks that stepping just out of
// range doesn't cut the voice at once.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-voice.cjs
// Env: URL (default http://localhost:4173/)
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'voice-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=ws://localhost:1`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
async function waitFor(fn, ms = 15000) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250) }
  return false
}

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const errors = []
  async function join(name) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1200, height: 800}})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    return page
  }
  const go = (p, x, y) => p.evaluate(([x, y]) => window.__campus.teleport('hq', x, y), [x, y])
  const idOf = (p, name) => p.evaluate(n => [...window.__campus.others.values()].find(o => o.name === n)?.id, name)
  const hears = (p, id) => p.evaluate(id => window.__campus.voice().hearing.some(h => h.id === id && h.live), id)
  const near = (p, id) => p.evaluate(id => !!window.__campus.others.get(id)?.near, id)

  const a = await join('Ana')
  const b = await join('Ben')
  // a third person nearby keeps a second path open between Ana and Ben
  const c = await join('Cara')
  await go(c, 21, 15)
  await go(a, 20, 14)
  await go(b, 22, 14)
  check(await waitFor(async () => (await idOf(a, 'Ben')) && (await idOf(b, 'Ana')), 30000), 'Ana and Ben see each other')
  const ben = await idOf(a, 'Ben')
  const ana = await idOf(b, 'Ana')
  check(await waitFor(() => hears(a, ben)) && await waitFor(() => hears(b, ana)), 'they hear each other')

  check(await waitFor(async () => (await near(a, ben)) && (await near(b, ana))), 'both count each other as near')
  // one step out of range: voice stays for a moment
  const R = await a.evaluate(() => window.__campus.R)
  await go(b, 20 + R + 2, 14)
  await sleep(400)
  check(await near(a, ben), 'stepping just out of range does not cut the voice at once')
  check(await waitFor(async () => !(await near(a, ben)), 6000), '…but it switches off after a moment')
  await go(b, 22, 14)
  check(await waitFor(() => near(a, ben)), 'walking back in turns it on again')

  // network drop on Ana's side
  const sid = (p, id) => p.evaluate(id => window.__campus.voice().hearing.find(h => h.id === id)?.sid, id)
  const sa = await sid(a, ben), sb = await sid(b, ana)
  await a.evaluate(id => window.__campus.dropConnection(id), ben)
  const t0 = Date.now()
  const back = await waitFor(async () => (await sid(a, ben)) !== sa && (await sid(b, ana)) !== sb &&
    (await hears(a, ben)) && (await hears(b, ana)) &&
    (await a.evaluate(() => window.__campus.voice().sending.every(s => s.live))), 60000)
  check(back, `voice comes back by itself after the connection drops (${((Date.now() - t0) / 1000).toFixed(1)} s)`)

  // microphone taken away on Ben's side
  await b.evaluate(() => window.__campus.killMic())
  check(await waitFor(() => b.evaluate(() => window.__campus.voice().local.includes('live'))), 'microphone is picked up again')
  const t1 = Date.now()
  check(await waitFor(async () => (await hears(a, ben)) && (await b.evaluate(() => window.__campus.voice().sending.every(s => s.live))), 30000), `Ana hears Ben again after his mic came back (${((Date.now() - t1) / 1000).toFixed(1)} s)`)

  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  process.exit(failures ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })
