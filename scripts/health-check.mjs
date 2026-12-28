// Open Campus health check.
// Confirms the live site loads, the latest publish succeeded, and the free
// public servers the app relies on are reachable. Runs on a schedule from
// .github/workflows/health.yml; you can also run it yourself:
//   node scripts/health-check.mjs
// It writes a plain-language report to health-report.md and exits with code 1
// when something needs attention.
import {readFileSync, writeFileSync} from 'node:fs'

const SITE = process.env.SITE_URL || 'https://abstudios1.github.io/open-campus/'
const REPO = process.env.GITHUB_REPOSITORY || 'abstudios1/open-campus'
const TOKEN = process.env.GITHUB_TOKEN || ''

// The servers the app really uses, worked out the same way the app does:
// config.relayUrls if set, otherwise the 5 that Trystero picks from its
// built-in list for this appId. Shared-record servers come from src/relays.js.
import config from '../src/config.js'
import {SAVE_RELAYS} from '../src/relays.js'
import {defaultRelayUrls} from '@trystero-p2p/nostr'
import {getRelays} from '@trystero-p2p/core'
import {generateSecretKey, finalizeEvent} from 'nostr-tools/pure'
import {secretLogin} from '../src/turn.js'
import {probeTurn, diagnose} from './turn-probe.mjs'
const PEER_RELAYS = config.relayUrls?.length ? config.relayUrls : getRelays({appId: config.appId}, defaultRelayUrls, 5, true)
const ATTENDANCE_RELAYS = config.attendanceRelays?.length ? config.attendanceRelays : SAVE_RELAYS
// Alert when fewer than this many still answer.
const MIN_PEER_RELAYS = Math.min(3, PEER_RELAYS.length)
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

// A real test, not just "is it switched on": send a message through the
// relay and check it comes back, the way the app uses it. Finding each other
// uses short-lived messages (kinds 20000-29999, never stored); saved records
// use kind 30078 (stored).
function probeRelay(url, kind) {
  return new Promise(resolve => {
    const topic = 'oc-health-' + Math.random().toString(36).slice(2)
    const ev = finalizeEvent({kind, created_at: Math.floor(Date.now() / 1000), tags: [['x', topic], ['d', topic]], content: 'health check'}, generateSecretKey())
    let sub, pub, done = false
    const finish = ok => {
      if (done) return
      done = true
      clearTimeout(timer)
      for (const ws of [sub, pub]) try { ws?.close() } catch {}
      resolve(ok)
    }
    const timer = setTimeout(() => finish(false), 12000)
    try {
      sub = new WebSocket(url)
      sub.onopen = () => sub.send(JSON.stringify(['REQ', 'h', {kinds: [kind], '#x': [topic], since: ev.created_at - 60}]))
      sub.onmessage = m => {
        let d
        try { d = JSON.parse(m.data) } catch { return }
        if (d[0] === 'EOSE' && !pub) {
          // subscribed: now publish from a second connection, like another person
          pub = new WebSocket(url)
          pub.onopen = () => pub.send(JSON.stringify(['EVENT', ev]))
          pub.onmessage = r => { try { const x = JSON.parse(r.data); if (x[0] === 'OK' && x[2] === false) finish(false) } catch {} }
          pub.onerror = () => finish(false)
        } else if (d[0] === 'EVENT' && d[2]?.id === ev.id) finish(true)
        else if (d[0] === 'CLOSED') finish(false)
      }
      sub.onerror = () => finish(false)
    } catch { finish(false) }
  })
}

async function checkRelays(list, kind, min, label, what) {
  const results = await Promise.all(list.map(async u => [u, await probeRelay(u, kind) || await probeRelay(u, kind)]))
  const up = results.filter(r => r[1]).map(r => r[0])
  const down = results.filter(r => !r[1]).map(r => r[0].replace('wss://', ''))
  const line = `${label}: ${up.length} of ${list.length} passing a real send-and-receive test` + (down.length ? ` (failing: ${down.join(', ')})` : '') + '.'
  if (up.length < min) problems.push(`${line} That is too few: ${what}`)
  else notes.push(line)
}

// Spare servers: which other relays from Trystero's list also pass, so a
// failing one can be swapped for a working one (config.relayUrls).
async function checkSpares() {
  const spare = defaultRelayUrls.filter(u => !PEER_RELAYS.includes(u))
  const ok = (await Promise.all(spare.map(async u => (await probeRelay(u, 24242)) && u))).filter(Boolean)
  notes.push(`Spare servers that also pass (can replace a failing one): ${ok.length ? ok.map(u => u.replace('wss://', '')).join(', ') : 'none'}.`)
}

// The relay server (TURN) that carries a call when two people can't connect
// directly. A real test: ask each address for a relay route with the login the
// app would use (worked out the same way as src/turn.js does). One working
// address is enough for calls to get through.
const turnUrls = s => [].concat(s?.urls || []).filter(u => /^turns?:/i.test(u))
async function relayAddresses() {
  const list = [] // {url, login}
  for (const s of config.turnServers || []) for (const url of turnUrls(s)) list.push({url, login: s})
  let got = 0
  if (config.turnCredentialsUrl) {
    try {
      const body = await (await get(config.turnCredentialsUrl)).json()
      for (const s of Array.isArray(body) ? body : body?.iceServers || []) for (const url of turnUrls(s)) { list.push({url, login: s}); got++ }
      if (!got) throw new Error('it answered without any relay server')
    } catch (e) {
      problems.push(`The address that hands out relay logins is not working: ${e.name === 'AbortError' ? 'it took too long to answer' : e.message}. Calls that need the relay may fail.`)
    }
  }
  const ss = config.turnSharedSecret
  if (!got && ss?.secret && ss.urls?.length) {
    const login = await secretLogin(ss.secret, 1)
    for (const url of turnUrls(ss)) list.push({url, login})
  }
  return list
}
async function checkTurn() {
  const list = await relayAddresses()
  if (!list.length) return notes.push('No relay server is set up: calls connect directly only, which some mobile and office networks block (see "Strict networks" in the README).')
  const results = await Promise.all(list.map(async ({url, login}) => {
    let r = await probeTurn(url, login)
    if (!r.ok) r = await probeTurn(url, login)
    return [url, r]
  }))
  const up = results.filter(r => r[1].ok)
  const down = results.filter(r => !r[1].ok).map(r => `${r[0]} (${r[1].error})`)
  const line = `Relay server for calls that cannot connect directly: ${up.length} of ${results.length} addresses gave a relay route` + (down.length ? ` (failing: ${down.join('; ')})` : '') + '.'
  if (up.length) return notes.push(line)
  // Nothing answered: is it the relay, or the network this check runs on?
  const why = await diagnose(list.map(x => x.url))
  const detail = ` Details: ${why.lines.join('; ')}.`
  if (why.networkOk) problems.push(`${line} People on mobile data or strict office Wi-Fi may not hear each other until it is back.${detail}`)
  else notes.push(`${line} The network this check runs on was failing too, so this says nothing about the relay.${detail}`)
}

// Result of scripts/check-meet-live.cjs, which the workflow runs just before
// this (two real browsers on the live site). Absent when run by hand.
function checkMeeting() {
  const read = f => { try { return readFileSync(f, 'utf8').trim() } catch { return '' } }
  const status = read('meet-status.txt')
  if (!status) return
  const lines = read('meet.txt').split('\n').filter(l => /^(PASS|FAIL) /.test(l))
  if (status === 'ok') notes.push(`Two test visitors opened the live site: ${lines.filter(l => /they /.test(l)).map(l => l.slice(5)).join(', ')}.`)
  else problems.push(`Two test visitors on the live site could not connect to each other: ${lines.filter(l => l.startsWith('FAIL')).map(l => l.slice(5)).join(', ') || 'the test stopped early'}.`)
}

checkMeeting()
await Promise.all([
  checkSpares(),
  checkTurn(),
  checkSite(),
  checkPublish(),
  checkRelays(PEER_RELAYS, 24242, MIN_PEER_RELAYS, 'Public servers people use to find each other', 'people may fail to see or hear each other.'),
  checkRelays(ATTENDANCE_RELAYS, 30078, MIN_ATTENDANCE_RELAYS, 'Public servers that keep the attendance record', 'the shared check-in record may not save or load.')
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
