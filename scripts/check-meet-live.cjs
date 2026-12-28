// Live check, on the real internet: can two visitors of the website find each
// other, connect, and hear each other right now? The automated tests
// (npm test) use a local meeting point, so only this check covers the public
// servers people really use. It opens the live site in two separate browsers,
// in a private test campus that nobody else is in.
//
//   node scripts/check-meet-live.cjs
// Env: SITE_URL (default the live site), VISITORS (default 2)
// Needs Playwright with Chromium. Exits with code 1 when they can't meet.
const {chromium} = require('playwright')

const SITE = process.env.SITE_URL || 'https://abstudios1.github.io/open-campus/'
const VISITORS = Math.max(2, Number(process.env.VISITORS) || 2)
const WAIT_MS = 90000 // includes the app's own second try after 15-20 seconds
const url = new URL(SITE)
url.searchParams.set('campus', 'check-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8))
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function waitFor(fn, ms) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return Date.now() - t; await sleep(250) }
  return null
}

;(async () => {
  const browsers = []
  const pages = []
  const log = []
  let ok = true
  const say = (good, text) => { console.log((good ? 'PASS ' : 'FAIL ') + text); if (!good) ok = false }
  try {
    for (let i = 0; i < VISITORS; i++) {
      // a crowd shares one browser (separate profiles) to spare the computer
      const b = VISITORS > 3 && browsers[0] || await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
      if (!browsers.includes(b)) browsers.push(b)
      const page = await (await b.newContext({permissions: ['camera', 'microphone']})).newPage()
      const who = 'Visitor ' + (i + 1)
      page.on('console', m => { if (['warning', 'error'].includes(m.type())) log.push(`${who}: ${m.text().slice(0, 300)}`) })
      page.on('pageerror', e => log.push(`${who}: page error: ${e.message}`))
      const t = Date.now()
      await page.goto(url.href, {timeout: 60000})
      await page.fill('#in-name', who)
      await page.click('#join-btn')
      await page.waitForSelector('#app:not([hidden])', {timeout: 60000})
      say(true, `${who} opened the site and joined (${((Date.now() - t) / 1000).toFixed(1)} s)`)
      pages.push(page)
    }
    const sec = ms => (ms / 1000).toFixed(1) + ' s'
    const met = await waitFor(async () => (await Promise.all(pages.map(p => p.evaluate(() => [...window.__campus.others.values()].filter(o => o.name).length)))).every(n => n === VISITORS - 1), WAIT_MS)
    say(met !== null, met !== null ? `they found each other and connected (${sec(met)})` : `they did not find each other within ${WAIT_MS / 1000} s`)
    if (met !== null) {
      // real sound data, not just "a stream is there"
      const energy = () => Promise.all(pages.map(p => p.evaluate(async () => {
        let least = Infinity
        for (const id of window.__campus.others.keys()) {
          let e = 0
          const stats = await window.__campus.conn(id)?.getStats()
          stats?.forEach(s => { if (s.type === 'inbound-rtp' && s.kind === 'audio') e += s.totalAudioEnergy || 0 })
          least = Math.min(least, e)
        }
        return least
      })))
      const heard = await waitFor(async () => (await energy()).every(e => e > 0 && e < Infinity), 30000)
      say(heard !== null, heard !== null ? `they hear each other (${sec(heard)})` : 'they are connected but no sound arrives')
    }
  } catch (e) {
    say(false, e.message.split('\n')[0])
  }
  if (!ok || process.env.VERBOSE) for (const l of [...new Set(log)].slice(0, 40)) console.log('  ' + l)
  await Promise.all(browsers.map(b => b.close().catch(() => {})))
  process.exit(ok ? 0 : 1)
})()
