// Walking speed test: how many tiles per second you walk, that walls still
// stop you, that doors still take you out, and that others see you arrive.
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-speed.cjs
const {chromium} = require('playwright')
const URL_BASE = process.env.URL || 'http://localhost:4173/'
const url = `${URL_BASE}?campus=speed-${Date.now()}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=ws://localhost:1`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
async function waitFor(fn, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(100) } return false }

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const errors = []
  async function join(name) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1400, height: 860}})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    return page
  }
  const me = p => p.evaluate(() => ({x: window.__campus.me.x, y: window.__campus.me.y, m: window.__campus.me.map}))
  const a = await join('Ana')
  const b = await join('Ben')
  await a.evaluate(() => window.__campus.teleport('hq', 1, 10))
  await b.evaluate(() => window.__campus.teleport('hq', 12, 14))
  await waitFor(() => b.evaluate(() => [...window.__campus.others.values()].some(o => o.name === 'Ana' && o.map === 'hq')))
  await sleep(500)

  // speed: hold right for 1.5 s along a free row
  const x0 = (await me(a)).x
  await a.keyboard.down('ArrowRight')
  await sleep(1500)
  await a.keyboard.up('ArrowRight')
  const tiles = (await me(a)).x - x0
  const perSec = tiles / 1.5
  console.log(`walked ${tiles} tiles in 1.5 s = ${perSec.toFixed(1)} tiles/s (was about 10.7)`)
  check(perSec > 18 && perSec < 24, 'walking is about 2x faster than before (about 21 tiles/s)')

  // smooth: every screen frame moves you forward by about the same amount
  // (before, a frame was lost at each tile, so running stuttered)
  await a.evaluate(() => window.__campus.teleport('hq', 1, 10))
  await sleep(600)
  const xs = await a.evaluate(async () => {
    const me = window.__campus.me, xs = []
    const ev = k => window.dispatchEvent(new KeyboardEvent(k, {key: 'ArrowRight'}))
    ev('keydown')
    await new Promise(r => { const t0 = performance.now(); const f = n => { xs.push([n, me.rx]); n - t0 < 900 ? requestAnimationFrame(f) : r() }; requestAnimationFrame(f) })
    ev('keyup')
    return xs
  })
  const sp = []
  for (let i = 1; i < xs.length; i++) if (xs[i][0] - xs[0][0] > 150 && xs[i][1] < 30) sp.push((xs[i][1] - xs[i - 1][1]) / (xs[i][0] - xs[i - 1][0]))
  const mean = sp.reduce((p, v) => p + v, 0) / sp.length
  const stalls = sp.filter(v => v < mean * 0.5).length
  console.log(`${sp.length} frames sampled, ${stalls} stalled`)
  check(sp.length > 10 && stalls === 0, 'running is smooth: no frame stalls between tiles')
  await sleep(500)

  // others see you arrive where you stopped, smoothly and soon
  const end = await me(a)
  check(await waitFor(() => b.evaluate(([x, y]) => { const o = [...window.__campus.others.values()].find(o => o.name === 'Ana'); return o && Math.abs(o.rx - x) < 0.01 && Math.abs(o.ry - y) < 0.01 }, [end.x, end.y]), 3000), 'Ben sees Ana glide to the same spot')

  // walls still stop you
  await a.evaluate(() => window.__campus.teleport('hq', 4, 10))
  await a.keyboard.down('ArrowUp')
  await sleep(800)
  await a.keyboard.up('ArrowUp')
  const w = await me(a)
  const stopped = await a.evaluate(([x, y]) => { const m = window.__campus.maps.hq; return m.grid[y - 1][x] !== '.' || m.solid?.has((y - 1) * m.w + x) }, [w.x, w.y])
  check(w.y >= 8 && stopped, `walls and furniture stop Ana (stopped at row ${w.y})`)
  await a.evaluate(() => window.__campus.teleport('hq', 1, 9))
  await a.keyboard.down('ArrowLeft')
  await sleep(500)
  await a.keyboard.up('ArrowLeft')
  check((await me(a)).x === 1, 'Ana cannot walk into the left wall')

  // a door still takes you somewhere else when you walk through it fast
  const door = await a.evaluate(() => { const m = window.__campus.maps.hq; return m.portals.find(p => p.y === m.h - 1 || p.x === 0) || m.portals[0] })
  const outside = door.y === 0 ? [door.x, 1] : door.y >= 20 ? [door.x, door.y - 3] : [door.x, door.y - 1]
  await a.evaluate(([x, y]) => window.__campus.teleport('hq', x, y), outside)
  await sleep(300)
  const dirKey = door.y > outside[1] ? 'ArrowDown' : 'ArrowUp'
  await a.keyboard.down(dirKey)
  check(await waitFor(async () => (await me(a)).m !== 'hq', 4000), `walking fast through the door leaves the office (to ${(await me(a)).m})`)
  await a.keyboard.up(dirKey)

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
