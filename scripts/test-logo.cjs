// Automated test for uploading a company logo in the app: one person uploads
// their company's logo, a second person on the plaza sees it at once, and a
// third person who arrives later gets it from the relay. A guest may not upload.
//
//   npm run relay  /  a Nostr relay on NOSTR (e.g. ws://localhost:7447)
//   npm run build && npx vite preview  /  node scripts/test-logo.cjs
// Env: URL (default http://localhost:4173/), NOSTR, SHOTS=dir to save screenshots
const {chromium} = require('playwright')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const NOSTR = process.env.NOSTR || 'ws://localhost:7447'
const campus = 'logo-' + Date.now()
const url = `${URL_BASE}?campus=${campus}&area=plaza&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=${NOSTR}`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
async function waitFor(fn, ms = 15000) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250) }
  return false
}
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200">
  <rect width="300" height="200" rx="40" fill="#22a874"/><circle cx="150" cy="100" r="60" fill="#fff"/>
  <path d="M120 100 l20 20 l40 -45" stroke="#22a874" stroke-width="16" fill="none" stroke-linecap="round"/></svg>`

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const errors = []
  async function join(name, company = '') {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1400, height: 860}, deviceScaleFactor: process.env.SHOTS ? 2 : 1})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(url)
    await page.fill('#in-name', name)
    await page.evaluate(() => { document.getElementById('join-more').open = true })
    await page.selectOption('#in-company', company)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    return page
  }
  const logoOf = (p, id) => p.evaluate(id => window.__campus.logos.uploaded()[id]?.logo || '', id)

  const a = await join('Amal', 'cowork')
  const b = await join('Bilal', '')
  await waitFor(() => b.evaluate(() => window.__campus.others.size > 0))

  await a.click('#btn-more'); await a.click('#btn-logo')
  check(await a.isVisible('#logo-panel .lg-up'), 'company member sees the upload button')
  await a.setInputFiles('input[type=file][accept^="image/png"]', {name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SVG)})
  check(await waitFor(async () => (await logoOf(a, 'cowork')).startsWith('data:image/')), 'logo is shrunk and applied for the uploader')
  check(await waitFor(async () => (await logoOf(b, 'cowork')).startsWith('data:image/')), 'person on the same plaza sees it at once')
  check(await waitFor(async () => /Saved/.test(await a.textContent('#logo-panel .lg-status'))), 'saved to the relay')
  if (process.env.SHOTS) await a.screenshot({path: `${process.env.SHOTS}/logo-panel.png`})

  await b.click('#btn-more'); await b.click('#btn-logo')
  check(!(await b.isVisible('#logo-panel .lg-up')), 'a guest cannot upload')

  // everyone leaves; a newcomer must get the logo from the relay alone
  await a.context().close()
  await b.context().close()
  const c = await join('Chen', '')
  check(await waitFor(async () => (await logoOf(c, 'cowork')).startsWith('data:image/')), 'someone arriving after everyone left gets it from the relay')
  if (process.env.SHOTS) {
    await c.evaluate(() => window.__campus.teleport('plaza', 41, 9))
    await sleep(1500)
    await c.screenshot({path: `${process.env.SHOTS}/logo-on-building.png`})
  }

  // another member removes it: back to initials for everyone
  const d = await join('Dana', 'cowork')
  await d.click('#btn-more'); await d.click('#btn-logo')
  await d.waitForSelector('#logo-panel .lg-rm')
  await d.click('#logo-panel .lg-rm')
  check(await waitFor(async () => (await logoOf(c, 'cowork')) === ''), 'remove reaches others')

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  process.exit(failures ? 1 : 0)
})()
