// Automated test for sitting: Ana sits at a desk and Ben sees it; Ben can't
// take the same chair; Ana stands up by moving; Ana walks into a sofa and
// sits on it; Ben clicks a free desk chair and sits down there.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-sit.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'sit-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=ws://localhost:1`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
async function waitFor(fn, ms = 15000) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(200) }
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
  const mySeat = p => p.evaluate(() => { const s = window.__campus.me.sit; const m = window.__campus.me; return s ? {x: m.x, y: m.y, dir: s.dir, kind: s.kind} : null })
  const seatOf = (p, name) => p.evaluate(n => { const o = [...window.__campus.others.values()].find(o => o.name === n); return o?.sit ? {x: o.x, y: o.y, dir: o.dir, kind: o.sit.kind} : null }, name)
  const pos = p => p.evaluate(() => ({x: window.__campus.me.x, y: window.__campus.me.y}))
  const tap = async (p, key) => { await p.keyboard.down(key); await sleep(60); await p.keyboard.up(key) }
  const clickTile = async (p, x, y) => { const s = await p.evaluate(([x, y]) => window.__campus.screenOf(x, y), [x, y]); await p.mouse.click(s.x, s.y) }

  const a = await join('Ana')
  const b = await join('Ben')
  await a.evaluate(() => window.__campus.teleport('hq', 4, 10))
  await b.evaluate(() => window.__campus.teleport('hq', 8, 13))
  await waitFor(async () => (await b.evaluate(() => [...window.__campus.others.values()].some(o => o.name === 'Ana' && o.map === 'hq'))))
  await sleep(500)

  // 1. stepping onto a desk chair sits you down, facing the desk
  await tap(a, 'ArrowLeft')
  check(await waitFor(async () => (await mySeat(a))?.kind === 'desk'), 'Ana sits at the desk chair she walked onto')
  check((await mySeat(a))?.dir === 'up', 'Ana faces the desk')
  check(await waitFor(async () => (await seatOf(b, 'Ana'))?.kind === 'desk'), 'Ben sees Ana seated')

  // 2. one person per seat
  await clickTile(b, 3, 10)
  await sleep(2500)
  const bp = await pos(b)
  check(!(await mySeat(b)) || !(bp.x === 3 && bp.y === 10), 'Ben cannot sit on Ana\'s chair')

  // 3. Ben clicks a free desk chair and sits there
  await clickTile(b, 6, 10)
  check(await waitFor(async () => { const s = await mySeat(b); return s && s.x === 6 && s.y === 10 }), 'Ben clicks a free chair and sits on it')
  check(await waitFor(async () => (await seatOf(a, 'Ben'))?.x === 6), 'Ana sees Ben seated')

  if (process.env.SHOTS) { await sleep(1200); await b.screenshot({path: `${process.env.SHOTS}/desks.png`}) }
  // 4. moving stands you up
  await tap(a, 'ArrowRight')
  check(await waitFor(async () => !(await mySeat(a))), 'Ana stands up when she moves')
  check(await waitFor(async () => !(await seatOf(b, 'Ana'))), 'Ben sees Ana standing')

  // 5. walking into a sofa sits you on it
  await a.evaluate(() => window.__campus.teleport('hq', 31, 14))
  await sleep(400)
  await tap(a, 'ArrowUp')
  check(await waitFor(async () => (await mySeat(a))?.kind === 'sofa'), 'Ana walks into the sofa and sits on it')
  const ap = await pos(a)
  check(ap.x === 31 && ap.y === 13 && (await mySeat(a))?.dir === 'down', 'Ana is on the sofa, facing the room')
  check(await waitFor(async () => (await seatOf(b, 'Ana'))?.kind === 'sofa'), 'Ben sees Ana on the sofa')
  if (process.env.SHOTS) {
    await b.evaluate(() => window.__campus.teleport('hq', 34, 14))
    await sleep(1200)
    await clickTile(b, 32, 13)
    await waitFor(async () => (await mySeat(b))?.kind === 'sofa')
    await sleep(1500)
    await a.screenshot({path: `${process.env.SHOTS}/sofa.png`})
  }
  // 6. getting off the sofa lands you next to it
  await sleep(300)
  await tap(a, 'ArrowDown')
  check(await waitFor(async () => { const p = await pos(a); return !(await mySeat(a)) && p.x === 31 && p.y === 14 }), 'Ana gets off the sofa onto the floor')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
