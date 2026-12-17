// Automated test for relay servers (TURN), without touching the internet:
//  - logins from an address (a fake one answered by the test) reach every call
//    connection, and people still talk when that address is down
//  - the login the app makes itself from a shared secret is the right one
//  - ?turn=off switches the relay off
//  - with a local test relay server running, two people who are ONLY allowed
//    to use the relay still hear each other, using such a shared-secret login
//
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-turn.cjs
//   (for the last part also: npm i --no-save node-turn && node scripts/turn-server.mjs)
const {chromium} = require('playwright')
const {createHmac} = require('node:crypto')

const URL_BASE = process.env.URL || 'http://localhost:4173/'
const TEST_TURN = `turn:127.0.0.1:${process.env.TURN_PORT || 34780}`
const TEST_SECRET = 'test-secret' // the one scripts/turn-server.mjs accepts
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }
async function waitFor(fn, ms = 20000) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250) }
  return false
}
const FAKE = 'https://turn.example.test/creds'
const LIST = [{urls: 'stun:stun.example.test:80'}, {urls: 'turn:turn.example.test:3478', username: 'u1', credential: 'p1'}]
const isTurn = s => [].concat(s.urls).some(u => /^turns?:/.test(u))

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  let asked = 0
  // Ana and Ben join with `extra` in the page address; `answer` plays the logins address.
  async function pair(label, extra, answer, wait = 20000, after) {
    const url = `${URL_BASE}?campus=turn-${label}-${Date.now()}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=ws://localhost:1${extra}`
    const pages = []
    for (const [name, x] of [['Ana', 20], ['Ben', 22]]) {
      const ctx = await browser.newContext({permissions: ['camera', 'microphone']})
      await ctx.route(FAKE, route => { asked++; return answer(route) })
      const p = await ctx.newPage()
      await p.goto(url)
      await p.fill('#in-name', name)
      await p.click('#join-btn')
      await p.waitForSelector('#app:not([hidden])')
      await p.evaluate(x => window.__campus.teleport('hq', x, 14), x)
      pages.push(p)
    }
    const [a, b] = pages
    const ben = async () => a.evaluate(() => [...window.__campus.others.values()].find(o => o.name === 'Ben')?.id)
    const ok = await waitFor(async () => { const id = await ben(); return id && a.evaluate(id => window.__campus.voice().hearing.some(h => h.id === id && h.live), id) }, wait)
    // how the call really travels: the settings of the connection and the route it picked
    const conn = ok ? await a.evaluate(async id => {
      const pc = window.__campus.conn(id)
      const stats = [...(await pc.getStats()).values()]
      const pick = stats.find(s => s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded')
      const kind = id => stats.find(s => s.id === id)?.candidateType
      return {ice: pc.getConfiguration().iceServers, policy: pc.getConfiguration().iceTransportPolicy, local: kind(pick?.localCandidateId), remote: kind(pick?.remoteCandidateId)}
    }, await ben()) : null
    const extraResult = after ? await after(pages) : undefined
    for (const p of pages) await p.context().close()
    return {ok, conn, after: extraResult}
  }
  const json = body => route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(body)})
  const withUrl = `&turnurl=${encodeURIComponent(FAKE)}`

  // 1. logins from an address
  const good = await pair('ok', withUrl, json(LIST))
  check(asked > 0, 'the app asks the address for TURN logins')
  check(good.ok, 'Ana and Ben talk with TURN set up')
  const turn = (good.conn?.ice || []).find(isTurn)
  check(turn && turn.username === 'u1' && turn.credential === 'p1', 'the call connection uses the TURN login from the address')

  const bad = await pair('down', withUrl, route => route.fulfill({status: 500, body: 'down'}))
  check(bad.ok, 'when the TURN address is down, people still meet and talk directly')
  check(bad.conn && !bad.conn.ice.some(isTurn), 'and no other relay is used instead')

  // 2. the login the app makes itself from a shared secret
  const lobby = async extra => {
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await p.goto(`${URL_BASE}?campus=turn-lobby${extra}`)
    const list = await p.evaluate(() => window.__campus.turn())
    await ctx.close()
    return list
  }
  const withSecret = `&turnsecret=${encodeURIComponent(`${TEST_SECRET}@${TEST_TURN}`)}`
  const made = await lobby(withSecret)
  const s = made[0]
  check(made.length === 1 && [].concat(s.urls)[0] === TEST_TURN, 'a shared-secret relay gets a login made in the browser')
  const hours = (Number(String(s?.username).split(':')[0]) - Date.now() / 1000) / 3600
  check(Math.abs(hours - 24) < 0.1, `the login lasts 24 hours (got ${hours.toFixed(2)})`)
  check(s?.credential === createHmac('sha1', TEST_SECRET).update(String(s?.username)).digest('base64'), 'its password is the HMAC-SHA1 of the name with the shared secret')
  check((await lobby(withSecret + '&turn=off')).length === 0, '?turn=off switches the relay off')
  const {default: config} = await import('../src/config.js')
  const own = [...(config.turnServers || []), ...(config.turnSharedSecret ? [config.turnSharedSecret] : [])].filter(isTurn).length + (config.turnCredentialsUrl ? 1 : 0)
  check((await lobby('')).length === 0, `automated tests stay off the relay set up in config.js unless they ask for it (${own ? 'one is set up' : 'none is set up now'})`)

  // 3. relay only, through the local test relay server, with the shared-secret login
  const {probeTurn} = await import('./turn-probe.mjs')
  const local = await probeTurn(TEST_TURN, {username: 'test', credential: 'test'}, 3000)
  if (!local.ok) console.log(`SKIP relay-only call: no test relay server on ${TEST_TURN} (see the top of this file)`)
  else {
    const only = await pair('only', withSecret + '&ice=relay', json([]))
    check(only.ok, 'Ana and Ben hear each other when the relay is the only way to connect')
    check(only.conn?.policy === 'relay' && only.conn.local === 'relay' && only.conn.remote === 'relay', `the call really goes through the relay (route: ${only.conn?.local} to ${only.conn?.remote})`)
    // a blocked call: say so in plain words (the notice comes once both sides gave up, after 25 to 60 s)
    const said = p => p.evaluate(() => document.body.textContent.includes('Could not connect the call with someone here'))
    const wrong = await pair('wrong', `&turnsecret=${encodeURIComponent(`not-the-secret@${TEST_TURN}`)}&ice=relay`, json([]), 8000,
      pages => waitFor(async () => (await said(pages[0])) || (await said(pages[1])), 70000))
    check(!wrong.ok, 'with a wrong secret and relay only, they do not connect (so the test above means something)')
    check(wrong.after, 'when a call cannot connect, the app says so and suggests trying another network')
  }

  await browser.close()
  process.exit(failures ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })
