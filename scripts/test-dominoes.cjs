// Automated test for dominoes (Americano, 2 to 4 players): Sara opens a table
// at the games table and invites Omar and Lina, Ali joins a free seat by
// himself, Noor watches. They play a whole round by clicking; every screen
// must show the same table and scores. Saves screenshots when SHOTS=dir.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-dominoes.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'dm-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=ws://localhost:1`
const SHOTS = process.env.SHOTS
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
  async function join(name, x, y) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1400, height: 860}, deviceScaleFactor: SHOTS ? 2 : 1})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    page.on('dialog', d => d.accept())
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    await page.evaluate(([x, y]) => window.__campus.teleport('hq', x, y), [x, y])
    return page
  }
  const dbg = p => p.evaluate(() => window.__campus.dominoes._debug())
  const named = p => p.evaluate(() => [...window.__campus.others.values()].filter(o => o.name && o.map === window.__campus.me.map).length)

  const sara = await join('Sara', 31, 20)
  const omar = await join('Omar', 32, 18)
  const lina = await join('Lina', 30, 20)
  const ali = await join('Ali', 33, 20)
  const pages = {Sara: sara, Omar: omar, Lina: lina, Ali: ali}
  check(await waitFor(async () => (await named(sara)) >= 3 && (await named(ali)) >= 3, 25000), 'four people see each other in the office')
  await sleep(800)
  if (SHOTS) await sara.screenshot({path: `${SHOTS}/1-table-hint.png`})

  // Sara walks up to the table: X opens the panel, then she invites Omar and Lina
  await sara.keyboard.press('x')
  check(await sara.isVisible('#dom-panel'), 'X next to the table opens dominoes')
  const invite = async name => sara.click(`#dom-panel .dom-row:has-text("${name}") .dom-btn.go`)
  await invite('Omar')
  await invite('Lina')
  check(await waitFor(() => omar.isVisible('.dom-card')) && await waitFor(() => lina.isVisible('.dom-card')), 'Omar and Lina get invite cards')
  if (SHOTS) await omar.screenshot({path: `${SHOTS}/3-invite.png`})
  await omar.click('.dom-card .dom-btn.go')
  await lina.click('.dom-card .dom-btn.go')
  check(await waitFor(async () => (await dbg(sara)).games[0]?.players.length === 3), 'both accepted: 3 seats taken')

  // Ali sees the waiting table and joins a free seat
  await ali.evaluate(() => window.__campus.dominoes.open())
  check(await waitFor(() => ali.isVisible('#dom-panel .dom-btn:has-text("Join")')), 'Ali sees the table with a Join button')
  await ali.click('#dom-panel .dom-btn:has-text("Join")')
  check(await waitFor(async () => (await dbg(sara)).games[0]?.players.length === 4 && (await dbg(ali)).mine), 'Ali takes the 4th seat')
  await sleep(400)
  if (SHOTS) await sara.screenshot({path: `${SHOTS}/2-table-waiting.png`})

  // Noor comes to watch
  const noor = await join('Noor', 28, 20)
  check(await waitFor(async () => (await dbg(noor)).games.length === 1, 20000), 'a newcomer sees the table')

  await sara.click('#dom-panel .dom-btn:has-text("Start the game")')
  const all = [sara, omar, lina, ali]
  check(await waitFor(async () => {
    for (const p of all) { const d = await dbg(p); if (!d.mine || d.mine.hand.length !== 7) return false }
    return true
  }), 'game starts: all four players hold 7 tiles')
  check((await dbg(sara)).games[0].pile === 0, 'with four players the pile is empty')
  await noor.evaluate(() => window.__campus.dominoes.open())
  await noor.click('#dom-panel .dom-btn:has-text("Watch")')
  check(await noor.isVisible('#dom-panel .dom-board canvas'), 'the newcomer can watch the board')

  // play the round by clicking: each turn, the player whose turn it is acts
  const key = n => n && (JSON.stringify(n.arms) + JSON.stringify(n.root) + n.pile + n.turn + JSON.stringify(n.counts) + n.status)
  let turns = 0
  let lastClick = null
  let scored = 0
  let shot = false
  while (turns < 200) {
    const g = (await dbg(sara)).games[0]
    if (!g || g.status !== 'play') break
    const p = pages[g.players[g.turn].name]
    const before = key(g)
    const legal = await p.$$('#dom-panel .dom-tile.ok')
    if (legal.length) {
      await legal[0].click()
      await sleep(120)
      // selecting a tile can change the panel layout, which resizes and
      // redraws the board: wait until the board has settled before reading
      // where the drop targets are
      const boardBox = () => p.locator('#dom-panel .dom-board canvas').boundingBox()
      let box = await boardBox()
      for (let i = 0; i < 20; i++) {
        await sleep(100)
        const b2 = await boardBox()
        if (b2 && box && b2.width === box.width && b2.height === box.height && b2.y === box.y) break
        box = b2
      }
      await sleep(100)
      const d = await dbg(p)
      if (d.hits.length) {
        const h = d.hits[d.hits.length - 1]
        await p.mouse.click(box.x + h.x + h.w / 2, box.y + h.y + h.h / 2)
        lastClick = {box, h, hits: d.hits, el: await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.outerHTML.slice(0, 80), [box.x + h.x + h.w / 2, box.y + h.y + h.h / 2])}
      }
    } else {
      await p.click('#dom-panel .dom-hand-acts .dom-btn')
    }
    const ok = await waitFor(async () => {
      const n = (await dbg(sara)).games[0]
      if (!n || key(n) === before) return false
      for (const q of all.slice(1)) { const d = await dbg(q); if (key(d.games[0]) !== key(n) || d.mine.hand.length !== n.counts[d.mine.idx]) return false }
      return true
    }, 8000)
    if (!ok) { check(false, `turn ${turns} made progress`); console.log(JSON.stringify(lastClick), JSON.stringify((await dbg(sara)).games[0].arms)); if (SHOTS) await p.screenshot({path: `${SHOTS}/fail.png`}); break }
    turns++
    const n = (await dbg(sara)).games[0]
    if (n.last?.points) scored++
    if (!shot && SHOTS && turns >= 8 && n.arms.U.length + n.arms.D.length > 0 && n.status === 'play') {
      shot = true
      await sleep(300)
      const nxt = pages[n.players[n.turn].name]
      // show where a tile can go: pick a fitting tile on the next player's screen
      const fit = await nxt.$$('#dom-panel .dom-tile.ok')
      if (fit.length) { await fit[fit.length - 1].click(); await sleep(250) }
      await nxt.screenshot({path: `${SHOTS}/4-playing.png`})
      await noor.screenshot({path: `${SHOTS}/6-watching.png`})
      if (await nxt.$('#dom-panel .dom-tile.sel')) { await nxt.click('#dom-panel .dom-tile.sel'); await sleep(150) } // unselect
    }
  }
  const end = (await dbg(sara)).games[0]
  check(end && end.status !== 'play', `round finished after ${turns} turns (${end?.result?.how}), ${scored} scoring plays`)
  for (const [name, p] of [['Omar', omar], ['Lina', lina], ['Ali', ali], ['Noor', noor]]) {
    check(await waitFor(async () => JSON.stringify((await dbg(p)).games[0]?.scores) === JSON.stringify(end.scores)), `${name} sees the same score ${JSON.stringify(end.scores)}`)
  }
  check(end.scores.every(v => v % 5 === 0), 'every score is a multiple of 5')
  if (SHOTS) { await sleep(300); await sara.screenshot({path: `${SHOTS}/5-round-over.png`}) }

  // next round
  await omar.click('#dom-panel .dom-result .dom-btn.go')
  check(await waitFor(async () => (await dbg(sara)).games[0]?.round === 2 && (await dbg(ali)).mine.hand.length === 7), 'the next round starts for everyone')

  // close the panel: a pill brings you back
  await sara.keyboard.press('Escape')
  check(await sara.isVisible('#dom-back'), 'closing shows the "back to game" pill')

  // Omar leaves: the game ends for everyone and for the watcher
  await omar.context().close()
  check(await waitFor(async () => !(await dbg(sara)).mine && !(await dbg(lina)).mine && !(await dbg(noor)).games.length, 45000), 'when a player leaves, the game ends for everyone')

  check(!errors.length, 'no page errors ' + errors.join(' | '))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
