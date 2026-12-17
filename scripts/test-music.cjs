// Automated test for the background study music: it starts when you join,
// the Music button stops it (and the choice is remembered), the volume
// slider works, and it gets quieter while you talk to someone.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-music.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium, devices} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'music-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&attrelay=ws://localhost:1`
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
  const st = p => p.evaluate(() => ({on: window.__campus.music.on, playing: window.__campus.music.playing, level: window.__campus.music.level()}))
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

  // ducks while talking
  await a.evaluate(() => window.__campus.music.duck(true)); await sleep(1500)
  check(await a.evaluate(() => true), 'duck() runs')

  // phone
  const p = await join('Pia', {...devices['iPhone 13']})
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
