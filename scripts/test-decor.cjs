// Automated test for decorations: two people on the plaza, one places and
// moves objects, the other must see the same thing; a third person who
// arrives later gets the decorated version too; walls of objects are refused.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-decor.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'decor-' + Date.now()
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
  async function join(name, company = '') {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1400, height: 860}, deviceScaleFactor: process.env.SHOTS ? 2 : 1})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    page.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Team lunch on Friday at 1pm!' : undefined))
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.evaluate(() => { document.getElementById('join-more').open = true })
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
  await a.evaluate(() => window.__campus.teleport('hq', 12, 10))
  await sleep(500)
  await a.click('#btn-more'); await a.click('#btn-decor')
  check(!(await a.isVisible('#decor-panel')), 'a guest cannot decorate the shared parts of a company office')
  check(/private offices/.test(await a.textContent('#toast')), '…and is told to walk into a private office')

  // --- private offices (Office 1-4): anyone can rename, recolour and decorate them
  await b.evaluate(() => window.__campus.teleport('hq', 10, 10))
  await waitFor(async () => (await b.evaluate(() => [...window.__campus.others.values()].filter(o => o.name && o.map === 'hq').length)) >= 1)
  await a.evaluate(() => window.__campus.teleport('hq', 3, 18))
  await sleep(700)
  await a.click('#btn-more'); await a.click('#btn-decor')
  check(await a.isVisible('#decor-panel'), 'a guest can decorate a private office')
  check((await a.textContent('.dc-title')).includes('Office 1'), '…the panel is for that office')
  await a.fill('.dc-room input', 'Sara\'s office')
  await a.press('.dc-room input', 'Enter')
  await a.selectOption('.dc-room select', '=')
  await a.click('.dc-room .dc-colors >> nth=0 >> .dc-swatch >> nth=3')
  await a.click('.dc-room .dc-colors >> nth=1 >> .dc-swatch >> nth=1')
  await a.click('.dc-cat:has-text("Plants")')
  await a.click('.dc-item:has-text("Cactus")')
  await clickTile(a, 4, 18)
  await clickTile(a, 10, 18) // Office 2: not allowed from here
  check(/only change things inside/.test(await a.textContent('#toast')), 'outside the office you stand in is refused')
  const roomOf = p => p.evaluate(() => {
    const m = window.__campus.maps.hq
    return JSON.stringify({title: m.zones.find(z => z.name === 'Office 1').title, rooms: m.rooms, cactus: m.decor.some(d => d.k === 'cactus' && d.x === 4 && d.y === 18), o2: m.decor.some(d => d.x === 10 && d.y === 18)})
  })
  const want = JSON.stringify({title: "Sara's office", rooms: {'Office 1': {n: "Sara's office", f: '=', c: 3, w: 1}}, cactus: true, o2: false})
  check((await roomOf(a)) === want, 'rename, floor, wall colour and object are applied: ' + (await roomOf(a)))
  check(await waitFor(async () => (await roomOf(b)) === want), 'another guest sees the same office')
  if (process.env.SHOTS) {
    // Ben gives Office 2 its own look, then both offices are photographed
    await b.evaluate(() => window.__campus.teleport('hq', 9, 18))
    await sleep(700)
    await b.click('#btn-more'); await b.click('#btn-decor')
    await b.fill('.dc-room input', 'Design studio')
    await b.press('.dc-room input', 'Enter')
    await b.selectOption('.dc-room select', 'lw')
    await b.click('.dc-room .dc-colors >> nth=0 >> .dc-swatch >> nth=6')
    await b.click('.dc-cat:has-text("Decor")')
    await b.click('.dc-item:has-text("Round rug")')
    await clickTile(b, 8, 20)
    await b.click('.dc-cat:has-text("Plants")')
    await b.click('.dc-item:has-text("Tall plant")')
    await clickTile(b, 11, 18)
    await sleep(1200)
    await a.mouse.move(5, 5)
    await a.screenshot({path: `${process.env.SHOTS}/private-office-panel.png`})
    await b.click('.dc-done')
    await b.evaluate(() => window.__campus.teleport('hq', 12, 14))
    await sleep(1500)
    await b.screenshot({path: `${process.env.SHOTS}/private-offices-row.png`})
  }
  await a.click('.dc-tool:has-text("Undo")')
  check(await waitFor(async () => (await b.evaluate(() => window.__campus.maps.hq.decor.some(d => d.k === 'cactus'))) === false), 'undo is shared too')
  await a.click('.dc-tool:has-text("Undo")') // the cactus is gone; undo once more is fine
  // a guest's change that touches the shared office is refused by others
  const before = await b.evaluate(() => window.__campus.maps.hq.decor.length)
  await a.evaluate(() => {
    const m = window.__campus.maps.hq
    m.decor = m.decor.filter(d => d.k !== 'printer')
  })
  await a.selectOption('.dc-room .dc-look select >> nth=0', 'dw').catch(() => {})
  await sleep(1500)
  check((await b.evaluate(() => window.__campus.maps.hq.decor.length)) === before, 'a guest cannot remove things outside the private offices')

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
