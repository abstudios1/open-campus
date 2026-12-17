// Automated test for meeting rooms: walking in shows the room bar and the
// meeting view; a locked room makes others knock; "Let in" walks them in;
// "Leave room" walks you out.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-meeting.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'meet-' + Date.now()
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
  const go = (p, x, y) => p.evaluate(([x, y]) => window.__campus.teleport('hq', x, y), [x, y])
  const sees = (p, n) => p.evaluate(n => [...window.__campus.others.values()].filter(o => o.name && o.map === 'hq').length >= n, n)
  const pos = p => p.evaluate(() => [window.__campus.me.x, window.__campus.me.y])
  const inRoom = p => p.evaluate(() => window.__campus.meeting.current())
  const key = async (p, k) => { await p.keyboard.down(k); await sleep(60); await p.keyboard.up(k); await sleep(250) }

  const a = await join('Ana')
  const b = await join('Ben')
  const c = await join('Cara')
  await go(a, 13, 4)
  await go(b, 17, 4)
  await go(c, 15, 9)
  check(await waitFor(async () => (await sees(a, 2)) && (await sees(b, 2)) && (await sees(c, 2)), 30000), 'all three meet in the main office')

  check(await waitFor(() => a.isVisible('#meet-bar')), 'room bar shows inside the meeting room')
  check(await c.isHidden('#meet-bar'), 'no room bar outside')
  check((await a.textContent('#meet-bar .room')).includes('Meeting Room'), 'bar names the room')
  check(await waitFor(async () => (await a.getAttribute('#meet-bar .faces', 'title')) === '2 in this room'), 'bar counts 2 people')
  const cls = (p, c) => p.evaluate(c => document.getElementById('app').classList.contains(c), c)
  check(await waitFor(() => a.isVisible('#wb-panel.docked')), 'the meeting room opens on the whiteboard, hung on the wall')
  check(await waitFor(async () => { const v = await a.evaluate(() => window.__campus.view()); return v.zoom >= v.baseZoom && v.cam.y < 0 }), 'the map centres on the room beside the board')
  // Ana draws on the board, Ben sees it
  await sleep(800)
  const sheet = await a.locator('#wb-panel .wb-top').boundingBox()
  await a.mouse.move(sheet.x + sheet.width * .2, sheet.y + sheet.height * .3)
  await a.mouse.down()
  for (let i = 1; i <= 12; i++) await a.mouse.move(sheet.x + sheet.width * (.2 + i * .04), sheet.y + sheet.height * (.3 + Math.sin(i / 2) * .12), {steps: 2})
  await a.mouse.up()
  check(await waitFor(() => b.evaluate(() => window.__campus.board._debug().objects.length > 0)), 'Ben sees Ana\'s drawing')
  // arrow keys still walk while the board is open
  const p0 = await pos(a)
  await key(a, 'ArrowDown')
  check((await pos(a))[1] === p0[1] + 1, 'arrow keys still walk around the room')
  await sleep(1200)
  if (process.env.SHOTS) await a.screenshot({path: `${process.env.SHOTS}/1-meeting-whiteboard.png`})

  await a.click('#meet-bar [data-mode="grid"]')
  check(await waitFor(() => cls(a, 'meeting-view')), '"Videos" shows the big video grid')
  check(await a.isHidden('#wb-panel'), 'the whiteboard closes for the video grid')
  await sleep(1500)
  if (process.env.SHOTS) await a.screenshot({path: `${process.env.SHOTS}/2-meeting-videos.png`})
  await a.click('#meet-bar [data-mode="map"]')
  check(await waitFor(async () => !(await cls(a, 'meeting-view'))), '"Map" switches back to the map')
  check(await waitFor(async () => { const v = await a.evaluate(() => window.__campus.view()); return v.zoom > v.baseZoom }), 'with the whole screen free, the map zooms in on the room')
  await sleep(800)
  if (process.env.SHOTS) await a.screenshot({path: `${process.env.SHOTS}/2c-meeting-map-zoomed.png`})
  // lock
  await a.click('#meet-bar .lock')
  check(await waitFor(() => c.evaluate(() => window.__campus.meeting.isLocked('Meeting Room'))), 'Cara sees the room locked')
  check(await waitFor(() => b.evaluate(() => window.__campus.meeting.isLocked('Meeting Room'))), 'Ben sees the room locked')
  if (process.env.SHOTS) { await sleep(500); await a.screenshot({path: `${process.env.SHOTS}/2b-locked-bar.png`}) }

  // Cara walks to the door and tries to go in
  await key(c, 'ArrowUp') // onto the doorway (15,8)->(15,7)
  await key(c, 'ArrowUp')
  await key(c, 'ArrowUp')
  const cp = await pos(c)
  check(cp[1] >= 7, `Cara can't walk into the locked room (at ${cp})`)
  check(await waitFor(() => c.isVisible('.meet-card.prompt')), 'Cara gets a "room is locked, knock" card')
  if (process.env.SHOTS) await c.screenshot({path: `${process.env.SHOTS}/3-locked-knock.png`})
  await c.click('.meet-card.prompt .knock')
  check(await waitFor(() => a.isVisible('#meet-cards .meet-card')), 'Ana hears the knock')
  check(await waitFor(() => b.isVisible('#meet-cards .meet-card')), 'Ben hears the knock')
  if (process.env.SHOTS) await a.screenshot({path: `${process.env.SHOTS}/4-someone-knocking.png`})
  await a.click('#meet-cards .meet-card .yes')
  check(await waitFor(() => b.isHidden('#meet-cards .meet-card')), 'Ben\'s knock card goes away when Ana answers')
  check(await waitFor(async () => (await inRoom(c)) === 'Meeting Room'), 'Cara is let in and walks into the room')
  check(await waitFor(() => c.isVisible('#wb-panel.docked')), 'Cara\'s whiteboard opens as she walks in')
  check(await waitFor(async () => (await a.getAttribute('#meet-bar .faces', 'title')) === '3 in this room'), 'bar counts 3 people')
  check(await waitFor(() => c.evaluate(() => window.__campus.meeting.isLocked('Meeting Room'))), 'room stays locked with Cara inside')

  // Ana leaves: the room stays locked for the others
  await a.click('#meet-bar .out')
  check(await waitFor(async () => (await inRoom(a)) === null), '"Leave room" walks Ana out')
  check(await waitFor(async () => { const v = await a.evaluate(() => window.__campus.view()); return v.zoom === (v.fit ? v.fitZoom : v.baseZoom) }), 'the map zooms back out (to the whole office)')
  check(await waitFor(() => a.evaluate(() => window.__campus.meeting.isLocked('Meeting Room'))), 'room stays locked after the one who locked it leaves')
  if (process.env.SHOTS) { await sleep(800); await a.screenshot({path: `${process.env.SHOTS}/5-map-room-in-use.png`}) }

  // Ben unlocks
  await b.click('#meet-bar .lock')
  check(await waitFor(() => a.evaluate(() => !window.__campus.meeting.isLocked('Meeting Room'))), 'unlock reaches people outside')
  await sleep(4000)
  check(await a.evaluate(() => !window.__campus.meeting.isLocked('Meeting Room')), 'room stays unlocked')
  await a.evaluate(() => window.__campus.teleport('hq', 15, 7))
  await sleep(300)
  await key(a, 'ArrowUp')
  check(await waitFor(async () => (await inRoom(a)) === 'Meeting Room'), 'Ana walks straight in once unlocked')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
