// Automated test for zooming the map: + / − buttons, keys, mouse wheel,
// pinching with two fingers on a phone, and that meeting rooms keep their zoom.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-zoom.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium, devices} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'zoom-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=ws://localhost:1`
const SHOTS = process.env.SHOTS
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const errors = []
  async function join(name, opts) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], ...opts})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(url)
    await page.evaluate(() => localStorage.removeItem('oc-zoom-step'))
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    await page.evaluate(() => document.querySelector('#guide-close, .guide-skip')?.click())
    await sleep(800)
    return page
  }
  const view = p => p.evaluate(() => window.__campus.view())
  // the office covers the whole map area: no empty bands at the sides
  const wholeMapShows = p => p.evaluate(() => {
    const c = window.__campus
    const m = c.maps[c.me.map]
    const r = document.getElementById('world').getBoundingClientRect()
    const tl = c.screenOf(-0.5, -0.5)
    const br = c.screenOf(m.w - 0.5, m.h - 0.5)
    const wide = tl.x <= r.left + 1 && br.x >= r.right - 1
    const tall = tl.y <= r.top + 1 && br.y >= r.bottom - 1
    return wide || tall ? (br.x - tl.x >= r.width - 2 && br.y - tl.y >= r.height - 2) : false
  })
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({path: `${SHOTS}/${n}.png`}) }

  // --- computer ---
  const a = await join('Ana', {viewport: {width: 1400, height: 860}, deviceScaleFactor: SHOTS ? 2 : 1})
  await a.evaluate(() => window.__campus.teleport('hq', 15, 9))
  await sleep(800)
  const z0 = (await view(a)).zoom
  check(await a.isVisible('#zoom-ctl'), 'zoom buttons show on the map')
  check((await view(a)).fit && (await a.textContent('#zoom-ctl .zoom-level')) === 'Full', 'the office opens filling the screen ("Full")')
  check(await wholeMapShows(a), 'the office fills the screen, no empty sides')
  await shot(a, 'desk-normal')
  await a.click('#zoom-ctl .zoom-in'); await sleep(600)
  const z1 = (await view(a)).zoom
  check(z1 > z0, `+ zooms in (${z0} -> ${z1})`)
  await a.click('#zoom-ctl .zoom-in'); await sleep(600)
  await shot(a, 'desk-zoomed-in')
  await a.click('#zoom-ctl .zoom-level'); await sleep(600)
  check(Math.abs((await view(a)).zoom - z0) < 1e-6, 'clicking the % shows the whole office again')
  await a.click('#zoom-ctl .zoom-out'); await sleep(600)
  check((await view(a)).zoom < z0, '− zooms out')
  await a.click('#zoom-ctl .zoom-out'); await sleep(600)
  await shot(a, 'desk-zoomed-out')
  await a.keyboard.press('0'); await sleep(600)
  check(Math.abs((await view(a)).zoom - z0) < 1e-6, '0 key shows the whole office again')
  await a.keyboard.press('='); await sleep(600)
  check((await view(a)).zoom > z0, '+ key zooms in')
  await a.keyboard.press('-'); await a.keyboard.press('-'); await sleep(600)
  check((await view(a)).zoom < z0, '- key zooms out')
  await a.keyboard.press('0'); await sleep(300)
  await a.mouse.move(500, 400)
  await a.mouse.wheel(0, -200); await sleep(600)
  check((await view(a)).zoom > z0, 'mouse wheel up zooms in')
  await a.mouse.wheel(0, 200); await sleep(100); await a.mouse.wheel(0, 200); await sleep(600)
  check((await view(a)).zoom < (await view(a)).baseZoom + 1e-6, 'mouse wheel down zooms out')
  for (let i = 0; i < 20; i++) if (!(await a.isDisabled('#zoom-ctl .zoom-in'))) await a.click('#zoom-ctl .zoom-in')
  check(await a.isDisabled('#zoom-ctl .zoom-in'), '+ stops at the closest zoom')
  for (let i = 0; i < 30; i++) if (!(await a.isDisabled('#zoom-ctl .zoom-out'))) await a.click('#zoom-ctl .zoom-out')
  check(await a.isDisabled('#zoom-ctl .zoom-out'), '− stops at the furthest zoom')
  await sleep(700)
  // pixel art stays crisp: whole screen pixels at 1x and above
  const dz = await a.evaluate(() => { const v = window.__campus.view(); return v.zoom * devicePixelRatio })
  check(dz < 1 || Math.abs(dz - Math.round(dz)) < 1e-6, `zoomed map stays on whole screen pixels (${dz})`)
  await a.keyboard.press('0'); await sleep(300)
  // the meeting room still zooms in on its own, and the buttons step aside
  await a.keyboard.press('-'); await sleep(300)
  await a.evaluate(() => window.__campus.teleport('hq', 13, 4))
  await a.waitForSelector('#meet-bar', {state: 'visible', timeout: 15000})
  await sleep(1200)
  const mv = await view(a)
  check(mv.zoom >= mv.baseZoom, 'meeting room still zooms in on the room')
  check(await a.isHidden('#zoom-ctl'), 'zoom buttons hide in the meeting room view')
  await a.evaluate(() => window.__campus.teleport('hq', 15, 9))
  await sleep(1200)
  check(await a.isVisible('#zoom-ctl'), 'zoom buttons come back after the meeting room')
  // the city keeps your zoom; walking back into the office fits it again
  await a.evaluate(() => window.__campus.teleport('plaza', 10, 20))
  await sleep(1500)
  check(!(await view(a)).fit, 'the city is not squeezed to fit')
  await a.evaluate(() => window.__campus.teleport('hq', 15, 9))
  await sleep(1500)
  check((await view(a)).fit && await wholeMapShows(a), 'walking back into the office fills the screen again')
  const saved = String((await view(a)).zoomStep)
  await a.reload()
  check(await a.evaluate(() => localStorage.getItem('oc-zoom-step')) === saved, 'your zoom is remembered for next time')

  // --- phone: pinch with two fingers ---
  const phone = await join('Bea', {...devices['Pixel 7'], permissions: ['camera', 'microphone']})
  await phone.evaluate(() => window.__campus.teleport('hq', 15, 9))
  await sleep(800)
  check(await phone.isVisible('#zoom-ctl'), 'zoom buttons show on a phone')
  check((await view(phone)).fit && await wholeMapShows(phone), 'the office fills a phone screen too')
  await shot(phone, 'phone-normal')
  const p0 = (await view(phone)).zoom
  const cdp = await phone.context().newCDPSession(phone)
  const box = await phone.locator('#world').boundingBox()
  const cx = box.x + box.width * 0.35
  const cy = box.y + box.height * 0.45
  async function pinchGesture(from, to) {
    const pts = d => [{x: cx - d, y: cy, id: 1}, {x: cx + d, y: cy, id: 2}]
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: pts(from)})
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: pts(from + (to - from) * i / 10)})
      await sleep(30)
    }
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
    await sleep(700)
  }
  const pos0 = await phone.evaluate(() => [window.__campus.me.x, window.__campus.me.y])
  await pinchGesture(30, 110)
  const p1 = (await view(phone)).zoom
  check(p1 > p0, `spreading two fingers zooms in (${p0} -> ${p1})`)
  await shot(phone, 'phone-zoomed-in')
  await sleep(600)
  const pos1 = await phone.evaluate(() => [window.__campus.me.x, window.__campus.me.y])
  check(pos0[0] === pos1[0] && pos0[1] === pos1[1], 'pinching does not make you walk')
  await pinchGesture(110, 20)
  const p2 = (await view(phone)).zoom
  check(p2 < p1, `pinching zooms out (${p1} -> ${p2})`)
  await pinchGesture(20, 8)
  await shot(phone, 'phone-zoomed-out')
  await phone.tap('#zoom-ctl .zoom-level'); await sleep(600)
  check(Math.abs((await view(phone)).zoom - p0) < 1e-6, 'tapping the % on a phone shows the whole office again')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
