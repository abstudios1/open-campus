// Automated test for dominoes: two people in the main office invite each
// other at the games table, play a whole round to the end by the rules, and a
// third person watches. Saves screenshots when SHOTS=dir is set.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-dominoes.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'dom-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&attrelay=ws://localhost:1`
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
  async function join(name) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1400, height: 860}, deviceScaleFactor: SHOTS ? 2 : 1})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    page.on('dialog', d => d.accept())
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    return page
  }
  const dbg = p => p.evaluate(() => window.__campus.dominoes._debug())
  const named = p => p.evaluate(() => [...window.__campus.others.values()].filter(o => o.name && o.map === window.__campus.me.map).length)

  const a = await join('Sara')
  await a.evaluate(() => window.__campus.teleport('hq', 31, 20))
  const b = await join('Omar')
  await b.evaluate(() => window.__campus.teleport('hq', 32, 18))
  check(await waitFor(async () => (await named(a)) >= 1 && (await named(b)) >= 1), 'both players see each other in the office')
  await sleep(800)
  if (SHOTS) await a.screenshot({path: `${SHOTS}/1-table-hint.png`})

  // Sara walks up to the table: X opens the panel, then invite Omar
  await a.keyboard.press('x')
  check(await a.isVisible('#dom-panel'), 'X next to the table opens dominoes')
  await sleep(300)
  if (SHOTS) await a.screenshot({path: `${SHOTS}/1b-lobby.png`})
  await a.click('#dom-panel .dom-row .dom-btn.go')
  check(await waitFor(() => b.isVisible('.dom-card')), 'Omar gets the invite card')
  if (SHOTS) await b.screenshot({path: `${SHOTS}/2-invite.png`})
  await b.click('.dom-card .dom-btn.go')
  check(await waitFor(async () => (await dbg(a)).mine && (await dbg(b)).mine && (await dbg(b)).games.length === 1), 'game starts for both')
  check(await waitFor(async () => (await dbg(b)).mine.hand.length === 7), 'Omar receives 7 tiles')
  const ga = await dbg(a)
  check(ga.mine.hand.length === 7 && ga.games[0].pile === 14, 'Sara has 7, pile has 14')

  // a third person comes and watches
  const c = await join('Lina')
  await c.evaluate(() => window.__campus.teleport('hq', 28, 20))
  check(await waitFor(async () => (await dbg(c)).games.length === 1, 20000), 'a newcomer sees the game going on')
  await c.evaluate(() => window.__campus.dominoes.open())
  await c.click('#dom-panel .dom-btn:has-text("Watch")')
  check(await c.isVisible('#dom-panel .dom-board canvas'), 'the newcomer can watch the board')

  // play the round by clicking: each turn, the player whose turn it is acts
  const players = [a, b]
  let turns = 0
  let shot = false
  while (turns < 120) {
    const g = (await dbg(a)).games[0]
    if (!g || g.status !== 'play') break
    const p = players[g.turn]
    const before = JSON.stringify(g.line) + g.pile + g.turn + JSON.stringify(g.counts) + g.status
    const legal = await p.$$('#dom-panel .dom-tile.ok')
    if (legal.length) {
      await legal[0].click()
      // fits both ends: click a highlighted end on the board
      if (await p.evaluate(() => /both ends/.test(document.querySelector('.dom-status')?.textContent || ''))) {
        const box = await p.locator('#dom-panel .dom-board canvas').boundingBox()
        await sleep(100)
        const h = (await dbg(p)).hits.find(h => h.side === 'R')
        if (h) await p.mouse.click(box.x + h.x + h.w / 2, box.y + h.y + h.h / 2)
      }
    } else {
      await p.click('#dom-panel .dom-hand-acts .dom-btn')
    }
    const key = n => n && (JSON.stringify(n.line) + n.pile + n.turn + JSON.stringify(n.counts) + n.status)
    const ok = await waitFor(async () => {
      const da = await dbg(a)
      const db = await dbg(b)
      const n = da.games[0]
      // both players see the same table, and Omar's hand matches his tile count
      return n && key(n) !== before + n.status && key(n) === key(db.games[0]) && db.mine.hand.length === n.counts[1]
    }, 8000)
    await sleep(80)
    if (!ok) { check(false, `turn ${turns} made progress`); console.log(await p.evaluate(() => document.querySelector('#dom-panel').innerText.slice(0, 400)), JSON.stringify(await dbg(p))); if (SHOTS) await p.screenshot({path: `${SHOTS}/fail.png`}); break }
    turns++
    if (!shot && turns === 9 && SHOTS) {
      shot = true
      await sleep(300)
      await a.screenshot({path: `${SHOTS}/3-game-sara.png`})
      await b.screenshot({path: `${SHOTS}/4-game-omar.png`})
      await c.screenshot({path: `${SHOTS}/5-watching.png`})
    }
  }
  const end = (await dbg(a)).games[0]
  check(end && end.status !== 'play', `round finished after ${turns} turns (${end?.result?.how})`)
  const ge = (await dbg(b)).games[0]
  check(ge && JSON.stringify(ge.scores) === JSON.stringify(end.scores), 'both see the same score ' + JSON.stringify(end?.scores))
  check(await waitFor(async () => JSON.stringify((await dbg(c)).games[0]?.scores) === JSON.stringify(end.scores)), 'the watcher sees the same score')
  // check the line is a valid chain
  check(end.line.every((t, i) => !i || end.line[i - 1][1] === t[0]), 'every tile on the table matches its neighbour')
  if (SHOTS) { await sleep(300); await a.screenshot({path: `${SHOTS}/6-round-over.png`}) }

  // next round
  await b.click('#dom-panel .dom-result .dom-btn.go')
  check(await waitFor(async () => (await dbg(a)).games[0]?.round === 2 && (await dbg(b)).mine.hand.length === 7), 'Omar starts the next round')

  // close the panel: a pill brings you back
  await a.keyboard.press('Escape')
  check(await a.isVisible('#dom-back'), 'closing shows the "back to game" pill')

  // Omar leaves: the game ends for Sara and for the watcher
  await b.context().close()
  const gone = await waitFor(async () => !(await dbg(a)).mine && !(await dbg(c)).games.length, 45000)
  if (!gone) console.log(JSON.stringify({a: (await dbg(a)).mine, c: (await dbg(c)).games.length, aOthers: await named(a)}))
  check(gone, 'when a player leaves, the game ends for everyone')

  check(!errors.length, 'no page errors ' + errors.join(' | '))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
})()
