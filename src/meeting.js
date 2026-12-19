// Meeting rooms: what happens when you walk into a private room.
//
//  - A bar at the top shows the room's name, who is inside, and buttons to
//    switch to the big meeting view, lock the room and leave it.
//  - Three ways to see the room, picked in the bar: Whiteboard (the room's
//    shared whiteboard, styled like a real one, with the map zoomed in on
//    the room beside it), Videos (everyone's video in a large grid) and Map.
//    Meeting rooms open on the whiteboard; other private rooms open on the
//    videos when someone else is there.
//  - A locked room stops people from walking in. They knock instead, and
//    anyone inside can let them in.
//  - On the map, rooms in use show how many people are inside and whether
//    they are locked.
//
// No server: the lock travels in each person's 'meet' user state (a room is
// locked while anyone inside holds the lock), and knocks travel as a
// peer-to-peer 'meet' action. Everything that arrives is checked first.

import './meeting.css'
import {isBlocked, zoneAt, portalAt, zoneTagPos} from './world.js'
import {zoneTitle} from './decor-items.js'

const KNOCK_WAIT = 30000 // how long a knock waits for an answer
const ADMIT_FOR = 60000 // how long "let in" lets you through the door

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const clean = (v, n = 40) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '')

const ICON = {
  lock: '<svg class="ic" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  unlock: '<svg class="ic" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>',
  grid: '<svg class="ic" viewBox="0 0 24 24"><rect x="3" y="4" width="8" height="7" rx="2"/><rect x="13" y="4" width="8" height="7" rx="2"/><rect x="3" y="13" width="8" height="7" rx="2"/><rect x="13" y="13" width="8" height="7" rx="2"/></svg>',
  map: '<svg class="ic" viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
  leave: '<svg class="ic" viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/></svg>',
  board: '<svg class="ic" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M7 20l2-4M17 20l-2-4M7 12l3-3 3 2 4-4"/></svg>',
  door: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18"/><path d="M15 12h.01"/></svg>'
}

/**
 * opts: { me, others, maps, board, toast(text), onWalk(path) }
 * Returns { attach(room), peerLeft(id), tick(), blocks(map, x, y),
 *           drawOverlay(ctx, map, TILE), layout(count), focus() }
 */
// A room counts as a meeting room (opens on the whiteboard and zooms in) if
// its zone says `meeting: true`, or by its name.
export const isMeetingRoom = z => !!z?.private && (z.meeting ?? /meeting|conference|board ?room/i.test(z.name))

export function createMeeting({me, others, maps, board, toast, onWalk}) {
  let state = null // our 'meet' user state in the current place
  let action = null
  let myLock = null // name of the room we hold locked, or null
  const locks = new Map() // userId -> room name they hold locked
  const admitted = new Map() // room name -> time until which we may walk in
  const unlockedAt = new Map() // room name -> when someone unlocked it
  const chosen = new Map() // room name -> the view you picked: 'board' | 'grid' | 'map'
  let boardByUs = false // we opened the whiteboard for this room
  let view = {x: 0, y: 0, w: 0, h: 0} // free part of the screen for the zoomed map
  let current = null // the private room you are in
  let knocking = null // {zone, until}
  let lastKnock = 0
  let lastPrompt = 0

  // ---------------------------------------------------------------- UI
  const app = document.getElementById('app')
  const bar = document.createElement('div')
  bar.id = 'meet-bar'
  bar.hidden = true
  bar.innerHTML = `
    <span class="room"><span class="lk"></span><b></b><span class="count"></span></span>
    <span class="faces"></span>
    <span class="acts">
      <span class="modes" role="group" aria-label="What to show">
        <button type="button" data-mode="board">${ICON.board}<span>Whiteboard</span></button>
        <button type="button" data-mode="grid">${ICON.grid}<span>Videos</span></button>
        <button type="button" data-mode="map">${ICON.map}<span>Map</span></button>
      </span>
      <button type="button" class="lock"></button>
      <button type="button" class="out">${ICON.leave}<span>Leave</span></button>
    </span>`
  app.append(bar)
  const cards = document.createElement('div')
  cards.id = 'meet-cards'
  app.append(cards)

  for (const b of bar.querySelectorAll('.modes button')) {
    b.onclick = () => {
      if (!current) return
      chosen.set(current.name, b.dataset.mode)
      tick()
    }
  }
  bar.querySelector('.lock').onclick = () => setLock(!isLocked(current))
  bar.querySelector('.out').onclick = leaveRoom

  // ---------------------------------------------------------------- network
  function attach(rm) {
    locks.clear()
    admitted.clear()
    knocking = null
    myLock = null
    cards.innerHTML = ''
    state = rm.makeUserState('meet', {lock: null})
    state.set({lock: null})
    state.onChange((raw, {userId, self, removed}) => {
      if (self) return
      const lock = !removed && raw && clean(raw.lock)
      if (lock) locks.set(userId, lock)
      else locks.delete(userId)
    }, {replay: true})
    action = rm.makeAction('meet')
    action.onMessage((m, {userId}) => onMessage(m, userId))
  }

  function peerLeft(userId) {
    locks.delete(userId)
    cards.querySelector(`[data-knocker="${CSS.escape(userId)}"]`)?.remove()
  }

  function send(m) { try { action?.send(m) } catch {} }

  function onMessage(m, userId) {
    if (!m || typeof m !== 'object') return
    const z = clean(m.z)
    const o = others.get(userId)
    if (!z || !o) return
    if (m.t === 'knock') {
      if (current?.name === z) showKnock(userId, o.name || 'Someone', z)
    } else if (m.t === 'admit' || m.t === 'deny') {
      // whoever answers, the knock is dealt with for everyone inside
      cards.querySelector(`[data-knocker="${CSS.escape(clean(m.to, 64))}"]`)?.remove()
      if (m.to !== me.id || knocking?.zone !== z) return
      knocking = null
      hidePrompt()
      if (m.t === 'admit') {
        admitted.set(z, Date.now() + ADMIT_FOR)
        toast(`${o.name || 'Someone'} let you in`)
        walkInto(z)
      } else toast(`${o.name || 'Someone'} says not right now`)
    } else if (m.t === 'unlock') {
      unlockedAt.set(z, Date.now())
      for (const [id, l] of locks) if (l === z) locks.delete(id)
      if (myLock === z) setMyLock(null)
      if (current?.name === z) toast(`${o.name || 'Someone'} unlocked the room`)
    } else if (m.t === 'lock') {
      if (current?.name === z) { setMyLock(z); toast(`${o.name || 'Someone'} locked the room`) }
    }
  }

  // ---------------------------------------------------------------- rooms
  const mapNow = () => maps[me.map]
  const inRoom = (map, p) => { const z = zoneAt(map, p.x, p.y); return z?.private ? z : null }
  function peopleIn(zone) {
    const map = mapNow()
    const list = []
    if (current === zone) list.push({...me, self: true})
    for (const o of others.values()) if (o.name && o.map === me.map && o.rx != null && inRoom(map, o) === zone) list.push(o)
    return list
  }
  function isLocked(zone) {
    if (!zone) return false
    if (myLock === zone.name) return true
    const map = mapNow()
    for (const [id, l] of locks) {
      if (l !== zone.name) continue
      const o = others.get(id)
      if (o && o.map === me.map && inRoom(map, o) === zone) return true
    }
    return false
  }
  function setMyLock(name) {
    myLock = name
    state?.set({lock: name})
  }
  function setLock(on) {
    if (!current) return
    if (on) {
      setMyLock(current.name)
      send({t: 'lock', z: current.name})
      toast('Room locked. Others have to knock to come in.')
    } else {
      unlockedAt.set(current.name, Date.now())
      for (const [id, l] of locks) if (l === current.name) locks.delete(id)
      setMyLock(null)
      send({t: 'unlock', z: current.name})
      toast('Room unlocked')
    }
    tick()
  }

  // Breadth-first search to the nearest free tile that passes `ok`.
  function pathTo(ok) {
    const map = mapNow()
    const key = (x, y) => y * map.w + x
    const start = key(me.x, me.y)
    const prev = new Map([[start, null]])
    const q = [[me.x, me.y]]
    while (q.length) {
      const [x, y] = q.shift()
      if ((x !== me.x || y !== me.y) && ok(x, y)) {
        const path = []
        for (let k = key(x, y); k !== start; k = prev.get(k)) path.unshift([k % map.w, Math.floor(k / map.w)])
        return path
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx
        const ny = y + dy
        const k = key(nx, ny)
        if (prev.has(k) || isBlocked(map, nx, ny) || portalAt(map, nx, ny)) continue
        prev.set(k, key(x, y))
        q.push([nx, ny])
      }
    }
    return null
  }
  function leaveRoom() {
    if (!current) return
    const zone = current
    const map = mapNow()
    const path = pathTo((x, y) => zoneAt(map, x, y) !== zone && zoneAt(map, x + 0, y + 1) !== zone && zoneAt(map, x, y - 1) !== zone)
      || pathTo((x, y) => zoneAt(map, x, y) !== zone)
    if (path) onWalk(path)
  }
  function walkInto(name) {
    const map = mapNow()
    const zone = map.zones.find(z => z.name === name)
    if (!zone) return
    // a couple of steps past the door, so you are properly inside
    const path = pathTo((x, y) => zoneAt(map, x, y) === zone && zoneAt(map, x, y - 1) === zone && zoneAt(map, x, y + 1) === zone)
      || pathTo((x, y) => zoneAt(map, x, y) === zone)
    if (path) onWalk(path)
  }

  // Called before every step: may you walk onto (x, y)?
  function blocks(map, x, y) {
    const zone = zoneAt(map, x, y)
    if (!zone?.private || zoneAt(map, me.x, me.y) === zone) return false
    if (!isLocked(zone)) return false
    if ((admitted.get(zone.name) || 0) > Date.now()) return false
    showPrompt(zone)
    return true
  }

  // ---------------------------------------------------------------- knocking
  const prompt = document.createElement('div')
  prompt.className = 'meet-card prompt'
  prompt.hidden = true
  app.append(prompt)
  function hidePrompt() { prompt.hidden = true }
  function showPrompt(zone) {
    if (knocking?.zone === zone.name) return
    if (!prompt.hidden && prompt.dataset.zone === zone.name) return
    if (Date.now() - lastPrompt < 600) return
    lastPrompt = Date.now()
    prompt.dataset.zone = zone.name
    prompt.innerHTML = `
      <div class="ico">${ICON.lock}</div>
      <div class="txt"><b>${esc(zoneTitle(zone))} is locked</b><span>People inside are in a meeting. Knock to ask to come in.</span></div>
      <div class="btns"><button type="button" class="primary knock">${ICON.door}<span>Knock</span></button><button type="button" class="ghost no">Cancel</button></div>`
    prompt.hidden = false
    prompt.querySelector('.knock').onclick = () => knock(zone)
    prompt.querySelector('.no').onclick = hidePrompt
  }
  function knock(zone) {
    if (Date.now() - lastKnock < 4000) return
    lastKnock = Date.now()
    knocking = {zone: zone.name, until: Date.now() + KNOCK_WAIT}
    send({t: 'knock', z: zone.name})
    prompt.innerHTML = `
      <div class="ico wait">${ICON.door}</div>
      <div class="txt"><b>You knocked on ${esc(zoneTitle(zone))}</b><span>Waiting for someone inside to let you in…</span></div>
      <div class="btns"><button type="button" class="ghost no">Cancel</button></div>`
    prompt.querySelector('.no').onclick = () => { knocking = null; hidePrompt() }
  }
  function showKnock(userId, name, z) {
    cards.querySelector(`[data-knocker="${CSS.escape(userId)}"]`)?.remove()
    const c = document.createElement('div')
    c.className = 'meet-card'
    c.dataset.knocker = userId
    c.innerHTML = `
      <div class="ico">${ICON.door}</div>
      <div class="txt"><b>${esc(name)} is knocking</b><span>They would like to join you in ${esc(z)}.</span></div>
      <div class="btns"><button type="button" class="primary yes">Let in</button><button type="button" class="ghost no">Not now</button></div>`
    c.querySelector('.yes').onclick = () => { send({t: 'admit', z, to: userId}); c.remove() }
    c.querySelector('.no').onclick = () => { send({t: 'deny', z, to: userId}); c.remove() }
    cards.append(c)
    setTimeout(() => c.remove(), KNOCK_WAIT)
    chime()
  }
  let audio
  function chime() {
    try {
      audio ||= new AudioContext()
      for (const [i, f] of [[0, 220], [0.18, 196]]) {
        const o = audio.createOscillator()
        const g = audio.createGain()
        o.type = 'triangle'
        o.frequency.value = f
        const t = audio.currentTime + i
        g.gain.setValueAtTime(0.0001, t)
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.01)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14)
        o.connect(g).connect(audio.destination)
        o.start(t)
        o.stop(t + 0.16)
      }
    } catch {}
  }

  // ---------------------------------------------------------------- every 300 ms
  function tick() {
    const map = mapNow()
    if (!map) return
    const zone = zoneAt(map, me.x, me.y)
    const room = zone?.private ? zone : null
    if (room !== current) {
      if (current && myLock === current.name) setMyLock(null)
      if (boardByUs && board?.isOpen()) board.close()
      boardByUs = false
      current = room
      if (room) hidePrompt()
      else cards.innerHTML = ''
    }
    if (knocking && Date.now() > knocking.until) {
      knocking = null
      hidePrompt()
      toast('Nobody answered. Try again or send them a message.')
    }
    // if you are inside a room that is locked, you help keep it locked
    if (room && !myLock && isLocked(room) && Date.now() - (unlockedAt.get(room.name) || 0) > 3000) setMyLock(room.name)

    bar.hidden = !room
    const people = room ? peopleIn(room) : []
    const company = people.length > 1
    const mode = !room ? null : chosen.get(room.name) || (isMeetingRoom(room) ? 'board' : company ? 'grid' : 'map')
    // the whiteboard follows the chosen view; closing it yourself means "Map"
    if (room && board) {
      if (mode === 'board') {
        if (boardByUs && !board.isOpen()) { chosen.set(room.name, 'map'); boardByUs = false; return tick() }
        if (!board.isOpen()) { board.open(); boardByUs = board.isOpen() }
      } else if (boardByUs && board.isOpen()) { board.close(); boardByUs = false }
    }
    const docked = mode === 'board' && !!board?.isOpen()
    board?.setDocked?.(docked)
    app.classList.toggle('wb-meeting', docked)
    app.classList.toggle('meeting-view', mode === 'grid' && company)
    measure()
    if (!room) return
    const locked = isLocked(room)
    bar.classList.toggle('locked', locked)
    bar.querySelector('.lk').innerHTML = locked ? ICON.lock : ICON.door
    bar.querySelector('b').textContent = zoneTitle(room)
    bar.querySelector('.count').textContent = company ? '' : 'Only you so far'
    bar.querySelector('.faces').title = `${people.length} in this room`
    const faces = bar.querySelector('.faces')
    const sig = people.map(p => p.id + p.name + p.color).join('|')
    if (faces.dataset.sig !== sig) {
      faces.dataset.sig = sig
      faces.innerHTML = ''
      for (const p of people.slice(0, 6)) {
        const s = document.createElement('span')
        s.textContent = (p.name || '?')[0].toUpperCase()
        s.style.background = p.color
        s.title = p.name + (p.self ? ' (you)' : '')
        faces.append(s)
      }
      if (people.length > 6) { const s = document.createElement('span'); s.className = 'more'; s.textContent = '+' + (people.length - 6); faces.append(s) }
    }
    for (const b of bar.querySelectorAll('.modes button')) b.classList.toggle('on', b.dataset.mode === mode)
    bar.querySelector('.lock').innerHTML = locked ? `${ICON.unlock}<span>Unlock</span>` : `${ICON.lock}<span>Lock</span>`
  }

  // Where on the screen the zoomed-in room should go: beside the whiteboard,
  // below the room bar and video tiles, above the toolbar. CSS pixels,
  // relative to the map canvas.
  function measure() {
    const canvas = document.getElementById('world')
    if (!canvas) return
    const c = canvas.getBoundingClientRect()
    let x = 0
    let y = 64
    if (app.classList.contains('wb-meeting')) {
      const p = document.getElementById('wb-panel')?.getBoundingClientRect()
      if (p?.width) x = p.right - c.left + 8
      const v = document.getElementById('videos')
      const r = v?.getBoundingClientRect()
      if (v?.children.length && r?.height) y = Math.max(y, r.bottom - c.top + 8)
    }
    const bottom = 104
    view = {x, y, w: Math.max(120, c.width - x), h: Math.max(120, c.height - y - bottom)}
  }
  addEventListener('resize', () => { measure() })

  // The room to zoom in on, and the part of the screen to show it in. Only
  // meeting rooms zoom in, and not while the big video grid covers the map.
  function focus() {
    if (!current || !isMeetingRoom(current) || app.classList.contains('meeting-view')) return null
    return {zone: current, ...view}
  }

  // Size the video grid so everyone fits: 2 people side by side, 4 in a 2x2…
  function layout(count) {
    const cols = Math.max(1, Math.ceil(Math.sqrt(count)))
    const rows = Math.max(1, Math.ceil(count / cols))
    const v = document.getElementById('videos')
    v.style.setProperty('--cols', cols)
    v.style.setProperty('--rows', rows)
  }

  // ---------------------------------------------------------------- map labels
  function drawOverlay(ctx, map, TILE) {
    for (const z of map.zones) {
      if (!z.private) continue
      let n = 0
      if (zoneAt(map, me.x, me.y) === z) n++
      for (const o of others.values()) if (o.name && o.map === me.map && o.rx != null && inRoom(map, o) === z) n++
      const locked = isLocked(z)
      if (!n && !locked) continue
      const text = (locked ? 'Locked · ' : 'In use · ') + n + (n === 1 ? ' person' : ' people')
      ctx.font = '600 11px Inter, system-ui, sans-serif'
      const nameW = ctx.measureText(zoneTitle(z)).width + 30
      ctx.font = '700 10px Inter, system-ui, sans-serif'
      const tw = ctx.measureText(text).width + 22
      // right after the name tag, wherever zoneTagPos put it
      const tag = zoneTagPos(map, z, nameW, TILE)
      // (office tags sit by the door with the desk chair close beside, so
      // there it goes just under the name, centred)
      const under = z.tag === 'door'
      const x = under ? Math.round(tag.x + nameW / 2 - tw / 2) : Math.min(tag.x + nameW + 6, (z.x + z.w) * TILE - tw - 7)
      const y = under ? tag.y + 24 : tag.y
      ctx.fillStyle = locked ? 'rgba(220,64,84,.95)' : 'rgba(31,184,119,.95)'
      ctx.beginPath()
      ctx.roundRect(x, y, tw, 20, 10)
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(x + 10, y + 10, 3, 0, Math.PI * 2)
      ctx.fill()
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(text, x + 17, y + 10.5)
    }
  }

  return {
    attach, peerLeft, tick, blocks, drawOverlay, layout, focus,
    isLocked: name => { const z = mapNow()?.zones.find(z => z.name === name); return isLocked(z) },
    current: () => current?.name || null
  }
}
