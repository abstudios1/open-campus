// ---------------------------------------------------------------------------
//  Check in / check out (attendance)
//
//  - Everyone can press "Check in" when they start work and "Check out" when
//    they finish. Your status and times are shared live with everyone online.
//  - Your own history is saved in YOUR browser (localStorage).
//  - The shared team record (everyone's check-ins, also people who are offline
//    or in another office) is kept on free public relays: see
//    attendance-cloud.js. Both can be downloaded as CSV files.
//  - Everything for this feature lives in this file (plus attendance.css), so
//    it is easy to change or remove.
// ---------------------------------------------------------------------------
import './attendance.css'
import config from './config.js'
import {startCloud} from './attendance-cloud.js'

const MAX_SHIFTS = 1000
const MAX_EVENTS = 2000
const DAY = 86400000

const $ = s => document.querySelector(s)
const fmtTime = t => new Date(t).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
const fmtDate = t => new Date(t).toLocaleDateString([], {weekday: 'short', day: 'numeric', month: 'short'})
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
function fmtDur(ms) {
  const m = Math.max(0, Math.round(ms / 60000))
  const h = Math.floor(m / 60)
  return h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}
const isNum = v => typeof v === 'number' && isFinite(v) && v > 0

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
}

// Time worked inside [from, to) across a list of shifts (an open shift counts up to now).
function workedBetween(shifts, from, to, now = Date.now()) {
  let ms = 0
  for (const s of shifts) {
    const a = Math.max(s.in, from)
    const b = Math.min(s.out ?? now, to)
    if (b > a) ms += b - a
  }
  return ms
}

let state = null

/**
 * Called once, right after joining the campus.
 *   room, campusId, me, others (Map userId -> person), companyName(id),
 *   toast(text), sysMsg(text), onChange() -> refresh the people list
 */
export function initAttendance(opts) {
  const key = `oc-attend:${opts.campusId}`
  const teamKey = `oc-attend-team:${opts.campusId}`
  const mine = load(key, {shifts: []})
  if (!Array.isArray(mine.shifts)) mine.shifts = []
  state = {
    ...opts, key, teamKey, mine,
    team: load(teamKey, []),
    peers: new Map(), // userId -> {in, out, today}
    seenOnline: new Map() // userId -> {name, company} (remember names after people leave)
  }
  attachAttendance(opts.room)
  buildUi()
  refreshAll()

  const extra = new URLSearchParams(location.search).getAll('attrelay')
  startCloud({
    appId: config.appId, campusId: opts.campusId, password: config.campusPassword,
    relays: extra.length ? extra : config.attendanceRelays,
    onUpdate: () => refreshAll()
  }).then(c => {
    state.cloud = c
    // re-share the last few days, so name changes and missed saves catch up
    const recent = new Set(state.mine.shifts.filter(s => s.in > Date.now() - 3 * DAY).map(s => dayKey(s.in)))
    recent.forEach(publishDay)
    refreshAll()
  }).catch(err => console.warn('Shared attendance record unavailable', err))
  setInterval(() => { state.shared.set(publicStatus()); refreshAll() }, 60000)
}

// Called again each time you move to another place (each place is its own
// network room, see enterArea in main.js).
let attachGen = 0
export function attachAttendance(room) {
  const gen = ++attachGen
  state.peers.clear()
  state.shared = room.makeUserState('attend', publicStatus())
  state.shared.set(publicStatus())

  state.shared.onChange((v, {userId, self, removed}) => {
    if (self || gen !== attachGen) return
    if (removed || !v) { state.peers.delete(userId); return refreshAll() }
    const before = state.peers.get(userId)
    const now = {in: isNum(v.in) ? v.in : null, out: isNum(v.out) ? v.out : null, today: isNum(v.today) ? v.today : 0}
    state.peers.set(userId, now)
    const who = person(userId)
    if (now.in && now.in !== before?.in) {
      logTeam(userId, 'in', now.in)
      if (before && who.name) state.sysMsg(`${who.name} checked in`)
    }
    if (!now.in && now.out && now.out !== before?.out) {
      logTeam(userId, 'out', now.out)
      if (before && who.name) state.sysMsg(`${who.name} checked out`)
    }
    refreshAll()
  }, {replay: true})
}

function publishDay(day) {
  if (!state.cloud) return
  const shifts = state.mine.shifts.filter(s => dayKey(s.in) === day)
  state.cloud.publish(day, {name: state.me.name, company: state.companyName(state.me.company), shifts})
    .then(n => { if (!n) console.warn('Attendance not saved to any shared server') })
    .catch(console.warn)
}

function current() {
  const last = state.mine.shifts[state.mine.shifts.length - 1]
  return last && !last.out ? last : null
}

function publicStatus() {
  const cur = current()
  const last = state.mine.shifts[state.mine.shifts.length - 1]
  const today = startOfDay(Date.now())
  return {
    in: cur ? cur.in : null,
    out: !cur && last ? last.out : null,
    today: workedBetween(state.mine.shifts, today, today + DAY)
  }
}

function person(userId) {
  const o = state.others.get(userId)
  if (o?.name) state.seenOnline.set(userId, {name: o.name, company: o.company})
  return state.seenOnline.get(userId) || {name: '', company: ''}
}

function logTeam(userId, type, at) {
  if (state.team.some(e => e.u === userId && e.type === type && e.at === at)) return
  const who = person(userId)
  state.team.push({u: userId, name: who.name || 'Someone', company: state.companyName(who.company), type, at})
  state.team.sort((a, b) => a.at - b.at)
  while (state.team.length > MAX_EVENTS) state.team.shift()
  save(state.teamKey, state.team)
}

function toggle() {
  const cur = current()
  const now = Date.now()
  if (cur) {
    cur.out = now
    state.toast(`Checked out at ${fmtTime(now)} · ${fmtDur(now - cur.in)} this session`)
  } else {
    state.mine.shifts.push({in: now})
    while (state.mine.shifts.length > MAX_SHIFTS) state.mine.shifts.shift()
    state.toast(`Checked in at ${fmtTime(now)}. Have a good day!`)
  }
  save(state.key, state.mine)
  publishDay(dayKey(cur ? cur.in : now))
  logTeam('me', cur ? 'out' : 'in', now)
  state.shared.set(publicStatus())
  refreshAll()
  dispatchEvent(new CustomEvent('oc:attendance', {detail: cur ? 'out' : 'in'}))
}

/** Short status text for the People list, e.g. " · 🟢 In since 09:02". */
export function attendanceLabel(userId) {
  if (!state) return ''
  const s = userId === 'me' ? publicStatus() : state.peers.get(userId)
  if (!s) return ''
  if (s.in) return ` · 🟢 In since ${fmtTime(s.in)}`
  if (s.out && s.out >= startOfDay(Date.now())) return ` · Checked out ${fmtTime(s.out)}`
  return ''
}

// ---------------------------------------------------------------------------
//  UI
// ---------------------------------------------------------------------------
function buildUi() {
  // toolbar button
  const btn = document.createElement('button')
  btn.id = 'btn-attend'
  btn.className = 'pill'
  btn.onclick = toggle
  const toolbar = $('#toolbar')
  const anchor = $('#btn-invite')
  if (anchor && anchor.parentNode === toolbar) toolbar.insertBefore(btn, anchor)
  else toolbar?.append(btn)

  // side tab
  const nav = $('#side nav')
  const side = $('#side')
  if (!nav || !side) return
  const tabBtn = document.createElement('button')
  tabBtn.dataset.tab = 'attendance'
  tabBtn.textContent = 'Attendance'
  nav.append(tabBtn)
  const panel = document.createElement('div')
  panel.id = 'tab-attendance'
  panel.className = 'tab'
  panel.hidden = true
  side.append(panel)

  // Works alongside the app's own tab switching: our panel shows only when our tab is picked.
  nav.addEventListener('click', e => {
    const b = e.target.closest('button')
    if (!b) return
    const ours = b === tabBtn
    panel.hidden = !ours
    if (ours) {
      side.querySelectorAll('.tab').forEach(t => { if (t !== panel) t.hidden = true })
      nav.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === tabBtn))
      renderPanel()
    }
  })
}

function refreshAll() {
  const btn = $('#btn-attend')
  const cur = current()
  if (btn) {
    btn.classList.toggle('attend-in', !!cur)
    btn.classList.toggle('attend-out', !cur)
    btn.textContent = cur ? `Check out · ${fmtDur(Date.now() - cur.in)}` : 'Check in'
    btn.title = cur ? `Checked in since ${fmtTime(cur.in)}. Click to check out.` : 'Start your work day'
  }
  const panel = $('#tab-attendance')
  if (panel && !panel.hidden) renderPanel()
  state.onChange?.()
}

function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}

function renderPanel() {
  const panel = $('#tab-attendance')
  if (!panel) return
  const scroll = panel.scrollTop
  panel.innerHTML = ''
  const now = Date.now()
  const today = startOfDay(now)
  const cur = current()

  // --- me
  const card = el('div', 'att-card' + (cur ? ' in' : ''))
  card.append(el('div', 'att-status', cur ? `🟢 Checked in since ${fmtTime(cur.in)}` : '⚪ Not checked in'))
  card.append(el('div', 'att-sub', `Worked today: ${fmtDur(workedBetween(state.mine.shifts, today, today + DAY, now))}`))
  const big = el('button', 'primary att-big', cur ? 'Check out' : 'Check in')
  big.onclick = toggle
  card.append(big)
  panel.append(card)

  renderTeamRecord(panel, now)

  // --- team, live
  panel.append(el('h4', 'att-h', 'Online right now'))
  const rows = []
  for (const [id, o] of state.others) {
    if (!o.name) continue
    const s = state.peers.get(id)
    let status = 'Not checked in', cls = 'none', sort = 2
    if (s?.in) { status = `In since ${fmtTime(s.in)}`; cls = 'in'; sort = 0 }
    else if (s?.out && s.out >= today) { status = `Out at ${fmtTime(s.out)}`; cls = 'out'; sort = 1 }
    if (!s) status = 'Status unknown (older app version)'
    const worked = s?.today ? ` · ${fmtDur(s.today)} today` : ''
    rows.push({sort, name: o.name, company: state.companyName(o.company), status: status + worked, cls})
  }
  if (!rows.length) panel.append(el('p', 'att-empty', 'Nobody else is online right now.'))
  rows.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
  for (const r of rows) {
    const row = el('div', 'att-row')
    row.append(el('span', 'att-dot ' + r.cls))
    const meta = el('div', 'att-meta')
    meta.append(el('div', 'att-name', r.name), el('div', 'att-sub', `${r.company} · ${r.status}`))
    row.append(meta)
    panel.append(row)
  }

  // --- what this browser saw today
  const seen = state.team.filter(e => e.at >= today && e.u !== 'me')
  if (seen.length && !state.cloud) {
    panel.append(el('h4', 'att-h', 'Seen today'))
    for (const e of seen.slice(-30).reverse()) {
      panel.append(el('div', 'att-log', `${fmtTime(e.at)}  ${e.name} checked ${e.type}`))
    }
  }

  // --- my history (last 14 days with time)
  panel.append(el('h4', 'att-h', 'My last 14 days'))
  let any = false
  for (let i = 0; i < 14; i++) {
    const from = today - i * DAY
    const ms = workedBetween(state.mine.shifts, from, from + DAY, now)
    if (!ms) continue
    any = true
    const sh = state.mine.shifts.filter(s => s.in < from + DAY && (s.out ?? now) > from)
    const row = el('div', 'att-day')
    row.append(el('span', '', i === 0 ? 'Today' : fmtDate(from)))
    row.append(el('span', 'att-times', sh.map(s => `${fmtTime(s.in)}–${s.out ? fmtTime(s.out) : 'now'}`).join(', ')))
    row.append(el('b', '', fmtDur(ms)))
    panel.append(row)
  }
  if (!any) panel.append(el('p', 'att-empty', 'No check-ins yet.'))

  // --- downloads
  const dl = el('div', 'att-dl')
  const b1 = el('button', 'pill', 'Download my history')
  b1.onclick = downloadMine
  const b2 = el('button', 'pill', 'Download team record')
  b2.onclick = downloadTeam
  dl.append(b1, b2)
  panel.append(dl)
  panel.append(el('p', 'att-note', state.cloud
    ? 'The team record is kept free on public servers (encrypted with your campus settings). They usually keep data for a long time ' +
      'but promise nothing, so download a copy now and then.'
    : 'Saved only in this browser on this computer. Others see your status only while you are both online. Download a copy now and then.'))
  panel.scrollTop = scroll
}

// ---------------------------------------------------------------------------
//  CSV downloads (open in Excel or Google Sheets)
// ---------------------------------------------------------------------------
const csvCell = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v)
function download(name, rows) {
  const blob = new Blob(['﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')], {type: 'text/csv'})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function downloadMine() {
  const rows = [['Name', 'Date', 'Check in', 'Check out', 'Hours']]
  for (const s of state.mine.shifts) {
    rows.push([state.me.name, dayKey(s.in), fmtTime(s.in), s.out ? fmtTime(s.out) : '(still in)',
      ((((s.out ?? Date.now()) - s.in) / 3600000)).toFixed(2)])
  }
  download(`attendance-${state.me.name || 'me'}-${dayKey(Date.now())}.csv`, rows)
}

function downloadTeam() {
  if (state.cloud) {
    const rows = [['Date', 'Name', 'Company', 'Check in', 'Check out', 'Hours']]
    const recs = state.cloud.records().sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name))
    for (const r of recs) for (const s of r.shifts) {
      rows.push([r.day, r.name, r.company, fmtTime(s.in), s.out ? fmtTime(s.out) : '(still in)', (((s.out ?? Date.now()) - s.in) / 3600000).toFixed(2)])
    }
    return download(`team-attendance-${dayKey(Date.now())}.csv`, rows)
  }
  const rows = [['Date', 'Time', 'Name', 'Company', 'Action']]
  for (const e of state.team) {
    const name = e.u === 'me' ? state.me.name : e.name
    const company = e.u === 'me' ? state.companyName(state.me.company) : e.company
    rows.push([dayKey(e.at), fmtTime(e.at), name, company, e.type === 'in' ? 'Check in' : 'Check out'])
  }
  download(`team-attendance-${dayKey(Date.now())}.csv`, rows)
}

// ---------------------------------------------------------------------------
//  Shared team record: one day at a time
// ---------------------------------------------------------------------------
function renderTeamRecord(panel, now) {
  const head = el('div', 'att-head')
  head.append(el('h4', 'att-h', 'Team record'))
  if (!state.cloud) {
    panel.append(head)
    panel.append(el('p', 'att-empty', 'Connecting to the shared record…'))
    return
  }
  const recs = state.cloud.records().filter(r => r.shifts.length)
  const days = [...new Set([dayKey(now), ...recs.map(r => r.day)])].sort().reverse().slice(0, 31)
  if (!days.includes(state.viewDay)) state.viewDay = days[0]
  const pick = el('select', 'att-pick')
  for (const d of days) {
    const t = new Date(d + 'T12:00').getTime()
    pick.add(new Option(d === dayKey(now) ? 'Today' : fmtDate(t), d))
  }
  pick.value = state.viewDay
  pick.onchange = () => { state.viewDay = pick.value; renderPanel() }
  head.append(pick)
  panel.append(head)

  const rows = recs.filter(r => r.day === state.viewDay)
    .map(r => {
      const open = r.shifts.find(s => !s.out)
      const ms = r.shifts.reduce((t, s) => t + ((s.out ?? now) - s.in), 0)
      return {...r, open, ms}
    })
    .sort((a, b) => (b.open ? 1 : 0) - (a.open ? 1 : 0) || a.name.localeCompare(b.name))
  if (!rows.length) panel.append(el('p', 'att-empty', state.cloud.status().loaded ? 'No check-ins on this day yet.' : 'Loading…'))
  for (const r of rows) {
    const row = el('div', 'att-row')
    row.append(el('span', 'att-dot ' + (r.open ? 'in' : 'out')))
    const meta = el('div', 'att-meta')
    const times = r.shifts.map(s => `${fmtTime(s.in)}–${s.out ? fmtTime(s.out) : 'now'}`).join(', ')
    meta.append(el('div', 'att-name', r.name + (r.mine ? ' (you)' : '')), el('div', 'att-sub', `${r.company ? r.company + ' · ' : ''}${times}`))
    row.append(meta, el('b', 'att-total', fmtDur(r.ms)))
    panel.append(row)
  }
  const st = state.cloud.status()
  panel.append(el('div', 'att-conn', `Shared record: connected to ${st.connected} of ${st.total} free servers`))
}
