// Open Campus health check.
// Confirms the live site loads, the latest publish succeeded, and the free
// public servers the app relies on are reachable. Runs on a schedule from
// .github/workflows/health.yml; you can also run it yourself:
//   node scripts/health-check.mjs
// It writes a plain-language report to health-report.md and exits with code 1
// when something needs attention.
import {writeFileSync} from 'node:fs'

const SITE = process.env.SITE_URL || 'https://abstudios1.github.io/open-campus/'
const REPO = process.env.GITHUB_REPOSITORY || 'abstudios1/open-campus'
const TOKEN = process.env.GITHUB_TOKEN || ''

// Servers people use to find each other (built into Trystero 0.27).
const PEER_RELAYS = [
  'wss://bucket.coracle.social', 'wss://fanfares.nostr1.com', 'wss://nostr-01.yakihonne.com',
  'wss://nostr-pub.wellorder.net', 'wss://nostr.azzamo.net', 'wss://nostr.overmind.lol',
  'wss://nostr.sathoarder.com', 'wss://relay.angor.io', 'wss://relay.masize.com',
  'wss://relay.mostro.network', 'wss://relay.nostr.com', 'wss://relay.nostr.net',
  'wss://relay.primal.net', 'wss://relay.snort.social', 'wss://relay.wavlake.com'
]
// Servers that keep the shared attendance record (src/attendance-cloud.js).
const ATTENDANCE_RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://nostr.mom']
// Alert when fewer than this many still answer.
const MIN_PEER_RELAYS = 4
const MIN_ATTENDANCE_RELAYS = 2

const problems = [] // things that need attention
const notes = [] // fine, but worth knowing

async function get(url, opts = {}) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), 20000)
  try { return await fetch(url, {...opts, signal: ctl.signal, redirect: 'follow'}) }
  finally { clearTimeout(t) }
}

async function checkSite() {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await get(SITE + (SITE.includes('?') ? '&' : '?') + 'health=' + Date.now())
      const html = await res.text()
      if (!res.ok) throw new Error(`the page answered with error ${res.status}`)
      if (!/Open Campus/i.test(html)) throw new Error('the page loaded but does not look like Open Campus')
      const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => new URL(m[1], SITE).href)
      for (const s of scripts) {
        const r = await get(s)
        if (!r.ok) throw new Error(`the page loaded but its program file is missing (${r.status})`)
      }
      return notes.push(`The website loads (${SITE}).`)
    } catch (e) {
      if (attempt === 3) problems.push(`The website is not loading properly: ${e.name === 'AbortError' ? 'it took too long to answer' : e.message}.`)
      else await new Promise(r => setTimeout(r, 15000))
    }
  }
}

async function checkPublish() {
  const headers = {Accept: 'application/vnd.github+json', ...(TOKEN ? {Authorization: `Bearer ${TOKEN}`} : {})}
  try {
    const res = await get(`https://api.github.com/repos/${REPO}/actions/workflows/deploy.yml/runs?branch=main&per_page=5`, {headers})
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
    const runs = (await res.json()).workflow_runs || []
    const done = runs.find(r => r.status === 'completed' && r.conclusion !== 'cancelled')
    if (!done) return notes.push('No finished publish found yet.')
    if (done.conclusion === 'success') notes.push(`The latest publish succeeded (${done.updated_at}).`)
    else problems.push(`The latest publish of the website failed, so recent changes may not be live. Details: ${done.html_url}`)
  } catch (e) {
    notes.push(`Could not read the publish history this time (${e.message}).`)
  }
}

function probeRelay(url) {
  return new Promise(resolve => {
    let ws, done = false
    const finish = ok => { if (done) return; done = true; try { ws.close() } catch {} resolve(ok) }
    const timer = setTimeout(() => finish(false), 10000)
    try {
      ws = new WebSocket(url)
      ws.onopen = () => ws.send(JSON.stringify(['REQ', 'health', {kinds: [1], limit: 1}]))
      ws.onmessage = ev => {
        try { const m = JSON.parse(ev.data); if (m[0] === 'EOSE' || m[0] === 'EVENT') { clearTimeout(timer); finish(true) } } catch {}
      }
      ws.onerror = () => { clearTimeout(timer); finish(false) }
    } catch { clearTimeout(timer); finish(false) }
  })
}

async function checkRelays(list, min, label, what) {
  const results = await Promise.all(list.map(async u => [u, await probeRelay(u) || await probeRelay(u)]))
  const up = results.filter(r => r[1]).map(r => r[0])
  const down = results.filter(r => !r[1]).map(r => r[0].replace('wss://', ''))
  const line = `${label}: ${up.length} of ${list.length} answering` + (down.length ? ` (not answering: ${down.join(', ')})` : '') + '.'
  if (up.length < min) problems.push(`${line} That is too few: ${what}`)
  else notes.push(line)
}

await Promise.all([
  checkSite(),
  checkPublish(),
  checkRelays(PEER_RELAYS, MIN_PEER_RELAYS, 'Public servers people use to find each other', 'people may fail to see or hear each other.'),
  checkRelays(ATTENDANCE_RELAYS, MIN_ATTENDANCE_RELAYS, 'Public servers that keep the attendance record', 'the shared check-in record may not save or load.')
])

const ok = problems.length === 0
const report = [
  ok ? '## ✅ Open Campus is healthy' : '## ⚠️ Open Campus needs attention',
  `Checked ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC.`,
  ...(problems.length ? ['', '**Problems**', ...problems.map(p => `- ${p}`)] : []),
  '', '**Everything checked**', ...notes.map(n => `- ${n}`)
].join('\n')
writeFileSync('health-report.md', report + '\n')
writeFileSync('health-status.txt', ok ? 'ok' : 'problem')
console.log(report)
process.exitCode = ok ? 0 : 1
