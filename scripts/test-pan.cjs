// Automated test for looking around: dragging the map (mouse) or swiping
// (phone) moves the view without walking; "Back to me" and walking bring the
// view back to your character.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-pan.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const url = `${URL_BASE}?campus=pan-${Date.now()}&relay=ws://localhost:8787&bots=off`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
const SHOTS = process.env.SHOTS

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const errors = []
  async function join(view) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], ...view})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(url)
    await page.fill('#in-name', 'Looker')
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    await sleep(900)
    await page.keyboard.press('Escape')
    await sleep(400)
    return page
  }
  const cam = p => p.evaluate(() => window.__campus.view().cam)
  const pos = p => p.evaluate(() => ({x: window.__campus.me.x, y: window.__campus.me.y, path: window.__campus.me.path.length}))

  // computer, zoomed in so there is room to look around
  const a = await join({viewport: {width: 1440, height: 860}, deviceScaleFactor: SHOTS ? 2 : 1})
  await a.evaluate(() => window.__campus.setZoomStep(2))
  await sleep(900)
  const c0 = await cam(a)
  const p0 = await pos(a)
  const box = await a.locator('#world').boundingBox()
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  await a.mouse.move(cx, cy)
  await a.mouse.down()
  for (let i = 1; i <= 10; i++) await a.mouse.move(cx + 35 * i, cy + 15 * i)
  await a.mouse.up()
  await sleep(500)
  const c1 = await cam(a)
  check(c1.x < c0.x - 50, `dragging moves the view (camera x ${Math.round(c0.x)} -> ${Math.round(c1.x)})`)
  const p1 = await pos(a)
  check(p1.x === p0.x && p1.y === p0.y && p1.path === 0, 'dragging does not walk your character')
  check(await a.isVisible('#btn-back-to-me'), '"Back to me" button shows')
  if (SHOTS) await a.screenshot({path: `${SHOTS}/1-looking-around.png`})
  await a.click('#btn-back-to-me')
  await sleep(900)
  const c2 = await cam(a)
  check(Math.abs(c2.x - c0.x) < 3 && Math.abs(c2.y - c0.y) < 3, '"Back to me" returns the view')
  check(!(await a.isVisible('#btn-back-to-me')), 'the button goes away')

  // drag again, then walk: the view comes back by itself
  await a.mouse.move(cx, cy); await a.mouse.down()
  for (let i = 1; i <= 10; i++) await a.mouse.move(cx - 30 * i, cy)
  await a.mouse.up()
  await sleep(300)
  await a.keyboard.down('ArrowUp'); await sleep(350); await a.keyboard.up('ArrowUp')
  await sleep(1300)
  check(!(await a.isVisible('#btn-back-to-me')), 'walking brings the view back')
  // a plain click still walks
  const before = await pos(a)
  await a.mouse.click(cx + 64, cy)
  await sleep(1500)
  const after = await pos(a)
  check(after.x !== before.x || after.y !== before.y, 'a plain click still walks there')

  // phone: one-finger swipe
  const p = await join({viewport: {width: 390, height: 844}, deviceScaleFactor: 3, isMobile: true, hasTouch: true})
  await p.evaluate(() => window.__campus.setZoomStep(2))
  await sleep(900)
  const t0 = await cam(p)
  const pp0 = await pos(p)
  const cdp = await p.context().newCDPSession(p)
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y, id: 1}]})
  await touch('touchStart', 200, 420)
  for (let i = 1; i <= 10; i++) { await touch('touchMove', 200 + 14 * i, 420 + 8 * i); await sleep(16) }
  await touch('touchEnd')
  await sleep(500)
  const t1 = await cam(p)
  check(Math.hypot(t1.x - t0.x, t1.y - t0.y) > 30, 'phone: swiping moves the view')
  const pp1 = await pos(p)
  check(pp1.x === pp0.x && pp1.y === pp0.y && pp1.path === 0, 'phone: swiping does not walk')
  if (SHOTS) await p.screenshot({path: `${SHOTS}/2-phone-looking-around.png`})

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  process.exit(failures ? 1 : 0)
})()
