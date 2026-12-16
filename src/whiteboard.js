// ---------------------------------------------------------------------------
//  Shared whiteboard for meetings.
//
//  Open it with the whiteboard button in the toolbar, or walk up to a
//  whiteboard on the map and press X (or click it). Everyone in the same room
//  draws on the same board and sees every line appear live.
//
//  Which board you get:
//  - inside a room or zone on the map (e.g. the Meeting Pavilion, or a
//    meeting room in an office) the board belongs to that room. In a private
//    room, only the people inside it receive the drawing;
//  - anywhere else, the board belongs to the whole place (the plaza, or the
//    office you are in).
//
//  How it is kept: drawings travel peer to peer, like chat, and each person's
//  browser keeps a copy of the boards it has seen for 30 days. When someone
//  opens a board, the people already there send them what is on it, and
//  copies are merged, so the board comes back next time anyone who saw it is
//  around. "Save image" downloads a PNG for a permanent copy. No server and no
//  paid service is involved.
//
//  Everything for this feature lives in this file and whiteboard.css; main.js
//  only calls the small API returned by createWhiteboard() at the bottom.
//  Colours and shapes of the interface are CSS variables at the top of
//  whiteboard.css, so it can be restyled without touching this file.
// ---------------------------------------------------------------------------
import './whiteboard.css'
import {ITEMS} from './decor-items.js'
import {zoneAt} from './world.js'
import {zoneTitle} from './decor-items.js'

// The board is a fixed 16:9 sheet in these units, scaled to fit any screen,
// so everybody sees the same drawing in the same place.
const W = 1920
const H = 1080

export const COLORS = ['#1f2335', '#e5484d', '#f08a3c', '#e6b400', '#1fb877', '#3b82f6', '#6c5ce7', '#e5487a']
const SIZES = [{name: 'Thin', pen: 4, text: 28}, {name: 'Medium', pen: 8, text: 40}, {name: 'Thick', pen: 16, text: 64}]
const KINDS = ['pen', 'hl', 'line', 'arrow', 'rect', 'ell', 'text', 'note']
const NOTE = 240 // sticky note size

const MAX_OBJECTS = 3000
const MAX_POINTS = 1500 // per pen stroke; a longer stroke is split in two
const MAX_TEXT = 500
const MAX_DELS = 6000
const KEEP_DAYS = 30
const MAX_SAVED_BYTES = 1500000

const FONT = '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif'

const ICONS = {
  pen: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/>',
  hl: '<path d="M9 15l-4 4h5l2-2"/><path d="M9 15l7.5-10.5a2 2 0 0 1 3 3L12 15z"/><path d="M4 21h16"/>',
  line: '<path d="M5 19L19 5"/>',
  arrow: '<path d="M5 19L19 5M10 5h9v9"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="2"/>',
  ell: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  note: '<path d="M5 4h14v10l-6 6H5z"/><path d="M13 20v-6h6"/>',
  eraser: '<path d="M8 20h12"/><path d="M4.5 15.5l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L11 19H8z"/><path d="M9 11l5 5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  board: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20l2-4M16 20l-2-4M7 12l3-3 2 2 4-4"/>'
}
const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`

const TOOLS = [
  ['pen', 'Pen', 'P'], ['hl', 'Highlighter', 'H'], ['line', 'Line', 'L'], ['arrow', 'Arrow', 'A'],
  ['rect', 'Rectangle', 'R'], ['ell', 'Circle', 'O'], ['text', 'Text', 'T'], ['note', 'Sticky note', 'N'], ['eraser', 'Eraser', 'E']
]

// --- small helpers -----------------------------------------------------------
const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
const isColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

/** A pale version of a colour, for sticky notes. */
function pastel(hex, k = 0.72) {
  const n = parseInt(hex.slice(1), 16)
  const mix = v => Math.round(v + (255 - v) * k)
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`
}

/** Checks an object that came from another browser. Returns a clean copy or null. */
export function cleanStroke(s) {
  if (!s || typeof s !== 'object') return null
  if (typeof s.id !== 'string' || !/^[a-z0-9]{4,24}$/.test(s.id)) return null
  if (!KINDS.includes(s.k) || !isColor(s.c)) return null
  if (!Array.isArray(s.p) || s.p.length < 2 || s.p.length % 2 || s.p.length > MAX_POINTS * 2) return null
  if (!s.p.every(Number.isFinite)) return null
  const fixed = s.k === 'pen' || s.k === 'hl' ? null : s.k === 'text' || s.k === 'note' ? 2 : 4
  if (fixed && s.p.length !== fixed) return null
  const out = {
    id: s.id, k: s.k, c: s.c,
    w: clamp(Number(s.w) || 4, 1, 120),
    p: s.p.map((v, i) => Math.round(clamp(v, -200, (i % 2 ? H : W) + 200))),
    n: typeof s.n === 'string' ? s.n.slice(0, 24) : '',
    t: Number.isFinite(s.t) ? s.t : 0
  }
  if (s.k === 'text' || s.k === 'note') {
    out.s = typeof s.s === 'string' ? s.s.slice(0, MAX_TEXT) : ''
    if (!out.s.trim()) return null
  }
  return out
}

// --- drawing -----------------------------------------------------------------
let measureCtx = null
function textLines(s) {
  return s.s.split('\n')
}
function textBox(s) {
  measureCtx ||= document.createElement('canvas').getContext('2d')
  measureCtx.font = `600 ${s.w}px ${FONT}`
  const lines = textLines(s)
  const w = Math.max(...lines.map(l => measureCtx.measureText(l).width), s.w * 0.5)
  return {x: s.p[0], y: s.p[1], w, h: lines.length * s.w * 1.25}
}
function wrapNote(ctx, text, max) {
  const out = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(' ')) {
      const t = line ? line + ' ' + word : word
      if (ctx.measureText(t).width > max && line) { out.push(line); line = word } else line = t
    }
    out.push(line)
  }
  return out
}

/** Draws one object onto a context that is already scaled to board units. */
export function drawStroke(ctx, s) {
  const p = s.p
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = s.c
  ctx.fillStyle = s.c
  ctx.lineWidth = s.w
  if (s.k === 'pen' || s.k === 'hl') {
    if (s.k === 'hl') { ctx.globalAlpha = 0.35; ctx.globalCompositeOperation = 'multiply' }
    if (p.length === 2) {
      ctx.beginPath()
      ctx.arc(p[0], p[1], s.w / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.beginPath()
      ctx.moveTo(p[0], p[1])
      for (let i = 2; i < p.length - 2; i += 2) {
        ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2)
      }
      ctx.lineTo(p[p.length - 2], p[p.length - 1])
      ctx.stroke()
    }
  } else if (s.k === 'line' || s.k === 'arrow') {
    ctx.beginPath()
    ctx.moveTo(p[0], p[1])
    ctx.lineTo(p[2], p[3])
    ctx.stroke()
    if (s.k === 'arrow') {
      const a = Math.atan2(p[3] - p[1], p[2] - p[0])
      const len = Math.max(18, s.w * 3.2)
      ctx.beginPath()
      ctx.moveTo(p[2] - len * Math.cos(a - 0.45), p[3] - len * Math.sin(a - 0.45))
      ctx.lineTo(p[2], p[3])
      ctx.lineTo(p[2] - len * Math.cos(a + 0.45), p[3] - len * Math.sin(a + 0.45))
      ctx.stroke()
    }
  } else if (s.k === 'rect') {
    const x = Math.min(p[0], p[2])
    const y = Math.min(p[1], p[3])
    ctx.beginPath()
    ctx.roundRect(x, y, Math.abs(p[2] - p[0]), Math.abs(p[3] - p[1]), Math.min(10, s.w * 1.5))
    ctx.stroke()
  } else if (s.k === 'ell') {
    ctx.beginPath()
    ctx.ellipse((p[0] + p[2]) / 2, (p[1] + p[3]) / 2, Math.abs(p[2] - p[0]) / 2, Math.abs(p[3] - p[1]) / 2, 0, 0, Math.PI * 2)
    ctx.stroke()
  } else if (s.k === 'text') {
    ctx.font = `600 ${s.w}px ${FONT}`
    ctx.textBaseline = 'top'
    textLines(s).forEach((l, i) => ctx.fillText(l, p[0], p[1] + i * s.w * 1.25))
  } else if (s.k === 'note') {
    ctx.shadowColor = 'rgba(31,35,53,.18)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 6
    ctx.fillStyle = pastel(s.c)
    ctx.beginPath()
    ctx.roundRect(p[0], p[1], NOTE, NOTE, 6)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = s.c
    ctx.fillRect(p[0], p[1], NOTE, 8)
    ctx.fillStyle = '#1f2335'
    ctx.font = `500 24px ${FONT}`
    ctx.textBaseline = 'top'
    const lines = wrapNote(ctx, s.s, NOTE - 36).slice(0, 7)
    lines.forEach((l, i) => ctx.fillText(l, p[0] + 18, p[1] + 26 + i * 30))
    if (s.n) {
      ctx.fillStyle = 'rgba(31,35,53,.5)'
      ctx.font = `500 16px ${FONT}`
      ctx.fillText(s.n, p[0] + 18, p[1] + NOTE - 28)
    }
  }
  ctx.restore()
}

// --- hit testing (for the eraser and for editing text) ------------------------
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const l = dx * dx + dy * dy
  const t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}
function polyDist(px, py, pts) {
  if (pts.length === 2) return Math.hypot(px - pts[0], py - pts[1])
  let d = Infinity
  for (let i = 0; i < pts.length - 2; i += 2) d = Math.min(d, segDist(px, py, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]))
  return d
}
function boxOf(s) {
  if (s.k === 'note') return {x: s.p[0], y: s.p[1], w: NOTE, h: NOTE}
  if (s.k === 'text') return textBox(s)
  return null
}
function hits(s, x, y, r) {
  const p = s.p
  const box = boxOf(s)
  if (box) return x >= box.x - r && x <= box.x + box.w + r && y >= box.y - r && y <= box.y + box.h + r
  if (s.k === 'rect') {
    const [x0, y0, x1, y1] = [Math.min(p[0], p[2]), Math.min(p[1], p[3]), Math.max(p[0], p[2]), Math.max(p[1], p[3])]
    return polyDist(x, y, [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0]) <= r + s.w / 2
  }
  if (s.k === 'ell') {
    const cx = (p[0] + p[2]) / 2
    const cy = (p[1] + p[3]) / 2
    const rx = Math.abs(p[2] - p[0]) / 2
    const ry = Math.abs(p[3] - p[1]) / 2
    const pts = []
    for (let i = 0; i <= 40; i++) pts.push(cx + rx * Math.cos(i / 40 * Math.PI * 2), cy + ry * Math.sin(i / 40 * Math.PI * 2))
    return polyDist(x, y, pts) <= r + s.w / 2
  }
  return polyDist(x, y, p) <= r + s.w / 2
}

// =============================================================================
export function createWhiteboard({campusId, me, others, maps, toast}) {
  const storePrefix = `oc-wb:${campusId}:`
  const boards = new Map() // key -> {key, map, zone, objs: Map, dels: Set}

  // forget boards nobody has opened for a month
  try {
    const old = Date.now() - KEEP_DAYS * 86400000
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (!k?.startsWith('oc-wb:')) continue
      const at = JSON.parse(localStorage.getItem(k))?.at || 0
      if (at < old) localStorage.removeItem(k)
    }
  } catch {}

  // --- which board is where ----------------------------------------------------
  function placeAt(mapId, x, y) {
    const map = maps[mapId]
    const z = map ? zoneAt(map, x, y) : null
    return {key: z ? `${mapId}#${z.name}` : mapId, mapId, zone: z, title: z ? zoneTitle(z) : map?.name || 'Whiteboard'}
  }
  const hereKey = () => placeAt(me.map, me.x, me.y).key

  function parseKey(key) {
    if (typeof key !== 'string' || key.length > 140) return null
    const [mapId, zoneName] = key.split('#')
    if (mapId !== me.map || !maps[mapId]) return null
    const map = maps[mapId]
    const zone = zoneName ? map.zones.find(z => z.name === zoneName) : null
    if (zoneName && !zone) return null
    return {key, mapId, zone, title: zone ? zoneTitle(zone) : map.name}
  }

  function board(key) {
    let b = boards.get(key)
    if (b) return b
    const place = parseKey(key)
    if (!place) return null
    b = {...place, objs: new Map(), dels: new Set()}
    try {
      const saved = JSON.parse(localStorage.getItem(storePrefix + key))
      for (const id of saved?.d || []) if (typeof id === 'string') b.dels.add(id)
      for (const raw of saved?.s || []) {
        const s = cleanStroke(raw)
        if (s && !b.dels.has(s.id)) b.objs.set(s.id, s)
      }
    } catch {}
    boards.set(key, b)
    return b
  }

  const saveTimers = new Map()
  function saveSoon(b) {
    clearTimeout(saveTimers.get(b.key))
    saveTimers.set(b.key, setTimeout(() => {
      const data = JSON.stringify({at: Date.now(), s: [...b.objs.values()], d: [...b.dels]})
      try {
        if (data.length > MAX_SAVED_BYTES) {
          if (cur === b) setFoot('This board is too big to keep on this computer. Use "Save image" to keep a copy.')
          return
        }
        localStorage.setItem(storePrefix + b.key, data)
      } catch {}
    }, 800))
  }

  // Adds and removes objects. Returns true if anything changed.
  function applyOps(b, add = [], del = []) {
    let changed = false
    for (const id of del) {
      if (b.objs.delete(id)) changed = true
      b.dels.add(id)
    }
    while (b.dels.size > MAX_DELS) b.dels.delete(b.dels.values().next().value)
    for (const s of add) {
      if (b.dels.has(s.id) || b.objs.has(s.id) || b.objs.size >= MAX_OBJECTS) continue
      b.objs.set(s.id, s)
      changed = true
    }
    if (changed) {
      saveSoon(b)
      if (b === cur) { drawBase(); updateEmpty() }
    }
    return changed
  }

  // --- networking ----------------------------------------------------------------
  let room = null
  let action = null
  const viewers = new Map() // key -> Set(userId) of people who have that board open
  const live = new Map() // id -> {k, c, w, p, by, at}: strokes others are drawing right now
  const cursors = new Map() // userId -> {x, y, at}

  const limits = new Map()
  function allow(userId, kind, max) {
    const k = userId + kind
    const now = Date.now()
    const list = (limits.get(k) || []).filter(t => now - t < 5000)
    list.push(now)
    limits.set(k, list)
    return list.length <= max
  }

  // Who should receive changes to a board: everybody in the place, or, for a
  // private room, only the people inside it (plus anyone who has it open).
  function audience(b) {
    if (!b.zone?.private) return undefined
    const map = maps[b.mapId]
    const ids = new Set(viewers.get(b.key) || [])
    for (const o of others.values()) {
      if (o.peerId && o.map === b.mapId && zoneAt(map, o.x, o.y) === b.zone) ids.add(o.id)
    }
    return [...ids].filter(id => others.has(id))
  }
  const viewerIds = b => [...(viewers.get(b.key) || [])].filter(id => others.has(id))

  function send(data, target) {
    if (!action) return
    if (Array.isArray(target) && !target.length) return
    action.send(data, target ? {target} : undefined).catch(() => {})
  }

  function attach(rm) {
    close()
    room = rm
    action = rm.makeAction('wb')
    viewers.clear()
    live.clear()
    cursors.clear()
    for (const k of [...boards.keys()]) if (k !== me.map && !k.startsWith(me.map + '#')) boards.delete(k) // keep memory small
    action.onMessage((m, {userId}) => {
      if (room !== rm || !m || typeof m !== 'object') return
      try { receive(m, userId) } catch (e) { console.warn('[whiteboard]', e) }
    })
  }

  function receive(m, userId) {
    const place = parseKey(m.b)
    if (!place) return
    const o = others.get(userId)
    if (m.t === 'ops') {
      if (!allow(userId, 'ops', 80)) return
      const b = board(m.b)
      const add = (Array.isArray(m.a) ? m.a.slice(0, 200) : []).map(cleanStroke).filter(Boolean)
      const del = (Array.isArray(m.d) ? m.d.slice(0, MAX_OBJECTS) : []).filter(id => typeof id === 'string' && id.length <= 24)
      for (const s of add) live.delete(s.id)
      applyOps(b, add, del)
      if (b === cur) drawTop()
    } else if (m.t === 'state') {
      if (!allow(userId, 'state', 10)) return
      const b = board(m.b)
      const del = (Array.isArray(m.d) ? m.d.slice(0, MAX_DELS) : []).filter(id => typeof id === 'string' && id.length <= 24)
      const add = (Array.isArray(m.s) ? m.s.slice(0, MAX_OBJECTS) : []).map(cleanStroke).filter(Boolean)
      applyOps(b, add, del)
    } else if (m.t === 'req') {
      if (!allow(userId, 'req', 10)) return
      const b = board(m.b)
      if (!b || (!b.objs.size && !b.dels.size)) return
      // a private room's board only goes to people inside the room
      if (b.zone?.private && (!o || zoneAt(maps[b.mapId], o.x, o.y) !== b.zone)) return
      // when somebody already has it open, they answer; otherwise everyone who has a copy does
      const someoneOpen = viewerIds(b).some(id => id !== userId)
      if (someoneOpen && cur !== b) return
      send({t: 'state', b: b.key, s: [...b.objs.values()], d: [...b.dels]}, userId)
    } else if (m.t === 'here') {
      const set = viewers.get(m.b) || new Set()
      viewers.set(m.b, set)
      if (m.on) set.add(userId)
      else { set.delete(userId); cursors.delete(userId) }
      if (m.on && !m.r && cur?.key === m.b) send({t: 'here', b: m.b, on: true, r: 1}, userId)
      if (m.on && !m.r && cur?.key !== m.b && o) maybeInvite(o, m.b)
      if (cur?.key === m.b) { drawPeople(); drawTop() }
    } else if (m.t === 'live') {
      if (!allow(userId, 'live', 200) || cur?.key !== m.b) return
      if (typeof m.id !== 'string' || !KINDS.includes(m.k) || !isColor(m.c) || !Array.isArray(m.p)) return
      const pts = m.p.slice(0, 400).filter(Number.isFinite)
      let l = live.get(m.id)
      if (!l) live.set(m.id, l = {k: m.k, c: m.c, w: clamp(Number(m.w) || 4, 1, 120), p: [], by: userId, at: 0})
      if (m.k === 'pen' || m.k === 'hl') {
        const off = clamp(Number(m.o) || 0, 0, MAX_POINTS * 2)
        if (off > l.p.length) return // missed a piece; the finished line will arrive anyway
        l.p.length = off
        l.p.push(...pts)
      } else l.p = pts.slice(0, 4)
      l.at = Date.now()
      drawTop()
    } else if (m.t === 'cur') {
      if (!allow(userId, 'cur', 200) || cur?.key !== m.b) return
      if (Number.isFinite(m.x) && Number.isFinite(m.y) && m.x >= 0) cursors.set(userId, {x: m.x, y: m.y, at: Date.now()})
      else cursors.delete(userId)
      drawTop()
    }
  }

  function peerLeft(userId) {
    for (const set of viewers.values()) set.delete(userId)
    cursors.delete(userId)
    for (const [id, l] of live) if (l.by === userId) live.delete(id)
    if (cur) { drawPeople(); drawTop() }
  }

  // Our own change: apply it, share it, remember it for undo.
  function commit(add, del, {undoable = true} = {}) {
    if (!cur) return
    const b = cur
    if (!applyOps(b, add, del.map(s => s.id)) && !del.length) return
    const target = audience(b)
    const ids = del.map(s => s.id)
    // big changes (undoing a clear) go in pieces
    for (let i = 0; i < Math.max(add.length, 1); i += 150) {
      send({t: 'ops', b: b.key, a: add.slice(i, i + 150), d: i ? [] : ids}, target)
    }
    if (undoable) { undo.push({a: add, d: del}); if (undo.length > 100) undo.shift(); redo.length = 0 }
    drawButtons()
  }

  const undo = []
  const redo = []
  function step(from, to) {
    const e = from.pop()
    if (!e || !cur) return
    // put back what was removed (as new objects) and remove what was added
    const back = e.d.map(s => ({...s, id: uid(), t: Date.now()}))
    const gone = e.a.filter(s => cur.objs.has(s.id))
    commit(back, gone, {undoable: false})
    to.push({a: back, d: gone})
    drawButtons()
  }

  // --- the panel -------------------------------------------------------------------
  let cur = null // the board that is open
  let tool = 'pen'
  let color = COLORS[0]
  let size = 1

  // a labelled button, so it is easy to find among the round icon buttons
  const btn = el('button', 'pill')
  btn.id = 'btn-board'
  btn.title = 'Open the shared whiteboard (B)'
  btn.innerHTML = icon('board') + '<span>Whiteboard</span>'
  btn.onclick = () => (cur ? close() : open())
  const toolbar = document.querySelector('#toolbar')
  const anchor = document.querySelector('#btn-screen')
  if (anchor?.parentNode === toolbar) anchor.after(btn)
  else toolbar?.append(btn)

  const panel = el('div', 'wb-panel')
  panel.id = 'wb-panel'
  panel.hidden = true
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', 'Whiteboard')

  const head = el('div', 'wb-head')
  const titles = el('div', 'wb-titles')
  const title = el('div', 'wb-title', 'Whiteboard')
  const sub = el('div', 'wb-sub')
  titles.append(title, sub)
  const people = el('div', 'wb-people')
  const actions = el('div', 'wb-actions')
  const mkAction = (k, label, fn, cls = '') => {
    const b = el('button', 'wb-btn ' + cls)
    b.type = 'button'
    b.innerHTML = icon(k) + `<span>${label}</span>`
    b.onclick = fn
    actions.append(b)
    return b
  }
  mkAction('save', 'Save image', saveImage)
  const clearBtn = mkAction('trash', 'Clear', clearAll)
  const xBtn = el('button', 'wb-icon wb-close')
  xBtn.type = 'button'
  xBtn.title = 'Close (Esc)'
  xBtn.innerHTML = icon('close')
  xBtn.onclick = () => close()
  head.append(titles, people, actions, xBtn)

  const bar = el('div', 'wb-bar')
  const toolBtns = {}
  for (const [k, label, key] of TOOLS) {
    const b = el('button', 'wb-icon wb-tool')
    b.type = 'button'
    b.title = `${label} (${key})`
    b.setAttribute('aria-label', label)
    b.innerHTML = icon(k === 'eraser' ? 'eraser' : k)
    b.onclick = () => setTool(k)
    toolBtns[k] = b
    bar.append(b)
  }
  bar.append(el('span', 'wb-sep'))
  const colorBtns = COLORS.map(c => {
    const b = el('button', 'wb-color')
    b.type = 'button'
    b.style.setProperty('--c', c)
    b.title = 'Colour'
    b.onclick = () => { color = c; if (tool === 'eraser') tool = 'pen'; drawButtons() }
    bar.append(b)
    return b
  })
  bar.append(el('span', 'wb-sep'))
  const sizeBtns = SIZES.map((sz, i) => {
    const b = el('button', 'wb-size')
    b.type = 'button'
    b.title = sz.name
    b.style.setProperty('--d', `${4 + i * 4}px`)
    b.onclick = () => { size = i; drawButtons() }
    bar.append(b)
    return b
  })
  bar.append(el('span', 'wb-sep'))
  const undoBtn = el('button', 'wb-icon')
  undoBtn.type = 'button'
  undoBtn.title = 'Undo (Ctrl+Z)'
  undoBtn.innerHTML = icon('undo')
  undoBtn.onclick = () => step(undo, redo)
  const redoBtn = el('button', 'wb-icon')
  redoBtn.type = 'button'
  redoBtn.title = 'Redo (Ctrl+Shift+Z)'
  redoBtn.innerHTML = icon('redo')
  redoBtn.onclick = () => step(redo, undo)
  bar.append(undoBtn, redoBtn)

  const stage = el('div', 'wb-stage')
  const sheet = el('div', 'wb-sheet')
  const base = el('canvas', 'wb-base')
  const top = el('canvas', 'wb-top')
  const empty = el('div', 'wb-empty')
  empty.innerHTML = '<b>Draw anything</b><span>Everyone in this room sees it live</span>'
  sheet.append(base, top, empty)
  stage.append(sheet)
  const foot = el('div', 'wb-foot')
  panel.append(head, bar, stage, foot)
  document.querySelector('#app')?.append(panel)

  const invite = el('div', 'wb-invite')
  invite.hidden = true
  document.querySelector('#app')?.append(invite)

  function setTool(k) {
    tool = k
    commitEditor()
    drawButtons()
  }

  function drawButtons() {
    for (const [k, b] of Object.entries(toolBtns)) b.classList.toggle('on', k === tool)
    colorBtns.forEach((b, i) => b.classList.toggle('on', COLORS[i] === color && tool !== 'eraser'))
    sizeBtns.forEach((b, i) => b.classList.toggle('on', i === size))
    undoBtn.disabled = !undo.length
    redoBtn.disabled = !redo.length
    clearBtn.disabled = !cur?.objs.size
    sheet.dataset.tool = tool
  }

  function setFoot(text) { foot.textContent = text }

  function drawPeople() {
    people.innerHTML = ''
    if (!cur) return
    const list = [{name: me.name, color: me.color}, ...viewerIds(cur).map(id => others.get(id)).filter(o => o?.name)]
    for (const p of list.slice(0, 6)) {
      const a = el('span', 'wb-face', (p.name || '?').slice(0, 1).toUpperCase())
      a.style.background = p.color
      a.title = p === list[0] ? `${p.name} (you)` : p.name
      people.append(a)
    }
    if (list.length > 6) people.append(el('span', 'wb-more', `+${list.length - 6}`))
  }

  function updateEmpty() {
    empty.hidden = !!cur?.objs.size
    clearBtn.disabled = !cur?.objs.size
  }

  // keep the board clear of the video tiles at the top
  const videos = document.querySelector('#videos')
  // Docked: in a meeting room the board hangs on the left like a real
  // whiteboard, with the room beside it (meeting.js), and arrow keys still walk.
  let docked = false
  function setDocked(on) {
    if (docked === !!on) return
    docked = !!on
    panel.classList.toggle('docked', docked)
    placePanel()
    requestAnimationFrame(fitSheet)
  }
  function placePanel() {
    if (!cur) return
    if (docked) { panel.style.top = ''; return }
    const r = videos?.getBoundingClientRect()
    const appTop = document.querySelector('#app')?.getBoundingClientRect().top || 0
    const hasTiles = videos && videos.children.length && r.height
    panel.style.top = (hasTiles ? r.bottom - appTop + 10 : 12) + 'px'
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { placePanel(); fitSheet() }) : null
  if (videos) ro?.observe(videos)
  ro?.observe(stage)

  // the sheet keeps the board's 16:9 shape inside whatever space there is
  let scale = 1
  function fitSheet() {
    if (!cur) return
    const pad = 28 // the stage's padding
    const sw = stage.clientWidth - pad
    const sh = stage.clientHeight - pad
    if (!sw || !sh) return
    const w = Math.min(sw, sh * W / H)
    const h = w * H / W
    sheet.style.width = w + 'px'
    sheet.style.height = h + 'px'
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    for (const c of [base, top]) {
      c.width = Math.round(w * dpr)
      c.height = Math.round(h * dpr)
    }
    scale = (w * dpr) / W
    drawBase()
    drawTop()
    if (editor) placeEditor()
  }

  function drawBase() {
    if (!cur) return
    const ctx = base.getContext('2d')
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, base.width, base.height)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    for (const s of cur.objs.values()) if (s.id !== editor?.replacing) drawStroke(ctx, s)
  }

  let topQueued = false
  function drawTop() {
    if (topQueued || !cur) return
    topQueued = true
    requestAnimationFrame(() => {
      topQueued = false
      if (!cur) return
      const ctx = top.getContext('2d')
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, top.width, top.height)
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      const now = Date.now()
      for (const [id, l] of live) {
        if (now - l.at > 5000) { live.delete(id); continue }
        if (l.p.length >= 2) drawStroke(ctx, {...l, s: ''})
      }
      if (drawing && drawing.s.p.length >= 2) drawStroke(ctx, drawing.s)
      for (const [id, c] of cursors) {
        const o = others.get(id)
        if (!o || now - c.at > 4000) { cursors.delete(id); continue }
        drawCursor(ctx, c.x, c.y, o.name, o.color)
      }
    })
  }

  function drawCursor(ctx, x, y, name, col) {
    const k = 1 / scale * Math.min(2, window.devicePixelRatio || 1) // keep the same size on screen
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(k, k)
    ctx.fillStyle = col
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, 0); ctx.lineTo(0, 16); ctx.lineTo(4.5, 12); ctx.lineTo(11, 12); ctx.closePath()
    ctx.fill(); ctx.stroke()
    ctx.font = `600 11px ${FONT}`
    const w = ctx.measureText(name).width + 12
    ctx.beginPath()
    ctx.roundRect(10, 14, w, 19, 7)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, 16, 24)
    ctx.restore()
  }

  // --- drawing with the mouse, pen or finger ------------------------------------------
  let drawing = null // {s, sent, pointerId}
  let erasing = null // {gone: []}
  let liveTimer = 0
  let lastCur = 0

  function toBoard(e) {
    const r = top.getBoundingClientRect()
    return [Math.round((e.clientX - r.left) * W / r.width), Math.round((e.clientY - r.top) * H / r.height)]
  }

  function strokeWidth() {
    const sz = SIZES[size]
    return tool === 'hl' ? sz.pen * 3.5 : tool === 'text' ? sz.text : sz.pen
  }

  top.addEventListener('pointerdown', e => {
    if (!cur || e.button > 0) return
    if (editor) { commitEditor(); return }
    e.preventDefault()
    top.setPointerCapture?.(e.pointerId)
    const [x, y] = toBoard(e)
    if (tool === 'eraser') {
      erasing = {gone: []}
      eraseAt(x, y)
      return
    }
    if (tool === 'text' || tool === 'note') {
      const hit = findBox(x, y)
      if (hit) openEditor(hit.k, hit.p[0], hit.p[1], hit)
      else openEditor(tool, tool === 'note' ? clamp(x - NOTE / 2, 0, W - NOTE) : x, tool === 'note' ? clamp(y - 30, 0, H - NOTE) : y - strokeWidth() / 2)
      return
    }
    const s = {id: uid(), k: tool, c: color, w: strokeWidth(), p: tool === 'pen' || tool === 'hl' ? [x, y] : [x, y, x, y], n: me.name, t: Date.now()}
    drawing = {s, sent: 0, pointerId: e.pointerId}
    drawTop()
  })

  top.addEventListener('pointermove', e => {
    if (!cur) return
    const [x, y] = toBoard(e)
    const now = performance.now()
    if (now - lastCur > 80) {
      lastCur = now
      send({t: 'cur', b: cur.key, x, y}, viewerIds(cur))
    }
    if (erasing) { eraseAt(x, y); return }
    if (!drawing || drawing.pointerId !== e.pointerId) return
    const s = drawing.s
    if (s.k === 'pen' || s.k === 'hl') {
      const events = e.getCoalescedEvents?.() || [e]
      for (const ev of events) {
        const [px, py] = toBoard(ev)
        const lx = s.p[s.p.length - 2]
        const ly = s.p[s.p.length - 1]
        if (Math.hypot(px - lx, py - ly) < 2) continue
        s.p.push(px, py)
      }
      if (s.p.length >= MAX_POINTS * 2) { finishStroke(); drawing = {s: {...s, id: uid(), p: s.p.slice(-2)}, sent: 0, pointerId: e.pointerId} }
    } else {
      let [x2, y2] = [x, y]
      if (e.shiftKey) { // keep shapes straight / square
        const dx = x2 - s.p[0]
        const dy = y2 - s.p[1]
        if (s.k === 'line' || s.k === 'arrow') {
          const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
          const len = Math.hypot(dx, dy)
          x2 = Math.round(s.p[0] + len * Math.cos(a)); y2 = Math.round(s.p[1] + len * Math.sin(a))
        } else {
          const m = Math.max(Math.abs(dx), Math.abs(dy))
          x2 = s.p[0] + Math.sign(dx || 1) * m; y2 = s.p[1] + Math.sign(dy || 1) * m
        }
      }
      s.p[2] = x2; s.p[3] = y2
    }
    drawTop()
    if (now - liveTimer > 50) { liveTimer = now; sendLive() }
  })

  function sendLive() {
    if (!drawing || !cur) return
    const s = drawing.s
    const targets = viewerIds(cur)
    if (!targets.length) return
    if (s.k === 'pen' || s.k === 'hl') {
      const o = Math.max(0, drawing.sent - 2) // repeat the last point so pieces join up
      if (s.p.length <= drawing.sent) return
      send({t: 'live', b: cur.key, id: s.id, k: s.k, c: s.c, w: s.w, o, p: s.p.slice(o, o + 800)}, targets)
      drawing.sent = Math.min(s.p.length, o + 800)
    } else send({t: 'live', b: cur.key, id: s.id, k: s.k, c: s.c, w: s.w, p: s.p}, targets)
  }

  function finishStroke() {
    if (!drawing) return
    const s = drawing.s
    drawing = null
    const tiny = (s.k !== 'pen' && s.k !== 'hl') && Math.hypot(s.p[2] - s.p[0], s.p[3] - s.p[1]) < 4
    if (!tiny) commit([cleanStroke(s)].filter(Boolean), [])
    drawTop()
  }

  const endPointer = e => {
    if (erasing) {
      clearTimeout(eraseTimer)
      flushErase()
      if (erasing.gone.length) { undo.push({a: [], d: erasing.gone}); if (undo.length > 100) undo.shift(); redo.length = 0 }
      erasing = null
      drawButtons()
      return
    }
    if (drawing && drawing.pointerId === e.pointerId) finishStroke()
  }
  top.addEventListener('pointerup', endPointer)
  top.addEventListener('pointercancel', endPointer)
  top.addEventListener('pointerleave', () => { if (cur && !drawing) send({t: 'cur', b: cur.key, x: -1, y: -1}, viewerIds(cur)) })
  top.addEventListener('dblclick', e => {
    if (!cur) return
    const [x, y] = toBoard(e)
    const hit = findBox(x, y)
    if (hit) openEditor(hit.k, hit.p[0], hit.p[1], hit)
  })

  // erased objects disappear at once here, and are sent in small batches
  let eraseQueue = []
  let eraseTimer = 0
  function eraseAt(x, y) {
    const gone = [...cur.objs.values()].filter(s => hits(s, x, y, 10))
    if (!gone.length) return
    erasing.gone.push(...gone)
    applyOps(cur, [], gone.map(s => s.id))
    eraseQueue.push(...gone.map(s => s.id))
    eraseTimer ||= setTimeout(flushErase, 120)
    drawButtons()
  }
  function flushErase() {
    eraseTimer = 0
    if (cur && eraseQueue.length) send({t: 'ops', b: cur.key, a: [], d: eraseQueue}, audience(cur))
    eraseQueue = []
  }

  function findBox(x, y) {
    const list = [...cur.objs.values()].reverse()
    return list.find(s => (s.k === 'text' || s.k === 'note') && hits(s, x, y, 6)) || null
  }

  // --- typing text and sticky notes -------------------------------------------------
  let editor = null // {ta, k, x, y, replacing}
  function openEditor(k, x, y, old) {
    commitEditor()
    const ta = el('textarea', 'wb-editor' + (k === 'note' ? ' note' : ''))
    ta.maxLength = MAX_TEXT
    ta.placeholder = k === 'note' ? 'Write a note…' : 'Type here…'
    ta.value = old?.s || ''
    ta.spellcheck = true
    const c = old?.c || color
    const w = old?.w || (k === 'text' ? strokeWidth() : 24)
    editor = {ta, k, x, y, c, w, replacing: old?.id || null, old}
    ta.style.setProperty('--c', k === 'note' ? pastel(c) : c)
    ta.style.setProperty('--bar', c)
    ta.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); cancelEditor() }
      else if (e.key === 'Enter' && (!e.shiftKey || e.ctrlKey || e.metaKey)) { e.preventDefault(); commitEditor() }
      e.stopPropagation()
    })
    ta.addEventListener('input', autosize)
    ta.addEventListener('blur', () => setTimeout(() => { if (editor?.ta === ta) commitEditor() }, 0))
    sheet.append(ta)
    placeEditor()
    autosize()
    drawBase() // hide the old version while editing it
    ta.focus()
  }
  function placeEditor() {
    const e = editor
    const k = sheet.clientWidth / W
    e.ta.style.left = e.x * k + 'px'
    e.ta.style.top = e.y * k + 'px'
    if (e.k === 'note') {
      e.ta.style.width = NOTE * k + 'px'
      e.ta.style.height = NOTE * k + 'px'
      e.ta.style.fontSize = 24 * k + 'px'
      e.ta.style.padding = `${26 * k}px ${18 * k}px`
    } else {
      e.ta.style.fontSize = e.w * k + 'px'
    }
  }
  function autosize() {
    if (!editor || editor.k === 'note') return
    const ta = editor.ta
    ta.style.height = 'auto'
    ta.style.height = ta.scrollHeight + 'px'
    ta.style.width = 'auto'
    ta.style.width = Math.max(80, ta.scrollWidth + 8) + 'px'
  }
  function commitEditor() {
    const e = editor
    if (!e) return
    editor = null
    e.ta.remove()
    const text = e.ta.value.replace(/\s+$/, '')
    const old = e.old && cur?.objs.has(e.old.id) ? e.old : null
    if (old && old.s === text) { drawBase(); return }
    const add = text.trim() ? [cleanStroke({id: uid(), k: e.k, c: e.c, w: e.w, p: [e.x, e.y], s: text, n: me.name, t: Date.now()})].filter(Boolean) : []
    if (add.length || old) commit(add, old ? [old] : [])
    drawBase()
  }
  function cancelEditor() {
    if (!editor) return
    editor.ta.remove()
    editor = null
    drawBase()
  }

  // --- the other buttons ---------------------------------------------------------------
  function clearAll() {
    if (!cur?.objs.size) return
    if (!confirm('Clear the whiteboard for everyone in this room?\n\nYou can undo this straight after.')) return
    commit([], [...cur.objs.values()])
  }

  function saveImage() {
    if (!cur) return
    commitEditor()
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
    for (const s of cur.objs.values()) drawStroke(ctx, s)
    const d = new Date()
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}-${String(d.getMinutes()).padStart(2, '0')}`
    const a = document.createElement('a')
    a.download = `Whiteboard - ${cur.title.replace(/[\\/:*?"<>|]/g, '')} - ${stamp}.png`
    c.toBlob(blob => {
      if (!blob) return
      a.href = URL.createObjectURL(blob)
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    }, 'image/png')
    toast('Whiteboard saved as a picture')
  }

  // --- opening and closing ---------------------------------------------------------------
  function open(key = hereKey()) {
    if (!room) return
    const b = board(key)
    if (!b) return
    if (cur && cur !== b) close()
    hideInvite()
    cur = b
    undo.length = 0
    redo.length = 0
    title.textContent = 'Whiteboard'
    sub.textContent = b.title + (b.zone?.private ? ' · private room' : '')
    setFoot(b.zone?.private
      ? `Shared live with the people in ${b.title}. Kept on each person's computer for ${KEEP_DAYS} days.`
      : `Shared live with everyone in ${b.title}. Kept on each person's computer for ${KEEP_DAYS} days.`)
    panel.hidden = false
    btn.classList.add('active')
    document.querySelector('#app')?.classList.add('wb-open')
    document.activeElement?.blur?.()
    placePanel()
    requestAnimationFrame(fitSheet)
    drawButtons()
    drawPeople()
    updateEmpty()
    send({t: 'here', b: b.key, on: true}, audience(b))
    send({t: 'req', b: b.key}, audience(b))
    // the person has seen this board now: drop any invite and its 20 s quiet
    // time, so a later "X opened the whiteboard" is not swallowed
    hideInvite()
    lastInvite = 0
  }

  function close() {
    if (!cur) return
    commitEditor()
    finishStroke()
    clearTimeout(eraseTimer)
    flushErase()
    send({t: 'here', b: cur.key, on: false}, audience(cur))
    cur = null
    drawing = erasing = null
    live.clear()
    cursors.clear()
    panel.hidden = true
    btn.classList.remove('active')
    document.querySelector('#app')?.classList.remove('wb-open')
  }

  // "Sara opened the whiteboard" for people in the same room
  let inviteTimer = 0
  let lastInvite = 0
  function maybeInvite(o, key) {
    if (cur || hereKey() !== key) return
    const place = parseKey(key)
    if (!place.zone && !o.near) return // on an open floor, only tell the people talking to them
    if (Date.now() - lastInvite < 20000) return
    lastInvite = Date.now()
    invite.innerHTML = ''
    const txt = el('span', null, `${o.name} opened the whiteboard`)
    const go = el('button', 'wb-btn primary', 'Open')
    go.type = 'button'
    go.onclick = () => open(key)
    const no = el('button', 'wb-icon')
    no.type = 'button'
    no.title = 'Dismiss'
    no.innerHTML = icon('close')
    no.onclick = hideInvite
    invite.append(el('span', 'wb-invite-ic'), txt, go, no)
    invite.querySelector('.wb-invite-ic').innerHTML = icon('board')
    invite.hidden = false
    clearTimeout(inviteTimer)
    inviteTimer = setTimeout(hideInvite, 12000)
  }
  function hideInvite() { invite.hidden = true }

  // --- whiteboards on the map -----------------------------------------------------------
  const BOARD_ITEMS = ['whiteboard', 'wbstand']
  function nearBoard() {
    const map = maps[me.map]
    for (const d of map?.decor || []) {
      if (!BOARD_ITEMS.includes(d.k)) continue
      const it = ITEMS[d.k]
      const dx = Math.max(d.x - me.x, 0, me.x - (d.x + it.w - 1))
      const dy = Math.max(d.y - me.y, 0, me.y - (d.y + it.h - 1))
      if (dx <= 1 && dy <= 1) return d
    }
    return null
  }

  function click(tx, ty) {
    const map = maps[me.map]
    const d = map?.decor?.find(d => BOARD_ITEMS.includes(d.k) && tx >= d.x && tx < d.x + ITEMS[d.k].w && ty >= d.y && ty < d.y + ITEMS[d.k].h)
    if (!d || nearBoard() !== d) return false
    open()
    return true
  }

  function keydown(e) {
    if (cur) {
      if (docked && !editor && e.key.startsWith('Arrow')) return false // walk around the room
      const k = e.key.toLowerCase()
      if (e.key === 'Escape' || k === 'b') close()
      else if (!e.ctrlKey && !e.metaKey && (k === 'm' || k === 'v')) return false // mic / camera still work
      else if ((e.ctrlKey || e.metaKey) && k === 'z') step(...(e.shiftKey ? [redo, undo] : [undo, redo]))
      else if ((e.ctrlKey || e.metaKey) && k === 'y') step(redo, undo)
      else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const t = TOOLS.find(t => t[2].toLowerCase() === k)
        if (t) setTool(t[0])
      }
      return true // the avatar doesn't move while the board is open
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return false
    if (e.key === 'b' || e.key === 'B') { open(); return true }
    if ((e.key === 'x' || e.key === 'X') && nearBoard()) { open(); return true }
    return false
  }

  // a hint above a whiteboard on the map when you stand next to it
  function drawOverlay(ctx, map, tile) {
    if (cur) return
    const d = nearBoard()
    if (!d) return
    const it = ITEMS[d.k]
    const cx = (d.x + it.w / 2) * tile
    const y = d.y * tile - (d.k === 'wbstand' ? 14 : 4)
    const textA = 'Whiteboard'
    const textB = 'Press X or click to draw'
    ctx.save()
    ctx.font = `600 11px ${FONT}`
    const w = Math.max(ctx.measureText(textA).width, ctx.measureText(textB).width) + 22
    const h = 36
    const x = cx - w / 2
    ctx.fillStyle = 'rgba(31,35,53,.12)'
    ctx.beginPath(); ctx.roundRect(x, y - h + 2, w, h, 10); ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath(); ctx.roundRect(x, y - h, w, h, 10); ctx.fill()
    ctx.fillStyle = '#6c5ce7'
    ctx.fillRect(x + 8, y - h + 6, 3, h - 12)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#1f2335'
    ctx.fillText(textA, x + 16, y - h + 6)
    ctx.font = `500 11px ${FONT}`
    ctx.fillStyle = '#6f7590'
    ctx.fillText(textB, x + 16, y - h + 20)
    ctx.restore()
  }

  addEventListener('resize', () => { placePanel(); fitSheet() })

  return {
    attach,
    peerLeft,
    keydown,
    click,
    drawOverlay,
    open,
    close,
    isOpen: () => !!cur,
    setDocked,
    placeChanged: close,
    // for the automated test
    _debug: () => ({key: cur?.key || null, objects: cur ? [...cur.objs.values()] : [], viewers: cur ? viewerIds(cur) : [], live: live.size, cursors: cursors.size})
  }
}
