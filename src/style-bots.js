// ---------------------------------------------------------------------------
//  Style bots: two small helper characters in the main hall that collect
//  ideas for how the office should look.
//
//  - Now and then (rarely) one of them floats up to you and asks what you
//    would change about the look, in your own words ("make the lobby warmer
//    with gold lights"), with an optional reference picture.
//  - Every idea is kept in one shared list ("Style ideas" in the More menu,
//    or tap a bot). The owner reads it there and can download everything,
//    pictures included, as one file. Nothing restyles the office by itself.
//
//  Never nagging: a bot only comes over when you have been in the office for
//  a while, are not talking to anyone and are not in a private room. After
//  an answer it waits ASK_AGAIN_DAYS, after "Not now" NOT_NOW_DAYS, and
//  "Don't ask me again" stops it for good (the list still works).
//
//  Free, no server: ideas are saved like the team attendance record, as
//  small encrypted messages on the same free public relays (relays.js),
//  with pictures shrunk to fit (MAX_PIC chars). The bots are drawn and moved
//  in each browser; they send nothing over the network.
//
//  Settings: `styleBots` in config.js (false turns everything off).
//  Address extras: ?bots=now asks within seconds (for trying it out),
//  ?bots=off hides the bots.
// ---------------------------------------------------------------------------
import './style-bots.css'
import config from './config.js'
import {isBlocked, zoneAt, portalAt, findPath} from './world.js'
import {generateSecretKey, finalizeEvent} from 'nostr-tools/pure'
import {savePool} from './save-pool.js'
import {SAVE_RELAYS} from './relays.js'

const SET = {firstAskMinutes: 3, askAgainDays: 7, notNowDays: 3, ...(config.styleBots || {})}
const urlMode = new URLSearchParams(location.search).get('bots') // now | off
const ON = config.styleBots !== false && urlMode !== 'off'
const NOW = urlMode === 'now'

const KIND = 30078
const MAX_TEXT = 600
const MAX_PIC = 30000 // biggest stored picture (as text); public relays refuse big messages
const STEP_MS = 260 // bots float a little slower than people walk
const KEY_NEXT = 'oc-ideas-next' // when a bot may ask next (ms)
const KEY_NEVER = 'oc-ideas-never'

// The bots. Original characters: a cheerful designer with a paint-tipped
// streak of colour in her hair, and an energetic painter in a yellow shirt.
export const BOTS = [
  {id: 'muse', name: 'Muse', color: '#ff8fc8', side: -1,
    look: {anime: true, outfit: 'coat', skin: '#f6d3b8', hair: '#ff8fc8', style: 'twin', eyes: '#2fc4e0', shirt: '#fbf7ff',
      pants: '#2a2f5a', accent: '#2fc4e0', blush: true, weapon: 'none'}},
  {id: 'kiko', name: 'Kiko', color: '#7fd3ea', side: 1,
    look: {anime: true, outfit: 'casual', skin: '#ecc19c', hair: '#4f7dff', style: 'spiky', eyes: '#ffb72f', shirt: '#ffd23f',
      pants: '#2a3348', hat: 'headband', hatColor: '#ff8fc8', weapon: 'none'}},
]

const LINES = {
  ask: name => `Hi ${name}! How would you change the look of our office? ✨`,
  idle: ['Got an idea for a new look? Tap me', 'Tell me how to make this place nicer ✨', 'Have a picture of a style you like?'],
  thanks: 'Thank you! I saved your idea ✨',
  later: 'No problem, maybe next time!',
}

const $ = s => document.querySelector(s)
const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}
const enc = new TextEncoder()
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
const unhex = h => Uint8Array.from(h.match(/../g).map(b => parseInt(b, 16)))
const sha256 = async s => crypto.subtle.digest('SHA-256', enc.encode(s))
function b64(u8) {
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000))
  return btoa(s)
}
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const store = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch {} }
}
const validPic = v => v === '' || (typeof v === 'string' && v.length <= MAX_PIC && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v))

function clean(v) {
  if (!v || typeof v !== 'object') return null
  const id = String(v.id || '')
  const at = Number(v.at)
  if (!/^[0-9a-z]{6,24}$/.test(id) || !Number.isFinite(at) || at > Date.now() + 5 * 60000) return null
  const text = String(v.text || '').slice(0, MAX_TEXT).trim()
  const pic = validPic(v.pic || '') ? (v.pic || '') : ''
  if (!text && !pic) return null
  return {id, at, text, pic, name: String(v.name || 'Someone').slice(0, 40), place: String(v.place || '').slice(0, 40), company: String(v.company || '').slice(0, 40)}
}

/** Shrinks a picture file until it fits in MAX_PIC characters. */
async function shrink(file) {
  if (!/^image\//.test(file.type)) throw new Error('Please pick a picture (PNG, JPG or WebP).')
  if (file.size > 20 * 1024 * 1024) throw new Error('That picture is over 20 MB. Please pick a smaller one.')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const w = img.naturalWidth || 400
    const h = img.naturalHeight || 300
    for (const side of [640, 520, 420, 340, 260]) {
      const k = Math.min(1, side / Math.max(w, h))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(w * k))
      c.height = Math.max(1, Math.round(h * k))
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, c.width, c.height)
      for (const [type, q] of [['image/webp', 0.8], ['image/webp', 0.6], ['image/jpeg', 0.7], ['image/jpeg', 0.5]]) {
        const out = c.toDataURL(type, q)
        if (out.startsWith(`data:${type}`) && out.length <= MAX_PIC) return out
      }
    }
    throw new Error('That picture is too detailed to save. Try a smaller or simpler one.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ---------------------------------------------------------------------------
export function createStyleBots({me, others, maps, campusId, toast}) {
  const off = {list: () => [], click: () => false, start() {}, open() {}, ideas: () => []}
  if (config.styleBots === false) return off

  // ---- the shared list ------------------------------------------------------
  const cacheKey = `oc-ideas:${campusId}`
  const ideas = new Map() // id -> idea
  try { for (const v of JSON.parse(store.get(cacheKey)) || []) { const c = clean(v); if (c) ideas.set(c.id, c) } } catch {}
  let saveTimer = 0
  const saveCache = () => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      const keep = [...ideas.values()].sort((a, b) => b.at - a.at).slice(0, 80)
      try { localStorage.setItem(cacheKey, JSON.stringify(keep)) } catch {
        store.set(cacheKey, JSON.stringify(keep.map(i => ({...i, pic: ''})))) // full: keep the words
      }
    }, 300)
  }
  function add(v) {
    const c = clean(v)
    if (!c) return false
    const cur = ideas.get(c.id)
    if (cur && cur.at >= c.at) return false
    ideas.set(c.id, c)
    saveCache()
    paintCount()
    if (!panel.hidden && tab === 'list') renderList()
    return true
  }

  let cloud = null
  async function startCloud() {
    try {
      const extra = new URLSearchParams(location.search).getAll('attrelay')
      const list = extra.length ? extra : config.attendanceRelays?.length ? config.attendanceRelays : SAVE_RELAYS
      const urls = [...new Set(list.filter(u => /^wss?:\/\//.test(u)))]
      const tag = hex(await sha256(`open-campus-ideas|${config.appId}|${campusId}`)).slice(0, 32)
      const aes = await crypto.subtle.importKey('raw', await sha256(`oc-ideas|${config.appId}|${campusId}|${config.campusPassword || ''}`), 'AES-GCM', false, ['encrypt', 'decrypt'])
      let k = store.get('oc-ideas-key')
      if (!k || !/^[0-9a-f]{64}$/.test(k)) { k = hex(generateSecretKey()); store.set('oc-ideas-key', k) }
      const sk = unhex(k)
      const pool = savePool() // shared: never close it here
      pool.subscribeMany(urls, {kinds: [KIND], '#t': [tag], limit: 500}, {
        onevent: async ev => {
          if (String(ev.content).length > MAX_PIC * 2) return
          try {
            const [iv, ct] = String(ev.content).split('.')
            const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(iv)}, aes, unb64(ct))
            add(JSON.parse(new TextDecoder().decode(pt)))
          } catch {} // another campus or wrong password
        },
        maxWait: 8000
      })
      cloud = {
        async publish(rec) {
          const iv = crypto.getRandomValues(new Uint8Array(12))
          const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, aes, enc.encode(JSON.stringify(rec))))
          const ev = finalizeEvent({
            kind: KIND, created_at: Math.floor(rec.at / 1000),
            tags: [['d', `${tag}:${rec.id}`], ['t', tag]],
            content: b64(iv) + '.' + b64(ct)
          }, sk)
          const results = await Promise.allSettled(pool.publish(urls, ev, {maxWait: 8000}))
          return results.filter(r => r.status === 'fulfilled').length
        }
      }
    } catch (err) {
      console.warn('Shared style ideas unavailable', err)
    }
  }

  // ---- the bots on the map --------------------------------------------------
  const homeMapId = () => (SET.map && maps[SET.map] ? SET.map : config.onlyOffice && maps[config.onlyOffice] ? config.onlyOffice : null)
  const freeTile = (map, x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h && !isBlocked(map, x, y) && !portalAt(map, x, y) && !zoneAt(map, x, y)
  function spotNear(map, x, y, max = 6) {
    for (let r = 0; r <= max; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        if (freeTile(map, x + dx, y + dy)) return {x: x + dx, y: y + dy}
      }
    }
    return null
  }
  const bots = BOTS.map(b => ({...b, map: null, x: 0, y: 0, rx: 0, ry: 0, dir: 'down', moving: false, path: [], segAt: 0,
    from: null, home: null, thought: '', thoughtUntil: 0, nextWander: 0, mode: 'idle'}))
  function place() {
    const id = homeMapId()
    const map = id && maps[id]
    if (!map) return
    const sx = map.spawn?.x ?? Math.floor(map.w / 2)
    const sy = map.spawn?.y ?? Math.floor(map.h / 2)
    for (const b of bots) {
      if (b.map === id) continue
      const s = spotNear(map, sx + b.side * 5, sy - 2) || spotNear(map, sx + b.side * 3, sy)
      if (!s) continue
      Object.assign(b, {map: id, x: s.x, y: s.y, rx: s.x, ry: s.y, home: s, path: [], moving: false, nextWander: performance.now() + 6000 + Math.random() * 8000})
    }
  }

  const say = (b, text, ms = 6000) => { b.thought = text; b.thoughtUntil = ms ? performance.now() + ms : Infinity }
  function goTo(b, map, x, y) {
    const path = findPath(map, b.x, b.y, x, y)
    if (!path) return false
    b.path = path
    return true
  }

  function stepBots(now) {
    for (const b of bots) {
      if (!b.map) continue
      const map = maps[b.map]
      if (b.thought && now > b.thoughtUntil) b.thought = ''
      if (b.from) {
        const k = Math.min(1, (now - b.segAt) / STEP_MS)
        b.rx = b.from.x + (b.x - b.from.x) * k
        b.ry = b.from.y + (b.y - b.from.y) * k
        if (k < 1) continue
        b.from = null
      }
      if (b.path.length) {
        const [nx, ny] = b.path.shift()
        b.dir = nx > b.x ? 'right' : nx < b.x ? 'left' : ny > b.y ? 'down' : 'up'
        b.from = {x: b.x, y: b.y}
        b.x = nx; b.y = ny
        b.segAt = now
        b.moving = true
        continue
      }
      b.moving = false
      b.rx = b.x; b.ry = b.y
      if (b.mode === 'asking') {
        // face the person while waiting
        if (me.map === b.map) b.dir = Math.abs(me.x - b.x) > Math.abs(me.y - b.y) ? (me.x > b.x ? 'right' : 'left') : (me.y > b.y ? 'down' : 'up')
        if (!b.asked) { b.asked = true; say(b, LINES.ask(me.name || 'there'), 0); showInvite(b) }
        if (now - b.askAt > 25000 || me.map !== b.map) endAsk(b, 'timeout')
        continue
      }
      if (b.mode === 'going' && !b.path.length) {
        if (Math.abs(b.x - me.x) <= 2 && Math.abs(b.y - me.y) <= 2) { b.mode = 'asking'; b.askAt = now; b.asked = false }
        else if (now - b.askAt > 12000) endAsk(b, 'timeout')
        else if (!approach(b)) endAsk(b, 'timeout') // they moved: follow once more
        continue
      }
      if (b.mode === 'idle' && now > b.nextWander && b.home) {
        b.nextWander = now + 9000 + Math.random() * 12000
        if (Math.random() < 0.35 && b.x === b.home.x && b.y === b.home.y) continue
        const t = Math.random() < 0.4 ? b.home : spotNear(map, b.home.x + Math.round((Math.random() - 0.5) * 6), b.home.y + Math.round((Math.random() - 0.5) * 4), 2)
        if (t) goTo(b, map, t.x, t.y)
      }
    }
  }

  function approach(b) {
    const map = maps[b.map]
    for (const [dx, dy] of [[2, 0], [-2, 0], [2, 1], [-2, 1], [1, 1], [-1, 1], [0, 2]]) { // beside you, so neither hides the other
      const tx = me.x + dx
      const ty = me.y + dy
      if (tx === b.x && ty === b.y) return true
      if (isBlocked(map, tx, ty) || portalAt(map, tx, ty) || zoneAt(map, tx, ty)?.private) continue
      if (goTo(b, map, tx, ty)) return true
    }
    return false
  }

  // ---- when to ask -----------------------------------------------------------
  let inOfficeMs = 0
  let lastTick = 0
  let asking = null
  let askedThisVisit = false // at most once per visit, whatever the timers say
  const quietNow = () => {
    const map = maps[me.map]
    if (!map || me.map !== homeMapId()) return false
    if (zoneAt(map, me.x, me.y)?.private) return false
    if ([...others.values()].some(o => o.near)) return false // never during a conversation
    if (document.hidden || me.away || !panel.hidden) return false
    if (document.querySelector('#avatar-picker:not([hidden]), #guide-tour:not([hidden])')) return false
    return true
  }
  function maybeAsk(now) {
    const dt = lastTick ? now - lastTick : 0
    lastTick = now
    if (asking || !ON || askedThisVisit) return
    if (me.map === homeMapId()) inOfficeMs += dt
    if (store.get(KEY_NEVER) && !NOW) return
    if (!NOW && navigator.webdriver) return // automated tests: only with ?bots=now
    if (!NOW && Date.now() < Number(store.get(KEY_NEXT) || 0)) return
    if (inOfficeMs < (NOW ? 3000 : SET.firstAskMinutes * 60000)) return
    if (!quietNow() || me.moving || me.path.length) return
    const b = bots.filter(b => b.map === me.map && b.mode === 'idle')
      .sort((p, q) => Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y))[0]
    if (!b) return
    asking = b
    askedThisVisit = true
    b.mode = 'going'
    b.askAt = now
    if (!approach(b)) { b.mode = 'idle'; asking = null; snooze(1 / 24) }
  }
  const snooze = days => store.set(KEY_NEXT, String(Date.now() + days * 86400000))

  function endAsk(b, why) {
    hideInvite()
    if (why === 'sent') { snooze(SET.askAgainDays); say(b, LINES.thanks, 5000) }
    else if (why === 'later') { snooze(SET.notNowDays); say(b, LINES.later, 3500) }
    else if (why === 'never') { store.set(KEY_NEVER, '1'); say(b, 'Okay, I won’t ask again. Tap me any time!', 4500) }
    else if (why === 'timeout') { snooze(1); b.thought = '' } // walked away: try again another day
    else b.thought = ''
    b.mode = 'idle'
    b.asked = false
    if (asking === b) asking = null
    b.nextWander = performance.now() + 4000
    if (b.home && why !== 'open') setTimeout(() => { if (b.mode === 'idle') goTo(b, maps[b.map], b.home.x, b.home.y) }, why === 'sent' ? 2500 : 1200)
  }

  // occasional friendly line when you are close and not busy
  let nextIdleLine = performance.now() + 30000
  function idleLines(now) {
    if (now < nextIdleLine || asking) return
    nextIdleLine = now + 45000 + Math.random() * 45000
    if (!quietNow()) return
    const b = bots.find(b => b.map === me.map && b.mode === 'idle' && !b.moving && Math.hypot(b.x - me.x, b.y - me.y) <= 6)
    if (b) say(b, LINES.idle[Math.floor(Math.random() * LINES.idle.length)], 5000)
  }

  // ---- small invite card (non-blocking) -------------------------------------
  const invite = el('div')
  invite.id = 'idea-invite'
  invite.hidden = true
  invite.innerHTML = '<div class="ii-who"></div><div class="ii-q">How would you change the look of our office? Write it like an instruction, and add a picture of a style you like if you have one.</div><div class="ii-acts"><button type="button" class="ii-yes">Share an idea</button><button type="button" class="ii-later">Not now</button><button type="button" class="ii-never">Don’t ask again</button></div>'
  for (const ev of ['mousedown', 'pointerdown', 'click', 'touchstart']) invite.addEventListener(ev, e => e.stopPropagation())
  function showInvite(b) {
    invite.querySelector('.ii-who').textContent = b.name + ', the style bot, asks'
    invite.hidden = false
    invite.querySelector('.ii-yes').onclick = () => { open('form'); endAsk(b, 'open'); snooze(SET.notNowDays) }
    invite.querySelector('.ii-later').onclick = () => endAsk(b, 'later')
    invite.querySelector('.ii-never').onclick = () => endAsk(b, 'never')
  }
  function hideInvite() { invite.hidden = true }

  // ---- the panel: share an idea / all ideas ---------------------------------
  const btn = el('button', 'round')
  btn.id = 'btn-ideas'
  btn.title = 'Style ideas'
  btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z"/></svg>'
  btn.onclick = () => (panel.hidden ? open() : close())
  const toolbar = $('#toolbar')
  const anchor = $('#btn-away')
  if (anchor?.parentNode === toolbar) toolbar.insertBefore(btn, anchor)
  else toolbar?.append(btn)

  const panel = el('div')
  panel.id = 'idea-panel'
  panel.hidden = true
  panel.innerHTML = `
    <div class="ip-head"><div class="ip-title">Style ideas</div><button type="button" class="ip-x" title="Close">✕</button></div>
    <div class="ip-tabs"><button type="button" data-t="form">Share an idea</button><button type="button" data-t="list">All ideas <span class="ip-count"></span></button></div>
    <div class="ip-form">
      <label class="ip-lbl">What would you change about how the office looks?</label>
      <textarea class="ip-text" maxlength="${MAX_TEXT}" rows="4" placeholder="For example: make the lobby warmer with gold lights and dark wood, like a luxury hotel"></textarea>
      <label class="ip-lbl">Which place?</label>
      <select class="ip-place"></select>
      <label class="ip-lbl">Reference picture <span>(optional)</span></label>
      <div class="ip-pic"><button type="button" class="ip-pick">Add a picture</button><img class="ip-prev" alt="" hidden><button type="button" class="ip-unpick" hidden>Remove</button></div>
      <button type="button" class="ip-send">Send my idea</button>
      <div class="ip-status"></div>
      <div class="ip-note">Ideas go to a shared list the office owner reads. Nothing changes by itself.</div>
    </div>
    <div class="ip-list" hidden><div class="ip-items"></div><div class="ip-foot"><button type="button" class="ip-dl">Download all (with pictures)</button></div></div>`
  for (const ev of ['mousedown', 'pointerdown', 'click', 'touchstart', 'keydown']) panel.addEventListener(ev, e => e.stopPropagation())
  $('#app')?.append(panel, invite)
  const lightbox = el('div')
  lightbox.id = 'idea-lightbox'
  lightbox.hidden = true
  lightbox.onclick = e => { e.stopPropagation(); lightbox.hidden = true }
  $('#app')?.append(lightbox)

  const q = s => panel.querySelector(s)
  let tab = 'form'
  let pic = ''
  const file = el('input')
  file.type = 'file'
  file.accept = 'image/png,image/jpeg,image/webp,image/gif'
  file.onchange = async () => {
    const f = file.files?.[0]
    file.value = ''
    if (!f) return
    setStatus('Preparing the picture…')
    try { pic = await shrink(f); setStatus('') } catch (e) { setStatus(e.message) }
    paintPic()
  }
  q('.ip-pick').onclick = () => file.click()
  q('.ip-unpick').onclick = () => { pic = ''; paintPic() }
  // paste a picture straight into the box
  q('.ip-text').addEventListener('paste', async e => {
    const f = [...(e.clipboardData?.files || [])].find(f => /^image\//.test(f.type))
    if (!f) return
    e.preventDefault()
    try { pic = await shrink(f); setStatus('') } catch (err) { setStatus(err.message) }
    paintPic()
  })
  function paintPic() {
    q('.ip-prev').hidden = !pic
    q('.ip-unpick').hidden = !pic
    if (pic) q('.ip-prev').src = pic
    q('.ip-pick').textContent = pic ? 'Change picture' : 'Add a picture'
  }
  const setStatus = t => { q('.ip-status').textContent = t }
  q('.ip-x').onclick = () => close()
  for (const t of panel.querySelectorAll('.ip-tabs button')) t.onclick = () => showTab(t.dataset.t)
  function showTab(t) {
    tab = t
    for (const b of panel.querySelectorAll('.ip-tabs button')) b.classList.toggle('on', b.dataset.t === t)
    q('.ip-form').hidden = t !== 'form'
    q('.ip-list').hidden = t !== 'list'
    if (t === 'list') renderList()
  }
  function paintCount() { q('.ip-count').textContent = ideas.size ? `(${ideas.size})` : '' }
  paintCount()

  function places() {
    const map = maps[homeMapId() || me.map]
    const names = ['Whole office']
    if (map) names.push(map.name || 'Main hall')
    for (const z of map?.zones || []) if (z.name && !names.includes(z.name)) names.push(z.name)
    names.push('Something else')
    return names
  }
  function fillPlaces() {
    const s = q('.ip-place')
    const here = zoneAt(maps[me.map], me.x, me.y)?.name
    s.replaceChildren(...places().map(n => new Option(n, n)))
    s.value = here && places().includes(here) ? here : 'Whole office'
  }

  q('.ip-send').onclick = async () => {
    const text = q('.ip-text').value.trim()
    if (!text && !pic) { setStatus('Write your idea or add a picture first.'); return }
    const rec = {id: (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)), at: Date.now(), text, pic,
      name: me.name || 'Someone', place: q('.ip-place').value, company: me.company || ''}
    add(rec)
    q('.ip-text').value = ''
    pic = ''
    paintPic()
    snooze(SET.askAgainDays)
    const b = bots.find(b => b.map === me.map && Math.hypot(b.x - me.x, b.y - me.y) < 8)
    if (b) say(b, LINES.thanks, 5000)
    setStatus('Saving…')
    let ok = 0
    try { ok = cloud ? await cloud.publish(clean(rec)) : 0 } catch {}
    setStatus(ok ? 'Thank you! Your idea is saved for the owner.' : 'Saved on this computer. Sharing it failed, it will not reach the owner yet. Please try again later.')
    if (ok) setTimeout(() => showTab('list'), 900)
  }

  const fmt = at => new Date(at).toLocaleString([], {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})
  function renderList() {
    const box = q('.ip-items')
    const all = [...ideas.values()].sort((a, b) => b.at - a.at)
    if (!all.length) { box.replaceChildren(el('div', 'ip-empty', 'No ideas yet. Be the first!')); return }
    box.replaceChildren(...all.map(i => {
      const card = el('div', 'ip-item')
      if (i.pic) {
        const img = el('img', 'ip-thumb')
        img.src = i.pic
        img.alt = 'Reference picture'
        img.onclick = () => { const big = el('img'); big.src = i.pic; lightbox.replaceChildren(big); lightbox.hidden = false }
        card.append(img)
      }
      const body = el('div', 'ip-body')
      if (i.text) body.append(el('div', 'ip-say', i.text))
      body.append(el('div', 'ip-meta', [i.name, i.place, fmt(i.at)].filter(Boolean).join(' · ')))
      card.append(body)
      return card
    }))
  }

  // One file with every idea and picture, to open in any browser or print.
  q('.ip-dl').onclick = () => {
    const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
    const all = [...ideas.values()].sort((a, b) => b.at - a.at)
    const rows = all.map(i => `<div class="i">${i.pic && validPic(i.pic) ? `<img src="${i.pic}">` : ''}<div><p>${esc(i.text)}</p><small>${esc([i.name, i.place, new Date(i.at).toLocaleString()].filter(Boolean).join(' · '))}</small></div></div>`).join('\n')
    const html = `<!DOCTYPE html><meta charset="utf-8"><title>Style ideas</title><style>body{font:15px system-ui,sans-serif;max-width:860px;margin:30px auto;padding:0 16px;color:#222}.i{display:flex;gap:16px;padding:14px 0;border-bottom:1px solid #ddd}.i img{width:220px;border-radius:8px;flex:none;object-fit:cover}p{margin:0 0 6px;white-space:pre-wrap}small{color:#777}</style><h1>Style ideas (${all.length})</h1>${rows || '<p>No ideas yet.</p>'}`
    const a = el('a')
    a.href = URL.createObjectURL(new Blob([html], {type: 'text/html'}))
    a.download = `style-ideas-${new Date().toISOString().slice(0, 10)}.html`
    document.body.append(a)
    a.click()
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1000)
  }

  function open(t = 'form') {
    fillPlaces()
    panel.hidden = false
    btn.classList.add('active')
    showTab(t)
    setStatus('')
    if (t === 'form') setTimeout(() => q('.ip-text').focus(), 50)
  }
  function close() {
    panel.hidden = true
    btn.classList.remove('active')
    lightbox.hidden = true
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) close() })

  // ---- hooks for main.js ----------------------------------------------------
  let started = false
  return {
    start() {
      if (started) return
      started = true
      startCloud()
    },
    /** Bots to draw on this map now (same shape as people for drawAvatar). */
    list(map, now = performance.now()) {
      if (!ON || !started || !map) return []
      place()
      stepBots(now)
      maybeAsk(now)
      idleLines(now)
      return bots.filter(b => b.map === map.id).map(b => ({id: 'bot:' + b.id, bot: true, name: b.name, color: b.color, look: b.look,
        rx: b.rx, ry: b.ry, x: b.x, y: b.y, dir: b.dir, moving: b.moving, thought: b.thought}))
    },
    /** A tap on the map: a bot (its feet or head tile) opens the panel. */
    click(x, y) {
      if (!ON || !started) return false
      const b = bots.find(b => b.map === me.map && b.x === x && (b.y === y || b.y - 1 === y))
      if (!b) return false
      if (asking === b) { open('form'); endAsk(b, 'open'); snooze(SET.notNowDays) } else { open('form'); say(b, 'Tell me your idea! ✨', 3500) }
      return true
    },
    open,
    ideas: () => [...ideas.values()],
    bots: () => bots.map(b => ({id: b.id, map: b.map, x: b.x, y: b.y, mode: b.mode, thought: b.thought}))
  }
}
