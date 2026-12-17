// Phone layout + who's online across the campus:
//  - the join screen needs only a name
//  - phones show one row of five named buttons; the rest are in More
//  - faces near you are small bubbles (your own is hidden); a tap makes one big
//  - the People list shows people in other places, and "Go to" takes you there
//
//   npm run relay  /  node scripts/nostr-relay.mjs  /  npm run build && npx vite preview  /  node scripts/test-phone.cjs
// Env: URL (default http://localhost:4173/), NOSTR (default ws://localhost:7447), SHOTS=dir to save screenshots
const {chromium, devices} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const NOSTR = process.env.NOSTR || 'ws://localhost:7447'
const SHOTS = process.env.SHOTS
const campus = 'phone-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=${NOSTR}`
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
  async function open(name, phone) {
    const opts = phone ? {...devices['Pixel 7']} : {viewport: {width: 1400, height: 860}, deviceScaleFactor: SHOTS ? 2 : 1}
    const ctx = await browser.newContext({...opts, permissions: ['camera', 'microphone']})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(url)
    return page
  }
  const join = async (p, name) => { await p.fill('#in-name', name); await p.click('#join-btn'); await p.waitForSelector('#app:not([hidden])') }
  const go = (p, m, x, y) => p.evaluate(([m, x, y]) => window.__campus.teleport(m, x, y), [m, x, y])

  // join screen
  const ph = await open('Phone', true)
  await sleep(800)
  check(await ph.isVisible('#in-name') && await ph.isVisible('#join-btn'), 'join screen shows the name and the Join button')
  check(await ph.isHidden('#avatar-choice') && await ph.isHidden('#in-company') && await ph.isHidden('#swatches'), 'company, avatar and colour are folded away')
  const joinBox = await ph.locator('#join-btn').boundingBox()
  check(joinBox && joinBox.y + joinBox.height < 915, 'Join button fits on the first phone screen, no scrolling')
  check((await ph.textContent('#join-more summary')).includes('AB Studios'), 'the folded line says which company you join')
  if (SHOTS) await ph.screenshot({path: `${SHOTS}/1-phone-join.png`})
  await ph.click('#join-more summary')
  check(await ph.isVisible('#avatar-choice'), 'tapping it shows the avatars')
  await ph.click('#join-more summary')
  await join(ph, 'Abasiry')

  // toolbar
  await sleep(1500)
  const shown = await ph.evaluate(() => [...document.querySelectorAll('#toolbar > *')].filter(e => e.offsetParent !== null).map(e => e.id))
  check(JSON.stringify(shown) === JSON.stringify(['btn-mic', 'btn-cam', 'btn-panel', 'react-wrap', 'btn-more']), 'phone toolbar shows Mic, Camera, Chat, React, More: ' + shown.join(','))
  const tops = await ph.evaluate(() => new Set([...document.querySelectorAll('#toolbar > *')].filter(e => e.offsetParent !== null).map(e => Math.round(e.getBoundingClientRect().top))).size)
  check(tops === 1, 'in one row')
  const labels = await ph.evaluate(() => [...document.querySelectorAll('#toolbar .lbl')].filter(e => e.offsetParent !== null).map(e => e.textContent))
  check(labels.join(',') === 'Mic on,Camera on,Chat,React,More', 'each button shows its name: ' + labels.join(','))
  await ph.click('#btn-more')
  const items = await ph.evaluate(() => [...document.querySelectorAll('#more-menu button')].filter(e => e.offsetParent !== null).map(e => e.querySelector('.mi-name')?.textContent))
  check(['Check in', 'Whiteboard', 'Invite', 'Thought'].every(n => items.includes(n)) && items.at(-1) === 'Leave', 'More holds Check in, Whiteboard, Invite, Thought … Leave: ' + items.join(', '))
  await sleep(500)
  if (SHOTS) await ph.screenshot({path: `${SHOTS}/3-phone-more.png`})
  await ph.click('#more-menu [data-for="btn-attend"]')
  check(await waitFor(() => ph.evaluate(() => /out/i.test(document.getElementById('btn-attend').textContent))), 'Check in from More checks you in')
  await ph.click('#btn-more')
  check((await ph.textContent('#more-menu [data-for="btn-attend"] .mi-name')) === 'Check out', 'More then offers Check out')
  await ph.click('#more-menu [data-for="btn-board"]')
  check(await waitFor(() => ph.isVisible('#wb-panel')), 'Whiteboard from More opens the board')
  await ph.evaluate(() => document.getElementById('btn-board').click())
  await ph.keyboard.press('Escape')
  await sleep(300)

  // desktop users, somewhere else (the city)
  const d1 = await open('Sara')
  await join(d1, 'Sara')
  await go(d1, 'plaza', 20, 20)
  const d2 = await open('Omar')
  await join(d2, 'Omar')

  // who's online: the phone (in the office) sees Sara in the city
  check(await waitFor(async () => (await ph.evaluate(() => document.getElementById('conn').textContent)).includes('elsewhere'), 30000), 'the top pill counts people elsewhere: ' + await ph.textContent('#conn'))
  await ph.click('#conn')
  check(await waitFor(() => ph.isVisible('#tab-people')), 'tapping it opens the People list')
  const saraRow = ph.locator('#tab-people .person', {hasText: 'Sara'})
  check(await waitFor(async () => (await saraRow.count()) === 1, 20000), 'Sara (in the city) is in the list')
  check(await saraRow.locator('.go-btn').isVisible(), 'with a "Go to" button')
  check((await ph.textContent('#tab-people')).includes('Open Campus Plaza') || (await ph.textContent('#tab-people')).includes('Plaza'), 'grouped under the place she is in')
  if (SHOTS) await ph.screenshot({path: `${SHOTS}/4-phone-whos-online.png`})
  await saraRow.click()
  check(await waitFor(() => ph.evaluate(() => window.__campus.me.map === 'plaza')), '"Go to" takes the phone to the city')
  const near = await waitFor(() => ph.evaluate(() => { const o = [...window.__campus.others.values()].find(o => o.name === 'Sara'); const m = window.__campus.me; return o && o.map === 'plaza' && Math.abs(o.x - m.x) <= 3 && Math.abs(o.y - m.y) <= 3 }), 20000)
  check(near, 'and lands next to Sara')
  check(await waitFor(async () => (await ph.locator('#tab-people .person', {hasText: 'Sara'}).count()) === 1), 'Sara is listed once, not twice')

  // faces as bubbles
  // Omar stands right next to the phone (it landed on a random free spot near Sara)
  const pm = await ph.evaluate(() => [window.__campus.me.x, window.__campus.me.y])
  await go(d2, 'plaza', pm[0], pm[1] + 1)
  check(await waitFor(() => ph.evaluate(() => document.querySelectorAll('#videos .vtile:not(.self)').length >= 2), 20000), 'the phone gets both faces')
  await ph.click('#btn-panel') // close the panel (Chat tab first) …
  if (await ph.isVisible('#side')) await ph.click('#btn-panel')
  await sleep(1500)
  const sizes = await ph.evaluate(() => [...document.querySelectorAll('#videos .vtile')].map(t => ({self: t.classList.contains('self'), w: t.offsetWidth, vis: t.offsetParent !== null})))
  check(sizes.filter(s => s.self).every(s => !s.vis), 'your own video is hidden on the phone')
  check(sizes.filter(s => !s.self).every(s => s.w <= 70), 'faces are small bubbles: ' + sizes.map(s => s.w).join(','))
  if (SHOTS) await ph.screenshot({path: `${SHOTS}/2-phone-bubbles.png`})
  await ph.click('#videos .vtile:not(.self) >> nth=0')
  await sleep(400)
  check(await ph.evaluate(() => document.querySelector('#videos .vtile.big')?.offsetWidth > 300), 'a tap makes a face big')
  if (SHOTS) await ph.screenshot({path: `${SHOTS}/2b-phone-bubble-big.png`})
  await ph.click('#videos .vtile.big')
  await sleep(400)
  check(await ph.evaluate(() => !document.querySelector('#videos .vtile.big')), 'another tap shrinks it')
  // the computer keeps normal video boxes
  const dw = await d1.evaluate(() => document.querySelector('#videos .vtile:not(.self)')?.offsetWidth)
  check(dw > 150, 'the computer keeps the normal video boxes')
  if (SHOTS) await d1.screenshot({path: `${SHOTS}/5-computer.png`})

  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} check(s) failed` : 'All checks passed')
  process.exit(failures ? 1 : 0)
})()
