// Automated test for the style bots: a bot floats up to someone in the main
// hall and asks for a style idea; the idea (with a reference picture) is saved
// to the relay, and a person who arrives later sees it in "All ideas".
//
//   npm run relay  /  node scripts/nostr-relay.mjs (Nostr relay on NOSTR)
//   npm run build && npx vite preview  /  node scripts/test-bots.cjs
// Env: URL (default http://localhost:4173/), NOSTR, SHOTS=dir to save screenshots, PIC=picture file
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const NOSTR = process.env.NOSTR || 'ws://localhost:7447'
const campus = 'bots-' + Date.now()
const url = extra => `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&attrelay=${NOSTR}${extra}`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
async function waitFor(fn, ms = 20000) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250) }
  return false
}
const SHOTS = process.env.SHOTS
const DESK = {viewport: {width: 1440, height: 860}, deviceScaleFactor: SHOTS ? 2 : 1}

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const errors = []
  async function join(name, extra = '', view = DESK) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], ...view})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(url(extra))
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    await sleep(800)
    await page.keyboard.press('Escape') // close the first-time guide
    return page
  }

  const a = await join('Abasiry', '&bots=now')
  check(await waitFor(() => a.evaluate(() => window.__campus.styleBots.bots().every(b => b.map))), 'both bots are in the main hall')
  check(await waitFor(() => a.isVisible('#idea-invite'), 30000), 'a bot comes over and asks')
  const bot = await a.evaluate(() => window.__campus.styleBots.bots().find(b => b.mode === 'asking'))
  const me = await a.evaluate(() => ({x: window.__campus.me.x, y: window.__campus.me.y}))
  check(bot && Math.abs(bot.x - me.x) <= 2 && Math.abs(bot.y - me.y) <= 2, 'the bot stands next to the person')
  check(/change the look/.test(bot?.thought || ''), 'the bot shows its question above its head')
  await sleep(600)
  if (SHOTS) await a.screenshot({path: `${SHOTS}/1-bot-asks.png`})

  await a.click('#idea-invite .ii-yes')
  check(await a.isVisible('#idea-panel .ip-text'), 'Share an idea opens the form')
  check(!(await a.isVisible('#idea-invite')), 'the invite card goes away')
  await a.fill('#idea-panel .ip-text', 'Make the main hall warmer: gold lights, dark wood floor and a big chandelier, like a luxury hotel lobby')
  if (process.env.PIC) {
    const [chooser] = await Promise.all([a.waitForEvent('filechooser'), a.click('#idea-panel .ip-pick')])
    await chooser.setFiles(process.env.PIC)
    check(await waitFor(() => a.isVisible('#idea-panel .ip-prev')), 'reference picture is shrunk and shown')
  }
  if (SHOTS) await a.screenshot({path: `${SHOTS}/2-share-idea.png`})
  await a.click('#idea-panel .ip-send')
  check(await waitFor(async () => /saved for the owner/.test(await a.textContent('#idea-panel .ip-status'))), 'idea saved to the relay')
  check(await waitFor(() => a.isVisible('#idea-panel .ip-item')), 'list shows the idea')
  const next = await a.evaluate(() => Number(localStorage.getItem('oc-ideas-next')) - Date.now())
  check(next > 6 * 86400000, 'the bots will not ask this person again for about a week')

  // a second person arrives later and reads the list
  const c = await join('Owner check')
  check(await waitFor(() => c.evaluate(() => window.__campus.styleBots.ideas().length >= 1)), 'someone arriving later gets the idea from the relay')
  const got = await c.evaluate(() => window.__campus.styleBots.ideas()[0])
  check(!process.env.PIC || /^data:image\//.test(got?.pic || ''), 'the reference picture arrives too')
  await c.evaluate(() => window.__campus.styleBots.open('list'))
  await sleep(500)
  if (SHOTS) await c.screenshot({path: `${SHOTS}/3-all-ideas.png`})
  check(!(await c.isVisible('#idea-invite')), 'without ?bots=now nobody is asked straight away')

  // phone (alone, since bots never ask during a conversation)
  await a.context().close()
  await c.context().close()
  const p = await join('Phone', '&bots=now', {viewport: {width: 390, height: 844}, deviceScaleFactor: 3, isMobile: true, hasTouch: true})
  check(await waitFor(() => p.isVisible('#idea-invite'), 30000), 'phone: the bot asks too')
  await sleep(600)
  if (SHOTS) await p.screenshot({path: `${SHOTS}/4-phone-bot-asks.png`})
  await p.click('#idea-invite .ii-later')
  check(!(await p.isVisible('#idea-invite')), 'Not now closes it')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  process.exit(failures ? 1 : 0)
})()
