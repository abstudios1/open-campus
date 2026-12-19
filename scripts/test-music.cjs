// Automated test for the background study music: it starts when you join,
// the Music button stops it (and the choice is remembered), the volume
// slider works, and it never gets into a call: it stops while your microphone
// is going out to someone and comes back by itself afterwards.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-music.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium, devices} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'music-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&attrelay=ws://localhost:1&bg=music`
const SHOTS = process.env.SHOTS
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox', '--autoplay-policy=user-gesture-required']})
  const errors = []
  async function join(name, opts) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], ...opts})
    // test browsers start with music off (see music.js); this test wants the normal start
    await ctx.addInitScript(() => { if (!localStorage.getItem('oc-music')) localStorage.setItem('oc-music', 'on') })
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    await page.evaluate(() => document.querySelector('#guide .g-skip')?.click())
    await sleep(1500)
    return page
  }
  const st = p => p.evaluate(() => ({on: window.__campus.music.on, playing: window.__campus.music.playing, paused: window.__campus.music.paused, level: window.__campus.music.level()}))
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({path: `${SHOTS}/${n}.png`}) }

  const a = await join('Ana', {viewport: {width: 1400, height: 860}, deviceScaleFactor: SHOTS ? 2 : 1})
  await a.evaluate(() => window.__campus.teleport?.('hq', 15, 9))
  await sleep(2500)
  let s = await st(a)
  check(s.on && s.playing, 'music plays after pressing Join')
  for (let i = 0; i < 10; i++) { await sleep(150); const l = (await st(a)).level; if (l > s.level) s.level = l }
  check(s.level > 0.002 && s.level < 0.9, `music is audible and not too loud (level ${s.level.toFixed(4)})`)
  check((await a.textContent('#btn-music')).includes('Music on'), 'button says "Music on"')
  check(await a.isVisible('#music-ctl input[type=range]'), 'volume slider shows')
  await shot(a, '1-computer-music-on')

  // volume down halves the level roughly
  let lv = []
  for (let i = 0; i < 8; i++) { lv.push((await st(a)).level); await sleep(150) }
  const before = Math.max(...lv)
  await a.$eval('#music-ctl input[type=range]', el => { el.value = 15; el.dispatchEvent(new Event('input')) })
  await sleep(1200)
  lv = []
  for (let i = 0; i < 8; i++) { lv.push((await st(a)).level); await sleep(150) }
  check(Math.max(...lv) < before, `volume slider makes it quieter (${before.toFixed(4)} -> ${Math.max(...lv).toFixed(4)})`)

  await a.click('#btn-music')
  await sleep(1000)
  s = await st(a)
  check(!s.on && !s.playing, 'Music button stops it')
  check((await a.textContent('#btn-music')).includes('Music off'), 'button says "Music off"')
  check(!(await a.isVisible('#music-ctl input[type=range]')), 'volume slider hides when off')
  await shot(a, '2-computer-music-off')

  // remembered after leaving and coming back
  await a.reload()
  await a.fill('#in-name', 'Ana')
  await a.click('#join-btn')
  await a.waitForSelector('#app:not([hidden])')
  await sleep(1500)
  s = await st(a)
  check(!s.on && !s.playing, 'stays off after coming back')
  await a.click('#btn-music'); await sleep(1500)
  s = await st(a)
  check(s.on && s.playing, 'turns back on with one press')
  check(await a.evaluate(() => localStorage.getItem('oc-music')) === 'on', 'choice saved')

  // ---- music and calls: none of it may get into a call ----
  // A speaker would feed the music into the microphone, so it stops while
  // your microphone is going out to someone, and comes back afterwards.
  const peak = async (p, ms = 2000) => { let m = 0; for (let t = 0; t < ms; t += 150) { m = Math.max(m, (await st(p)).level); await sleep(150) } return m }
  const waitFor = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(200) } return false }
  const label = p => p.textContent('#btn-music')
  await a.evaluate(() => window.__campus.teleport('hq', 15, 9)) // away from the entrance, where people arrive
  await sleep(4000) // let the music come up fully
  const alone = await peak(a)
  check(alone > 0.002, `alone: music at its normal level (${alone.toFixed(4)})`)

  const b = await join('Ben', {viewport: {width: 1100, height: 760}})
  await sleep(4000)
  check((await st(b)).playing && !(await st(a)).paused, 'someone far away in the same office changes nothing')
  await b.evaluate(() => window.__campus.teleport('hq', 16, 9)) // Ben walks up to Ana, microphones on
  const benId = await a.evaluate(() => [...window.__campus.others.values()].find(o => o.name === 'Ben')?.id)
  check(await waitFor(() => a.evaluate(id => !!window.__campus.others.get(id)?.near, benId), 20000), 'Ben is next to Ana, voice on')
  check(await waitFor(async () => (await st(a)).paused && (await st(b)).paused, 3000), 'both musics pause as soon as they can hear each other')
  await sleep(900)
  let sa = await st(a), sb = await st(b)
  check(sa.level === 0 && !sa.playing && sb.level === 0 && !sb.playing, `no music sound at all during the call (levels ${sa.level}, ${sb.level})`)
  check(sa.on && (await label(a)).includes('Music paused'), 'button says "Music paused" (still switched on)')
  check((await a.textContent('#toast')).includes('Music pauses while your microphone is on'), 'a note explains why, the first time')
  await shot(a, '4-paused-in-call')

  // muted, nothing of yours goes out: your music may play (quieter, someone is near)
  await a.click('#btn-mic')
  check(await waitFor(async () => { const s = await st(a); return !s.paused && s.playing }, 8000), 'muting your mic brings your music back after a moment')
  await sleep(3500)
  const muted = await peak(a)
  check(muted > 0.0005 && muted < alone * 0.75, `…quieter than alone, because someone is near (${muted.toFixed(4)} vs ${alone.toFixed(4)})`)
  check((await st(b)).paused, 'Ben, whose mic is still on, stays paused')
  await a.click('#btn-mic') // unmute
  check(await waitFor(async () => (await st(a)).paused, 2000), 'unmuting stops it again at once')
  await sleep(700)
  check((await st(a)).level === 0, 'and it is silent again')

  // passing by must not make it flicker: it only returns a few seconds after the call
  await b.evaluate(() => window.__campus.teleport('hq', 22, 21))
  check(await waitFor(() => a.evaluate(id => !window.__campus.others.get(id)?.near, benId), 8000), 'Ben walks away')
  check((await st(a)).paused, 'music does not jump back the instant he leaves')
  check(await waitFor(async () => { const s = await st(a); return !s.paused && s.playing }, 8000), 'music comes back by itself after the call')
  await sleep(4500)
  const after = await peak(a)
  check(after > alone * 0.5, `…at its normal level again (${after.toFixed(4)})`)
  check((await label(a)).includes('Music on'), 'button says "Music on" again')

  // switched off stays off through a call
  await a.click('#btn-music'); await sleep(600)
  await b.evaluate(() => window.__campus.teleport('hq', 16, 9))
  await waitFor(() => a.evaluate(id => !!window.__campus.others.get(id)?.near, benId), 10000)
  await b.evaluate(() => window.__campus.teleport('hq', 22, 21))
  await waitFor(() => a.evaluate(id => !window.__campus.others.get(id)?.near, benId), 8000)
  await sleep(4500)
  s = await st(a)
  check(!s.on && !s.playing && (await label(a)).includes('Music off'), 'music that was switched off stays off after a call')
  await b.context().close()
  await waitFor(() => a.evaluate(id => !window.__campus.others.has(id), benId), 30000) // Ben is really gone before the next visitor arrives

  // phone
  const p = await join('Pia', {...devices['iPhone 13']})
  await waitFor(async () => (await st(p)).playing, 8000)
  s = await st(p)
  check(s.on && s.playing, 'phone: music plays after Join')
  check(await p.isVisible('#btn-music'), 'phone: Music button visible')
  await shot(p, '3-phone')
  await p.tap('#btn-music'); await sleep(800)
  check(!(await st(p)).playing, 'phone: tap stops it')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `FAIL ${failures} check(s)` : 'All music checks passed')
  process.exit(failures ? 1 : 0)
})()
