// Automated test for the business news radio (config.background 'radio'):
// the TuneIn player shows under the Radio button after joining, the button
// takes it away and brings it back, the choice is remembered, and it goes
// away while your microphone is going out to someone, then comes back.
// TuneIn itself is replaced by a stand-in page, so no internet is needed.
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-radio.cjs
// Env: URL (default http://localhost:4173/), SHOTS=dir to save screenshots
const {chromium, devices} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const campus = 'radio-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&relay=ws://localhost:8787&attrelay=ws://localhost:1&bg=radio`
const SHOTS = process.env.SHOTS
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const errors = []
  async function join(name, opts, where = url) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], ...opts})
    // stand-in for TuneIn's player
    await ctx.route('https://tunein.com/**', r => r.fulfill({contentType: 'text/html',
      body: '<body style="margin:0;font:14px sans-serif;background:#1c2c3c;color:#fff;display:flex;align-items:center;gap:10px;padding:10px">▶ <span>TuneIn player (stand-in)</span></body>'}))
    // test browsers start with the radio off (see radio.js); this test wants the normal start
    await ctx.addInitScript(() => { if (!localStorage.getItem('oc-radio')) localStorage.setItem('oc-radio', 'on') })
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(where)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    await page.evaluate(() => document.querySelector('#guide .g-skip')?.click())
    await sleep(1200)
    return page
  }
  const frame = p => p.$('#radio-box iframe')
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({path: `${SHOTS}/${n}.png`}) }

  const a = await join('Ana', {viewport: {width: 1400, height: 860}, deviceScaleFactor: SHOTS ? 2 : 1})
  check((await a.textContent('#btn-music')).includes('Radio on'), 'button says "Radio on"')
  const f = await frame(a)
  check(!!f && (await f.getAttribute('src')).includes('tunein.com/embed/player/'), 'TuneIn player shows after joining')
  check(await a.isVisible('#radio-box'), 'radio box is visible')
  check((await a.textContent('#radio-box')).includes('Bloomberg Radio'), 'station name shown')
  await shot(a, '1-computer-radio')

  await a.click('#btn-music'); await sleep(300)
  check(!(await frame(a)) && !(await a.isVisible('#radio-box')), 'Radio button takes the player away (sound stops)')
  check((await a.textContent('#btn-music')).includes('Radio off'), 'button says "Radio off"')
  await shot(a, '2-computer-radio-off')

  await a.reload()
  await a.fill('#in-name', 'Ana'); await a.click('#join-btn')
  await a.waitForSelector('#app:not([hidden])'); await sleep(1000)
  check(!(await frame(a)), 'stays off after coming back')
  await a.click('#btn-music'); await sleep(300)
  check(!!(await frame(a)), 'one press brings the player back')

  // during a call with the mic on, the player goes away, then comes back
  await a.evaluate(() => window.__campus.music.pause(true)); await sleep(300)
  check(!(await frame(a)) && (await a.textContent('#btn-music')).includes('Radio paused'), 'paused during a call: player removed')
  await a.evaluate(() => window.__campus.music.pause(false)); await sleep(3500)
  check(!!(await frame(a)) && (await a.textContent('#radio-box')).includes('again'), 'comes back after the call, asks to press play again')

  // alone in another campus, so no call pauses the radio
  const p = await join('Pia', {...devices['iPhone 13']}, url.replace(campus, campus + '-phone'))
  check(await p.isVisible('#radio-box iframe'), 'phone: player visible')
  await shot(p, '3-phone-radio')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `FAIL ${failures} check(s)` : 'All radio checks passed')
  process.exit(failures ? 1 : 0)
})()
