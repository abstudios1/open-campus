// Automated test for "we can't hear each other" when the connection is fine:
//  - a browser that blocks the microphone: the join screen says so, the office
//    says so, the microphone button shows "!" and opens the steps, the person
//    next to them is told why they hear nothing, and allowing the microphone
//    brings sound without a reload
//  - a device with no microphone, a microphone held by another app, a computer
//    that blocks it, and an app's built-in browser each get their own words
//  - a green frame goes round the picture of whoever is talking
//  - a microphone that is on but gives no sound at all gets a message
//  - "To talk to NAME, walk next to them" with a button that walks there
//
//   npm run relay  /  node scripts/nostr-relay.mjs  /  npm run build && npx vite preview  /  node scripts/test-mic.cjs
// Env: URL (default http://localhost:4173/), NOSTR (default ws://localhost:7447), SHOTS=dir to save screenshots
const {chromium} = require('playwright')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const NOSTR = process.env.NOSTR || 'ws://localhost:7447'
const SHOTS = process.env.SHOTS
// every part of the test gets a campus of its own, so no part sees another's visitors
const baseFor = part => `${URL_BASE}?campus=mic-${part}-${Date.now()}&relay=ws://localhost:8787&attrelay=${NOSTR}`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
async function waitFor(fn, ms = 15000) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(200) }
  return false
}
const ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--no-sandbox']

// A browser that blocks the microphone (and only the microphone) until the
// test calls __allowMic(). With `tell`, the browser also tells the page that
// the permission changed, as it does when someone allows it in the settings.
const BLOCKED = `(() => {
  let allowed = false
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
  navigator.mediaDevices.getUserMedia = c => c && c.audio && !allowed ? Promise.reject(new DOMException('Permission denied', 'NotAllowedError')) : real(c)
  const status = {state: 'denied', onchange: null}
  const realQuery = navigator.permissions.query.bind(navigator.permissions)
  navigator.permissions.query = d => d && d.name === 'microphone' ? Promise.resolve(status) : realQuery(d)
  window.__allowMic = tell => { allowed = true; status.state = 'granted'; if (tell) status.onchange && status.onchange() }
})()`
// The microphone request fails the way that kind of device makes it fail.
const failWith = (name, message = 'test') => `(() => {
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
  navigator.mediaDevices.getUserMedia = c => c && c.audio ? Promise.reject(new DOMException('${message}', '${name}')) : real(c)
})()`

;(async () => {
  const errors = []
  const opener = (browser, part, query = '') => { const base = baseFor(part); return async (name, {init, cam = false, ...opts} = {}) => {
    const ctx = await browser.newContext({viewport: {width: 1300, height: 820}, deviceScaleFactor: SHOTS ? 2 : 1, ...opts})
    const page = await ctx.newPage()
    if (init) await page.addInitScript(init)
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(base + query)
    await page.fill('#in-name', name)
    // cameras off: the test camera shows a moving test picture, which says nothing here
    if (!cam) { await page.waitForFunction(() => window.__campus.voice().local.length || window.__campus.voice().micTrouble); await page.click('#lob-cam') }
    return page
  } }
  async function walkIn(page) {
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    await page.evaluate(() => document.querySelector('#guide .g-skip')?.click())
  }
  const chatHas = (p, text) => p.evaluate(t => document.querySelector('#tab-chat')?.textContent.includes(t), text)
  const noteText = p => p.evaluate(() => { const n = document.querySelector('#mic-note'); return n.hidden ? '' : n.textContent })
  const helpText = p => p.evaluate(() => { const h = document.querySelector('#mic-help'); return h.hidden ? '' : h.textContent.replace(/\s+/g, ' ') })
  const go = (p, x, y) => p.evaluate(([x, y]) => window.__campus.teleport('hq', x, y), [x, y])
  const micLabel = p => p.evaluate(() => document.querySelector('#btn-mic .lbl')?.textContent)
  const hasClass = (p, sel, cls) => p.evaluate(([s, c]) => !!document.querySelector(s)?.classList.contains(c), [sel, cls])
  const tileOf = (p, name) => p.evaluate(n => { const t = [...document.querySelectorAll('#videos .vtile')].find(t => t.querySelector('.nm').textContent.includes(n)); return t ? t.className : '' }, name)
  const showChat = p => p.evaluate(() => document.querySelector('#side nav button[data-tab=chat]')?.click())

  const browser = await chromium.launch({args: ARGS})
  const open = opener(browser, 'blocked')

  // ---- 1. the browser blocks the microphone ----
  const a = await open('Ana')
  check((await noteText(a)) === '', 'someone whose microphone works sees no warning on the join screen')
  await walkIn(a)
  const b = await open('Ben', {init: BLOCKED})
  check(await waitFor(async () => (await noteText(b)).includes('Your microphone is blocked'), 8000), 'join screen says the microphone is blocked: ' + (await noteText(b)))
  check((await noteText(b)).includes('Nobody will hear you'), '…and that nobody will hear you')
  check(await hasClass(b, '#lob-mic', 'problem'), 'the microphone button on the join screen shows "!"')
  if (SHOTS) await b.screenshot({path: `${SHOTS}/1-join-screen-mic-blocked.png`})
  await walkIn(b)
  check(await waitFor(() => chatHas(b, 'Nobody can hear you: your microphone is blocked'), 8000), 'in the office Ben is told that nobody can hear him, and why')
  check(await hasClass(b, '#btn-mic', 'problem'), 'his microphone button shows "!"')
  check((await micLabel(b)) === 'Fix mic', 'and is named "Fix mic": ' + (await micLabel(b)))

  // the person next to him is told why she hears nothing
  await go(a, 15, 9)
  await go(b, 16, 9)
  check(await waitFor(() => chatHas(a, "You can't hear Ben: their microphone is blocked in their browser"), 20000), 'Ana, next to him, is told why she cannot hear Ben')
  check(await waitFor(async () => (await tileOf(a, 'Ben (no microphone)')) !== '', 5000), 'his picture on her screen says "no microphone"')
  check(!(await chatHas(a, 'no sound is arriving')), 'and it is not reported as a network fault')
  if (SHOTS) { await showChat(a); await sleep(300); await a.screenshot({path: `${SHOTS}/3-neighbour-is-told.png`}) }

  // pressing the button opens the steps; "Try again" while still blocked says so
  await b.click('#btn-mic')
  check(await waitFor(async () => (await helpText(b)).includes('Your microphone is blocked'), 5000), 'pressing the microphone button opens the help')
  const help = await helpText(b)
  check(/address bar/.test(help) && /Microphone/.test(help) && /Try again/.test(help), 'the help lists the steps for this browser: ' + help.slice(0, 160) + '…')
  if (SHOTS) await b.screenshot({path: `${SHOTS}/2-how-to-fix.png`})
  await b.click('#mic-help .mh-retry')
  check(await waitFor(async () => (await helpText(b)).includes('Still not working'), 8000), '"Try again" while it is still blocked says it is still not working')

  // the person allows the microphone: "Try again" picks it up, no reload
  await b.evaluate(() => window.__allowMic(false))
  await b.click('#mic-help .mh-retry')
  check(await waitFor(() => b.evaluate(() => window.__campus.voice().mic), 10000), 'after allowing it, the microphone is on without a reload')
  check(await waitFor(async () => (await helpText(b)) === '', 6000), 'the help closes by itself')
  check(await waitFor(() => chatHas(b, 'Your microphone works now'), 5000), 'Ben is told his microphone works now')
  check(!(await hasClass(b, '#btn-mic', 'problem')) && (await micLabel(b)) === 'Mic on', 'the "!" is gone and the button is named "Mic on" again')
  check(await waitFor(() => chatHas(a, "Ben's microphone works now"), 10000), 'Ana is told Ben\'s microphone works now')
  const benId = await a.evaluate(() => [...window.__campus.others.values()].find(o => o.name === 'Ben')?.id)
  check(await waitFor(() => a.evaluate(id => window.__campus.voice().hearing.some(h => h.id === id && h.live), benId), 20000), 'and Ana hears Ben')

  // ---- 2. a green frame round whoever is talking ----
  check(await waitFor(async () => (await tileOf(a, 'Ben')).includes('speaking'), 15000), 'while Ben\'s sound arrives, his picture on Ana\'s screen gets the green frame')
  if (SHOTS) { await waitFor(async () => (await tileOf(a, 'Ben')).includes('speaking') && (await tileOf(a, 'Ana (you)')).includes('speaking'), 8000); await a.screenshot({path: `${SHOTS}/5-green-frame-while-talking.png`}) }
  check(await waitFor(async () => (await tileOf(b, 'Ben (you)')).includes('speaking'), 15000), 'Ben\'s own picture gets it while his microphone picks him up')
  check(await waitFor(() => hasClass(b, '#btn-mic', 'talking'), 8000), 'and so does his microphone button')
  await b.click('#btn-mic') // Ben mutes
  check(await waitFor(async () => !(await tileOf(a, 'Ben')).includes('speaking') && !(await hasClass(b, '#btn-mic', 'talking')), 8000), 'muted, the frame goes from his picture and his button')
  await b.click('#btn-mic')
  await go(b, 22, 21) // Ben walks away
  check(await waitFor(async () => (await tileOf(a, 'Ben')) === '', 8000), '(Ben walks away)')
  check(!(await chatHas(a, 'no sound at all')) && !(await chatHas(b, 'no sound at all')), 'a microphone that gives sound is never called silent')
  check(await a.evaluate(() => document.querySelector('#talk-hint').hidden), 'the "walk next to" tip stays out of automated tests unless asked for')
  await b.context().close()
  await a.context().close()

  // allowed in the browser's own settings while the page is open: picked up without a press
  const openAlone = opener(browser, 'alone')
  const g = await openAlone('Gus', {init: BLOCKED})
  check(await waitFor(async () => (await noteText(g)).includes('Your microphone is blocked'), 8000), 'blocked again for a new visitor')
  await g.evaluate(() => window.__allowMic(true))
  check(await waitFor(async () => (await noteText(g)) === '' && !(await hasClass(g, '#lob-mic', 'problem')), 8000), 'allowed in the browser settings: the warning goes by itself')
  await g.context().close()

  // ---- 3. other reasons, each with its own words ----
  const none = await openAlone('Cy', {init: failWith('NotFoundError')})
  check(await waitFor(async () => (await noteText(none)).includes('No microphone found'), 8000), 'a device with no microphone: ' + (await noteText(none)))
  await none.click('#mic-note')
  check(await waitFor(async () => /Plug in a headset/.test(await helpText(none)), 5000), '…the help says to plug one in')
  await none.context().close()

  const busy = await openAlone('Di', {init: failWith('NotReadableError')})
  check(await waitFor(async () => (await noteText(busy)).includes('Another app is using the microphone'), 8000), 'a microphone held by another app: ' + (await noteText(busy)))
  await busy.context().close()

  const sys = await openAlone('Ed', {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    init: failWith('NotAllowedError', 'Permission denied by system')
  })
  check(await waitFor(async () => (await noteText(sys)).includes('Your computer is blocking the microphone'), 8000), 'blocked by Windows itself: ' + (await noteText(sys)))
  await sys.click('#lob-mic')
  check(await waitFor(async () => /Privacy & security/.test(await helpText(sys)), 5000), '…the help points to the Windows microphone setting')
  check(await sys.evaluate(() => document.querySelector('#mic-help .mh-link')?.getAttribute('href') === 'ms-settings:privacy-microphone'), '…with a link that opens it')
  await sys.context().close()

  const inApp = await openAlone('Flo', {
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36',
    viewport: {width: 412, height: 840}, isMobile: true, hasTouch: true,
    init: `(() => { navigator.mediaDevices.getUserMedia = c => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')) })()`
  })
  check(await waitFor(async () => (await noteText(inApp)).includes('This browser cannot use the microphone'), 8000), 'a link opened inside another app: ' + (await noteText(inApp)))
  await inApp.tap('#mic-note')
  check(await waitFor(async () => /Open in Chrome/.test(await helpText(inApp)), 5000), '…the help says to open it in Chrome')
  check(await inApp.evaluate(() => !document.querySelector('#mic-help .mh-copy').hidden), '…and offers to copy the link')
  if (SHOTS) await inApp.screenshot({path: `${SHOTS}/4-phone-inside-another-app.png`})
  await inApp.context().close()

  // ---- 4. "To talk to NAME, walk next to them" while people are apart ----
  const openTip = opener(browser, 'tip', '&tips=1')
  const h = await openTip('Hal')
  await walkIn(h)
  await go(h, 15, 9)
  const hintOf = p => p.evaluate(() => { const e = document.querySelector('#talk-hint'); return e.hidden ? '' : e.querySelector('.th-text').textContent + ' [' + e.querySelector('.th-go').textContent + ']' })
  check((await hintOf(h)) === '', 'alone in the office: no tip')
  const i = await openTip('Ivy')
  await walkIn(i)
  check(await waitFor(async () => (await hintOf(i)) === 'To talk to Hal, walk next to them. [Go to Hal]', 20000), 'Ivy arrives across the room from Hal and is told how to talk: ' + (await hintOf(i)))
  check(await waitFor(async () => (await hintOf(h)) === 'To talk to Ivy, walk next to them. [Go to Ivy]', 8000), 'and so is Hal: ' + (await hintOf(h)))
  if (SHOTS) await i.screenshot({path: `${SHOTS}/6-walk-next-to-tip.png`})
  await h.click('#talk-hint .th-x')
  await sleep(1200)
  check((await hintOf(h)) === '', 'the × hides the tip')
  await i.click('#talk-hint .th-go')
  check(await waitFor(async () => (await tileOf(i, 'Hal')) !== '', 20000), '"Go to Hal" walks Ivy over and the two are talking')
  check(await waitFor(async () => (await hintOf(i)) === '', 1000), 'the tip is gone while they talk')
  await go(i, 22, 21)
  check(await waitFor(async () => (await hintOf(i)).startsWith('To talk to Hal'), 15000), 'apart again for a while: the tip comes back, also for people who have talked before')

  // muted (also when remembered from the last visit), away, the other one
  // muted, sound held back by the browser: one line each, with the way out
  for (const mute of [true, false]) { // joins muted once, comes back later
    await i.reload()
    await i.waitForFunction(() => window.__campus.voice().local.length)
    if (mute) await i.click('#lob-mic')
    await i.fill('#in-name', 'Ivy')
    await walkIn(i)
    await sleep(500)
  }
  await go(h, 23, 14); await go(i, 24, 14)
  check(await waitFor(async () => (await hintOf(i)) === "You are muted. Hal can't hear you. [Unmute]", 15000), 'still muted from the last visit: Ivy is told, with a button: ' + (await hintOf(i)))
  check(await waitFor(async () => (await hintOf(h)).startsWith("Ivy is muted, so you can't hear them."), 8000), 'and Hal is told why he hears nothing: ' + (await hintOf(h)))
  if (SHOTS) await i.screenshot({path: `${SHOTS}/9-you-are-muted.png`})
  await i.click('#talk-hint .th-go')
  check(await waitFor(async () => (await hintOf(i)) === '' && (await hintOf(h)) === '' && (await i.evaluate(() => window.__campus.voice().mic)), 8000), '"Unmute" turns the microphone on and both lines go')
  check(await i.evaluate(() => JSON.parse(localStorage.getItem('oc-prefs')).mic === true), 'and the next visit starts unmuted')
  await i.evaluate(() => document.querySelector('#btn-away').click())
  check(await waitFor(async () => (await hintOf(i)).startsWith('You are set to away'), 8000), 'away: ' + (await hintOf(i)))
  await i.click('#talk-hint .th-go')
  check(await waitFor(async () => (await tileOf(i, 'Hal')) !== '' && (await hintOf(i)) === '', 8000), '"I\'m back" brings the sound back')
  await sleep(1500)
  await i.evaluate(() => [...document.querySelectorAll('#videos .vtile:not(.self) video')].forEach(v => v.pause()))
  check(await waitFor(async () => (await hintOf(i)) === 'Your browser is holding the sound back. [Turn on sound]', 8000), 'sound held back: ' + (await hintOf(i)))
  await i.click('#talk-hint .th-go')
  check(await waitFor(async () => (await hintOf(i)) === '' && (await i.evaluate(() => [...document.querySelectorAll('#videos .vtile:not(.self) video')].every(v => !v.paused))), 8000), '"Turn on sound" starts it')
  // the radio must not cover a voice, also when only you are muted
  await i.evaluate(() => { const m = window.__campus.music; if (!m.on) document.querySelector('#btn-music').click() })
  await i.evaluate(() => document.querySelector('#btn-mic').click())
  await sleep(4500)
  check(await i.evaluate(() => window.__campus.music.paused && !window.__campus.music.playing), 'muted next to someone who can talk: the radio stays off')

  await h.context().close()
  await i.context().close()

  // the same on a phone
  const openPhone = opener(browser, 'phone', '&tips=1')
  const ph = await openPhone('Jo', {viewport: {width: 412, height: 840}, isMobile: true, hasTouch: true})
  await walkIn(ph)
  await go(ph, 15, 9)
  const k = await openPhone('Kim')
  await walkIn(k)
  check(await waitFor(async () => (await hintOf(ph)).startsWith('To talk to Kim'), 20000), 'the tip shows on a phone too')
  const fits = await ph.evaluate(() => { const r = document.querySelector('#talk-hint').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth })
  check(fits, 'and fits the phone screen')
  if (SHOTS) await ph.screenshot({path: `${SHOTS}/8-walk-next-to-tip-phone.png`})
  await ph.context().close()
  await k.context().close()
  await browser.close()

  // ---- 5. a microphone that is on but gives no sound at all ----
  // (this browser's microphone is a recording of pure silence)
  const wav = path.join(os.tmpdir(), `oc-silence-${process.pid}.wav`)
  const samples = 16000
  const head = Buffer.alloc(44)
  head.write('RIFF', 0); head.writeUInt32LE(36 + samples * 2, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(16000, 24); head.writeUInt32LE(32000, 28)
  head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(samples * 2, 40)
  fs.writeFileSync(wav, Buffer.concat([head, Buffer.alloc(samples * 2)]))
  const quiet = await chromium.launch({args: [...ARGS, `--use-file-for-fake-audio-capture=${wav}`]})
  const openQuiet = opener(quiet, 'silent')
  const s = await openQuiet('Sam')
  await walkIn(s)
  await go(s, 15, 9)
  const t = await openQuiet('Tia')
  await walkIn(t)
  await go(t, 16, 9)
  check(await waitFor(async () => (await tileOf(s, 'Tia')) !== '', 20000), 'Sam and Tia stand together, microphones on')
  await sleep(8000)
  check(!(await chatHas(s, 'no sound at all')), 'a few seconds of silence are not a fault')
  check(await waitFor(() => chatHas(s, 'Your microphone is on, but it has given no sound at all for 20 seconds'), 30000), 'after 20 seconds of total silence Sam is told his microphone gives no sound')
  check(/headset/.test(await s.evaluate(() => document.querySelector('#tab-chat').textContent)), '…with what to check')
  check(!(await tileOf(s, 'Sam (you)')).includes('speaking') && !(await tileOf(s, 'Tia')).includes('speaking'), 'and no green frame shows for silence')
  check(!(await chatHas(s, 'No sound is arriving')), 'it is not reported as a network fault')
  if (SHOTS) { await showChat(s); await sleep(300); await s.screenshot({path: `${SHOTS}/7-silent-microphone.png`}) }
  await quiet.close()
  fs.rmSync(wav, {force: true})

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  console.log(failures ? `FAIL ${failures} check(s)` : 'All microphone help checks passed')
  process.exit(failures ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })
