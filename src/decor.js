// ---------------------------------------------------------------------------
//  Decorate mode: place, move, recolour and remove objects in a place, change
//  its floor (offices) or season (plazas), and leave notes, signs and links.
//
//  Who may decorate is set in config.js (`decorating`). Changes are:
//  - shared at once with everyone in the same place (peer to peer),
//  - kept in your browser, so they survive a reload,
//  - saved to the same free public relays as the team attendance record, so
//    people who were offline see them later too (encrypted with the campus key).
//  If two people change the same place at the same moment, the latest change
//  wins.
//
//  The objects themselves and the placement rules are in decor-items.js.
//  Everything for this feature lives in these two files plus decor.css.
// ---------------------------------------------------------------------------
import './decor.css'
import config from './config.js'
import {PALETTE} from './render.js'
import {
  ITEMS, CATEGORIES, TINTS, THEMES, MAX_ITEMS, TILE, placeProblem, itemAt, setDecor, indexDecor,
  drawItem, tintOf, themeGroup, defaultTheme, cleanItem, cleanUrl,
  customRooms, inRoom, itemInRoom, roomOfItem, setRooms, cleanRooms, zoneTitle,
  ROOM_FLOORS, CARPET_COLORS, WALL_COLORS, WALL_NAMES
} from './decor-items.js'

const $ = s => document.querySelector(s)
const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}

const isOffice = id => config.companies.some(c => c.id === id)

/** Who may decorate the place `mapId`, if they say they are from `company`. */
export function canDecorate(mapId, company) {
  const rules = config.decorating || {}
  const rule = isOffice(mapId) ? rules.offices ?? 'members' : rules.plaza ?? 'everyone'
  if (rule === 'everyone') return true
  if (rule === 'members') return isOffice(mapId) && company === mapId
  return false
}

/** Who may rename, recolour and decorate the private offices (custom rooms). */
export function canDecorateRooms(mapId, company) {
  const rule = (config.decorating || {}).rooms ?? 'everyone'
  if (rule === 'everyone') return true
  if (rule === 'members') return company === mapId
  return false
}

// Everything outside the custom rooms, as text, to check that someone who may
// only change rooms did not change anything else.
function outsideRooms(map, items) {
  return items.filter(d => !roomOfItem(map, d)).map(d => JSON.stringify(d)).sort().join('|')
}

function whyNot(mapId) {
  const rules = config.decorating || {}
  if (isOffice(mapId)) {
    if ((rules.offices ?? 'members') === 'nobody') return 'Decorating offices is turned off'
    const c = config.companies.find(c => c.id === mapId)
    return `Only people from ${c?.name || 'this company'} can decorate this office`
  }
  return 'Decorating the plaza is turned off'
}

// ---------------------------------------------------------------------------
export function createDecor({maps, hooks, campusId, me, toast, onRepaint}) {
  const storeKey = `oc-decor:${campusId}`
  let store = {}
  try { store = JSON.parse(localStorage.getItem(storeKey)) || {} } catch {}
  if (typeof store !== 'object' || Array.isArray(store)) store = {}
  const built = new Set()
  const save = () => { try { localStorage.setItem(storeKey, JSON.stringify(store)) } catch {} }

  // apply saved decorations when a map is first built (see world.js)
  hooks.onBuild = map => {
    built.add(map.id)
    const rec = store[map.id]
    if (rec) setDecor(map, rec.items, rec.theme, rec.rooms)
  }

  // A layout from someone else (or the cloud). Newest wins.
  function applyRecord(mapId, rec) {
    if (!rec || typeof rec !== 'object' || !Number.isFinite(rec.v) || rec.v > Date.now() + 86400000) return false
    if (!(mapId in maps) || !Array.isArray(rec.items)) return false
    if (rec.v <= (store[mapId]?.v || 0)) return false
    const items = rec.items.slice(0, MAX_ITEMS).map(cleanItem).filter(Boolean)
    const theme = typeof rec.theme === 'string' ? rec.theme : ''
    if (!canDecorate(mapId, rec.co)) {
      // someone who may only change the private offices: nothing else may differ
      const map = maps[mapId]
      if (!customRooms(map).length || !canDecorateRooms(mapId, rec.co)) return false
      if ((THEMES[themeGroup(map)][theme] ? theme : defaultTheme(map)) !== map.theme) return false
      if (outsideRooms(map, items) !== outsideRooms(map, map.decor)) return false
    }
    const map0 = maps[mapId]
    const rooms = cleanRooms(map0, rec.rooms)
    store[mapId] = {v: rec.v, items, theme, rooms, co: String(rec.co || '').slice(0, 64), by: String(rec.by || '').slice(0, 24)}
    save()
    if (built.has(mapId)) {
      const map = maps[mapId]
      if (held && mapId === me.map) held = null // someone else changed it under us
      setDecor(map, items, theme, rooms)
      onRepaint(mapId)
      if (mapId === me.map) refreshPanel()
    }
    return true
  }

  // --- saving & sharing our own changes ------------------------------------
  let room = null
  let action = null
  let sendTimer = null
  const undo = []

  function snapshot(map) {
    return {items: map.decor.map(d => ({...d})), theme: map.theme, rooms: JSON.parse(JSON.stringify(map.rooms || {}))}
  }

  function commit(map, {pushUndo = true, before} = {}) {
    if (pushUndo && before) { undo.push(before); if (undo.length > 40) undo.shift() }
    const v = Math.max(Date.now(), (store[map.id]?.v || 0) + 1)
    store[map.id] = {v, items: map.decor.map(d => ({...d})), theme: map.theme, rooms: map.rooms || {}, co: me.company, by: me.name}
    save()
    onRepaint(map.id)
    clearTimeout(sendTimer)
    sendTimer = setTimeout(() => share(map.id), 250)
    cloudSoon(map.id)
    setStatus('Saved · shared with everyone here')
    refreshPanel()
  }

  const payload = id => ({m: id, ...store[id]})

  function share(id) {
    if (!action || id !== me.map || !store[id]) return
    action.send(payload(id)).catch(() => {})
  }

  const recent = new Map()
  function allow(userId) {
    const now = Date.now()
    const list = (recent.get(userId) || []).filter(t => now - t < 5000)
    list.push(now)
    recent.set(userId, list)
    return list.length <= 12
  }

  function attach(rm) {
    room = rm
    action = rm.makeAction('decor')
    action.onMessage((data, {userId}) => {
      if (room !== rm || !allow(userId) || !data || data.m !== me.map) return
      applyRecord(data.m, data)
    })
    undo.length = 0
    cancelHold()
    refreshPanel()
  }

  // someone new arrived in our place: give them our version of it
  function peerReady(userId) {
    const id = me.map
    if (action && store[id]) action.send(payload(id), {target: userId}).catch(() => {})
  }

  // --- cloud (free public relays, like the attendance record) ---------------
  let cloud = null
  const cloudTimers = new Map()
  function cloudSoon(id) {
    clearTimeout(cloudTimers.get(id))
    cloudTimers.set(id, setTimeout(async () => {
      if (!cloud || !store[id]) return
      try {
        const ok = await cloud.publish(id, payload(id))
        setStatus(ok ? 'Saved for everyone' : 'Saved here and shared with people online')
      } catch { setStatus('Saved here and shared with people online') }
    }, 2500))
  }

  async function startCloud() {
    try {
      const {startDecorCloud} = await import('./decor-cloud.js')
      const extra = new URLSearchParams(location.search).getAll('attrelay')
      cloud = await startDecorCloud({
        appId: config.appId, campusId, password: config.campusPassword,
        relays: extra.length ? extra : config.decorRelays?.length ? config.decorRelays : config.attendanceRelays,
        onRecord: (mapId, rec) => applyRecord(mapId, rec)
      })
    } catch (err) {
      console.warn('Shared decorations unavailable', err)
    }
  }

  // ---------------------------------------------------------------------------
  //  The Decorate panel
  // ---------------------------------------------------------------------------
  let active = false
  let mode = 'place' // place | move | erase | edit
  let selected = 'plant'
  let color = 0
  let cat = 'plants'
  let hover = null // {x, y}
  let held = null // {d, from} while moving an object

  const btn = el('button', 'round')
  btn.id = 'btn-decor'
  btn.title = 'Decorate this place'
  btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M18.4 3.6a2 2 0 0 1 2.8 2.8L12 15.6 8.4 12z"/><path d="M8.4 12C5 12 4 14.5 4 16.5S3 20 3 20s5 .5 7-1.5 1.6-4.9 1.6-4.9"/></svg>'
  btn.onclick = () => (active ? close() : open())
  const toolbar = $('#toolbar')
  const anchor = $('#btn-away')
  if (anchor?.parentNode === toolbar) toolbar.insertBefore(btn, anchor)
  else toolbar?.append(btn)

  const panel = el('div')
  panel.id = 'decor-panel'
  panel.hidden = true
  $('#app')?.append(panel)

  let statusText = ''
  function setStatus(t) {
    statusText = t
    const s = panel.querySelector('.dc-status')
    if (s) s.textContent = t
  }

  // What you may change where you stand: the whole place, or only the
  // private office (custom room) you are in.
  const roomHere = () => customRooms(maps[me.map]).find(z => inRoom(z, me.x, me.y)) || null
  function scope() {
    const z = roomHere()
    if (canDecorate(me.map, me.company)) return {all: true, room: z}
    if (z && canDecorateRooms(me.map, me.company)) return {all: false, room: z}
    return null
  }
  function noScopeText() {
    const map = maps[me.map]
    const rooms = customRooms(map)
    if (rooms.length && canDecorateRooms(me.map, me.company)) {
      return `Walk into one of the private offices (${rooms.map(zoneTitle).join(', ')}) to decorate it`
    }
    return whyNot(me.map)
  }
  // null if you may change object d here, otherwise why not
  function outOfScope(map, d) {
    const sc = scope()
    if (!sc) return noScopeText()
    if (sc.all || itemInRoom(sc.room, d)) return null
    return `Here you can only change things inside ${zoneTitle(sc.room)}`
  }

  function open() {
    if (!scope()) { toast(noScopeText()); return }
    active = true
    btn.classList.add('active')
    panel.hidden = false
    statusText = store[me.map]?.by ? `Last changed by ${store[me.map].by}` : ''
    refreshPanel()
  }

  function close() {
    cancelHold()
    active = false
    hover = null
    btn.classList.remove('active')
    panel.hidden = true
  }

  function cancelHold() {
    if (!held) return
    const map = maps[held.mapId]
    if (map && !placeProblem(map, held.d.k, held.from.x, held.from.y)) {
      map.decor.push(held.d)
      indexDecor(map)
      onRepaint(map.id)
    }
    held = null
  }

  function thumb(k) {
    const it = ITEMS[k]
    const c = document.createElement('canvas')
    const over = 24
    c.width = it.w * TILE + 8
    c.height = it.h * TILE + over
    const ctx = c.getContext('2d')
    drawItem(ctx, maps[me.map], {k, x: 0, y: 0, c: color, t: it.kind === 'sign' ? 'Hello' : ''}, PALETTE, 4, over)
    return c
  }

  function refreshPanel() {
    if (!active) return
    const map = maps[me.map]
    const sc = scope()
    if (!sc) { close(); toast(noScopeText()); return }
    panel.innerHTML = ''

    const head = el('div', 'dc-head')
    const title = el('div')
    if (sc.all) title.append(el('div', 'dc-title', 'Decorate'), el('div', 'dc-sub', map.name))
    else title.append(el('div', 'dc-title', `Decorate ${zoneTitle(sc.room)}`), el('div', 'dc-sub', 'Anyone can decorate this office'))
    const x = el('button', 'dc-x', '✕')
    x.title = 'Done'
    x.onclick = close
    head.append(title, x)
    panel.append(head)

    // tools
    const tools = el('div', 'dc-tools')
    for (const [m, label, tip] of [
      ['place', 'Place', 'Click the map to place the selected object'],
      ['move', 'Move', 'Click an object to pick it up, then click where it should go'],
      ['erase', 'Remove', 'Click an object to remove it (right-click also works)'],
      ['edit', 'Edit text', 'Click a notice board, sign or link to change its text']
    ]) {
      const b = el('button', 'dc-tool' + (mode === m ? ' on' : ''), label)
      b.title = tip
      b.onclick = () => { cancelHold(); mode = m; refreshPanel() }
      tools.append(b)
    }
    const u = el('button', 'dc-tool', '↶ Undo')
    u.disabled = !undo.length
    u.onclick = doUndo
    tools.append(u)
    panel.append(tools)

    // categories and objects
    const cats = el('div', 'dc-cats')
    for (const [id, label] of CATEGORIES) {
      const b = el('button', 'dc-cat' + (cat === id ? ' on' : ''), label)
      b.onclick = () => { cat = id; refreshPanel() }
      cats.append(b)
    }
    panel.append(cats)

    const grid = el('div', 'dc-grid')
    for (const [k, it] of Object.entries(ITEMS)) {
      if (it.cat !== cat) continue
      const b = el('button', 'dc-item' + (selected === k && mode === 'place' ? ' on' : ''))
      b.title = it.name + (it.layer === 'wall' ? ' (goes on a wall)' : '')
      b.append(thumb(k), el('span', null, it.name))
      b.onclick = () => { cancelHold(); selected = k; mode = 'place'; refreshPanel() }
      grid.append(b)
    }
    panel.append(grid)

    // colours, for objects that can be recoloured
    if (ITEMS[selected]?.tint && mode === 'place') {
      const row = el('div', 'dc-colors')
      row.append(el('span', 'dc-label', 'Colour'))
      TINTS.forEach((t, i) => {
        const b = el('button', 'dc-swatch' + (color === i ? ' on' : ''))
        b.style.background = t || map.color
        b.title = i ? '' : 'Company colour'
        b.onclick = () => { color = i; refreshPanel() }
        row.append(b)
      })
      panel.append(row)
    }

    if (sc.room) panel.append(roomSection(map, sc.room))

    // floor / season of the whole place
    const look = el('label', 'dc-look')
    look.append(el('span', 'dc-label', map.kind === 'plaza' ? 'Season' : 'Floor'))
    const sel = el('select')
    for (const [id, t] of Object.entries(THEMES[themeGroup(map)])) sel.add(new Option(t.name, id))
    sel.value = map.theme || defaultTheme(map)
    sel.onchange = () => {
      const before = snapshot(map)
      map.theme = sel.value
      commit(map, {before})
    }
    look.append(sel)
    if (sc.all) panel.append(look)

    const foot = el('div', 'dc-foot')
    const reset = el('button', 'dc-tool', sc.all ? 'Reset to default' : 'Reset this room')
    const clear = el('button', 'dc-tool', sc.all ? 'Clear all' : 'Clear this room')
    if (!sc.all) {
      const z = sc.room
      reset.onclick = () => {
        if (!confirm(`Put ${zoneTitle(z)} back as it was (name, colours and objects)? This changes it for everyone.`)) return
        const before = snapshot(map)
        cancelHold()
        const rooms = {...map.rooms}
        delete rooms[z.name]
        setDecor(map, [...map.decor.filter(d => !itemInRoom(z, d)), ...map.defaultDecor.filter(d => itemInRoom(z, d))], map.theme, rooms)
        commit(map, {before})
      }
      clear.onclick = () => {
        if (!confirm(`Remove every object from ${zoneTitle(z)}? This changes it for everyone. You can undo.`)) return
        const before = snapshot(map)
        cancelHold()
        setDecor(map, map.decor.filter(d => !itemInRoom(z, d)), map.theme, map.rooms)
        commit(map, {before})
      }
    } else reset.onclick = () => {
      if (!confirm(`Put back the original decorations of ${map.name}? This changes it for everyone.`)) return
      const before = snapshot(map)
      cancelHold()
      setDecor(map, map.defaultDecor, defaultTheme(map), {})
      commit(map, {before})
      toast('Original decorations are back')
    }
    if (sc.all) clear.onclick = () => {
      if (!confirm(`Remove every decoration from ${map.name}? This changes it for everyone. You can undo.`)) return
      const before = snapshot(map)
      cancelHold()
      setDecor(map, [], map.theme, map.rooms)
      commit(map, {before})
    }
    const done = el('button', 'dc-done', 'Done')
    done.onclick = close
    foot.append(reset, clear, done)
    panel.append(foot)

    panel.append(el('div', 'dc-hint', hintText()))
    panel.append(el('div', 'dc-status', statusText || `${map.decor.length} objects here`))
  }

  // Name, floor and wall colour of the private office you stand in.
  function roomSection(map, z) {
    const box = el('div', 'dc-room')
    const cur = map.rooms?.[z.name] || {}
    const change = fn => {
      const before = snapshot(map)
      const rooms = JSON.parse(JSON.stringify(map.rooms || {}))
      rooms[z.name] = {...(rooms[z.name] || {})}
      fn(rooms[z.name])
      setRooms(map, rooms)
      commit(map, {before})
    }
    box.append(el('div', 'dc-room-h', 'This office'))

    const nameRow = el('label', 'dc-look')
    nameRow.append(el('span', 'dc-label', 'Name'))
    const input = el('input')
    input.maxLength = 24
    input.value = zoneTitle(z)
    input.placeholder = z.name
    input.onkeydown = e => { if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { input.value = zoneTitle(z); input.blur() } }
    input.onchange = () => {
      const n = input.value.trim().slice(0, 24)
      if (n === zoneTitle(z)) return
      change(r => { if (n && n !== z.name) r.n = n; else delete r.n })
      toast(n ? `Renamed to ${n}` : `Name set back to ${z.name}`)
    }
    nameRow.append(input)
    box.append(nameRow)

    const floorRow = el('label', 'dc-look')
    floorRow.append(el('span', 'dc-label', 'Floor'))
    const fsel = el('select')
    fsel.add(new Option('As built', ''))
    for (const [id, name] of Object.entries(ROOM_FLOORS)) fsel.add(new Option(name, id))
    fsel.value = cur.f || ''
    fsel.onchange = () => change(r => { if (fsel.value) r.f = fsel.value; else delete r.f })
    floorRow.append(fsel)
    box.append(floorRow)

    if (cur.f === '=') {
      const row = el('div', 'dc-colors')
      row.append(el('span', 'dc-label', 'Carpet'))
      CARPET_COLORS.forEach((c, i) => {
        const b = el('button', 'dc-swatch' + ((cur.c ?? 0) === i ? ' on' : ''))
        b.style.background = c
        b.onclick = () => change(r => { r.c = i })
        row.append(b)
      })
      box.append(row)
    }

    const wallRow = el('div', 'dc-colors')
    wallRow.append(el('span', 'dc-label', 'Walls'))
    WALL_COLORS.forEach((c, i) => {
      const b = el('button', 'dc-swatch' + ((cur.w || 0) === i ? ' on' : ''))
      b.style.background = c || '#2c3f5f'
      b.title = WALL_NAMES[i]
      b.onclick = () => change(r => { if (i) r.w = i; else delete r.w })
      wallRow.append(b)
    })
    box.append(wallRow)
    return box
  }

  function hintText() {
    if (mode === 'move') return held ? 'Click where it should go. Esc puts it back.' : 'Click an object to pick it up.'
    if (mode === 'erase') return 'Click an object to remove it.'
    if (mode === 'edit') return 'Click a notice board, sign or link kiosk to change it.'
    return 'Click the map to place it. Right-click removes. Esc closes.'
  }

  function doUndo() {
    const snap = undo.pop()
    if (!snap) return
    const map = maps[me.map]
    cancelHold()
    setDecor(map, snap.items, snap.theme, snap.rooms)
    commit(map, {pushUndo: false})
  }

  function askContent(k, d = {}) {
    const it = ITEMS[k]
    if (it.kind === 'note') {
      const t = prompt('What should the notice board say? (people see it when they walk up to it)', d.t || '')
      return t == null ? null : {t: t.slice(0, 280)}
    }
    if (it.kind === 'sign') {
      const t = prompt('Text on the sign (short)', d.t || '')
      return t == null ? null : {t: t.slice(0, 32)}
    }
    if (it.kind === 'link') {
      const raw = prompt('Link to open (for example a document, calendar or meeting page)', d.u || 'https://')
      if (raw == null) return null
      const url = cleanUrl(/^https?:\/\//i.test(raw.trim()) ? raw : 'https://' + raw.trim())
      if (!url) { toast('That link does not look right'); return null }
      const t = prompt('Short name for the link (optional)', d.t || '')
      return {u: url, t: (t || '').slice(0, 40)}
    }
    return {}
  }

  function removeItem(map, d) {
    const before = snapshot(map)
    map.decor = map.decor.filter(x => x !== d)
    indexDecor(map)
    commit(map, {before})
  }

  // Click on the map while decorating. Returns true if handled.
  function click(tx, ty) {
    const map = maps[me.map]
    if (!active) return clickInteractive(map, tx, ty)
    if (mode === 'place') {
      const k = selected
      const bad = outOfScope(map, {k, x: tx, y: ty}) || placeProblem(map, k, tx, ty)
      if (bad) { toast(bad); return true }
      const extra = askContent(k)
      if (!extra) return true
      const before = snapshot(map)
      const d = cleanItem({k, x: tx, y: ty, c: color, ...extra})
      if (!d) return true
      map.decor.push(d)
      indexDecor(map)
      commit(map, {before})
      return true
    }
    if (mode === 'move') {
      if (!held) {
        const d = itemAt(map, tx, ty)
        if (!d) return true
        const no = outOfScope(map, d)
        if (no) { toast(no); return true }
        held = {d, mapId: map.id, from: {x: d.x, y: d.y}, before: snapshot(map)}
        map.decor = map.decor.filter(x => x !== d)
        indexDecor(map)
        onRepaint(map.id)
        refreshPanel()
        return true
      }
      const bad = outOfScope(map, {...held.d, x: tx, y: ty}) || placeProblem(map, held.d.k, tx, ty)
      if (bad) { toast(bad); return true }
      const d = {...held.d, x: tx, y: ty}
      const before = held.before
      held = null
      map.decor.push(d)
      indexDecor(map)
      commit(map, {before})
      return true
    }
    const d = itemAt(map, tx, ty)
    if (!d) return true
    const no = outOfScope(map, d)
    if (no) { toast(no); return true }
    if (mode === 'erase') removeItem(map, d)
    else if (mode === 'edit') {
      if (!ITEMS[d.k].kind) { toast('Only notice boards, signs and links have text'); return true }
      const extra = askContent(d.k, d)
      if (!extra) return true
      const before = snapshot(map)
      const nd = cleanItem({...d, ...extra})
      if (!nd) return true
      map.decor = map.decor.map(x => (x === d ? nd : x))
      indexDecor(map)
      commit(map, {before})
    }
    return true
  }

  function contextmenu(tx, ty) {
    if (!active) return false
    const map = maps[me.map]
    if (held) { cancelHold(); refreshPanel(); return true }
    const d = itemAt(map, tx, ty)
    const no = d && outOfScope(map, d)
    if (no) toast(no)
    else if (d) removeItem(map, d)
    return true
  }

  // --- notes and links for everyone (not only while decorating) -----------
  const near = (d, map) => {
    const it = ITEMS[d.k]
    const dx = Math.max(d.x - me.x, 0, me.x - (d.x + it.w - 1))
    const dy = Math.max(d.y - me.y, 0, me.y - (d.y + it.h - 1))
    return dx <= 1 && dy <= 1
  }
  function nearLink() {
    const map = maps[me.map]
    return map?.interactive?.find(d => ITEMS[d.k].kind === 'link' && near(d, map)) || null
  }
  function openLink(d) {
    const host = (() => { try { return new URL(d.u).host } catch { return d.u } })()
    if (confirm(`Open ${d.t ? `"${d.t}" ` : ''}(${host}) in a new tab?\n\n${d.u}`)) window.open(d.u, '_blank', 'noopener,noreferrer')
  }
  function clickInteractive(map, tx, ty) {
    const d = itemAt(map, tx, ty)
    if (d && ITEMS[d.k].kind === 'link' && near(d, map)) { openLink(d); return true }
    return false
  }

  function keydown(e) {
    if (e.key === 'Escape' && active) {
      if (held) { cancelHold(); refreshPanel() } else close()
      return true
    }
    if (e.key === 'x' || e.key === 'X') {
      const d = nearLink()
      if (d) { openLink(d); return true }
    }
    return false
  }

  function wrap(ctx, text, max) {
    const out = []
    for (const para of text.split(/\n/)) {
      let lineText = ''
      for (const w of para.split(' ')) {
        const t = lineText ? lineText + ' ' + w : w
        if (ctx.measureText(t).width > max && lineText) { out.push(lineText); lineText = w } else lineText = t
      }
      out.push(lineText)
    }
    return out.slice(0, 7)
  }

  function bubble(ctx, cx, bottom, lines, accent) {
    ctx.font = '500 11px system-ui, sans-serif'
    const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 20
    const h = lines.length * 15 + 12
    const x = cx - w / 2
    const y = bottom - h
    ctx.fillStyle = 'rgba(31,35,53,.12)'
    ctx.beginPath(); ctx.roundRect(x, y + 2, w, h, 10); ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill()
    ctx.fillStyle = accent
    ctx.fillRect(x + 8, y + 6, 3, h - 12)
    ctx.fillStyle = '#1f2335'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, x + 15, y + 7 + i * 15))
  }

  // Drawn every frame on top of the map: only cheap things here.
  function drawOverlay(ctx, map) {
    for (const d of map.interactive || []) {
      const it = ITEMS[d.k]
      if (it.kind === 'sign' || !near(d, map)) continue
      const cx = (d.x + it.w / 2) * TILE
      const top = d.y * TILE - 10
      if (it.kind === 'note') {
        ctx.font = '500 11px system-ui, sans-serif'
        bubble(ctx, cx, top, wrap(ctx, d.t || '(empty notice board)', 190), '#f2c94c')
      } else {
        let host = d.u
        try { host = new URL(d.u).host } catch {}
        bubble(ctx, cx, top, [`🔗 ${d.t || host}`, 'Press X (or click it) to open'], '#5b8def')
      }
    }
    if (!active || !hover) return
    const T = TILE
    let k = null
    let ok = true
    if (mode === 'place') k = selected
    else if (mode === 'move' && held) k = held.d.k
    if (k) {
      const it = ITEMS[k]
      ok = !outOfScope(map, {k, x: hover.x, y: hover.y}) && !placeProblem(map, k, hover.x, hover.y)
      ctx.globalAlpha = 0.7
      drawItem(ctx, map, {k, x: hover.x, y: hover.y, c: held ? held.d.c : color, t: held?.d.t || (it.kind === 'sign' ? 'Sign' : '')}, PALETTE)
      ctx.globalAlpha = 1
      ctx.strokeStyle = ok ? 'rgba(31,184,119,.95)' : 'rgba(229,72,77,.95)'
      ctx.fillStyle = ok ? 'rgba(31,184,119,.12)' : 'rgba(229,72,77,.12)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(hover.x * T + 1, hover.y * T + 1, it.w * T - 2, it.h * T - 2, 6)
      ctx.fill()
      ctx.stroke()
    } else {
      const d = itemAt(map, hover.x, hover.y)
      if (!d) return
      const it = ITEMS[d.k]
      ctx.strokeStyle = mode === 'erase' ? 'rgba(229,72,77,.95)' : 'rgba(108,92,231,.95)'
      ctx.lineWidth = 2
      ctx.setLineDash([5, 4])
      ctx.beginPath()
      ctx.roundRect(d.x * T + 1, d.y * T + 1, it.w * T - 2, it.h * T - 2, 6)
      ctx.stroke()
      ctx.setLineDash([])
    }
  }

  return {
    attach,
    peerReady,
    startCloud,
    click,
    contextmenu,
    keydown,
    drawOverlay,
    hover: (x, y) => { hover = x == null ? null : {x, y} },
    isActive: () => active,
    // called when you move to another place
    // called when you walk into or out of a room
    zoneChanged() {
      if (!active) return
      const sc = scope()
      if (!sc?.all) cancelHold()
      refreshPanel()
    },
    placeChanged() {
      cancelHold()
      undo.length = 0
      if (active) refreshPanel()
    }
  }
}
