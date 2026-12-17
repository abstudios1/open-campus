// Automated test for the plain-words call help:
//  - everyone who arrives lands within talking distance of each other
//  - two people in the same office whose devices cannot connect (a network
//    blocks direct calls) are told so, and see "No connection" in the People list
//  - when someone's sound stops arriving although they are connected, standing
//    next to you with the microphone on, you are told so
//
//   npm run relay  /  node scripts/nostr-relay.mjs  /  npm run build && npx vite preview  /  node scripts/test-callhelp.cjs
// Env: URL (default http://localhost:4173/), NOSTR (default ws://localhost:7447), SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const NOSTR = process.env.NOSTR || 'ws://localhost:7447'
const SHOTS = process.env.SHOTS
const campus = 'callhelp-' + Date.now()
const base = `${URL_BASE}?campus=${campus}&attrelay=${NOSTR}`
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
  async function join(name, relay) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1300, height: 820}, deviceScaleFactor: SHOTS ? 2 : 1})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(`${base}&relay=${relay}`)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    await page.evaluate(() => document.querySelector('#guide .g-skip')?.click())
    return page
  }
  const where = p => p.evaluate(() => ({x: window.__campus.me.x, y: window.__campus.me.y, R: window.__campus.R}))
  const chatHas = (p, text) => p.evaluate(t => document.querySelector('#tab-chat')?.textContent.includes(t), text)

  // ---- 1. arriving: always within talking distance of each other ----
  const spots = []
  let R = 3
  for (let i = 0; i < 12; i++) {
    const p = await join('Guest' + i, 'ws://localhost:8787')
    const w = await where(p)
    R = w.R
    spots.push(w)
    await p.context().close()
  }
  let far = 0
  for (const a of spots) for (const b of spots) far = Math.max(far, Math.hypot(a.x - b.x, a.y - b.y))
  check(far <= R, `12 arrivals all land within talking distance of each other (furthest apart: ${far.toFixed(2)} tiles, range ${R})`)

  // ---- 2. same office, but the two devices cannot connect ----
  // Ana and Ben use different meeting services, so they never find each other
  // for a call (like a network that blocks direct calls), while the campus
  // list still tells each of them the other is in this office.
  const a = await join('Ana', 'ws://localhost:8787')
  const b = await join('Ben', 'ws://localhost:8797')
  const place = await a.evaluate(() => window.__campus.maps[window.__campus.me.map].name)
  check(await waitFor(() => a.evaluate(() => window.__campus.unconnected().includes('Ben')), 30000), 'the campus list shows Ben is in the same office as Ana, without a connection')
  check(!(await chatHas(a, 'could not connect')), 'no message straight away: the devices get time to connect')
  check(await waitFor(() => chatHas(a, `Ben is in ${place} too, but your two devices could not connect`), 90000), 'after a while Ana is told that she and Ben could not connect, and why')
  check(await chatHas(a, 'both of you on the same Wi-Fi'), '…with what to try')
  check(await waitFor(() => chatHas(b, `Ana is in ${place} too, but your two devices could not connect`), 90000), 'Ben is told the same about Ana')
  await a.evaluate(() => document.querySelector('#side nav button[data-tab=people]')?.click())
  const row = a.locator('#tab-people .person', {hasText: 'Ben'})
  check(await waitFor(() => row.locator('.nolink').isVisible(), 8000), 'People list marks Ben "No connection" instead of "Go to"')
  check((await a.textContent('#conn')).includes('1 not connected'), 'the top pill says so too: ' + (await a.textContent('#conn')).trim())
  if (SHOTS) await a.screenshot({path: `${SHOTS}/1-no-connection.png`})
  await row.click()
  check((await a.textContent('#toast')).includes('could not connect'), 'tapping the row explains it again')
  await b.evaluate(() => dispatchEvent(new Event('pagehide'))) // Ben closes the page: his goodbye note goes out
  await sleep(400)
  await b.context().close()
  check(await waitFor(async () => !(await a.textContent('#conn')).includes('not connected'), 30000), 'the mark goes away when Ben leaves')

  // ---- 3. connected, together, microphone on, but the sound does not arrive ----
  const c = await join('Cara', 'ws://localhost:8787')
  const pos = await where(a)
  await c.evaluate(([x, y]) => window.__campus.teleport(window.__campus.me.map, x + 1, y), [pos.x, pos.y])
  const caraId = () => a.evaluate(() => [...window.__campus.others.values()].find(o => o.name === 'Cara')?.id)
  const anaId = () => c.evaluate(() => [...window.__campus.others.values()].find(o => o.name === 'Ana')?.id)
  check(await waitFor(async () => (await caraId()) && (await anaId()), 30000), 'Ana and Cara see each other')
  check(await waitFor(async () => a.evaluate(id => window.__campus.voice().hearing.some(h => h.id === id && h.live), await caraId()), 20000), 'Ana hears Cara')
  await sleep(14000)
  check(!(await chatHas(a, 'no sound is arriving')) && !(await chatHas(c, 'no sound is arriving')), 'a call that works gets no warning')
  check(!(await chatHas(a, `Cara is in ${place} too`)), 'and someone you are connected to is never called unconnected')
  await c.evaluate(id => window.__campus.blockSoundTo(id), await anaId()) // Cara's sound stops reaching Ana
  check(await waitFor(() => chatHas(a, 'You are connected to Cara and their microphone is on, but no sound is arriving'), 30000), 'when Cara\'s sound stops arriving, Ana is told')
  if (SHOTS) { await a.evaluate(() => document.querySelector('#side nav button[data-tab=chat]')?.click()); await sleep(300); await a.screenshot({path: `${SHOTS}/2-no-sound.png`}) }
  check(!(await chatHas(c, 'no sound is arriving')), 'Cara, who still hears Ana, gets no warning')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `FAIL ${failures} check(s)` : 'All call help checks passed')
  process.exit(failures ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })
