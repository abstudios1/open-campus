// Automated test for TURN logins: with a credentials address set (here a fake
// one answered by the test), every call connection carries those TURN
// servers; when the address fails, people still meet and talk.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-turn.cjs
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
async function waitFor(fn, ms = 20000) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250) }
  return false
}
const FAKE = 'https://turn.example.test/creds'
const LIST = [{urls: 'stun:stun.example.test:80'}, {urls: 'turn:turn.example.test:3478', username: 'u1', credential: 'p1'}]

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  let asked = 0
  async function pair(answer, label) {
    const url = `${URL_BASE}?campus=turn-${label}-${Date.now()}&relay=ws://localhost:8787&attrelay=ws://localhost:1&turnurl=${encodeURIComponent(FAKE)}`
    const pages = []
    for (const [name, x] of [['Ana', 20], ['Ben', 22]]) {
      const ctx = await browser.newContext({permissions: ['camera', 'microphone']})
      await ctx.route(FAKE, route => { asked++; return answer(route) })
      const p = await ctx.newPage()
      await p.goto(url)
      await p.fill('#in-name', name)
      await p.click('#join-btn')
      await p.waitForSelector('#app:not([hidden])')
      await p.evaluate(x => window.__campus.teleport('hq', x, 14), x)
      pages.push(p)
    }
    const [a, b] = pages
    const ben = async () => a.evaluate(() => [...window.__campus.others.values()].find(o => o.name === 'Ben')?.id)
    const ok = await waitFor(async () => { const id = await ben(); return id && a.evaluate(id => window.__campus.voice().hearing.some(h => h.id === id && h.live), id) })
    const ice = ok ? await a.evaluate(id => window.__campus.iceServers(id), await ben()) : null
    return {a, b, ok, ice}
  }

  const good = await pair(route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(LIST)}), 'ok')
  check(asked > 0, 'the app asks the address for TURN logins')
  check(good.ok, 'Ana and Ben talk with TURN set up')
  const turn = (good.ice || []).find(s => [].concat(s.urls)[0].startsWith('turn:'))
  check(turn && turn.username === 'u1' && turn.credential === 'p1', 'the call connection uses the TURN login from the address')

  const bad = await pair(route => route.fulfill({status: 500, body: 'down'}), 'down')
  check(bad.ok, 'when the TURN address is down, people still meet and talk directly')

  await browser.close()
  process.exit(failures ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })
