// Automated multi-user test: opens several headless browsers (with fake
// cameras) and checks that areas, copies, area switching, video and chat work.
//
//   npm run relay                      (terminal 1)
//   npm run build && npx vite preview  (terminal 2)
//   node scripts/test-areas.cjs        (terminal 3)
//
// Env: URL (default http://localhost:4173/), USERS (default 7), CAP (default 3)
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const USERS = Number(process.env.USERS || 7)
const CAP = Number(process.env.CAP || 3)
const campus = 'test-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&cap=${CAP}${process.env.MESH ? '&mesh=1' : ''}`

const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }

async function waitFor(fn, ms = 20000) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250) }
  return false
}

;(async () => {
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']
  })
  const pages = []
  const errors = []
  for (let i = 0; i < USERS; i++) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone']})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`user${i}: ${e.message}`))
    await page.goto(url)
    await page.fill('#in-name', 'user' + i)
    await page.evaluate(() => { document.getElementById('join-more').open = true })
    await page.selectOption('#in-company', '') // guest: starts on the plaza
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    pages.push(page)
    await sleep(Number(process.env.JOIN_GAP || 1500)) // join one after another, like real people
  }
  const state = p => p.evaluate(() => {
    const c = window.__campus
    return {area: c.area(), map: c.me.map, seen: [...c.others.values()].filter(o => o.name).length}
  })

  // 1. copies: nobody's copy holds more than CAP people, and everyone's in one
  await waitFor(async () => {
    const s = await Promise.all(pages.map(state))
    return s.every(x => x.area.connected)
  })
  await waitFor(async () => {
    const st = await Promise.all(pages.map(state))
    const n = {}
    st.forEach(x => (n[x.area.copy] = (n[x.area.copy] || 0) + 1))
    return st.every(x => x.seen === n[x.area.copy] - 1)
  }, Number(process.env.SETTLE || 30000))
  let s = await Promise.all(pages.map(state))
  const byCopy = {}
  s.forEach(x => (byCopy[x.area.copy] = (byCopy[x.area.copy] || 0) + 1))
  console.log('people per plaza copy:', JSON.stringify(byCopy))
  console.log('names seen:', s.map(x => x.seen).join(','), ' peers:', s.map(x => x.area.peers).join(','))
  check(Object.values(byCopy).every(n => n <= CAP), `no copy has more than ${CAP} people`)
  check(Object.keys(byCopy).length >= Math.ceil(USERS / CAP), `${USERS} people spread over at least ${Math.ceil(USERS / CAP)} copies`)
  check(s.every(x => x.seen === byCopy[x.area.copy] - 1), 'everyone sees exactly the others in their copy')

  // 2. two people in the same copy walk next to each other: video flows
  const [a, b] = pages.filter((p, i) => s[i].area.copy === 1)
  await a.evaluate(() => window.__campus.teleport('plaza', 10, 20))
  await b.evaluate(() => window.__campus.teleport('plaza', 11, 20))
  const video = await waitFor(() => a.evaluate(() =>
    [...document.querySelectorAll('#videos video')].some(v => v.srcObject && !v.muted && v.videoWidth > 0)))
  check(video, 'nearby person\'s video is playing')

  // 3. chat reaches people in the same place
  await b.click('#side nav button[data-tab=chat]')
  await b.fill('#chat-in', 'hello from b')
  await b.press('#chat-in', 'Enter')
  const chat = await waitFor(() => a.evaluate(() => document.querySelector('#messages').textContent.includes('hello from b')))
  check(chat, 'chat message delivered')

  // 4. walking into an office moves you to that office's room
  const hq = pages.slice(0, 2)
  for (const p of hq) await p.evaluate(() => window.__campus.teleport('hq', 5, 12))
  const moved = await waitFor(async () => {
    const st = await Promise.all(hq.map(state))
    return st.every(x => x.area.id === 'hq' && x.area.connected && x.seen === 1)
  })
  check(moved, 'two people who walked into the office see each other there')
  // chat keeps working after moving to another place
  await hq[1].click('#side nav button[data-tab=chat]').catch(() => {})
  await hq[1].fill('#chat-in', 'hi from the office')
  await hq[1].press('#chat-in', 'Enter')
  const chat2 = await waitFor(() => hq[0].evaluate(() => document.querySelector('#messages').textContent.includes('hi from the office')))
  check(chat2, 'chat works after walking into the office')
  const left = await state(pages[pages.length - 1])
  check(left.map === 'plaza', 'people on the plaza stay on the plaza')

  // 5. a district map + back again (only if this campus has districts)
  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} check(s) failed` : 'All checks passed')
  process.exit(failures ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })
