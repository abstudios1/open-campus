import {createChat} from './chat.js'
import config from './config.js'
import {buildWorld, isBlocked, zoneAt, portalAt, findPath} from './world.js'
import {paintMap, drawAvatar, drawThoughts, STEP_MS, START_MS, TILE, PIXEL, setPixelSnap} from './render.js'
import {isAvatarId, isSkin, DEFAULT_AVATAR} from './avatars.js'
import {createAvatarPicker} from './avatar-picker.js'
import {watchForUpdates} from './update-check.js'
import {joinArea} from './net.js'
import {turnServers} from './turn.js'
import {initAttendance, attendanceLabel, attachAttendance} from './attendance.js'
import {createDecor} from './decor.js'
import {zoneTitle} from './decor-items.js'
import {createWhiteboard} from './whiteboard.js'
import {createDominoes} from './dominoes.js'
import {createLogos} from './logo.js'
import {createStyleBots} from './style-bots.js'
import {initThought, cleanThought} from './thought.js'
import {initGuide} from './guide.js'
import {createMusic} from './music.js'
import {createRadio} from './radio.js'
import {createMicHelp, micProblemOf, micWords, micShort, MIC_PROBLEMS} from './mic-help.js'
import {seatAt, seatTaken, keepsSeat} from './seats.js'
import {createMeeting} from './meeting.js'
import {zombiesOn, drawZombie} from './zombies.js'
import {drawNight, nightLevel} from './night.js'
import {startPresence, presenceId} from './presence-cloud.js'
import {isMeetingRoom} from './meeting.js'

const $ = s => document.querySelector(s)
const params = new URLSearchParams(location.search)
const campusId = (params.get('campus') || 'main').slice(0, 64)
const relayUrl = params.get('relay') // optional self-hosted relay, e.g. ws://localhost:8787
const inviteArea = params.get('area') // invite links can point at a place…
const inviteCopy = Number(params.get('copy')) || 0 // …and at the copy your friends are in
// How many people fit in one copy of an area. ?cap=N can lower it (for testing).
const CAPACITY = Math.max(2, Math.min(config.areaCapacity || 40, Number(params.get('cap')) || Infinity))
const MAX_VIDEO = Math.max(1, config.maxVideoPeers || 10)

const worldHooks = {}
const maps = buildWorld(config, worldHooks)
const painted = {}
const getPainted = id => (painted[id] ||= paintMap(maps[id], () => delete painted[id])) // repaint when logos load

const COLORS = ['#4f6bff', '#f08a3c', '#22a874', '#e5487a', '#8b5cf6', '#0ea5c6', '#eab308', '#ef4444', '#64748b', '#14b8a6']
const R = config.proximityRadius

const prefs = JSON.parse(localStorage.getItem('oc-prefs') || '{}')
let micOn = prefs.mic ?? true
let camOn = prefs.cam ?? true
let localStream = null
let screenStream = null
let room = null // network room of the area you are in (null while switching)
let area = {id: null, copy: 0, close: null} // which area and copy you are connected to
let areaToken = 0
let posState, profState, emoteAction, chat

const me = {
  id: null, name: '', color: prefs.color || COLORS[0], company: '',
  avatar: isAvatarId(prefs.avatar) ? prefs.avatar : DEFAULT_AVATAR, skin: isSkin(prefs.skin) ? prefs.skin : null,
  map: 'plaza', x: 0, y: 0, rx: 0, ry: 0, dir: 'down',
  moving: false, from: null, to: null, t0: 0, path: [], away: false, emote: null, emoteAt: 0,
  sit: null, pendingSeat: null // see seats.js
}
const others = new Map() // userId -> avatar
const remoteMedia = new Map() // userId -> {cam, screen}

// Decorations: built-in ones plus whatever people placed (decor.js). Changing
// them only marks the cached map picture for redrawing.
const decor = createDecor({
  maps, hooks: worldHooks, campusId, me,
  toast: t => toast(t),
  onRepaint: id => { delete painted[id] }
})

// Shared whiteboard for meetings (whiteboard.js)
const board = createWhiteboard({campusId, me, others, maps, toast: t => toast(t)})
// Dominoes for two (dominoes.js)
const dominoes = createDominoes({me, others, maps, toast: t => toast(t)})
// Meeting rooms: room bar, meeting view, lock and knock (meeting.js)
const meeting = createMeeting({
  me, others, maps, board, toast: t => toast(t),
  onWalk: path => { keys.length = 0; me.pendingSeat = null; me.path = path }
})
// Company logos uploaded in the app (logo.js): a new one repaints the plazas.
const logos = createLogos({
  campusId, me,
  toast: t => toast(t),
  onRepaint: () => { for (const id in painted) if (maps[id]?.buildings) delete painted[id] }
})
// Style bots (style-bots.js): helpers in the hall that collect look ideas.
const styleBots = createStyleBots({me, others, maps, campusId, toast: t => toast(t)})

// ---------------------------------------------------------------------------
// Lobby
// ---------------------------------------------------------------------------
document.title = config.campusName
$('#lobby-title').textContent = config.campusName
$('#campus-line').textContent = `Campus: "${campusId}" · peer-to-peer, no account needed`
$('#in-name').value = prefs.name || ''

const sel = $('#in-company')
for (const c of config.companies) if (!config.onlyOffice || c.id === config.onlyOffice) sel.add(new Option(c.name, c.id))
sel.add(new Option('Guest (no company)', ''))
sel.value = config.onlyOffice || (prefs.company ?? config.companies[0]?.id ?? '')
// the closed "Company, avatar and colour" line says which company you'll join
const showCompany = () => { $('#join-more-text').textContent = `${sel.selectedOptions[0]?.text || 'Guest'} · avatar and colour` }
sel.addEventListener('change', showCompany)
showCompany()

function drawSwatches() {
  const box = $('#swatches')
  box.innerHTML = ''
  for (const c of COLORS) {
    const b = document.createElement('button')
    b.type = 'button'
    b.style.background = c
    if (c === me.color) b.className = 'sel'
    b.onclick = () => { me.color = c; drawSwatches(); avatarPicker?.refresh() }
    box.append(b)
  }
}
drawSwatches()

function savePrefs() {
  localStorage.setItem('oc-prefs', JSON.stringify({
    name: me.name, color: me.color, company: me.company, avatar: me.avatar, skin: me.skin, mic: micOn, cam: camOn
  }))
}

// Choose your character (avatars.js): on the join screen and later from the
// More menu. A change is saved for next time and shared with everyone.
const avatarPicker = createAvatarPicker({me, onChange: () => { savePrefs(); profState?.set(profile()) }})
avatarPicker.mount($('#avatar-choice'))
watchForUpdates()
$('#in-name').addEventListener('input', e => { me.name = e.target.value.trim().slice(0, 24); avatarPicker.refresh() })

// Why the browser gave us no microphone the last time we asked: 'blocked',
// 'system', 'none', 'busy', 'unsupported' (mic-help.js), or '' when it works.
let micProblem = ''
let localTried = false // the first ask for microphone and camera has been answered
async function getMedia() {
  if (!navigator.mediaDevices?.getUserMedia) { micProblem = 'unsupported'; return null }
  const video = {width: {ideal: 320}, height: {ideal: 240}, frameRate: {ideal: 15}}
  const audio = {echoCancellation: true, noiseSuppression: true, autoGainControl: true}
  let stream = null, audioErr = null
  for (const c of [{audio, video}, {audio}, {video}]) {
    try { stream = await navigator.mediaDevices.getUserMedia(c); break } catch (e) { if (c.audio) audioErr = e }
  }
  micProblem = stream?.getAudioTracks().length ? '' : micProblemOf(audioErr)
  return stream
}

const hasVideo = () => !!localStream?.getVideoTracks().length
const hasAudio = () => !!localStream?.getAudioTracks().length
// what is wrong with our microphone right now ('' = nothing)
const micTrouble = () => (!localTried || hasAudio() ? '' : micProblem || 'none')

function applyTracks() {
  localStream?.getAudioTracks().forEach(t => (t.enabled = micOn))
  localStream?.getVideoTracks().forEach(t => (t.enabled = camOn))
  for (const [id, on, avail] of [
    ['#lob-mic', micOn, hasAudio()], ['#btn-mic', micOn, hasAudio()],
    ['#lob-cam', camOn, hasVideo()], ['#btn-cam', camOn, hasVideo()]
  ]) {
    const b = $(id)
    const mic = id.endsWith('mic')
    b.className = 'round ' + (on && avail ? 'on' : 'off') + (mic && !avail ? ' problem' : '')
    if (!avail) b.title = mic ? `${micWords(micTrouble()).title}: press for help` : 'No device / permission'
    else if (b.dataset.title) b.title = b.dataset.title
  }
  $('#preview-empty').hidden = camOn && hasVideo()
  for (const o of others.values()) setOutgoing(o, o.near)
  profState?.set(p => ({...p, mic: micOn && hasAudio(), cam: camOn && hasVideo(), micx: micTrouble()}))
  renderTiles()
  tuneMusic() // muting lets the study music play on; unmuting near someone stops it
  noteMic()
}
for (const id of ['#lob-mic', '#btn-mic', '#lob-cam', '#btn-cam']) $(id).dataset.title = $(id).title

// ---------------------------------------------------------------------------
// A microphone that does not work: say so, say why, help to fix it
// (the panel with the steps is mic-help.js)
// ---------------------------------------------------------------------------
const micHelp = createMicHelp({retry: () => retryMic()})
let micTold = '' // the microphone trouble we last told the person about

// The microphone button. With a working microphone it mutes and unmutes.
// Without one, the press asks the browser again (a press is what lets a
// browser show its question a second time) and then shows what to do.
async function micPress() {
  if (hasAudio()) {
    micOn = !micOn
    applyTracks()
    // someone who once joined muted would otherwise start every visit muted
    if (micOn && inGame) savePrefs()
    return
  }
  if (!localTried) return // the browser's first question is still open
  const left = await retryMic()
  if (left) micHelp.open(left)
  else { micOn = true; applyTracks(); toast('Your microphone works now') }
}

// Say it on the join screen, and once in the office each time it changes.
function noteMic() {
  const trouble = micTrouble()
  const words = trouble ? micWords(trouble) : null
  const note = $('#mic-note')
  note.hidden = !trouble
  if (trouble) note.innerHTML = `<b>${words.title}.</b> Nobody will hear you. <u>Fix it</u>`
  if (!inGame || !localTried) return
  if (trouble && trouble !== micTold) {
    toast(`Nobody can hear you: ${words.title.toLowerCase()}. Press the red microphone button.`, 9000)
    sysMsg(`Nobody can hear you: ${words.title.toLowerCase()}. Press the red microphone button at the bottom to see how to fix it.`)
  } else if (!trouble && micTold) {
    sysMsg('Your microphone works now. People next to you can hear you.')
  }
  micTold = trouble
}
$('#mic-note').onclick = () => micPress()

$('#lob-mic').onclick = () => micPress()
$('#lob-cam').onclick = () => { camOn = !camOn; applyTracks() }

getMedia().then(s => {
  localStream = s
  localTried = true
  watchLocalTracks()
  $('#preview').srcObject = s
  applyTracks()
})
// Allowed in the browser's own settings, or a headset plugged in, while the
// page is open: pick the microphone up without a reload.
navigator.permissions?.query({name: 'microphone'}).then(st => {
  st.onchange = () => { if (st.state === 'granted' && localTried && !hasAudio()) retryMic() }
}).catch(() => {})
navigator.mediaDevices?.addEventListener?.('devicechange', () => {
  if (localTried && !hasAudio() && ['none', 'busy'].includes(micProblem)) retryMic()
})

$('#join-form').onsubmit = async e => {
  e.preventDefault()
  me.name = $('#in-name').value.trim().slice(0, 24) || 'Guest'
  me.company = sel.value
  savePrefs()
  $('#join-btn').disabled = true
  $('#join-btn').textContent = 'Joining…'
  music.start() // the join press lets the browser play sound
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
  const start = (config.onlyOffice && maps[config.onlyOffice]) || maps[me.company] || maps.plaza
  me.map = start.id
  const spot = freeSpotNear(start, start.spawn.x, start.spawn.y, 1)
  me.x = me.rx = spot.x
  me.y = me.ry = spot.y

  const first = inviteArea && maps[inviteArea] && inviteArea !== me.map ? inviteArea : null
  if (first) {
    const m = maps[first]
    const spot = freeSpotNear(m, m.spawn.x, m.spawn.y, 1)
    Object.assign(me, {map: first, x: spot.x, y: spot.y, rx: spot.x, ry: spot.y})
  }
  inGame = true
  await enterArea(me.map, {copy: inviteCopy})

  $('#lobby').hidden = true
  $('#app').hidden = false
  resize()
  updateHud()
  refreshPeople()
  renderTiles()
  sysMsg(`Welcome to ${config.campusName}! Walk close to someone to talk.`)
  noteMic() // a microphone that does not work is said here, in the office, too
  setInterval(() => { try { computeNear() } catch (e) { reportError(e) } }, 200)
  requestAnimationFrame(frame)
  decor.startCloud()
  logos.startCloud()
  styleBots.start()
  startCampusList()
  music.mount($('#hud-top'))
  guide.firstTime()
}

// ---------------------------------------------------------------------------
// Areas: every map (plaza, district, office) is its own network room, so you
// only connect to the people in the same place as you. See net.js.
// ---------------------------------------------------------------------------
let inGame = false
let attendanceReady = false
let joinedAt = 0 // when we last joined the place we are in (see checkReach)

async function enterArea(mapId, {copy = 0} = {}) {
  const token = ++areaToken
  leaveArea()
  setStatus(copy > 1 ? `Joining ${maps[mapId].name} (copy ${copy})…` : `Connecting to ${maps[mapId].name}…`)
  let joined
  try {
    joined = await joinArea({
      config, campusId, relayUrl, areaId: mapId, copy, capacity: CAPACITY, mesh: params.has('mesh'),
      onFull: n => {
        if (token !== areaToken) return
        toast(`${maps[mapId].name} is full, opening copy ${n + 1}`)
        enterArea(mapId, {copy: n + 1})
      },
      onError: err => netError(err)
    })
  } catch (err) {
    if (token !== areaToken) return
    console.error(err)
    setStatus('Could not connect. Retrying…', true)
    retryTimer = setTimeout(() => token === areaToken && enterArea(mapId, {copy}), 4000)
    return
  }
  if (token !== areaToken) { joined.close().catch(() => {}); return }
  room = joined.room
  area = {id: mapId, copy: joined.copy, close: joined.close}
  joinedAt = Date.now()
  wireRoom(room)
  setStatus(null)
  updateHud()
  refreshPeople()
  renderTiles()
}

let retryTimer
function leaveArea() {
  clearTimeout(retryTimer)
  if (area.close) area.close().catch(() => {})
  area = {id: null, copy: 0, close: null}
  room = null
  posState = profState = emoteAction = null
  for (const id of [...others.keys()]) dropOutgoing(id)
  others.clear()
  remoteMedia.clear()
  renderTiles()
  refreshPeople()
}

function wireRoom(rm) {
  const live = () => room === rm // ignore late events from an area we already left

  posState = rm.makeUserState('pos', posValue())
  profState = rm.makeUserState('profile', profile())
  posState.set(posValue())
  profState.set(profile())
  emoteAction = rm.makeAction('emote')
  rm.getSelf().then(s => { if (live()) me.id = s.userId }).catch(() => {})
  // chat and check-in/out are created once and re-attached to each new place
  decor.attach(rm)
  board.attach(rm)
  dominoes.attach(rm)
  logos.attach(rm)
  meeting.attach(rm)
  if (chat) chat.attach(rm)
  else chat = createChat({room: rm, me, others, maps, campusId, showTab})
  if (attendanceReady) attachAttendance(rm)
  else {
    attendanceReady = true
    initAttendance({
      room: rm, campusId, me, others, toast, sysMsg, onChange: refreshPeople,
      companyName: id => config.companies.find(c => c.id === id)?.name || 'Guest'
    })
  }

  rm.onPeerJoin(({peerId, userId}) => {
    if (!live()) return
    const o = upsert(userId)
    // Same person, new connection (their network dropped and came back):
    // whatever we were sending went down with the old connection, so start
    // over and send our voice again on the new one.
    if (o.peerId && o.peerId !== peerId) { dropOutgoing(userId); o.near = false }
    o.peerId = peerId
    refreshPeople()
    checkMediaSoon()
  }, {replay: true})

  rm.onPeerLeave(({userId}) => {
    if (!live()) return
    const o = others.get(userId)
    if (o) sysMsg(`${o.name} left`)
    others.delete(userId)
    remoteMedia.delete(userId)
    dropOutgoing(userId)
    chat.peerLeft(userId)
    board.peerLeft(userId)
    dominoes.peerLeft(userId)
    meeting.peerLeft(userId)
    refreshPeople()
    renderTiles()
  })

  posState.onChange((raw, {userId, self, removed}) => {
    if (!live()) return
    if (self) return
    const v = !removed && cleanPos(raw)
    if (!v) return
    const o = upsert(userId)
    const changedMap = o.map !== v.m
    o.map = v.m
    o.x = v.x
    o.y = v.y
    o.dir = v.d
    o.sit = v.s ? seatAt(maps[v.m], v.x, v.y) : null
    if (changedMap || o.rx == null) { o.rx = v.x; o.ry = v.y }
    // two people sat down on the same seat at the same moment: one gives way
    if (o.sit && me.sit && me.x === o.x && me.y === o.y && !keepsSeat(me.id, userId)) {
      toast(`${o.name || 'Someone'} sat there first`)
      leaveSeat(me.sit, me.dir)
    }
    if (changedMap) refreshPeople()
  }, {replay: true})

  profState.onChange((raw, {userId, self, removed}) => {
    if (!live()) return
    const v = !self && !removed && cleanProfile(raw)
    if (!v) return
    const o = upsert(userId)
    const isNew = !o.name
    Object.assign(o, {pid: v.pid, name: v.name, color: v.color, avatar: v.avatar, skin: v.skin, company: v.company, micOff: !v.mic, micx: v.micx, camOff: !v.cam, away: v.away, screen: v.screen, thought: v.thought})
    if (isNew) { sysMsg(`${o.name} is here`); chat.peerReady(userId); decor.peerReady(userId); logos.peerReady(userId) }
    refreshPeople()
    renderTiles()
  }, {replay: true})

  rm.onPeerStream((stream, {userId, metadata}) => {
    if (!live()) return
    const type = metadata?.type === 'screen' ? 'screen' : 'cam'
    const m = remoteMedia.get(userId) || {}
    m[type] = stream
    remoteMedia.set(userId, m)
    stream.getTracks().forEach(t => {
      t.onunmute = renderTiles
      t.onended = () => {
        // a stream whose tracks all ended is dead: forget it, a fresh one follows
        if (m[type] === stream && stream.getTracks().every(x => x.readyState === 'ended')) delete m[type]
        renderTiles()
      }
    })
    renderTiles()
  }, {replay: true})

  emoteAction.onMessage((e, {userId}) => {
    if (!live() || !allow(userId)) return
    const o = others.get(userId)
    if (o && typeof e === 'string' && e.length <= 4) { o.emote = e; o.emoteAt = performance.now() }
  })

}

// Flood protection: at most 8 chat messages / emotes per person per 5 seconds.
const recent = new Map()
function allow(userId) {
  const now = Date.now()
  const list = (recent.get(userId) || []).filter(t => now - t < 5000)
  list.push(now)
  recent.set(userId, list)
  return list.length <= 8
}

// Everything that arrives from other browsers is checked before use, so one
// broken or malicious client can't crash or confuse everyone else.
const isColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')
function cleanPos(v) {
  const map = maps[me.map]
  if (!v || v.m !== me.map || !Number.isInteger(v.x) || !Number.isInteger(v.y)) return null
  if (v.x < 0 || v.y < 0 || v.x >= map.w || v.y >= map.h) return null
  return {m: v.m, x: v.x, y: v.y, d: ['up', 'down', 'left', 'right'].includes(v.d) ? v.d : 'down', s: v.s === 1 ? 1 : 0}
}
function cleanProfile(v) {
  if (!v || typeof v !== 'object') return null
  return {
    name: str(v.name, 24).trim() || 'Guest', color: isColor(v.color) ? v.color : '#888888',
    avatar: isAvatarId(v.avatar) ? v.avatar : DEFAULT_AVATAR, skin: isSkin(v.skin) ? v.skin : null,
    company: str(v.company, 64), mic: !!v.mic, micx: MIC_PROBLEMS.includes(v.micx) && !v.mic ? v.micx : '',
    cam: !!v.cam, away: !!v.away, screen: !!v.screen, thought: cleanThought(v.thought), pid: str(v.pid, 16)
  }
}

// ---------------------------------------------------------------------------
// Connection health: a status banner, automatic reconnects, error reporting
// ---------------------------------------------------------------------------
const statusEl = document.createElement('div')
statusEl.id = 'net-status'
statusEl.hidden = true
statusEl.setAttribute('role', 'status')
Object.assign(statusEl.style, {
  position: 'fixed', top: '12px', left: '50%', transform: 'translateX(-50%)', zIndex: 50,
  padding: '6px 14px', borderRadius: '999px', font: '13px system-ui, sans-serif',
  background: 'rgba(20,24,40,.85)', color: '#fff', pointerEvents: 'none'
})
document.body.append(statusEl)
function setStatus(text, bad) {
  statusEl.hidden = !text
  statusEl.textContent = text || ''
  statusEl.style.background = bad ? 'rgba(180,40,40,.9)' : 'rgba(20,24,40,.85)'
}

// 'peer-connect-failed': both sides tried and the call connection still failed.
// The usual cause is a network that blocks direct calls (mobile data, strict
// office Wi-Fi), which only a relay server gets around (see src/turn.js). Say
// so once, in plain words, with something the person can try.
let blockedHintShown = false
function netError(err) {
  console.warn('[network]', err.code, err.message)
  if (err.code === 'relay-failed') setStatus('Connection to the meeting service is unstable. Retrying…', true)
  if (err.code === 'peer-connect-failed' && !blockedHintShown) {
    blockedHintShown = true
    const text = 'Could not connect the call with someone here. If you cannot hear them, your network may be blocking calls: try another Wi-Fi or mobile data.'
    toast(text, 8000)
    sysMsg(text)
  }
}

// ---------------------------------------------------------------------------
// Saying what is wrong with a call, in plain words
//
// Two situations leave people together in the office and unable to talk, with
// nothing on screen to explain it:
//  1. The campus list (presence-cloud.js) shows someone in this very place,
//     but our two devices never managed to connect: no character on the map,
//     no sound. Both just see their name in the People list.
//  2. We are connected and standing together, their microphone is on, but no
//     sound data arrives (some networks let the connection through and then
//     block the sound).
// Both nearly always mean a network is blocking direct calls, which only a
// relay server gets around (src/turn.js). Say so once per person, with what
// to try, and mark them in the People list.
// ---------------------------------------------------------------------------
// How long two devices get to connect before we say they can't. When a first
// try gets lost, the app joins the place again by itself after 15 to 20
// seconds (see HEAL_DELAYS below) and that second try needs a few seconds too.
// The message must not come before all of that had its chance, or it would
// blame a network for what was only a slow start.
const CONNECT_WAIT_MS = 35000
const REJOIN_WAIT_MS = 12000 // …and never sooner than this after we joined the place (again)
const SOUND_WAIT_MS = 10000 // how long sound may stay away from someone we should hear
const WHAT_TO_TRY = 'Try this: both of you on the same Wi-Fi, or one of you switches between Wi-Fi and mobile data.'
const noLink = new Map() // pid -> {since, at0, told}: in this place, but not connected to us
const wasBlocked = new Map() // pid -> {name, at}: people we said we could not connect to
let noLinkArea = ''

// People the campus list places in this very place whom we are not connected to.
function unconnected() {
  if (!presence || !room || !inGame) return []
  const here = new Set([...others.values()].map(o => o.pid).filter(Boolean))
  const now = Date.now() / 1000
  // notes come every minute: one older than that is from someone who has left
  return presence.list().filter(p => p.pid !== MY_PID && !here.has(p.pid) && !p.away && now - p.at < 80 &&
    p.map === me.map && (p.copy || 0) === (area.copy || 0))
}
const isUnconnected = pid => !!noLink.get(pid)?.told

function checkReach() {
  const key = me.map + '#' + (area.copy || 0)
  if (key !== noLinkArea || !room) { noLinkArea = key; noLink.clear() }
  if (!room || !inGame) return
  const now = Date.now()
  const list = unconnected()
  const pids = new Set(list.map(p => p.pid))
  let changed = false
  for (const [pid, t] of noLink) if (!pids.has(pid)) { noLink.delete(pid); changed ||= t.told } // connected, or gone
  // Someone we could not reach got through after all (they changed network,
  // or came in again): say so, it is the news both were waiting for.
  if (wasBlocked.size) {
    const linked = new Set([...others.values()].map(o => o.pid).filter(Boolean))
    for (const [pid, w] of wasBlocked) {
      if (linked.has(pid)) {
        wasBlocked.delete(pid)
        toast(`${w.name} is connected now`, 5000)
        sysMsg(`${w.name} is connected now. Stand next to each other to talk.`)
      } else if (now - w.at > 30 * 60000) wasBlocked.delete(pid)
    }
  }
  let waiting = false
  for (const p of list) {
    let t = noLink.get(p.pid)
    if (!t) noLink.set(p.pid, (t = {since: now, at0: p.at, told: false}))
    if (t.told) continue
    waiting = true
    // Proof they are really here now: a newer note than the one we first saw.
    // (The first one can be left over from someone who has just closed the page.)
    const alive = p.at > t.at0
    if (!alive || now - t.since < CONNECT_WAIT_MS || now - joinedAt < REJOIN_WAIT_MS) continue
    t.told = true
    changed = true
    wasBlocked.set(p.pid, {name: p.name, at: now})
    console.warn('[network] in the same place but not connected:', p.name)
    toast(`Can't connect to ${p.name}: a network is blocking direct calls. Open Chat to see what to try.`, 9000)
    sysMsg(`${p.name} is in ${maps[me.map]?.name || 'this place'} too, but your two devices could not connect, so you cannot see or hear each other. ` +
      `This usually means one of your networks blocks direct calls. ${WHAT_TO_TRY}`)
  }
  // while we wait, both sides send their note again every 10 seconds, so each
  // quickly sees the other is really here (presence-cloud.js poke)
  if (waiting) presence.poke?.()
  if (changed) { refreshPeople(); updateHud() }
}
setInterval(() => { try { checkReach() } catch (e) { console.warn(e) } }, 3000)

// Sound that should be arriving from someone next to us, and is not.
async function checkSound() {
  if (!room || !inGame) return
  const now = Date.now()
  // in a crowd each person talks to their closest few only, and two people's
  // "closest few" can differ: no sound from someone is normal there
  const crowd = [...others.values()].filter(o => o.near).length >= MAX_VIDEO
  for (const o of [...others.values()]) {
    // their microphone does not work at all (blocked, missing…): they see how
    // to fix it; we say why they are silent, once, and when it is fixed
    if (o.near && o.micx && o.micTold !== o.micx) {
      o.micTold = o.micx
      toast(`You can't hear ${o.name}: their microphone is ${micShort(o.micx)}.`, 8000)
      sysMsg(`You can't hear ${o.name}: their microphone is ${micShort(o.micx)}. Their screen shows them how to fix it.`)
    } else if (o.micTold && !o.micx) {
      o.micTold = ''
      toast(`${o.name}'s microphone works now.`)
      sysMsg(`${o.name}'s microphone works now.`)
    }
    const t = (o.snd ||= {since: 0, packets: 0, at: 0, told: false})
    const pc = o.near && !o.micOff && !o.away && !crowd ? peerConn(o.peerId) : null
    if (!pc || pc.connectionState !== 'connected') { t.since = 0; continue }
    let packets = 0
    try {
      (await pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') packets += r.packetsReceived || 0 })
    } catch { continue }
    if (!t.since || packets > t.packets) {
      t.since ||= now
      t.packets = packets
      t.at = now
      continue
    }
    if (t.told || now - t.at < SOUND_WAIT_MS || !others.has(o.id) || !o.near || o.micOff) continue
    t.told = true
    console.warn('[network] connected but no sound arriving from', o.name)
    toast(`No sound is arriving from ${o.name}. Open Chat to see what to try.`, 9000)
    sysMsg(`You are connected to ${o.name} and their microphone is on, but no sound is arriving. ` +
      `Their page may be in the background: ask them to keep it open on screen. ` +
      `If you still cannot hear them, a network is blocking the sound of the call. ${WHAT_TO_TRY}`)
  }
}
setInterval(() => { checkSound().catch(e => console.warn(e)) }, 2500)

// ---------------------------------------------------------------------------
// Who is talking. A green frame goes round a person's picture while their
// sound is arriving here, and round your own picture and microphone button
// while your microphone picks you up. When two people "can't hear each
// other" it shows at a glance which end is silent: no frame round your own
// picture when you speak means your microphone; a frame round theirs and
// still nothing to hear means your speaker or its volume.
//
// It only reads numbers the browser keeps anyway (the loudness each arriving
// sound packet carries, and the loudness of the microphone being sent), so
// it adds nothing to the path the sound itself takes.
// ---------------------------------------------------------------------------
const TALK_IN = 0.01 // loudness of an arriving sound packet, 0 to 1: speech is far above this, a quiet room below
const TALK_OUT = 0.03 // the same for our own microphone (measured on its peaks, so the bar sits higher)
const TALK_HOLD_MS = 700 // the frame stays through the gaps between words
const SILENT_MIC_MS = 20000 // a microphone that is on and gives no sound at all for this long gets a message

// How loud the sound arriving from someone is right now: 0 when none, and
// null when their browser does not send that number along with the sound.
function loudnessFrom(o) {
  const pc = peerConn(o.peerId)
  if (!pc?.getReceivers) return 0
  const now = performance.timeOrigin + performance.now()
  let level = 0
  let known = false
  let live = false
  for (const r of pc.getReceivers()) {
    if (r.track?.kind !== 'audio' || r.track.readyState !== 'live' || !r.getSynchronizationSources) continue
    for (const src of r.getSynchronizationSources()) {
      if (now - src.timestamp > 400) continue
      live = true
      if (src.audioLevel != null) { known = true; if (src.audioLevel > level) level = src.audioLevel }
    }
  }
  return live && !known ? null : level
}

// …for those browsers, the slower way: ask the connection.
async function loudnessFromStats(o) {
  const pc = peerConn(o.peerId)
  let level = 0
  for (const r of pc?.getReceivers?.() || []) {
    if (r.track?.kind !== 'audio' || r.track.readyState !== 'live') continue
    try { (await r.getStats()).forEach(x => { if (x.type === 'inbound-rtp' && x.audioLevel > level) level = x.audioLevel }) } catch {}
  }
  return level
}

// The microphone copy that is going out to someone next to us right now:
// {id, level, energy}, or null when none is going out (alone, muted, …).
// `energy` only ever grows, and only while the microphone gives any sound.
async function micGoingOut() {
  for (const o of others.values()) {
    const s = o.near && outgoing.get(o.id)
    const track = s && s.cam?.getAudioTracks()[0]
    const pc = s && peerConn(s.peerId)
    if (!track || !track.enabled || track.readyState !== 'live' || pc?.connectionState !== 'connected') continue
    const sender = pc.getSenders().find(x => x.track === track)
    if (!sender) continue
    let found = null
    try {
      (await sender.getStats()).forEach(r => {
        if (r.type === 'media-source' && r.kind === 'audio' && r.totalAudioEnergy != null) found = {id: track.id, level: r.audioLevel || 0, energy: r.totalAudioEnergy}
      })
    } catch {}
    if (found) return found
  }
  return null
}

// The people next to us: looked at ten times a second (a cheap look), so a
// short word is not missed.
function talkFrames() {
  if (!inGame || !room) return
  const now = Date.now()
  for (const o of others.values()) {
    if (!o.near) { o.talkAt = 0; continue }
    const level = loudnessFrom(o)
    o.askLevel = level == null
    if (level > TALK_IN) o.talkAt = now
    tiles.get(o.id + ':cam')?.classList.toggle('speaking', now - (o.talkAt || 0) < TALK_HOLD_MS)
  }
}
setInterval(() => { try { talkFrames() } catch (e) { console.warn(e) } }, 100)

// Our own microphone, three times a second.
let myTalkAt = 0
let lightsBusy = false
const quietMic = {id: '', energy: 0, since: 0, told: false}
async function myTalkFrame() {
  if (!inGame || !room || lightsBusy) return
  lightsBusy = true
  try {
    for (const o of [...others.values()]) if (o.near && o.askLevel && (await loudnessFromStats(o)) > TALK_OUT) o.talkAt = Date.now()
    const m = micOn && hasAudio() ? await micGoingOut() : null
    const t = Date.now()
    if (m && m.level > TALK_OUT) myTalkAt = t
    const talking = t - myTalkAt < TALK_HOLD_MS
    tiles.get('me:cam')?.classList.toggle('speaking', talking)
    $('#btn-mic').classList.toggle('talking', talking)
    watchQuietMic(m, t)
  } finally { lightsBusy = false }
}
setInterval(() => { myTalkFrame().catch(e => console.warn(e)) }, 300)

// A microphone that is switched on in the browser but gives no sound at all:
// muted with the switch on the headset, turned down to zero in the computer's
// sound settings, or the wrong one of several. The browser reports no fault,
// the button looks fine, and nobody hears a word. Say so, once.
// (Only total silence counts. A quiet room still gives a little sound.)
function watchQuietMic(m, t) {
  // a page in the background may be given no microphone at all: not a fault
  if (!m || document.visibilityState !== 'visible') { quietMic.id = ''; return }
  if (m.id !== quietMic.id) { Object.assign(quietMic, {id: m.id, energy: m.energy, since: t}); return }
  if (m.energy > quietMic.energy) {
    quietMic.energy = m.energy
    quietMic.since = t
    if (quietMic.told === 'now') { quietMic.told = true; sysMsg('Your microphone picks up sound now.') }
    return
  }
  if (quietMic.told || t - quietMic.since < SILENT_MIC_MS) return
  quietMic.told = 'now'
  toast('Your microphone has been completely silent. If you were speaking, open Chat to see what to check.', 9000)
  sysMsg('Your microphone is on, but it has given no sound at all for 20 seconds. If you were speaking, the people next to you heard nothing. ' +
    'Check that it is not switched off on the headset itself, and that your computer\'s sound settings use the right microphone with its level turned up. ' +
    'When it picks you up, your microphone button gets a green ring.')
}

// ---------------------------------------------------------------------------
// Why it is silent. People who see each other on the map and hear nothing
// can't tell which of the ordinary reasons it is: their own microphone is
// still muted from last time, the browser holds the sound back, one of them
// is "away", the other one is muted, or they simply stand too far apart. One
// line says which, for as long as it is true, with a button that ends it.
// ---------------------------------------------------------------------------
const APART_MS = 6000 // apart from everyone this long before "walk next to them" shows (walking past someone is not a problem)
const tipsOn = !navigator.webdriver || params.get('tips') === '1' // (automated test browsers: only on request)
const hintClosed = new Set() // kinds hidden with the x; a kind may show again once its reason has gone away and come back
let hint = null // {kind, text, go, act}
let apartSince = 0

// a picture box whose sound the browser is holding back (no sound without a tap)
// (a new one takes a moment to start: only when it stays that way)
let heldSince = 0
function heldBack() {
  const held = [...others.values()].some(o => {
    const v = o.near && !o.micOff && tiles.get(o.id + ':cam')?.querySelector('video')
    return v && v.paused && v.srcObject?.getAudioTracks().some(t => t.readyState === 'live')
  })
  heldSince = held ? heldSince || Date.now() : 0
  return held && Date.now() - heldSince > 1500
}
const names = list => list.length > 2 ? `${list.length} people` : list.map(o => o.name).join(' and ')

function whySilent() {
  if (!inGame || !room || !tipsOn) return null
  const here = [...others.values()].filter(o => visible(o) && o.map === me.map)
  const near = here.filter(o => o.near)
  if (!near.length) apartSince ||= Date.now()
  else apartSince = 0
  if (!here.length) { apartSince = 0; return null }
  if (me.away) return {kind: 'away', text: 'You are set to away: nobody hears you and you hear nobody.', go: "I'm back", act: () => $('#btn-away').click()}
  if (near.length) {
    if (heldBack()) return {kind: 'held', text: 'Your browser is holding the sound back.', go: 'Turn on sound', act: resumeMedia}
    if (hasAudio() && !micOn) return {kind: 'muted', text: `You are muted. ${names(near)} can't hear you.`, go: 'Unmute', act: () => { micOn = true; applyTracks(); savePrefs() }}
    const off = near.filter(o => o.micOff && !o.micx) // a broken microphone is told in checkSound()
    if (off.length === near.length) return {kind: 'theirs', text: `${names(off)} ${off.length > 1 ? 'are' : 'is'} muted, so you can't hear them.`}
    return null
  }
  if (Date.now() - apartSince < APART_MS) return null
  // the closest person in this place we could be talking to
  const who = here.filter(o => !o.away && Number.isFinite(o.dist)).sort((a, b) => a.dist - b.dist)[0]
  if (!who) return null
  const z = zoneAt(maps[me.map], who.x, who.y)
  const text = z?.private && z !== zoneAt(maps[me.map], me.x, me.y) ? `${who.name} is in ${zoneTitle(z)}. Go in to talk.` : `To talk to ${who.name}, walk next to them.`
  return {kind: 'far', text, go: `Go to ${who.name}`, act: () => { if (others.has(who.id)) walkTo(who) }}
}

function talkHint() {
  const el = $('#talk-hint')
  hint = whySilent()
  if (hintClosed.size) for (const k of [...hintClosed]) if (k !== 'far' && k !== hint?.kind) hintClosed.delete(k)
  if (hint && hintClosed.has(hint.kind)) hint = null
  el.hidden = !hint
  if (!hint) return
  el.classList.toggle('low', hint.kind !== 'far') // the pictures of the people next to you are at the top
  const put = (sel, t) => { const n = el.querySelector(sel); if (n.textContent !== t) n.textContent = t }
  put('.th-text', hint.text)
  put('.th-go', hint.go || '')
  el.querySelector('.th-go').hidden = !hint.go
}
$('#talk-hint .th-go').onclick = () => { hint?.act?.(); talkHint() }
$('#talk-hint .th-x').onclick = () => { if (hint) hintClosed.add(hint.kind); talkHint() }
setInterval(() => { try { talkHint() } catch (e) { console.warn(e) } }, 500)

// When the network comes back (Wi-Fi drop, laptop wakes up) and we can't see
// anyone, reconnect to the area we are in.
function reconnectIfAlone() {
  if (!inGame || !area.id || !navigator.onLine) return
  if (room && Object.keys(room.getPeers()).length) return
  enterArea(me.map, {copy: area.copy})
}
addEventListener('online', () => { toast('Back online'); reconnectIfAlone() })

// Self-heal: if we've been alone in a place for a while, quietly rejoin in case
// the first connection attempt was lost. Backs off so a truly empty place
// doesn't keep reconnecting.
const HEAL_DELAYS = [15000, 45000, 120000, 300000]
let healTries = 0
let aloneSince = 0
setInterval(() => {
  if (!inGame || !room || document.visibilityState !== 'visible') return
  if (Object.keys(room.getPeers()).length) { healTries = 0; aloneSince = 0; return }
  aloneSince ||= Date.now()
  if (Date.now() - aloneSince < HEAL_DELAYS[Math.min(healTries, HEAL_DELAYS.length - 1)]) return
  healTries++
  aloneSince = 0
  enterArea(me.map, {copy: area.copy})
}, 5000)
addEventListener('offline', () => setStatus('You are offline. Waiting for the network…', true))
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && lastHidden && Date.now() - lastHidden > 60000) reconnectIfAlone()
  lastHidden = document.visibilityState === 'hidden' ? Date.now() : 0
})
let lastHidden = 0

// Never let one unexpected error take the whole app down silently.
let lastErrToast = 0
function reportError(e) {
  console.error(e)
  if (Date.now() - lastErrToast > 10000) { lastErrToast = Date.now(); toast('Something went wrong, but you are still connected') }
}
addEventListener('error', e => reportError(e.error || e.message))
addEventListener('unhandledrejection', e => reportError(e.reason))

const MY_PID = presenceId()
function profile() {
  return {
    name: me.name, color: me.color, avatar: me.avatar, skin: me.skin, company: me.company,
    mic: micOn && hasAudio(), micx: micTrouble(), cam: camOn && hasVideo(), away: me.away, screen: !!screenStream, thought: me.thought || '', pid: MY_PID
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
  const want = new Set() // who we should be talking to right now
  const candidates = []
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
    if (near) candidates.push(o)
  }
  // In a crowd, only connect audio/video to the closest few people, so your
  // upload bandwidth and CPU stay reasonable however many people gather.
  candidates.sort((a, b) => a.dist - b.dist || (a.id < b.id ? -1 : 1))
  for (const o of candidates.slice(0, MAX_VIDEO)) want.add(o)
  const now = Date.now()
  for (const o of others.values()) {
    let near = want.has(o)
    // Walking a step too far (or someone squeezing in between) shouldn't cut
    // the voice at once: keep talking for a moment before switching off.
    if (!near && o.near && o.map === me.map && !me.away && !o.away && o.dist <= R + 3) {
      o.farAt ||= now
      if (now - o.farAt < LEAVE_GRACE_MS) near = true
    } else if (near) o.farAt = 0
    if (!near) o.farAt = 0
    if (near !== o.near) {
      o.near = near
      changed = true
      if (near) sendMediaTo(o)
      else stopMediaTo(o)
    }
  }
  if (changed) { renderTiles(); keepAwake(); talkHint() }
  updateVolumes()
  tuneMusic()
}
const LEAVE_GRACE_MS = 2000

// Study music and calls (music.js): quieter while someone is near, and off
// while our microphone is going out to them. Otherwise a phone or laptop
// speaker feeds the music into the call and the other person hears it as
// loud as a voice.
function tuneMusic() {
  if (!inGame) return
  const near = [...others.values()].some(o => o.near)
  music.duck(near)
  // The radio plays in someone else's player and can't be turned down, so it
  // also stops when only you are muted and someone next to you may be talking.
  const theyTalk = music.cannotDuck && [...others.values()].some(o => o.near && !o.micOff)
  music.pause((near && micOn && hasAudio()) || theyTalk)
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

// The browser connection (RTCPeerConnection) we currently have to a peer, or
// null when we only reach them through someone else.
const peerConn = peerId => (room && peerId && room.getPeers()[peerId]?.connection) || null

function sendMediaTo(o) {
  if (!room) return
  let s = outgoing.get(o.id)
  if (!s) outgoing.set(o.id, (s = {peerId: o.peerId, pc: null, sending: 0}))
  const rm = room
  const send = (key, src, type) => {
    const copy = s[key] = src.clone()
    s.sending++
    rm.addStream(copy, {target: o.peerId, metadata: {type}})
      .then(() => { if (s[key] === copy) s.pc = peerConn(s.peerId) })
      .catch(err => {
        // could not reach them (yet): forget this copy so the next check retries
        console.warn('[voice] send failed', err?.message || err)
        if (s[key] === copy) { copy.getTracks().forEach(t => t.stop()); delete s[key] }
      })
      .finally(() => { s.sending-- })
  }
  if (localStream && !s.cam) send('cam', localStream, 'cam')
  if (screenStream && !s.screen) send('screen', screenStream, 'screen')
  setOutgoing(o, true)
}

function stopMediaTo(o) {
  setOutgoing(o, false)
}

function dropOutgoing(userId) {
  const s = outgoing.get(userId)
  if (!s) return
  for (const st of [s.cam, s.screen]) if (st && room) { try { room.removeStream(st, {target: s.peerId}) } catch {} }
  s.cam?.getTracks().forEach(t => t.stop())
  s.screen?.getTracks().forEach(t => t.stop())
  outgoing.delete(userId)
}

// ---------------------------------------------------------------------------
// Keeping voice alive. Phones switch between Wi-Fi and mobile data, lose
// signal for a moment, or let another app borrow the microphone. Every two
// seconds we check that each person we talk to still gets our voice on a live
// connection, and quietly send it again when it doesn't.
// ---------------------------------------------------------------------------
function checkMedia() {
  if (!room || !inGame) return
  for (const o of others.values()) {
    const s = outgoing.get(o.id)
    if (!o.near) continue
    if (!s) { sendMediaTo(o); continue }
    if (s.sending) continue
    const pc = peerConn(o.peerId)
    const dead = s.peerId !== o.peerId || // they reconnected under a new id
      (s.pc && pc !== s.pc) || // the connection we sent on was replaced or lost
      (s.pc && ['failed', 'closed'].includes(s.pc.connectionState)) ||
      (s.cam && s.cam.getTracks().some(t => t.readyState === 'ended'))
    if (dead) {
      console.info('[voice] reconnecting voice with', o.name || o.id)
      dropOutgoing(o.id)
      sendMediaTo(o)
    } else if ((localStream && !s.cam) || (screenStream && !s.screen)) sendMediaTo(o) // a send that failed earlier
  }
  for (const [uid, m] of remoteMedia) {
    for (const k of ['cam', 'screen']) {
      if (m[k] && m[k].getTracks().every(t => t.readyState === 'ended')) delete m[k]
    }
    if (!others.has(uid)) remoteMedia.delete(uid)
  }
}
let checkSoonTimer
function checkMediaSoon() {
  clearTimeout(checkSoonTimer)
  checkSoonTimer = setTimeout(() => { try { checkMedia() } catch (e) { console.warn(e) } }, 300)
}
setInterval(() => { try { checkMedia() } catch (e) { console.warn(e) } }, 2000)

// The microphone can be taken away: a phone call, another app, a headset
// plugged in or out. When our mic stops, get it again and resend.
let micRecovering = false
// Start using a new microphone/camera stream everywhere, in place of the old one.
function useStream(s) {
  const old = localStream
  localStream = s
  watchLocalTracks()
  old?.getTracks().forEach(t => t.stop())
  $('#preview').srcObject = s
  for (const id of [...outgoing.keys()]) dropOutgoing(id)
  applyTracks()
  for (const o of others.values()) if (o.near) sendMediaTo(o)
}
async function recoverMic() {
  if (micRecovering || !inGame) return
  const audio = localStream?.getAudioTracks()[0]
  if (audio && audio.readyState === 'live') return
  if (!audio) return // never had one: that is retryMic's job, on a press or when the browser allows it
  micRecovering = true
  try {
    const s = await getMedia()
    if (!s) return
    useStream(s)
    if (hasAudio()) toast('Microphone reconnected')
  } finally { micRecovering = false }
}
// Ask the browser for the microphone again. Resolves with the trouble that is
// left ('' when it works now).
async function retryMic() {
  if (micRecovering) return micTrouble()
  micRecovering = true
  try {
    const s = await getMedia()
    if (s?.getAudioTracks().length || (s && !localStream)) useStream(s)
    else { s?.getTracks().forEach(t => t.stop()); applyTracks() } // nothing better than what we have
  } finally { micRecovering = false }
  return micTrouble()
}
function watchLocalTracks() {
  localStream?.getTracks().forEach(t => t.addEventListener('ended', () => setTimeout(recoverMic, 500)))
}

// Phones pause videos (and their sound) in the background and may turn the
// screen off mid-conversation. Resume everything when the app comes back, and
// keep the screen on while someone is talking with us.
let wakeLock = null
async function keepAwake() {
  const talking = [...others.values()].some(o => o.near)
  try {
    if (talking && !wakeLock && document.visibilityState === 'visible' && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen')
      wakeLock.addEventListener('release', () => { wakeLock = null })
    } else if (!talking && wakeLock) {
      const w = wakeLock
      wakeLock = null
      await w.release()
    }
  } catch {}
}
function resumeMedia() {
  for (const el of tiles.values()) {
    const v = el.querySelector('video')
    if (v.srcObject && v.paused) v.play().catch(() => {})
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  resumeMedia()
  recoverMic()
  checkMediaSoon()
  keepAwake()
})
// a tap anywhere also unblocks audio the browser refused to autoplay
addEventListener('pointerdown', resumeMedia, {capture: true, passive: true})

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
  // phones show faces as small bubbles: tap one to see it big, tap again to shrink it
  else el.onclick = () => { if (matchMedia('(max-width: 600px)').matches) el.classList.toggle('big') }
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
    setTile(o.id + ':cam', {name: (o.micOff ? '🔇 ' : '') + o.name + (o.micx ? ' (no microphone)' : ''), color: o.color, stream: m.cam, showVideo: camLive && !o.camOff})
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
  meeting.layout(tiles.size)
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
  if (dominoes.keydown(e)) { e.preventDefault(); return }
  if (board.keydown(e)) { e.preventDefault(); return }
  if (decor.keydown(e)) { e.preventDefault(); return }
  const dir = KEYMAP[e.key]
  if (dir) {
    e.preventDefault()
    if (!keys.includes(dir)) keys.push(dir)
    me.path = []
    me.pendingSeat = null
  } else if ((e.key === '+' || e.key === '=') && !e.ctrlKey && !e.metaKey) {
    e.preventDefault()
    zoomIn()
  } else if ((e.key === '-' || e.key === '_') && !e.ctrlKey && !e.metaKey) {
    e.preventDefault()
    zoomOut()
  } else if (e.key === '0' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault()
    zoomHome()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    showTab('chat')
    chat.focus()
  } else if (e.key === 't' || e.key === 'T') {
    e.preventDefault()
    thought.open()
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
  const map = maps[me.map]
  // moving while seated stands you up first
  if (me.sit) {
    const s = me.sit
    if (isBlocked(map, target[0], target[1])) {
      if (s.solid) leaveSeat(s, dir, now) // off the sofa to the nearest free side
      else { standUp(); me.dir = dir; sendPos() }
      return
    }
    standUp()
  }
  me.dir = dir
  // a locked meeting room: knock instead of walking in
  if (meeting.blocks(map, target[0], target[1])) {
    me.path = []
    posState?.set(p => ({...p, d: dir}))
    return
  }
  if (isBlocked(map, target[0], target[1])) {
    me.path = []
    // walking into a sofa, armchair or bench sits you on it
    const seat = keys.length ? seatAt(map, target[0], target[1]) : null
    if (seat?.solid && sitDown(seat, now)) return
    posState?.set(p => ({...p, d: dir}))
    return
  }
  stepTo(target, now)
  sendPos()
}

function stepTo(target, now) {
  me.moving = true
  me.from = [me.x, me.y]
  me.to = target
  // keep walking smoothly: the next step starts when the last one ended,
  // not at the next screen frame, so the speed doesn't depend on frame rate.
  // Starting from standing still, the first tile speeds up gently (and a
  // quick key tap, let go before that tile ends, moves just one tile).
  const chain = me.chain || (me.endAt && now - me.endAt < 40)
  me.t0 = chain ? me.endAt : now
  me.dur = chain ? STEP_MS : START_MS
  me.ease = !chain
  me.x = target[0]
  me.y = target[1]
}

function arrive() {
  me.moving = false
  const map = maps[me.map]
  const p = portalAt(map, me.x, me.y)
  if (p) { teleport(p.to, p.tx, p.ty); return }
  me.settle = !me.sit
}

// Called every frame: once you have stopped walking (keys let go, path done),
// sit down if you stopped on a chair or were on your way to a sofa you clicked.
function settle() {
  if (!me.settle || me.moving || keys.length || me.path.length) return
  me.settle = false
  const map = maps[me.map]
  const here = seatAt(map, me.x, me.y)
  const want = me.pendingSeat
  me.pendingSeat = null
  if (here && !here.solid) sitDown(here)
  else if (want && Math.abs(want.x - me.x) + Math.abs(want.y - me.y) === 1) sitDown(want, performance.now())
}

// ---------------------------------------------------------------------------
// Sitting (which places are seats is decided in seats.js)
// ---------------------------------------------------------------------------
function posValue() {
  return {m: me.map, x: me.x, y: me.y, d: me.dir, ...(me.sit ? {s: 1} : {})}
}
function sendPos() { posState?.set(posValue()) }

let sitHintShown = localStorage.getItem('oc-sit-hint')
function sitDown(seat, now) {
  const taken = seatTaken(others.values(), me.map, seat.x, seat.y)
  if (taken) { toast(`${taken.name || 'Someone'} is sitting there`); return false }
  if (seat.x !== me.x || seat.y !== me.y) stepTo([seat.x, seat.y], now ?? performance.now())
  me.sit = seat
  me.dir = seat.dir
  me.path = []
  sendPos()
  if (!sitHintShown) {
    sitHintShown = '1'
    localStorage.setItem('oc-sit-hint', '1')
    toast('You sat down. Move to stand up.')
  }
  return true
}

function standUp() {
  me.sit = null
}

// Get off a seat you can't stand on (a sofa) onto a free tile next to it,
// trying the way you pressed first.
function leaveSeat(s, dir, now) {
  standUp()
  const map = maps[me.map]
  const order = [dir, s.dir, 'down', 'left', 'right', 'up']
  for (const d of order) {
    const [dx, dy] = DELTA[d] || [0, 0]
    const nx = s.x + dx
    const ny = s.y + dy
    if ((dx || dy) && !isBlocked(map, nx, ny) && !portalAt(map, nx, ny) && !seatAt(map, nx, ny)?.solid) {
      me.dir = d
      stepTo([nx, ny], now ?? performance.now())
      sendPos()
      return
    }
  }
  sendPos()
}

// A free tile close to (x, y). `reach` is how far to the side it may be: the
// entrance uses 1 (a 3x3 block, at most 2.8 tiles corner to corner), so
// everyone who arrives lands within talking distance of each other. With 2,
// two new arrivals could stand 4.5 tiles apart and hear nothing until one of
// them walked.
function freeSpotNear(map, x, y, reach = 2) {
  const spots = []
  for (let dy = -2; dy <= 0; dy++) for (let dx = -reach; dx <= reach; dx++) {
    const nx = x + dx
    const ny = y + dy
    if (!isBlocked(map, nx, ny) && !portalAt(map, nx, ny)) spots.push({x: nx, y: ny})
  }
  if (!spots.length && reach < 2) return freeSpotNear(map, x, y, 2)
  return spots[Math.floor(Math.random() * spots.length)] || {x, y}
}

function teleport(mapId, x, y, copy = 0) {
  Object.assign(pan, {x: 0, y: 0, back: false})
  const changedArea = mapId !== me.map
  me.map = mapId
  me.x = me.rx = x
  me.y = me.ry = y
  me.path = []
  keys.length = 0
  standUp()
  me.pendingSeat = null
  if (changedArea) { decor.placeChanged(); board.placeChanged(); dominoes.placeChanged(); enterArea(mapId, {copy}) }
  else sendPos()
  updateHud()
  refreshPeople()
  computeNear()
}

// ---------------------------------------------------------------------------
// Rendering loop
// ---------------------------------------------------------------------------
const canvas = $('#world')
const ctx = canvas.getContext('2d')
let zoom = 1.5 // the zoom on screen right now
let baseZoom = 1.5 // the normal zoom for this window size
let cam = {x: 0, y: 0}
// Drag-to-look-around (camera pan, in map pixels); see draw() and the canvas
// pointer handlers. back: gliding back to your character.
const pan = {x: 0, y: 0, back: false}
let drag = null
let draggedAt = 0
const backBtn = document.createElement('button')
backBtn.id = 'btn-back-to-me'
backBtn.type = 'button'
backBtn.textContent = 'Back to me'
backBtn.title = 'Move the view back to your character'
backBtn.hidden = true
backBtn.onclick = e => { e.stopPropagation(); pan.back = true }
document.getElementById('app')?.append(backBtn)
function paintBackToMe() {
  const show = Math.hypot(pan.x, pan.y) > TILE && !pan.back && !meeting.focus()
  if (backBtn.hidden === show) backBtn.hidden = !show
}
function panHome() { if (pan.x || pan.y) pan.back = true }
// Walking into a meeting room zooms in on it (meeting.focus()); the change of
// view glides over VIEW_MS instead of jumping.
const VIEW_MS = 450
let view = {key: '', t0: 0, zoom: 1.5, x: 0, y: 0}

function resize() {
  const dpr = devicePixelRatio || 1
  canvas.width = canvas.clientWidth * dpr
  canvas.height = canvas.clientHeight * dpr
  baseZoom = Math.max(0.8, Math.min(1.6, canvas.clientHeight / (22 * TILE)))
  // pixel art looks crisp only at whole-number scales on the screen
  if (PIXEL) baseZoom = Math.max(1, Math.floor(dpr * baseZoom + 0.15)) / dpr
  if (typeof setZoomStep === 'function') setZoomStep(zoomStep)
}
addEventListener('resize', resize)

// ---------------------------------------------------------------------------
// Zoom in and out: the + / − buttons, the mouse wheel, pinching on a phone or
// the + / - / 0 keys. `zoomStep` counts steps away from the normal view for
// this window size (0 = normal). Meeting rooms keep their own zoom.
// ---------------------------------------------------------------------------
const ZOOM_MIN_CSS = 0.3 // furthest out (screen pixels per map pixel)
const ZOOM_MAX_CSS = 4.5 // furthest in
// Pixel art only stays crisp at whole numbers of real screen pixels, so in the
// pixel look the steps are 1, 2, 3 ... screen pixels (plus ½ and ¾ to see more).
const PIXEL_LADDER = [0.5, 0.75, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]
let zoomStep = Number(localStorage.getItem('oc-zoom-step')) || 0
function zoomFor(step) {
  const dpr = devicePixelRatio || 1
  if (!PIXEL) return baseZoom * Math.pow(1.25, step)
  const i0 = PIXEL_LADDER.indexOf(Math.round(baseZoom * dpr))
  const i = (i0 < 0 ? 2 : i0) + step
  if (i < 0 || i >= PIXEL_LADDER.length) return NaN
  return PIXEL_LADDER[i] / dpr
}
const zoomOk = step => { const z = zoomFor(step); return z >= ZOOM_MIN_CSS - 1e-6 && z <= ZOOM_MAX_CSS + 1e-6 }
// Walking into an office (any indoor map) fits the whole place on the screen.
// It stays fitted until you zoom yourself; the % button or the 0 key brings
// the fitted view back. The city keeps the remembered zoom step.
let fitOn = false
let fitMapId = ''
let fitZoom = 1 // the zoom that shows the whole place, worked out every frame
const fitsHere = () => { try { return !!maps[me.map] && maps[me.map].kind !== 'plaza' } catch { return false } }
// the screen space the map can use: clear of the video strip, toolbar,
// Decorate panel and zoom buttons (in screen pixels)
function mapPads() {
  const zcEl = document.getElementById('zoom-ctl')
  return {
    top: 40,
    bottom: 110,
    left: decor.isActive() ? Math.min(324, canvas.clientWidth * 0.4) : 0,
    right: zcEl && !zcEl.hidden ? zcEl.offsetWidth + 16 : 0
  }
}
// The office fills the whole screen (no empty bands at the sides or top):
// the side that fits first decides, and the rest scrolls as you walk.
function fitZoomFor(map) {
  const dpr = devicePixelRatio || 1
  const p = mapPads()
  const zw = (canvas.clientWidth - p.left) / (map.w * TILE)
  const zh = canvas.clientHeight / (map.h * TILE)
  // fill the screen; but when the whole office nearly fits, show all of it
  // (a thin band beats cutting off the top or the sides)
  const zc = Math.max(zw, zh)
  const z = Math.min(Math.min(zw, zh) >= zc * 0.9 ? Math.min(zw, zh) : zc, ZOOM_MAX_CSS)
  // pixel art is crispest at whole screen pixels: snap up to one when it is
  // close, otherwise keep the exact size (drawn smoothly)
  if (PIXEL && dpr * z >= 1) {
    const whole = Math.ceil(dpr * z - 1e-6) / dpr
    if (whole <= z * 1.1 && whole <= ZOOM_MAX_CSS) return whole
  }
  return Math.max(0.12, z)
}
// the zoom step closest to the fitted view, going in or out from it
function stepFrom(z, dir) {
  let best = NaN
  for (let s = -20; s <= 20; s++) {
    if (!zoomOk(s)) continue
    const zs = zoomFor(s)
    if (dir > 0 ? zs > z * 1.02 : zs < z / 1.02) {
      if (isNaN(best) || (dir > 0 ? zs < zoomFor(best) : zs > zoomFor(best))) best = s
    }
  }
  return best
}
function setFit(on) {
  fitOn = on && fitsHere()
  showZoom()
}
function setZoomStep(step) {
  fitOn = false
  if (step !== 0 && !zoomOk(step)) {
    // as far as it goes: walk back toward normal until it fits
    while (step !== 0 && !zoomOk(step)) step -= Math.sign(step)
  }
  zoomStep = step
  try { localStorage.setItem('oc-zoom-step', String(step)) } catch {}
  showZoom()
}
function zoomBy(dir) {
  if (fitOn) {
    const s = stepFrom(fitZoom, dir)
    if (!isNaN(s)) setZoomStep(s)
    return
  }
  setZoomStep(zoomStep + dir)
}
const zoomIn = () => zoomBy(1)
const zoomOut = () => zoomBy(-1)
// the % button and the 0 key: the whole office indoors, normal size in the city
const zoomHome = () => (fitsHere() ? setFit(true) : setZoomStep(0))
function showZoom() {
  const el = document.getElementById('zoom-ctl')
  if (!el) return
  const lvl = el.querySelector('.zoom-level')
  const indoors = fitsHere()
  lvl.textContent = fitOn ? 'Full' : Math.round((zoomFor(zoomStep) / baseZoom) * 100) + '%'
  lvl.title = indoors ? 'Fill the screen with the office (0)' : 'Back to normal size (0)'
  lvl.setAttribute('aria-label', lvl.title)
  el.querySelector('.zoom-in').disabled = fitOn ? isNaN(stepFrom(fitZoom, 1)) : !zoomOk(zoomStep + 1)
  el.querySelector('.zoom-out').disabled = fitOn ? isNaN(stepFrom(fitZoom, -1)) : !zoomOk(zoomStep - 1)
}
;(() => {
  const el = document.createElement('div')
  el.id = 'zoom-ctl'
  el.innerHTML = `
    <button class="zoom-in" title="Zoom in (+)" aria-label="Zoom in"><svg class="ic" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
    <button class="zoom-level" title="Back to normal size (0)" aria-label="Back to normal size">100%</button>
    <button class="zoom-out" title="Zoom out (−)" aria-label="Zoom out"><svg class="ic" viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>`
  el.querySelector('.zoom-in').onclick = zoomIn
  el.querySelector('.zoom-out').onclick = zoomOut
  el.querySelector('.zoom-level').onclick = zoomHome
  $('#app').appendChild(el)
})()

function frame(now) {
  try { draw(now) } catch (e) { reportError(e) }
  requestAnimationFrame(frame)
}

// Move along the current step. When a step ends partway between two screen
// frames, the next one starts right there in the same frame, so walking never
// pauses on a tile (no stutter, even at high speed or on a slow phone).
function advance(now) {
  for (let i = 0; i < 8 && me.moving; i++) {
    const t = (now - me.t0) / (me.dur || STEP_MS)
    if (t < 1) {
      const p = me.ease ? t * t : t // ease-in ends exactly at walking speed
      me.rx = me.from[0] + (me.to[0] - me.from[0]) * p
      me.ry = me.from[1] + (me.to[1] - me.from[1]) * p
      return
    }
    const end = me.t0 + (me.dur || STEP_MS)
    const map = me.map
    me.rx = me.to[0]
    me.ry = me.to[1]
    me.endAt = end
    arrive()
    if (me.moving || me.map !== map) return
    me.chain = true
    try { tryStep(now) } finally { me.chain = false }
  }
}

let lastFrame = 0
function draw(now) {
  // local movement
  if (me.moving) advance(now)
  if (!me.moving) { tryStep(now); if (me.moving) advance(now) }
  if (!me.moving) settle()

  // remote smoothing: others glide at walking speed (a bit faster, to catch up),
  // measured in real time so it looks the same on 60 Hz and 120 Hz screens
  const dt = Math.min(100, now - (lastFrame || now))
  lastFrame = now
  for (const o of others.values()) {
    if (!visible(o)) continue
    const dx = o.x - o.rx
    const dy = o.y - o.ry
    const d = Math.hypot(dx, dy)
    if (d > 6) { o.rx = o.x; o.ry = o.y }
    else if (d > 0.001) {
      const s = Math.min(d, (dt / STEP_MS) * 1.15)
      o.rx += (dx / d) * s
      o.ry += (dy / d) * s
    }
    o.moving = d > 0.05
  }

  const map = maps[me.map]
  const dpr = devicePixelRatio || 1
  const mw = map.w * TILE
  const mh = map.h * TILE
  const focus = meeting.focus()
  let tz, tx, ty
  if (focus) {
    // fit the whole meeting room into the free part of the screen
    const z = focus.zone
    const pad = TILE * 0.75
    tz = Math.min(focus.w / (z.w * TILE + pad * 2), focus.h / (z.h * TILE + pad * 2), 4)
    tz = PIXEL ? Math.max(1, Math.floor(dpr * tz)) / dpr : Math.max(0.6, tz)
    tx = (z.x + z.w / 2) * TILE - (focus.x + focus.w / 2) / tz
    ty = (z.y + z.h / 2) * TILE - (focus.y + focus.h / 2) / tz
  } else {
    // a new place: offices open fitted to the screen, the city at your zoom
    if (me.map !== fitMapId) { fitMapId = me.map; setFit(true) }
    fitZoom = fitZoomFor(map)
    tz = fitOn ? fitZoom : zoomFor(zoomStep) || baseZoom
    const vw = canvas.width / dpr / tz
    const vh = canvas.height / dpr / tz
    // leave room for the video strip (top), toolbar (bottom), the Decorate
    // panel (left, while open) and the zoom buttons (right, where the entrance is)
    const pads = mapPads()
    // filling the screen: the office runs under the bars and buttons, with
    // no empty bands around it
    const padTop = fitOn ? 0 : pads.top / tz
    const padBottom = fitOn ? 0 : pads.bottom / tz
    const padLeft = pads.left / tz
    const padRight = fitOn ? 0 : pads.right / tz
    const aw = vw - padLeft - padRight
    tx = mw <= aw ? (mw - aw) / 2 - padLeft : Math.max(-padLeft, Math.min(mw - vw + padRight, me.rx * TILE + TILE / 2 - aw / 2 - padLeft))
    ty = mh + padTop + padBottom <= vh
      ? (mh - vh) / 2 + (padBottom - padTop) / 2
      : Math.max(-padTop, Math.min(mh - vh + padBottom, me.ry * TILE + TILE / 2 - vh / 2 + (padBottom - padTop) / 2))
    if (fitOn) {
      // the office fills the screen and runs under the top bar and toolbar,
      // but never leave yourself hidden under them: when you stand in the
      // bottom or top row the view slides just enough to show you
      const topLimit = pads.top / tz
      const bottomLimit = pads.bottom / tz
      const head = me.ry * TILE - TILE * 1.6 // name tag and head
      const feet = (me.ry + 1) * TILE + TILE * 0.3
      if (feet > ty + vh - bottomLimit) ty = Math.min(feet - vh + bottomLimit, mh - vh + bottomLimit)
      if (head < ty + topLimit) ty = Math.max(head - topLimit, -topLimit)
    }
    // looking around: drag the map (or swipe on a phone) to move the view
    // away from your character; walking brings it back
    if (me.moving && !drag) panHome() // walking brings the view back to you
    if (pan.x || pan.y) {
      if (pan.back) { pan.x *= 0.8; pan.y *= 0.8; if (Math.hypot(pan.x, pan.y) < 1) Object.assign(pan, {x: 0, y: 0, back: false}) }
      const loX = mw <= aw ? tx : -padLeft
      const hiX = mw <= aw ? tx : mw - vw + padRight
      const loY = mh + padTop + padBottom <= vh ? ty : -padTop
      const hiY = mh + padTop + padBottom <= vh ? ty : mh - vh + padBottom
      const nx = Math.max(loX, Math.min(hiX, tx + pan.x))
      const ny = Math.max(loY, Math.min(hiY, ty + pan.y))
      if (!pan.back) { pan.x = nx - tx; pan.y = ny - ty } // never drift past the edges
      tx = nx
      ty = ny
    }
  }
  paintBackToMe()
  // glide between the normal view and the zoomed-in room
  const key = focus ? me.map + '#' + focus.zone.name : fitOn ? 'fit#' + me.map : 'zoom' + zoomStep
  // the zoom buttons belong to the normal map view, not the meeting room view
  const zc = document.getElementById('zoom-ctl')
  if (zc && zc.hidden !== !!focus) zc.hidden = !!focus
  if (key !== view.key) view = {key, t0: now, zoom, x: cam.x, y: cam.y}
  const t = Math.min(1, (now - view.t0) / VIEW_MS)
  if (t < 1) {
    const e = 1 - Math.pow(1 - t, 3)
    zoom = view.zoom + (tz - view.zoom) * e
    tx = view.x + (tx - view.x) * e
    ty = view.y + (ty - view.y) * e
  } else zoom = tz
  const k = dpr * zoom
  cam = {x: Math.round(tx * k) / k, y: Math.round(ty * k) / k}
  setPixelSnap(k) // people snap to the same screen-pixel grid as the camera
  const vw = canvas.width / dpr / zoom
  const vh = canvas.height / dpr / zoom

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = PIXEL ? (map.kind === 'plaza' && !map.indoor ? '#4f8a3d' : '#151a26') : map.kind === 'plaza' ? '#c3e4b1' : '#e7e3ef'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -cam.x * dpr * zoom, -cam.y * dpr * zoom)
  const pic = getPainted(me.map)
  // crisp pixels at whole-number scales; smooth when zoomed out below 1 screen pixel
  ctx.imageSmoothingEnabled = !pic.pixel || k < 0.999 || Math.abs(k - Math.round(k)) > 1e-3
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(pic, 0, 0, mw, mh) // the picture is painted extra sharp (or in crisp pixels)
  ctx.imageSmoothingEnabled = true
  // night time (night.js): the map goes dark, lit places and people glow
  if (drawNight(ctx, map, {cam, zoom, dpr, people: [...others.values()].filter(o => visible(o) && o.map === me.map).concat(me)})) {
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -cam.x * dpr * zoom, -cam.y * dpr * zoom)
  }
  pic.overlay?.(ctx) // signs and room names

  // proximity radius hint
  if (!zoneAt(map, me.x, me.y)?.private) {
    ctx.fillStyle = 'rgba(91,108,255,.06)'
    ctx.strokeStyle = 'rgba(91,108,255,.38)'
    ctx.setLineDash([5, 6])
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
  // wandering zombies (zombies.js): drawn in the same row order as people
  for (const z of zombiesOn(map)) list.push({rx: z.rx, ry: z.ry, zombie: z})
  // style bots (style-bots.js): drawn like people, with their own look
  for (const b of styleBots.list(map)) list.push(b)
  list.sort((a, b) => a.ry - b.ry)
  const shown = []
  for (const a of list) {
    // skip avatars that are off screen (matters in a crowded plaza)
    const ax = a.rx * TILE
    const ay = a.ry * TILE
    if (ax < cam.x - 2 * TILE || ax > cam.x + vw + 2 * TILE || ay < cam.y - 2 * TILE || ay > cam.y + vh + 2 * TILE) continue
    if (a.zombie) { drawZombie(ctx, a.zombie, TILE); continue }
    drawAvatar(ctx, a, now, {self: a === meA, near: a.near})
    shown.push(a)
  }
  // thought bubbles on top of everyone; yours always in front
  drawThoughts(ctx, [...shown.filter(a => a !== meA), ...shown.filter(a => a === meA)])
  decor.drawOverlay(ctx, map)
  board.drawOverlay(ctx, map, TILE)
  dominoes.drawOverlay(ctx, map, TILE)
  meeting.drawOverlay(ctx, map, TILE)
}

canvas.addEventListener('mousedown', () => document.activeElement?.blur())

// mouse wheel (and two-finger pinch on a laptop trackpad, which arrives as ctrl + wheel)
let wheelSum = 0
let wheelAt = 0
canvas.addEventListener('wheel', e => {
  e.preventDefault()
  const now = performance.now()
  if (now - wheelAt > 300) wheelSum = 0
  wheelAt = now
  wheelSum += e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1)
  const need = e.ctrlKey ? 40 : 90
  if (Math.abs(wheelSum) >= need) {
    if (wheelSum < 0) zoomIn(); else zoomOut()
    wheelSum = 0
  }
}, {passive: false})

// pinch with two fingers on a phone or tablet
const touches = new Map()
let pinch = null
let pinchedAt = 0
const fingerGap = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1 }
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch') return
  touches.set(e.pointerId, {x: e.clientX, y: e.clientY})
  if (touches.size === 2) {
    const z = fitOn ? fitZoom : zoomFor(zoomStep)
    const step = fitOn ? (isNaN(stepFrom(z, 1)) ? stepFrom(z, -1) : stepFrom(z, 1)) : zoomStep
    pinch = {gap: fingerGap(), zoom: z, step, fit: fitOn}
    pinchedAt = performance.now()
  }
})
canvas.addEventListener('pointermove', e => {
  if (!touches.has(e.pointerId)) return
  touches.set(e.pointerId, {x: e.clientX, y: e.clientY})
  if (!pinch || touches.size !== 2) return
  pinchedAt = performance.now()
  // pick the zoom step closest to how far the fingers have spread
  const want = pinch.zoom * (fingerGap() / pinch.gap)
  // from the fitted view, only leave it once the fingers really move
  if (fitOn && Math.abs(Math.log(want / pinch.zoom)) < 0.12) return
  let best = fitOn ? NaN : zoomStep
  let bestD = Infinity
  for (let s = pinch.step - 8; s <= pinch.step + 8; s++) {
    if (!zoomOk(s)) continue
    const d = Math.abs(Math.log(zoomFor(s) / want))
    if (d < bestD) { bestD = d; best = s }
  }
  if (!isNaN(best) && (fitOn || best !== zoomStep)) setZoomStep(best)
})
const fingerUp = e => {
  if (!touches.delete(e.pointerId)) return
  if (pinch) pinchedAt = performance.now()
  if (touches.size < 2) pinch = null
}
canvas.addEventListener('pointerup', fingerUp)
canvas.addEventListener('pointercancel', fingerUp)
// drag with the mouse or one finger to look around the office
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || decor.isActive() || meeting.focus()) return
  drag = {id: e.pointerId, x: e.clientX, y: e.clientY, moved: false}
})
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return
  if (pinch || touches.size > 1) { drag = null; return }
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) < 8) return
  drag.moved = true
  canvas.classList.add('panning')
  pan.back = false
  pan.x -= dx / zoom
  pan.y -= dy / zoom
  drag.x = e.clientX
  drag.y = e.clientY
})
const dragEnd = e => {
  if (!drag || drag.id !== e.pointerId) return
  if (drag.moved) draggedAt = performance.now()
  drag = null
  canvas.classList.remove('panning')
}
addEventListener('pointerup', dragEnd)
addEventListener('pointercancel', dragEnd)
function tileAt(e) {
  const r = canvas.getBoundingClientRect()
  return [Math.floor(((e.clientX - r.left) / zoom + cam.x) / TILE), Math.floor(((e.clientY - r.top) / zoom + cam.y) / TILE)]
}
canvas.addEventListener('mousemove', e => { if (decor.isActive()) decor.hover(...tileAt(e)) })
canvas.addEventListener('mouseleave', () => decor.hover(null))
canvas.addEventListener('contextmenu', e => { if (decor.contextmenu(...tileAt(e))) e.preventDefault() })
canvas.addEventListener('click', e => {
  if (pinch || performance.now() - pinchedAt < 400) return // the end of a pinch is not a tap
  if (performance.now() - draggedAt < 250) return // the end of a drag is not a tap
  const [x, y] = tileAt(e)
  if (decor.click(x, y)) return
  if (board.click(x, y)) return
  if (dominoes.click(x, y)) return
  if (styleBots.click(x, y)) return
  const map = maps[me.map]
  // clicking your own character opens the avatar picker (its head reaches the
  // tile above, unless that tile is a seat: then the click sits you there)
  if (!me.sit && !me.path.length && x === me.x && (y === me.y || (y === me.y - 1 && !seatAt(map, x, y)))) { avatarPicker.open(); return }
  me.pendingSeat = null
  // clicking a seat walks you there and sits you down
  const seat = seatAt(map, x, y)
  if (seat && !(seat.x === me.x && seat.y === me.y)) {
    if (seat.solid) {
      for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
        const ax = x + dx
        const ay = y + dy
        if (ax === me.x && ay === me.y) { keys.length = 0; me.path = []; if (me.sit) standUp(); sitDown(seat); return }
        const path = !portalAt(map, ax, ay) && findPath(map, me.x, me.y, ax, ay)
        if (path) { me.path = path; me.pendingSeat = seat; keys.length = 0; return }
      }
      return
    }
  }
  const path = findPath(map, me.x, me.y, x, y)
  if (path) { me.path = path; keys.length = 0 }
})

function walkTo(o) {
  if (o.map !== me.map) { goToPlace(o); return }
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
  $('#loc').textContent = map.name + (area.copy > 1 ? ` · copy ${area.copy}` : '')
  const n = [...others.values()].filter(visible).length
  const far = room ? elsewhere() : []
  const u = far.filter(p => isUnconnected(p.pid)).length // here too, but our devices could not connect
  const k = far.length - u
  $('#conn').textContent = !room ? 'Connecting…'
    : (n ? `${n + 1} here` : k || u ? 'Only you here' : 'Only you here so far: share the invite link') +
      (k ? ` · ${k} elsewhere` : '') + (u ? ` · ${u} not connected` : '')
}

setInterval(() => {
  if (!room) return
  const z = zoneAt(maps[me.map], me.x, me.y)
  if (z !== lastZone) {
    lastZone = z
    $('#zone-pill').hidden = !z
    if (z) $('#zone-pill').textContent = (z.private ? '🔒 ' : '') + zoneTitle(z) + (z.private ? ' (private)' : '')
    decor.zoneChanged()
  }
  meeting.tick()
  updateHud()
  sharePresence()
}, 300)

// ---------------------------------------------------------------------------
// Who's online across the whole campus (presence-cloud.js): people in other
// places come from a small "I'm here" note each person posts every minute.
// ---------------------------------------------------------------------------
let presence = null
async function startCampusList() {
  const extra = params.getAll('attrelay')
  let pending = false
  try {
    presence = await startPresence({
      appId: config.appId, campusId, password: config.campusPassword || '',
      relays: extra.length ? extra : config.attendanceRelays,
      // the list redraws at most every 2 s
      onUpdate: () => { if (!pending) { pending = true; setTimeout(() => { pending = false; refreshPeople() }, 2000) } }
    })
  } catch (e) { console.warn('campus list unavailable', e); return }
  sharePresence()
  addEventListener('pagehide', () => presence?.leave())
}
function sharePresence() {
  presence?.set({name: me.name, color: me.color, company: me.company, map: me.map, copy: area.copy || 0,
    x: Math.round(me.x), y: Math.round(me.y), away: !!me.away})
}
// people elsewhere on campus, not counting anyone already here
function elsewhere() {
  if (!presence) return []
  const here = new Set([...others.values()].filter(visible).map(o => o.pid).filter(Boolean))
  return presence.list().filter(p => !here.has(p.pid) && p.pid !== MY_PID && maps[p.map])
}
// "Go to them": jump to the place someone is in and land next to them,
// or at the entrance when they are in a private room.
function goToPlace(p) {
  const map = maps[p.map]
  if (!map) { toast(`Can't find where ${p.name} is`); return }
  const z = zoneAt(map, p.x, p.y)
  const shut = z && (z.private || isMeetingRoom(z))
  const spot = shut ? freeSpotNear(map, map.spawn.x, map.spawn.y) : freeSpotNear(map, p.x, p.y)
  teleport(p.map, spot.x, spot.y, p.copy > 1 ? p.copy : 0)
  toast(shut ? `${p.name} is in ${zoneTitle(z)}, a private room. Knock at the door to go in.` : `Going to ${p.name} in ${map.name}`)
}

function refreshPeople() {
  const box = $('#tab-people')
  box.innerHTML = ''
  const groups = new Map()
  const all = [{...me, self: true}, ...[...others.values()].filter(visible), ...elsewhere().map(p => ({...p, remote: true}))]
  for (const p of all) {
    if (!groups.has(p.map)) groups.set(p.map, [])
    groups.get(p.map).push(p)
  }
  const order = [me.map, ...groups.keys()]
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
      if (p.remote && isUnconnected(p.pid)) {
        // in this very place, but our two devices could not connect (checkReach)
        const tag = document.createElement('span')
        tag.className = 'nolink'
        tag.textContent = 'No connection'
        row.title = `Your device and ${p.name}'s could not connect: a network is blocking direct calls.`
        row.append(tag)
        row.onclick = () => toast(`Your device and ${p.name}'s could not connect, so you cannot see or hear each other. ${WHAT_TO_TRY}`, 9000)
      } else if (p.remote) {
        const go = document.createElement('button')
        go.className = 'go-btn'
        go.textContent = 'Go to'
        go.title = `Go to ${p.name}`
        row.append(go)
        row.onclick = () => goToPlace(p)
      } else if (!p.self) {
        row.querySelector('.goto').textContent = 'walk to'
        row.onclick = () => walkTo(others.get(p.id))
        const dm = document.createElement('button')
        dm.className = 'dm-btn'
        dm.textContent = '💬'
        dm.title = 'Send a private message'
        dm.onclick = e => { e.stopPropagation(); chat.openDM(p.id) }
        row.append(dm)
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
  if (name === 'chat') chat?.shown()
}
document.querySelectorAll('#side nav button').forEach(b => (b.onclick = () => showTab(b.dataset.tab)))

function sysMsg(text) {
  chat?.sys(text)
}

// ---------------------------------------------------------------------------
// Toolbar
// ---------------------------------------------------------------------------
$('#btn-mic').onclick = () => micPress()
$('#btn-cam').onclick = () => { camOn = !camOn; applyTracks() }

$('#btn-screen').onclick = async () => {
  if (screenStream) return stopScreen()
  try {
    screenStream = await navigator.mediaDevices.getDisplayMedia({video: {frameRate: 10}, audio: false})
  } catch { return }
  screenStream.getVideoTracks()[0].addEventListener('ended', stopScreen)
  $('#btn-screen').className = 'round active'
  for (const o of others.values()) if (o.near) sendMediaTo(o)
  profState?.set(profile())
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
  profState?.set(profile())
  renderTiles()
}

// reactions live in a small pop-up above the React button
$('#btn-react').onclick = e => {
  e.stopPropagation()
  $('#emote-pop').hidden = !$('#emote-pop').hidden
  $('#btn-react').classList.toggle('active', !$('#emote-pop').hidden)
}
addEventListener('click', e => {
  if (!$('#emote-pop').hidden && !e.target.closest('#react-wrap')) { $('#emote-pop').hidden = true; $('#btn-react').classList.remove('active') }
})
// show / hide the people & chat panel (more room for the map when hidden)
function setPanel(open) {
  $('#app').classList.toggle('panel-closed', !open)
  $('#btn-panel').classList.toggle('active', open)
  try { localStorage.setItem('oc-panel', open ? '1' : '0') } catch {}
  dispatchEvent(new Event('resize'))
}
// the "3 here" pill opens the list of everyone online
$('#conn').onclick = () => { setPanel(true); showTab('people') }
$('#conn').title = "See who's online"
// mirror the chat's unread count on the panel button while the panel is hidden
new MutationObserver(() => {
  const u = $('#unread')
  $('#panel-unread').hidden = u.hidden
  $('#panel-unread').textContent = u.textContent
}).observe($('#unread'), {attributes: true, childList: true, characterData: true, subtree: true})
// The Chat button opens the panel on the Chat tab; pressed again it hides the panel.
$('#btn-panel').onclick = () => {
  const closed = $('#app').classList.contains('panel-closed')
  const onChat = !$('#tab-chat').hidden
  if (closed) { setPanel(true); showTab('chat') }
  else if (!onChat) showTab('chat')
  else setPanel(false)
}
setPanel((() => { try { return localStorage.getItem('oc-panel') !== '0' } catch { return true } })() && innerWidth > 900)
document.querySelectorAll('.emote').forEach(b => (b.onclick = () => {
  $('#emote-pop').hidden = true
  $('#btn-react').classList.remove('active')
  me.emote = b.dataset.e
  me.emoteAt = performance.now()
  emoteAction?.send(me.emote)
}))

const thought = initThought({me, toast, onChange: () => profState?.set(profile())})
const guide = initGuide()
// background sound: live radio or the built-in tune (config.background, ?bg=)
const bgKind = ['radio', 'music'].includes(params.get('bg')) ? params.get('bg') : (config.background || 'music')
const music = (bgKind === 'radio' && config.radio?.embed ? createRadio : createMusic)({say: (text, ms) => toast(text, ms)})

$('#btn-away').onclick = () => {
  me.away = !me.away
  $('#btn-away').className = 'round' + (me.away ? ' active' : '')
  profState?.set(profile())
  refreshPeople()
  computeNear()
  toast(me.away ? 'You are away: audio and video paused' : 'Welcome back')
}

$('#btn-invite').onclick = async () => {
  const u = new URL(location.href)
  u.search = ''
  u.searchParams.set('campus', campusId)
  u.searchParams.set('area', me.map)
  if (area.copy > 1) u.searchParams.set('copy', area.copy)
  if (relayUrl) u.searchParams.set('relay', relayUrl)
  try {
    await navigator.clipboard.writeText(u.toString())
    toast('Invite link copied')
  } catch {
    prompt('Copy this link:', u.toString())
  }
}

$('#btn-leave').onclick = async () => {
  inGame = false
  leaveArea()
  localStream?.getTracks().forEach(t => t.stop())
  screenStream?.getTracks().forEach(t => t.stop())
  location.reload()
}

let toastTimer
function toast(text, ms = 2500) {
  $('#toast').textContent = text
  $('#toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('#toast').hidden = true), ms)
}

// Test hook (used by the automated browser test)
window.__campus = {
  me, others, maps, decor, board, dominoes, logos, cleanProfile,
  me, others, maps, decor, board, logos, meeting, cleanProfile, zombiesOn, styleBots, nightLevel, music,
  screenOf: (x, y) => {
    const r = canvas.getBoundingClientRect()
    return {x: r.left + ((x + 0.5) * TILE - cam.x) * zoom, y: r.top + ((y + 0.5) * TILE - cam.y) * zoom}
  },
  view: () => ({zoom, baseZoom, zoomStep, fit: fitOn, fitZoom, cam: {...cam}}),
  setZoomStep,
  teleport: (m, x, y) => teleport(m, x, y),
  R,
  voice: () => ({
    mic: micOn && hasAudio(), micTrouble: micTrouble(),
    local: localStream?.getAudioTracks().map(t => t.readyState) || [],
    sending: [...outgoing].map(([id, s]) => ({id, live: !!s.cam?.getAudioTracks().some(t => t.readyState === 'live' && t.enabled)})),
    hearing: [...remoteMedia].map(([id, m]) => ({id, sid: m.cam?.id, live: !!m.cam?.getAudioTracks().some(t => t.readyState === 'live')}))
  }),
  conn: userId => peerConn(others.get(userId)?.peerId), // the RTCPeerConnection to someone
  turn: () => turnServers(config), // the relay servers the app would use now
  dropConnection: userId => peerConn(others.get(userId)?.peerId)?.close(),
  // like a network that lets the connection through and blocks the sound:
  // our sound stops going out to this person while everything else carries on
  blockSoundTo: userId => peerConn(others.get(userId)?.peerId)?.getSenders().forEach(s => { if (s.track?.kind === 'audio') s.replaceTrack(null) }),
  unconnected: () => unconnected().map(p => p.name),
  killMic: () => { // like a phone call taking the microphone: every copy of it stops
    for (const s of outgoing.values()) s.cam?.getAudioTracks().forEach(t => t.stop())
    localStream?.getAudioTracks().forEach(t => { t.stop(); t.dispatchEvent(new Event('ended')) })
  }, area: () => ({...area, close: undefined, connected: !!room, peers: room ? Object.keys(room.getPeers()).length : 0})}
