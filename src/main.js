import config from './config.js'
import {buildWorld, isBlocked, zoneAt, portalAt, findPath} from './world.js'
import {paintMap, drawAvatar, TILE} from './render.js'
import {joinCampus} from './net.js'
import {initAttendance, attendanceLabel} from './attendance.js'

const $ = s => document.querySelector(s)
const params = new URLSearchParams(location.search)
const campusId = (params.get('campus') || 'main').slice(0, 64)
const relayUrl = params.get('relay') // optional self-hosted relay, e.g. ws://localhost:8787

const maps = buildWorld(config)
const painted = {}
const getPainted = id => (painted[id] ||= paintMap(maps[id]))

const COLORS = ['#4f6bff', '#f08a3c', '#22a874', '#e5487a', '#8b5cf6', '#0ea5c6', '#eab308', '#ef4444', '#64748b', '#14b8a6']
const STEP_MS = 140
const R = config.proximityRadius

const prefs = JSON.parse(localStorage.getItem('oc-prefs') || '{}')
let micOn = prefs.mic ?? true
let camOn = prefs.cam ?? true
let localStream = null
let screenStream = null
let room = null
let posState, profState, chatAction, emoteAction

const me = {
  id: null, name: '', color: prefs.color || COLORS[0], company: '',
  map: 'plaza', x: 0, y: 0, rx: 0, ry: 0, dir: 'down',
  moving: false, from: null, to: null, t0: 0, path: [], away: false, emote: null, emoteAt: 0
}
const others = new Map() // userId -> avatar
const remoteMedia = new Map() // userId -> {cam, screen}

// ---------------------------------------------------------------------------
// Lobby
// ---------------------------------------------------------------------------
document.title = config.campusName
$('#lobby-title').textContent = config.campusName
$('#campus-line').textContent = `Campus: "${campusId}" · peer-to-peer, no account needed`
$('#in-name').value = prefs.name || ''

const sel = $('#in-company')
for (const c of config.companies) sel.add(new Option(c.name, c.id))
sel.add(new Option('Guest (no company)', ''))
sel.value = prefs.company ?? config.companies[0]?.id ?? ''

function drawSwatches() {
  const box = $('#swatches')
  box.innerHTML = ''
  for (const c of COLORS) {
    const b = document.createElement('button')
    b.type = 'button'
    b.style.background = c
    if (c === me.color) b.className = 'sel'
    b.onclick = () => { me.color = c; drawSwatches() }
    box.append(b)
  }
}
drawSwatches()

async function getMedia() {
  const video = {width: {ideal: 320}, height: {ideal: 240}, frameRate: {ideal: 15}}
  const audio = {echoCancellation: true, noiseSuppression: true, autoGainControl: true}
  for (const c of [{audio, video}, {audio}, {video}]) {
    try { return await navigator.mediaDevices.getUserMedia(c) } catch {}
  }
  return null
}

const hasVideo = () => !!localStream?.getVideoTracks().length
const hasAudio = () => !!localStream?.getAudioTracks().length

function applyTracks() {
  localStream?.getAudioTracks().forEach(t => (t.enabled = micOn))
  localStream?.getVideoTracks().forEach(t => (t.enabled = camOn))
  for (const [id, on, avail] of [
    ['#lob-mic', micOn, hasAudio()], ['#btn-mic', micOn, hasAudio()],
    ['#lob-cam', camOn, hasVideo()], ['#btn-cam', camOn, hasVideo()]
  ]) {
    const b = $(id)
    b.className = 'round ' + (on && avail ? 'on' : 'off')
    if (!avail) b.title = 'No device / permission'
  }
  $('#preview-empty').hidden = camOn && hasVideo()
  for (const o of others.values()) setOutgoing(o, o.near)
  profState?.set(p => ({...p, mic: micOn && hasAudio(), cam: camOn && hasVideo()}))
  renderTiles()
}

$('#lob-mic').onclick = () => { micOn = !micOn; applyTracks() }
$('#lob-cam').onclick = () => { camOn = !camOn; applyTracks() }

getMedia().then(s => {
  localStream = s
  $('#preview').srcObject = s
  applyTracks()
})

$('#join-form').onsubmit = async e => {
  e.preventDefault()
  me.name = $('#in-name').value.trim().slice(0, 24) || 'Guest'
  me.company = sel.value
  localStorage.setItem('oc-prefs', JSON.stringify({name: me.name, color: me.color, company: me.company, mic: micOn, cam: camOn}))
  $('#join-btn').disabled = true
  $('#join-btn').textContent = 'Joining…'
  try {
    await enter()
  } catch (err) {
    console.error(err)
    $('#join-btn').disabled = false
    $('#join-btn').textContent = 'Join campus'
    alert('Could not join: ' + err.message)
  }
}

// ---------------------------------------------------------------------------
// Joining & networking
// ---------------------------------------------------------------------------
async function enter() {
  const start = maps[me.company] || maps.plaza
  me.map = start.id
  const spot = freeSpotNear(start, start.spawn.x, start.spawn.y)
  me.x = me.rx = spot.x
  me.y = me.ry = spot.y

  room = await joinCampus({config, campusId, relayUrl})
  const self = await room.getSelf()
  me.id = self.userId

  posState = room.makeUserState('pos', {m: me.map, x: me.x, y: me.y, d: me.dir})
  profState = room.makeUserState('profile', profile())
  posState.set({m: me.map, x: me.x, y: me.y, d: me.dir})
  profState.set(profile())
  chatAction = room.makeAction('chat')
  emoteAction = room.makeAction('emote')

  room.onPeerJoin(({peerId, userId}) => {
    const o = upsert(userId)
    o.peerId = peerId
    refreshPeople()
  }, {replay: true})

  room.onPeerLeave(({userId}) => {
    const o = others.get(userId)
    if (o) sysMsg(`${o.name} left`)
    others.delete(userId)
    remoteMedia.delete(userId)
    dropOutgoing(userId)
    refreshPeople()
    renderTiles()
  })

  posState.onChange((v, {userId, self, removed}) => {
    if (self) return
    if (removed || !v) return
    const o = upsert(userId)
    const changedMap = o.map !== v.m
    o.map = v.m
    o.x = v.x
    o.y = v.y
    o.dir = v.d
    if (changedMap || o.rx == null) { o.rx = v.x; o.ry = v.y }
    if (changedMap) refreshPeople()
  }, {replay: true})

  profState.onChange((v, {userId, self, removed}) => {
    if (self || removed || !v) return
    const o = upsert(userId)
    const isNew = !o.name
    Object.assign(o, {name: v.name, color: v.color, company: v.company, micOff: !v.mic, camOff: !v.cam, away: v.away, screen: v.screen})
    if (isNew) sysMsg(`${o.name} is here`)
    refreshPeople()
    renderTiles()
  }, {replay: true})

  room.onPeerStream((stream, {userId, metadata}) => {
    const type = metadata?.type === 'screen' ? 'screen' : 'cam'
    const m = remoteMedia.get(userId) || {}
    m[type] = stream
    remoteMedia.set(userId, m)
    stream.getTracks().forEach(t => { t.onunmute = renderTiles; t.onended = renderTiles })
    renderTiles()
  }, {replay: true})

  chatAction.onMessage((data, {userId}) => {
    const o = others.get(userId)
    if (!o || typeof data?.text !== 'string') return
    if (data.scope === 'map' && data.m !== me.map) return
    if (data.scope === 'near' && !o.near) return
    addMsg(o.name, o.color, data.text.slice(0, 500), data.scope, maps[data.m]?.name)
  })

  emoteAction.onMessage((e, {userId}) => {
    const o = others.get(userId)
    if (o && typeof e === 'string' && e.length <= 4) { o.emote = e; o.emoteAt = performance.now() }
  })

  initAttendance({
    room, campusId, me, others, toast, sysMsg, onChange: refreshPeople,
    companyName: id => config.companies.find(c => c.id === id)?.name || 'Guest'
  })

  $('#lobby').hidden = true
  $('#app').hidden = false
  resize()
  updateHud()
  refreshPeople()
  renderTiles()
  sysMsg(`Welcome to ${config.campusName}! Walk close to someone to talk.`)
  setInterval(computeNear, 200)
  requestAnimationFrame(frame)
}

function profile() {
  return {
    name: me.name, color: me.color, company: me.company,
    mic: micOn && hasAudio(), cam: camOn && hasVideo(), away: me.away, screen: !!screenStream
  }
}

function upsert(userId) {
  let o = others.get(userId)
  if (!o) {
    o = {id: userId, name: '', color: '#888', map: null, x: 0, y: 0, rx: null, ry: null, dir: 'down', near: false}
    others.set(userId, o)
  }
  return o
}

const visible = o => o.name && o.map && o.rx != null

// ---------------------------------------------------------------------------
// Proximity: who can hear / see whom
// ---------------------------------------------------------------------------
function computeNear() {
  const map = maps[me.map]
  const myZone = zoneAt(map, me.x, me.y)
  const myPriv = myZone?.private ? myZone : null
  let changed = false
  for (const o of others.values()) {
    let near = false
    let dist = Infinity
    if (visible(o) && o.map === me.map && o.peerId && !me.away && !o.away) {
      dist = Math.hypot(o.x - me.x, o.y - me.y)
      const z = zoneAt(map, o.x, o.y)
      const oPriv = z?.private ? z : null
      if (myPriv || oPriv) near = myPriv === oPriv
      else near = dist <= R + (o.near ? 1 : 0) // a little hysteresis
    }
    o.dist = dist
    o.inPrivate = !!myPriv
    if (near !== o.near) {
      o.near = near
      changed = true
      if (near) sendMediaTo(o)
      else stopMediaTo(o)
    }
  }
  if (changed) renderTiles()
  updateVolumes()
}

// Each person we meet gets their own copy (clone) of our camera/mic stream.
// Walking away just switches that copy's tracks off, so nothing is sent to
// people who are far away, and meeting again is instant (no renegotiation).
const outgoing = new Map() // userId -> {peerId, cam, screen}

function setOutgoing(o, on) {
  const s = outgoing.get(o.id)
  if (!s) return
  s.cam?.getAudioTracks().forEach(t => (t.enabled = on && micOn))
  s.cam?.getVideoTracks().forEach(t => (t.enabled = on && camOn))
  s.screen?.getTracks().forEach(t => (t.enabled = on))
}

function sendMediaTo(o) {
  let s = outgoing.get(o.id)
  if (!s) outgoing.set(o.id, (s = {peerId: o.peerId}))
  if (localStream && !s.cam) {
    s.cam = localStream.clone()
    room.addStream(s.cam, {target: o.peerId, metadata: {type: 'cam'}}).catch(console.warn)
  }
  if (screenStream && !s.screen) {
    s.screen = screenStream.clone()
    room.addStream(s.screen, {target: o.peerId, metadata: {type: 'screen'}}).catch(console.warn)
  }
  setOutgoing(o, true)
}

function stopMediaTo(o) {
  setOutgoing(o, false)
}

function dropOutgoing(userId) {
  const s = outgoing.get(userId)
  if (!s) return
  s.cam?.getTracks().forEach(t => t.stop())
  s.screen?.getTracks().forEach(t => t.stop())
  outgoing.delete(userId)
}

function updateVolumes() {
  for (const o of others.values()) {
    const v = tiles.get(o.id + ':cam')?.querySelector('video')
    if (!v) continue
    // full volume up close or in a meeting room, fading towards the edge
    v.volume = o.inPrivate ? 1 : Math.max(0.15, Math.min(1, 1 - (o.dist - 1.5) / (R + 1)))
  }
}

// ---------------------------------------------------------------------------
// Video tiles
// ---------------------------------------------------------------------------
const tiles = new Map()

function makeTile(key, {name, color, self, screen}) {
  const el = document.createElement('div')
  el.className = 'vtile' + (self ? ' self' : '') + (screen ? ' screen' : '')
  el.innerHTML = '<video autoplay playsinline></video><div class="ph"><span></span></div><div class="nm"></div>'
  const v = el.querySelector('video')
  if (self || screen) v.muted = true
  if (screen) el.onclick = () => openStage(v.srcObject)
  tiles.set(key, el)
  $('#videos').append(el)
  return el
}

function setTile(key, {name, color, stream, showVideo, self, screen}) {
  const el = tiles.get(key) || makeTile(key, {self, screen})
  const v = el.querySelector('video')
  if (v.srcObject !== stream) {
    v.srcObject = stream || null
    if (stream) v.play().catch(() => {})
  }
  el.querySelector('.nm').textContent = name
  const ph = el.querySelector('.ph')
  ph.hidden = showVideo
  v.style.visibility = showVideo ? 'visible' : 'hidden'
  const span = ph.querySelector('span')
  span.textContent = (name || '?')[0].toUpperCase()
  span.style.background = color
}

function renderTiles() {
  if (!room) return
  const want = new Set()
  const anyNear = [...others.values()].some(o => o.near)
  if (anyNear || screenStream) {
    want.add('me:cam')
    setTile('me:cam', {name: `${me.name} (you)`, color: me.color, stream: localStream, showVideo: camOn && hasVideo(), self: true})
    if (screenStream) {
      want.add('me:screen')
      setTile('me:screen', {name: 'Your screen', color: me.color, stream: screenStream, showVideo: true, screen: true})
    }
  }
  for (const o of others.values()) {
    if (!o.near) continue
    const m = remoteMedia.get(o.id) || {}
    want.add(o.id + ':cam')
    const camLive = !!m.cam?.getVideoTracks().length
    setTile(o.id + ':cam', {name: (o.micOff ? '🔇 ' : '') + o.name, color: o.color, stream: m.cam, showVideo: camLive && !o.camOff})
    if (o.screen && m.screen) {
      want.add(o.id + ':screen')
      setTile(o.id + ':screen', {name: `${o.name}'s screen`, color: o.color, stream: m.screen, showVideo: true, screen: true})
    }
  }
  for (const [k, el] of tiles) {
    if (!want.has(k)) {
      el.querySelector('video').srcObject = null
      el.remove()
      tiles.delete(k)
    }
  }
  updateVolumes()
}

function openStage(stream) {
  if (!stream) return
  $('#stage').hidden = false
  $('#stage video').srcObject = stream
}
$('#stage-close').onclick = () => { $('#stage').hidden = true; $('#stage video').srcObject = null }

// ---------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------
const keys = []
const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right'
}
const DELTA = {up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0]}
const typing = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)

addEventListener('keydown', e => {
  if (!room) return
  if (typing()) {
    if (e.key === 'Escape') document.activeElement.blur()
    return
  }
  const dir = KEYMAP[e.key]
  if (dir) {
    e.preventDefault()
    if (!keys.includes(dir)) keys.push(dir)
    me.path = []
  } else if (e.key === 'Enter') {
    e.preventDefault()
    showTab('chat')
    $('#chat-in').focus()
  } else if (e.key === 'm' || e.key === 'M') $('#btn-mic').click()
  else if (e.key === 'v' || e.key === 'V') $('#btn-cam').click()
})
addEventListener('keyup', e => {
  const dir = KEYMAP[e.key]
  if (dir) keys.splice(keys.indexOf(dir) >>> 0, 1)
})
addEventListener('blur', () => (keys.length = 0))

function tryStep(now) {
  let dir = keys[keys.length - 1]
  let target = null
  if (dir) {
    target = [me.x + DELTA[dir][0], me.y + DELTA[dir][1]]
  } else if (me.path.length) {
    target = me.path.shift()
    const dx = target[0] - me.x
    const dy = target[1] - me.y
    dir = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up'
  } else return
  me.dir = dir
  const map = maps[me.map]
  if (isBlocked(map, target[0], target[1])) {
    me.path = []
    posState.set(p => ({...p, d: dir}))
    return
  }
  me.moving = true
  me.from = [me.x, me.y]
  me.to = target
  me.t0 = now
  me.x = target[0]
  me.y = target[1]
  posState.set({m: me.map, x: me.x, y: me.y, d: dir})
}

function arrive() {
  me.moving = false
  const p = portalAt(maps[me.map], me.x, me.y)
  if (p) teleport(p.to, p.tx, p.ty)
}

function freeSpotNear(map, x, y) {
  const spots = []
  for (let dy = -2; dy <= 0; dy++) for (let dx = -2; dx <= 2; dx++) {
    const nx = x + dx
    const ny = y + dy
    if (!isBlocked(map, nx, ny) && !portalAt(map, nx, ny)) spots.push({x: nx, y: ny})
  }
  return spots[Math.floor(Math.random() * spots.length)] || {x, y}
}

function teleport(mapId, x, y) {
  me.map = mapId
  me.x = me.rx = x
  me.y = me.ry = y
  me.path = []
  keys.length = 0
  posState.set({m: me.map, x, y, d: 'down'})
  updateHud()
  refreshPeople()
  computeNear()
}

// ---------------------------------------------------------------------------
// Rendering loop
// ---------------------------------------------------------------------------
const canvas = $('#world')
const ctx = canvas.getContext('2d')
let zoom = 1.5
let cam = {x: 0, y: 0}

function resize() {
  const dpr = devicePixelRatio || 1
  canvas.width = canvas.clientWidth * dpr
  canvas.height = canvas.clientHeight * dpr
  zoom = Math.max(0.8, Math.min(1.6, canvas.clientHeight / (22 * TILE)))
}
addEventListener('resize', resize)

function frame(now) {
  // local movement
  if (me.moving) {
    const t = Math.min(1, (now - me.t0) / STEP_MS)
    me.rx = me.from[0] + (me.to[0] - me.from[0]) * t
    me.ry = me.from[1] + (me.to[1] - me.from[1]) * t
    if (t >= 1) arrive()
  }
  if (!me.moving) tryStep(now)

  // remote smoothing
  for (const o of others.values()) {
    if (!visible(o)) continue
    const dx = o.x - o.rx
    const dy = o.y - o.ry
    const d = Math.hypot(dx, dy)
    if (d > 4) { o.rx = o.x; o.ry = o.y }
    else if (d > 0.001) {
      const s = Math.min(d, 16 / 1000 * (1000 / STEP_MS) * 1.15)
      o.rx += (dx / d) * s
      o.ry += (dy / d) * s
    }
    o.moving = d > 0.05
  }

  const map = maps[me.map]
  const dpr = devicePixelRatio || 1
  const vw = canvas.width / dpr / zoom
  const vh = canvas.height / dpr / zoom
  const mw = map.w * TILE
  const mh = map.h * TILE
  // leave room for the video strip (top) and toolbar (bottom)
  const padTop = 40 / zoom
  const padBottom = 110 / zoom
  const tx = mw <= vw ? (mw - vw) / 2 : Math.max(0, Math.min(mw - vw, me.rx * TILE + TILE / 2 - vw / 2))
  const ty = mh + padTop + padBottom <= vh
    ? (mh - vh) / 2 + (padBottom - padTop) / 2
    : Math.max(-padTop, Math.min(mh - vh + padBottom, me.ry * TILE + TILE / 2 - vh / 2 + (padBottom - padTop) / 2))
  cam = {x: tx, y: ty}

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#2a2e44'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -cam.x * dpr * zoom, -cam.y * dpr * zoom)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(getPainted(me.map), 0, 0)

  // proximity radius hint
  if (!zoneAt(map, me.x, me.y)?.private) {
    ctx.fillStyle = 'rgba(120,140,255,.08)'
    ctx.strokeStyle = 'rgba(79,107,255,.35)'
    ctx.setLineDash([4, 6])
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(me.rx * TILE + TILE / 2, me.ry * TILE + TILE / 2, (R + 0.5) * TILE, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.setLineDash([])
  }

  const list = [...others.values()].filter(o => visible(o) && o.map === me.map)
  const meA = {...me, micOff: !(micOn && hasAudio()), name: me.name}
  list.push(meA)
  list.sort((a, b) => a.ry - b.ry)
  for (const a of list) drawAvatar(ctx, a, now, {self: a === meA, near: a.near})

  requestAnimationFrame(frame)
}

canvas.addEventListener('mousedown', () => document.activeElement?.blur())
canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect()
  const x = Math.floor(((e.clientX - r.left) / zoom + cam.x) / TILE)
  const y = Math.floor(((e.clientY - r.top) / zoom + cam.y) / TILE)
  const path = findPath(maps[me.map], me.x, me.y, x, y)
  if (path) { me.path = path; keys.length = 0 }
})

function walkTo(o) {
  if (o.map !== me.map) {
    toast(`${o.name} is in ${maps[o.map]?.name}`)
    return
  }
  const map = maps[me.map]
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const path = findPath(map, me.x, me.y, o.x + dx, o.y + dy)
    if (path && !portalAt(map, o.x + dx, o.y + dy)) { me.path = path; return }
  }
  toast(`Can't find a way to ${o.name}`)
}

// ---------------------------------------------------------------------------
// HUD, people list, chat
// ---------------------------------------------------------------------------
let lastZone = null
function updateHud() {
  const map = maps[me.map]
  $('#loc').textContent = '📍 ' + map.name
  const n = [...others.values()].filter(visible).length
  $('#conn').textContent = n ? `${n + 1} online` : 'Only you so far: share the invite link'
}

setInterval(() => {
  if (!room) return
  const z = zoneAt(maps[me.map], me.x, me.y)
  if (z !== lastZone) {
    lastZone = z
    $('#zone-pill').hidden = !z
    if (z) $('#zone-pill').textContent = (z.private ? '🔒 ' : '') + z.name + (z.private ? ' (private)' : '')
  }
  updateHud()
}, 300)

function refreshPeople() {
  const box = $('#tab-people')
  box.innerHTML = ''
  const groups = new Map()
  const all = [{...me, self: true}, ...[...others.values()].filter(visible)]
  for (const p of all) {
    if (!groups.has(p.map)) groups.set(p.map, [])
    groups.get(p.map).push(p)
  }
  const order = [me.map, 'plaza', ...Object.keys(maps)]
  for (const mapId of [...new Set(order)]) {
    const people = groups.get(mapId)
    if (!people) continue
    const g = document.createElement('div')
    g.className = 'group'
    const h = document.createElement('h4')
    h.innerHTML = '<span></span><span></span>'
    h.children[0].textContent = maps[mapId]?.name || mapId
    h.children[1].textContent = people.length
    g.append(h)
    for (const p of people) {
      const row = document.createElement('div')
      row.className = 'person'
      row.innerHTML = '<span class="dot"></span><div class="meta"><div class="nm"></div><div class="co"></div></div><span class="goto"></span>'
      row.querySelector('.dot').style.background = p.color
      row.querySelector('.dot').textContent = (p.name || '?')[0].toUpperCase()
      row.querySelector('.nm').textContent = p.name + (p.self ? ' (you)' : '') + (p.away ? ' 💤' : '')
      const co = config.companies.find(c => c.id === p.company)
      row.querySelector('.co').textContent = (co ? co.name : 'Guest') + attendanceLabel(p.self ? 'me' : p.id)
      if (!p.self) {
        row.querySelector('.goto').textContent = p.map === me.map ? 'walk to' : ''
        row.onclick = () => walkTo(others.get(p.id))
      }
      g.append(row)
    }
    box.append(g)
  }
}

function showTab(name) {
  document.querySelectorAll('#side nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === name))
  $('#tab-people').hidden = name !== 'people'
  $('#tab-chat').hidden = name !== 'chat'
  if (name === 'chat') { unread = 0; $('#unread').hidden = true }
}
document.querySelectorAll('#side nav button').forEach(b => (b.onclick = () => showTab(b.dataset.tab)))

let unread = 0
const SCOPE_LABEL = {all: '', map: 'office', near: 'nearby'}
function addMsg(name, color, text, scope, where) {
  const el = document.createElement('div')
  el.className = 'msg'
  const b = document.createElement('b')
  b.textContent = name
  b.style.color = color
  const tag = document.createElement('span')
  tag.className = 'tag'
  tag.textContent = SCOPE_LABEL[scope] ? `· ${SCOPE_LABEL[scope]}` : ''
  const body = document.createElement('div')
  body.textContent = text
  el.append(b, tag, body)
  pushMsg(el)
  if ($('#tab-chat').hidden) {
    unread++
    $('#unread').textContent = unread
    $('#unread').hidden = false
  }
}
function sysMsg(text) {
  const el = document.createElement('div')
  el.className = 'msg sys'
  el.textContent = text
  pushMsg(el)
}
function pushMsg(el) {
  const box = $('#messages')
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40
  box.append(el)
  while (box.children.length > 300) box.firstChild.remove()
  if (atBottom) box.scrollTop = box.scrollHeight
}

$('#chat-form').onsubmit = e => {
  e.preventDefault()
  const text = $('#chat-in').value.trim()
  if (!text) return
  const scope = document.querySelector('input[name=scope]:checked').value
  chatAction.send({text, scope, m: me.map})
  addMsg(me.name, me.color, text, scope)
  $('#chat-in').value = ''
}

// ---------------------------------------------------------------------------
// Toolbar
// ---------------------------------------------------------------------------
$('#btn-mic').onclick = () => { micOn = !micOn; applyTracks() }
$('#btn-cam').onclick = () => { camOn = !camOn; applyTracks() }

$('#btn-screen').onclick = async () => {
  if (screenStream) return stopScreen()
  try {
    screenStream = await navigator.mediaDevices.getDisplayMedia({video: {frameRate: 10}, audio: false})
  } catch { return }
  screenStream.getVideoTracks()[0].addEventListener('ended', stopScreen)
  $('#btn-screen').className = 'round active'
  for (const o of others.values()) if (o.near) sendMediaTo(o)
  profState.set(profile())
  renderTiles()
}

function stopScreen() {
  if (!screenStream) return
  for (const s of outgoing.values()) {
    if (!s.screen) continue
    try { room.removeStream(s.screen, {target: s.peerId}) } catch {}
    s.screen.getTracks().forEach(t => t.stop())
    s.screen = null
  }
  screenStream.getTracks().forEach(t => t.stop())
  screenStream = null
  $('#btn-screen').className = 'round'
  profState.set(profile())
  renderTiles()
}

document.querySelectorAll('.emote').forEach(b => (b.onclick = () => {
  me.emote = b.dataset.e
  me.emoteAt = performance.now()
  emoteAction.send(me.emote)
}))

$('#btn-away').onclick = () => {
  me.away = !me.away
  $('#btn-away').className = 'round' + (me.away ? ' active' : '')
  profState.set(profile())
  refreshPeople()
  computeNear()
  toast(me.away ? 'You are away: audio and video paused' : 'Welcome back')
}

$('#btn-invite').onclick = async () => {
  const u = new URL(location.href)
  u.search = ''
  u.searchParams.set('campus', campusId)
  if (relayUrl) u.searchParams.set('relay', relayUrl)
  try {
    await navigator.clipboard.writeText(u.toString())
    toast('Invite link copied')
  } catch {
    prompt('Copy this link:', u.toString())
  }
}

$('#btn-leave').onclick = async () => {
  try { await room.leave() } catch {}
  localStream?.getTracks().forEach(t => t.stop())
  screenStream?.getTracks().forEach(t => t.stop())
  location.reload()
}

let toastTimer
function toast(text) {
  $('#toast').textContent = text
  $('#toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('#toast').hidden = true), 2500)
}

// Test hook (used by the automated browser test)
window.__campus = {me, others, maps, teleport: (m, x, y) => teleport(m, x, y)}
