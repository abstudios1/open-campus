// Automated test for choosing an avatar: Ana picks one on the join screen and
// Ben sees it; Ana changes it from More → Change my avatar and Ben sees the
// change; the pick is remembered after a reload; bad ids from others are
// replaced by the default.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-avatars.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'avatars-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=ws://localhost:1`
const SHOTS = process.env.SHOTS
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
  async function open(name, ctx) {
    ctx = ctx || await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1400, height: 860}, deviceScaleFactor: SHOTS ? 2 : 1})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(url)
    await page.fill('#in-name', name)
    check(await page.isHidden('#avatar-choice'), 'join screen asks only for a name (avatars are under "Company, avatar and colour")')
    await page.click('#join-more summary')
    return page
  }
  const join = async p => { await p.click('#join-btn'); await p.waitForSelector('#app:not([hidden])') }
  const seen = (p, name) => p.evaluate(n => {
    const o = [...window.__campus.others.values()].find(o => o.name === n)
    return o ? {avatar: o.avatar, skin: o.skin} : null
  }, name)

  const a = await open('Ana')
  check(await a.locator('#avatar-choice .av-opt').count() >= 14, 'join screen shows the avatars')
  await a.click('#avatar-choice .av-opt[data-id="saudi-m"]')
  await a.click('#avatar-choice .av-skin button[data-skin="2"]')
  if (SHOTS) await a.screenshot({path: `${SHOTS}/join-screen.png`})
  await join(a)
  const b = await open('Ben')
  await b.click('#avatar-choice .av-opt[data-id="gangster"]')
  await join(b)

  check(await waitFor(async () => (await seen(b, 'Ana'))?.avatar === 'saudi-m'), 'Ben sees Ana as the Saudi man')
  check((await seen(b, 'Ana'))?.skin === 2, 'Ben sees Ana\'s skin tone')
  check(await waitFor(async () => (await seen(a, 'Ben'))?.avatar === 'gangster'), 'Ana sees Ben as the gangster')

  // change from the More menu
  await a.click('#btn-more')
  await a.click('#btn-avatar')
  check(await a.isVisible('#avatar-panel'), 'More → Change my avatar opens the picker')
  await a.click('#avatar-panel .av-opt[data-id="hero"]')
  if (SHOTS) await a.screenshot({path: `${SHOTS}/change-avatar.png`})
  check(await waitFor(async () => (await seen(b, 'Ana'))?.avatar === 'hero'), 'Ben sees Ana change to the flying hero')
  await a.click('#avatar-panel .av-close')
  check(await a.isHidden('#avatar-panel'), 'picker closes')

  // remembered for next time
  await a.reload()
  check(await a.evaluate(() => document.querySelector('#avatar-choice .av-opt.sel')?.dataset.id) === 'hero', 'choice is remembered after reload')

  // unknown avatar from someone else becomes the default
  const cleaned = await b.evaluate(() => window.__campus.cleanProfile?.({name: 'X', avatar: 'evil<script>', skin: 99}))
  if (cleaned) check(cleaned.avatar === 'casual' && cleaned.skin === null, 'unknown avatar id and skin are replaced')

  if (SHOTS) {
    // A line-up of every character on the map (drawn locally, for the picture)
    await b.evaluate(() => {
      const c = window.__campus
      const ids = ['casual', 'business-m', 'business-f', 'saudi-m', 'saudi-f', 'hero', 'master', 'gangster', 'chef', 'doctor', 'astronaut', 'wizard', 'robot', 'sporty']
      const names = ['Omar', 'Khalid', 'Lina', 'Faisal', 'Noura', 'Sky', 'Master Li', 'Vito', 'Marco', 'Dr. Sara', 'Neil', 'Merlo', 'Bolt', 'Zed']
      ids.forEach((id, i) => c.others.set('demo' + i, {id: 'demo' + i, name: names[i], avatar: id, skin: [1, 2, 0, 3, null, 2, 1, 0, 3, 4, 1, 0, null, 5][i],
        color: '#5b6cff', map: c.me.map, x: c.me.x - 6 + (i % 7) * 2, y: c.me.y + (i < 7 ? -3 : 1), rx: c.me.x - 6 + (i % 7) * 2, ry: c.me.y + (i < 7 ? -3 : 1), dir: 'down'}))
    })
    await sleep(800)
    await b.screenshot({path: `${SHOTS}/all-avatars-on-map.png`})
  }

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
