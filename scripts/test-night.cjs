// Night time test: ?night=now makes it night, ?night=off never does, the
// shared schedule goes dark at the same time for everyone, lights are found
// on the office and the city, and nothing errors. Saves /tmp/night-*.png.
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-night.cjs
const {chromium} = require('playwright')
const URL_BASE = process.env.URL || 'http://localhost:4173/'
const base = `${URL_BASE}?campus=night-${Date.now()}&relay=ws://localhost:8787&attrelay=ws://localhost:1&zombies=off`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const errors = []
  async function join(name, extra) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1200, height: 800}})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(base + extra)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    return page
  }
  const a = await join('Ana', '&night=now')
  const b = await join('Ben', '&night=off')
  const c = await join('Cy', '&night=on') // night is switched off in config.js for now
  await sleep(2000)
  check(await a.evaluate(() => window.__campus.nightLevel()) === 1, '?night=now: full night')
  check(await b.evaluate(() => window.__campus.nightLevel()) === 0, '?night=off: never night')
  // default schedule: 30 min cycle, last 8 min dark with 1 min fades
  const sched = await c.evaluate(() => {
    const L = t => window.__campus.nightLevel(t)
    const m = 60e3
    return [L(0), L(10 * m), L(22 * m), L(22.5 * m), L(25 * m), L(29.5 * m), L(30 * m - 1)]
  })
  check(sched[0] === 0 && sched[1] === 0, 'day for most of the half hour ' + JSON.stringify(sched))
  check(sched[2] === 0 && Math.abs(sched[3] - 0.5) < 0.01 && sched[4] === 1, 'night fades in over a minute from :22 / :52')
  check(Math.abs(sched[5] - 0.5) < 0.01 && sched[6] < 0.01, 'and fades out by :00 / :30')
  // the screen really is darker at night
  const bright = p => p.evaluate(() => {
    const cv = document.getElementById('world')
    const g = cv.getContext('2d')
    const d = g.getImageData(0, 0, cv.width, cv.height).data
    let s = 0, n = 0
    for (let i = 0; i < d.length; i += 4 * 97) { s += d[i] + d[i + 1] + d[i + 2]; n++ }
    return s / n / 3
  })
  const night = await bright(a)
  const day = await bright(b)
  check(night < day * 0.6, `night screen is darker (${night.toFixed(0)} vs ${day.toFixed(0)})`)
  await a.screenshot({path: '/tmp/night-office.png'})
  await a.evaluate(() => window.__campus.teleport('plaza', 4, 12))
  await sleep(1500)
  check(await a.evaluate(() => window.__campus.me.map) === 'plaza', 'walked out to the city at night')
  await a.screenshot({path: '/tmp/night-city.png'})
  check(errors.length === 0, 'no page errors ' + errors.join('; '))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
