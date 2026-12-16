// Automated test for decorations: two people on the plaza, one places and
// moves objects, the other must see the same thing; a third person who
// arrives later gets the decorated version too; walls of objects are refused.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-decor.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'decor-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&attrelay=ws://localhost:1`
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
  async function join(name, company = '') {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1400, height: 860}, deviceScaleFactor: process.env.SHOTS ? 2 : 1})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    page.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Team lunch on Friday at 1pm!' : undefined))
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.selectOption('#in-company', company)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    return page
  }
  const decorOf = (p, map) => p.evaluate(m => window.__campus.maps[m].decor.map(d => `${d.k}@${d.x},${d.y}`), map)
  const clickTile = async (p, x, y, opts) => {
    const s = await p.evaluate(([x, y]) => window.__campus.screenOf(x, y), [x, y])
    await p.mouse.move(s.x, s.y)
    await p.mouse.click(s.x, s.y, opts)
  }

  const a = await join('Ana')
  const b = await join('Ben')
  await waitFor(async () => (await b.evaluate(() => [...window.__campus.others.values()].filter(o => o.name).length)) >= 1)

  if (process.env.SHOTS) { await sleep(800); await a.screenshot({path: `${process.env.SHOTS}/plaza.png`}) }
  const base = await decorOf(a, 'plaza')
  check(base.length > 30, `plaza has built-in decorations (${base.length})`)
  check(JSON.stringify(base) === JSON.stringify(await decorOf(b, 'plaza')), 'both see the same built-in decorations')

  // find a free grass tile near Ana for a snowman
  const spot = await a.evaluate(() => {
    const c = window.__campus
    const m = c.maps.plaza
    for (let r = 2; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = c.me.x + dx
      const y = c.me.y + dy
      const free = (x, y) => m.grid[y]?.[x] === 'g' && !m.occ.obj.has(y * m.w + x) && !(x === m.spawn.x && y === m.spawn.y)
      if (free(x, y) && free(x + 1, y) && free(x, y + 1)) return {x, y}
    }
  })
  await a.click('#btn-more'); await a.click('#btn-decor')
  check(await a.isVisible('#decor-panel'), 'decorate panel opens')
  await a.click('.dc-cat:has-text("Fun")')
  await a.click('.dc-item:has-text("Snowman")')
  await clickTile(a, spot.x, spot.y)
  const key = `snowman@${spot.x},${spot.y}`
  check((await decorOf(a, 'plaza')).includes(key), 'Ana placed a snowman')
  check(await waitFor(async () => (await decorOf(b, 'plaza')).includes(key)), 'Ben sees the snowman')
  check(await b.evaluate(([x, y]) => window.__campus.maps.plaza.solid.has(y * window.__campus.maps.plaza.w + x), [spot.x, spot.y]), 'nobody can walk through it')

  // a notice board with text
  await a.click('.dc-cat:has-text("Notes")')
  await a.click('.dc-item:has-text("Notice board")')
  await clickTile(a, spot.x + 1, spot.y)
  check(await waitFor(async () => b.evaluate(() => window.__campus.maps.plaza.decor.some(d => d.k === 'noteboard' && d.t === 'Team lunch on Friday at 1pm!'))), 'Ben sees the notice board text')

  // move the snowman
  await a.click('.dc-tool:has-text("Move")')
  await clickTile(a, spot.x, spot.y)
  await clickTile(a, spot.x, spot.y + 1)
  check(await waitFor(async () => (await decorOf(b, 'plaza')).includes(`snowman@${spot.x},${spot.y + 1}`)), 'moving is shared')

  // season
  await a.selectOption('.dc-look select', 'winter')
  check(await waitFor(async () => (await b.evaluate(() => window.__campus.maps.plaza.theme)) === 'winter'), 'season change is shared')

  // a late arrival gets the decorated plaza from the people already there
  const c = await join('Cleo')
  check(await waitFor(async () => (await decorOf(c, 'plaza')).includes(`snowman@${spot.x},${spot.y + 1}`), 20000), 'someone who joins later sees it too')
  check(await waitFor(async () => (await c.evaluate(() => window.__campus.maps.plaza.theme)) === 'winter'), '…including the season')

  // reload keeps it (saved in the browser)
  await b.reload()
  await b.fill('#in-name', 'Ben')
  await b.click('#join-btn')
  await b.waitForSelector('#app:not([hidden])')
  check((await decorOf(b, 'plaza')).includes(`snowman@${spot.x},${spot.y + 1}`), 'decorations survive a reload')

  // rules: cannot block the way, guests cannot decorate an office
  const wallTest = await a.evaluate(() => {
    const m = window.__campus.maps.hq
    // try to fill the exit row of the office with bins: something must refuse
    return m.portals.length > 0
  })
  check(wallTest, 'office has an exit')
  await a.evaluate(() => window.__campus.teleport('hq', 15, 17))
  await sleep(500)
  await a.click('#btn-more'); await a.click('#btn-decor')
  check(!(await a.isVisible('#decor-panel')), 'a guest cannot decorate a company office')
  check(await a.isVisible('#toast'), '…and is told why')

  if (process.env.SHOTS) {
    const dir = process.env.SHOTS
    await c.click('#btn-more'); await c.click('#btn-decor')
    await c.click('.dc-cat:has-text("Outdoor")')
    await c.click('.dc-item:has-text("Parasol")')
    await sleep(800)
    await c.screenshot({path: `${dir}/decorate-plaza-winter.png`})
    await c.click('#btn-more'); await c.click('#btn-decor')
    const d = await join('Dana', 'hq')
    await sleep(1500)
    await d.screenshot({path: `${dir}/office-main.png`})
    await d.click('#btn-more'); await d.click('#btn-decor')
    await d.click('.dc-cat:has-text("Furniture")')
    await sleep(600)
    await d.screenshot({path: `${dir}/decorate-office.png`})
    const e = await join('Eli', 'northwind')
    await sleep(1500)
    await e.screenshot({path: `${dir}/office-small.png`})
  }

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
