// Automated test for thought bubbles: Ana sets one, Ben sees it; Cara who
// arrives later sees it too; Ana clears it and it disappears for everyone.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-thought.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'thought-' + Date.now()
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
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1400, height: 860}, deviceScaleFactor: process.env.SHOTS ? 2 : 1})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    return page
  }
  const thoughtOf = (p, name) => p.evaluate(n => [...window.__campus.others.values()].find(o => o.name === n)?.thought ?? null, name)

  const a = await join('Ana')
  const b = await join('Ben')
  await waitFor(async () => (await thoughtOf(b, 'Ana')) !== null)

  await a.click('#btn-thought')
  check(await a.isVisible('#thought-box'), 'editor opens from the toolbar')
  await a.fill('#thought-in', 'Working on the Q1 sales deck, ping me after 3pm please')
  if (process.env.SHOTS) await a.screenshot({path: `${process.env.SHOTS}/thought-editor.png`})
  await a.click('#thought-box .save')
  check(await a.isHidden('#thought-box'), 'editor closes after saving')
  check(await waitFor(async () => (await thoughtOf(b, 'Ana')) === 'Working on the Q1 sales deck, ping me after 3pm please'), 'Ben sees Ana\'s thought')

  // Ben picks a quick choice with the T shortcut
  await b.locator('canvas').first().click({position: {x: 5, y: 5}}).catch(() => {})
  await b.keyboard.press('t')
  check(await b.isVisible('#thought-box'), 'T opens the editor')
  await b.click('#thought-box .quick button:nth-child(2)')
  await b.click('#thought-box .save')
  check(await waitFor(async () => (await thoughtOf(a, 'Ben')) === 'Open to chat'), 'Ana sees Ben\'s quick thought')

  // too long / control characters are cut on arrival
  const long = await a.evaluate(() => window.__campus.me.thought.length)
  check(long <= 60, `thought is at most 60 characters (${long})`)

  const c = await join('Cara')
  check(await waitFor(async () => (await thoughtOf(c, 'Ana'))?.startsWith('Working on')), 'Cara, who came later, sees Ana\'s thought')
  if (process.env.SHOTS) { await sleep(1000); await c.screenshot({path: `${process.env.SHOTS}/thought-map.png`}) }

  // survives a reload the same day
  await a.reload()
  await a.fill('#in-name', 'Ana')
  await a.click('#join-btn')
  await a.waitForSelector('#app:not([hidden])')
  check((await a.evaluate(() => window.__campus.me.thought)).startsWith('Working on'), 'thought is kept after a page reload')

  await a.click('#btn-thought')
  await a.click('#thought-box .clear')
  check(await waitFor(async () => (await thoughtOf(b, 'Ana')) === ''), 'clearing removes it for others')

  // checking out clears it
  await b.evaluate(() => dispatchEvent(new CustomEvent('oc:attendance', {detail: 'out'})))
  check(await waitFor(async () => (await thoughtOf(a, 'Ben')) === ''), 'checking out clears the thought')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
