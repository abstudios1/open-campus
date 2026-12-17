// Automated test for the shared whiteboard: two people in the Meeting Pavilion
// draw together and see each other's drawing live; a third person who arrives
// later gets what is already on the board; someone outside the private room
// receives nothing.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-whiteboard.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'wb-' + Date.now()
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
    page.on('dialog', d => d.accept())
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.evaluate(() => { document.getElementById('join-more').open = true })
    await page.selectOption('#in-company', '')
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    return page
  }
  const named = p => p.evaluate(() => [...window.__campus.others.values()].filter(o => o.name).length)
  const state = p => p.evaluate(() => window.__campus.board._debug())
  // a free tile inside the Meeting Pavilion
  const intoPavilion = (p, n) => p.evaluate(n => {
    const c = window.__campus
    const m = c.maps.plaza
    const z = m.zones.find(z => z.name === 'Meeting Pavilion')
    const free = []
    for (let y = z.y; y < z.y + z.h; y++) for (let x = z.x; x < z.x + z.w; x++) {
      if (m.grid[y][x] === 'p' && !m.solid.has(y * m.w + x)) free.push([x, y])
    }
    const [x, y] = free[n]
    c.teleport('plaza', x, y)
  }, n)
  const sheetBox = p => p.locator('#wb-panel .wb-top').boundingBox()
  async function drag(p, pts) {
    const b = await sheetBox(p)
    const at = ([x, y]) => [b.x + x * b.width, b.y + y * b.height]
    await p.mouse.move(...at(pts[0]))
    await p.mouse.down()
    for (const pt of pts.slice(1)) { await p.mouse.move(...at(pt), {steps: 6}); await sleep(20) }
    await p.mouse.up()
  }
  const tool = (p, title) => p.click(`#wb-panel .wb-tool[aria-label="${title}"]`)

  const a = await join('Ana')
  const b = await join('Ben')
  const d = await join('Dina')
  await waitFor(async () => (await named(a)) >= 2 && (await named(b)) >= 2)
  await intoPavilion(a, 0)
  await intoPavilion(b, 12)
  await sleep(1200)
  // the Pavilion is a meeting room, so the board opened by itself (see
  // test-meeting.cjs); switch both to the map to test opening it by hand
  check(await waitFor(() => a.isVisible('#wb-panel.docked')), 'the board opens by itself in the meeting room')
  for (const p of [a, b]) { await p.click('#meet-bar [data-mode="map"]'); await waitFor(() => p.isHidden('#wb-panel')) }

  // Ana opens the board with the toolbar button
  await a.click('#btn-board')
  check(await a.isVisible('#wb-panel'), 'whiteboard opens from the toolbar')
  check((await state(a)).key === 'plaza#Meeting Pavilion', 'the board belongs to the Meeting Pavilion')
  check(await waitFor(() => b.isVisible('.wb-invite')), 'Ben is told that Ana opened the whiteboard')
  check(!(await d.isVisible('.wb-invite')), 'Dina, outside the private room, is not told')
  await b.click('.wb-invite .primary')
  check(await b.isVisible('#wb-panel'), 'Ben opens it from the invite')
  check(await waitFor(async () => (await state(a)).viewers.length === 1), 'Ana sees that Ben has the board open')

  // live drawing: Ben sees Ana's line while she is still drawing
  const bx = await sheetBox(a)
  await a.mouse.move(bx.x + bx.width * 0.1, bx.y + bx.height * 0.2)
  await a.mouse.down()
  for (let i = 1; i <= 12; i++) { await a.mouse.move(bx.x + bx.width * (0.1 + i * 0.02), bx.y + bx.height * (0.2 + (i % 2) * 0.05)); await sleep(30) }
  check(await waitFor(async () => (await state(b)).live > 0, 3000), 'Ben sees the line while Ana is still drawing')
  await a.mouse.up()
  check(await waitFor(async () => (await state(b)).objects.length === 1), 'Ben gets the finished line')
  check(await waitFor(async () => (await state(b)).cursors > 0, 3000), "Ben sees Ana's pointer with her name")

  // shapes, colours, text and a sticky note
  await a.click('#wb-panel .wb-color >> nth=1')
  await tool(a, 'Rectangle')
  await drag(a, [[0.5, 0.2], [0.7, 0.45]])
  await tool(a, 'Arrow')
  await drag(a, [[0.36, 0.3], [0.45, 0.3]])
  await tool(a, 'Text')
  const sb = await sheetBox(a)
  await a.mouse.click(sb.x + sb.width * 0.1, sb.y + sb.height * 0.5)
  await a.keyboard.type('Q1 plan')
  await a.keyboard.press('Enter')
  await b.click('#wb-panel .wb-color >> nth=3')
  await tool(b, 'Sticky note')
  const bb = await sheetBox(b)
  await b.mouse.click(bb.x + bb.width * 0.82, bb.y + bb.height * 0.3)
  await b.keyboard.type('Ship by Friday')
  await b.keyboard.press('Enter')
  await tool(b, 'Highlighter')
  await drag(b, [[0.1, 0.56], [0.25, 0.56]])
  check(await waitFor(async () => (await state(a)).objects.length === 6 && (await state(b)).objects.length === 6), 'both see the same 6 objects')
  const kinds = (await state(a)).objects.map(o => o.k).sort().join(',')
  check(kinds === 'arrow,hl,note,pen,rect,text', `all kinds arrived (${kinds})`)
  const text = (await state(b)).objects.find(o => o.k === 'text')
  check(text?.s === 'Q1 plan', 'typed text arrives')

  if (process.env.SHOTS) { await sleep(500); await a.screenshot({path: `${process.env.SHOTS}/whiteboard.png`}) }

  // eraser and undo
  await tool(b, 'Eraser')
  await drag(b, [[0.5, 0.25], [0.5, 0.4]]) // across the rectangle's left edge
  check(await waitFor(async () => (await state(a)).objects.length === 5), 'the eraser removes the rectangle for everyone')
  await b.keyboard.press('Control+z')
  check(await waitFor(async () => (await state(a)).objects.length === 6), 'undo brings it back for everyone')

  // Dina, outside, never received the private board
  const leaked = await d.evaluate(() => Object.keys(localStorage).filter(k => k.includes('Meeting Pavilion')).length)
  check(leaked === 0, 'nobody outside the private room receives its drawing')

  // Carl arrives later and gets what is on the board
  const c = await join('Carl')
  await waitFor(async () => (await named(c)) >= 3)
  await intoPavilion(c, 20)
  await sleep(1000)
  // the board opens by itself as Carl walks into the meeting room
  check(await waitFor(async () => (await state(c)).objects.length === 6), 'a latecomer gets the whole board')

  // it is kept after reload
  await a.keyboard.press('Escape')
  check(!(await a.isVisible('#wb-panel')), 'Escape closes the board')
  const saved = await a.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('oc-wb:')).length)
  check(saved === 1, 'the board is kept in the browser')

  // save as image
  const [dl] = await Promise.all([b.waitForEvent('download'), b.click('#wb-panel .wb-btn >> text=Save image')])
  check(/^Whiteboard - Meeting Pavilion - .*\.png$/.test(dl.suggestedFilename()), `saves a picture (${dl.suggestedFilename()})`)

  // clear for everyone
  await b.click('#wb-panel .wb-btn >> text=Clear')
  check(await waitFor(async () => (await state(c)).objects.length === 0), 'clear empties the board for everyone')

  // the hint next to the whiteboard on the map
  await b.keyboard.press('Escape')
  const nearStand = await b.evaluate(() => {
    const c = window.__campus
    const wb = c.maps.plaza.decor.find(d => d.k === 'wbstand')
    c.teleport('plaza', wb.x, wb.y + 1)
    return true
  })
  await sleep(300)
  await b.keyboard.press('x')
  check(nearStand && await b.isVisible('#wb-panel'), 'X next to a whiteboard on the map opens it')
  if (process.env.SHOTS) { await b.keyboard.press('Escape'); await sleep(400); await b.screenshot({path: `${process.env.SHOTS}/map-hint.png`}) }

  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} check(s) failed` : 'All whiteboard checks passed')
  process.exit(failures ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })
