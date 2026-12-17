// Automated test for the plain-words call help:
//  - everyone who arrives lands within talking distance of each other
//  - two people in the same office whose devices cannot connect (a network
//    blocks direct calls) are told so, and see "No connection" in the People
//    list; the mark goes when the other person leaves, and when they get
//    through after all both are told they are connected now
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
  // open the site through one meeting service and walk in (also used to come
  // back in the same browser through another one)
  async function enter(page, name, relay) {
    await page.goto(`${base}&relay=${relay}`)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    await page.evaluate(() => document.querySelector('#guide .g-skip')?.click())
    return page
  }
  async function join(name, relay) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1300, height: 820}, deviceScaleFactor: SHOTS ? 2 : 1})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    return enter(page, name, relay)
  }
  // Leaving the way a person does: the page says goodbye and nothing in it
  // runs after that (a closing page's timers never fire again; left running
  // here, the page would announce itself once more before it is closed).
  async function leave(page) {
    await page.evaluate(() => {
      dispatchEvent(new Event('pagehide'))
      const top = setTimeout(() => {}, 0)
      for (let i = 1; i <= top; i++) { clearTimeout(i); clearInterval(i) }
    })
    await sleep(600) // the goodbye note is on its way
    await page.context().close()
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
  // Ana uses the meeting service; Ben and Dan are pointed at one that is not
  // there, so nobody ever finds them for a call (like a network that blocks
  // direct calls), while the campus list still tells each of them that the
  // others are in this office.
  const SERVICE_1 = 'ws://localhost:8787', SERVICE_2 = 'ws://localhost:8797'
  const a = await join('Ana', SERVICE_1)
  const b = await join('Ben', SERVICE_2)
  const d = await join('Dan', SERVICE_2)
  const t0 = Date.now()
  const place = await a.evaluate(() => window.__campus.maps[window.__campus.me.map].name)
  const toldAbout = (p, name) => chatHas(p, `${name} is in ${place} too, but your two devices could not connect`)
  check(await waitFor(() => a.evaluate(() => window.__campus.unconnected().includes('Ben')), 30000), 'the campus list shows Ben is in the same office as Ana, without a connection')
  check(!(await chatHas(a, 'could not connect')), 'no message straight away: the devices get time to connect')
  // the app tries again by itself after 15 to 20 seconds: no blame before that try had its time
  await sleep(Math.max(0, 27000 - (Date.now() - t0)))
  check(!(await chatHas(a, 'could not connect')) && !(await chatHas(b, 'could not connect')), 'still no message after 27 seconds: a slow start is not called a blocked network')
  check(await waitFor(() => toldAbout(a, 'Ben'), 90000), 'after a while Ana is told that she and Ben could not connect, and why')
  check(await chatHas(a, 'both of you on the same Wi-Fi'), '…with what to try')
  check(await waitFor(() => toldAbout(b, 'Ana'), 90000), 'Ben is told the same about Ana')
  check(await waitFor(() => toldAbout(a, 'Dan'), 90000), 'Ana is told about Dan too')
  await a.evaluate(() => document.querySelector('#side nav button[data-tab=people]')?.click())
  const row = a.locator('#tab-people .person', {hasText: 'Ben'})
  check(await waitFor(() => row.locator('.nolink').isVisible(), 8000), 'People list marks Ben "No connection" instead of "Go to"')
  check(await waitFor(async () => (await a.textContent('#conn')).includes('2 not connected'), 8000), 'the top pill says so too: ' + (await a.textContent('#conn')).trim())
  if (SHOTS) await a.screenshot({path: `${SHOTS}/1-no-connection.png`})
  await row.click()
  check((await a.textContent('#toast')).includes('could not connect'), 'tapping the row explains it again')
  await leave(d) // Dan closes the page: his goodbye note goes out
  check(await waitFor(async () => (await a.textContent('#conn')).includes('1 not connected'), 30000), 'Dan\'s mark goes away when he leaves')
  check(!(await chatHas(a, 'Dan is connected now')), '…without a "connected now" message for someone who only left')
  // Ben gets through after all (comes back through Ana's meeting service, as
  // after changing network): both are told, and the mark goes away
  await enter(b, 'Ben', SERVICE_1)
  check(await waitFor(() => chatHas(a, 'Ben is connected now'), 40000), 'when Ben gets through after all, Ana is told he is connected now')
  check(await waitFor(async () => !(await a.textContent('#conn')).includes('not connected'), 10000), 'and the "not connected" mark is gone: ' + (await a.textContent('#conn')).trim())
  check(await waitFor(() => a.evaluate(() => [...window.__campus.others.values()].some(o => o.name === 'Ben')), 5000), 'Ben\'s character is on Ana\'s map')
  await leave(b)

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
