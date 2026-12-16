// Canvas drawing: each map is painted once to an off-screen canvas, then
// avatars and labels are drawn on top every frame.
import {drawDecor, THEMES, themeGroup} from './decor-items.js'

export const TILE = 32

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v =>
    Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)))
  )
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

// World palette: light, soft colours. Change these to restyle the map.
export const PALETTE = {
  floorA: '#f6f1e8', floorB: '#f2ece2', floorSeam: 'rgba(120,96,60,.07)',
  grassA: '#bfe7ab', grassB: '#b6e2a1', grassTuft: '#a3d58e',
  pathA: '#f1eadf', pathB: '#ece4d7',
  wall: '#dcdfea', wallTop: '#eef0f6', wallEdge: '#c6cada',
  wood: '#e3c9a3', woodTop: '#ecd8b8', woodDark: '#c9a57a',
  screen: '#3b4060', screenGlow: '#aee3ff',
  counter: '#dfe3ea', counterTop: '#f3f5f8',
  pot: '#f0b48e', leaf: '#5cbf72', leafLight: '#86d896',
  tree: '#58b96c', treeLight: '#7ccf8c', trunk: '#b08160',
  hedge: '#79c77a', hedgeLight: '#98da97',
  water: '#9ad9f8', waterRim: '#dfe3ec',
  facade: '#fdfbf7', window: '#cdeaf8', door: '#d4a57c', doorInner: '#e2b890',
  label: '#5b6180', labelBg: 'rgba(255,255,255,.88)', privateLine: 'rgba(108,92,231,.5)'
}
let C = PALETTE // the palette in use (PALETTE plus the map's floor / season look)

function drawTile(ctx, map, ch, x, y) {
  const px = x * TILE
  const py = y * TILE
  const T = TILE
  const outdoor = map.kind === 'plaza'
  const floor = (x + y) % 2 ? C.floorA : C.floorB
  const base = outdoor ? ((x * 7 + y * 13) % 5 ? C.grassA : C.grassB) : floor

  // ground under objects
  const ground = {
    r: (x + y) % 2 ? C.pathA : C.pathB,
    p: shade(map.color, 0.86),
    '=': shade(map.color, (x + y) % 2 ? 0.8 : 0.77),
    O: outdoor ? C.pathB : floor
  }
  ctx.fillStyle = ground[ch] || base
  ctx.fillRect(px, py, T, T)
  // soft plank seams on indoor floors
  if (!outdoor && (ch === '.' || ch === 'D' || ch === 'P' || ch === 'K')) {
    ctx.fillStyle = C.floorSeam
    ctx.fillRect(px, py + T - 1, T, 1)
    ctx.fillRect(px + ((y % 2) ? 0 : T / 2), py, 1, T)
  }

  switch (ch) {
    case 'g':
      if ((x * 3 + y * 5) % 7 === 0) {
        ctx.fillStyle = C.grassTuft
        ctx.fillRect(px + 8, py + 12, 2, 5)
        ctx.fillRect(px + 12, py + 10, 2, 7)
        ctx.fillRect(px + 22, py + 20, 2, 5)
      }
      break
    case '#': {
      ctx.fillStyle = C.wall
      ctx.fillRect(px, py, T, T)
      ctx.fillStyle = C.wallTop
      ctx.fillRect(px, py, T, 10)
      ctx.fillStyle = C.wallEdge
      ctx.fillRect(px, py + T - 3, T, 3)
      break
    }
    case 'B':
      ctx.fillStyle = C.wall
      ctx.fillRect(px, py, T, T)
      break
    case 'D':
      ctx.fillStyle = 'rgba(31,35,53,.06)'
      rr(ctx, px + 2, py + 9, T - 4, T - 10, 4)
      ctx.fillStyle = C.wood
      rr(ctx, px + 2, py + 6, T - 4, T - 11, 4)
      ctx.fillStyle = C.woodTop
      rr(ctx, px + 2, py + 6, T - 4, 4, 2)
      ctx.fillStyle = C.screen
      rr(ctx, px + 9, py + 7, 14, 10, 2)
      ctx.fillStyle = C.screenGlow
      ctx.fillRect(px + 11, py + 9, 10, 6)
      break
    case 'T':
      ctx.fillStyle = C.wood
      ctx.fillRect(px, py + 4, T, T - 8)
      ctx.fillStyle = C.woodTop
      ctx.fillRect(px, py + 4, T, 4)
      ctx.fillStyle = C.woodDark
      ctx.fillRect(px, py + T - 6, T, 2)
      break
    case 'S':
      ctx.fillStyle = shade(map.color, 0.25)
      rr(ctx, px + 1, py + 6, T - 2, T - 10, 7)
      ctx.fillStyle = shade(map.color, 0.5)
      rr(ctx, px + 4, py + 10, T - 8, T - 18, 5)
      break
    case 'K':
      ctx.fillStyle = C.counter
      ctx.fillRect(px, py + 2, T, T - 6)
      ctx.fillStyle = C.counterTop
      ctx.fillRect(px, py + 2, T, 7)
      ctx.fillStyle = C.wallEdge
      ctx.fillRect(px, py + T - 6, T, 2)
      break
    case 'P':
      ctx.fillStyle = C.pot
      rr(ctx, px + 10, py + 18, 12, 11, 3)
      ctx.fillStyle = C.leaf
      ctx.beginPath()
      ctx.arc(px + 16, py + 13, 10, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = C.leafLight
      ctx.beginPath()
      ctx.arc(px + 13, py + 10, 5, 0, Math.PI * 2)
      ctx.fill()
      break
    case 't':
      ctx.fillStyle = 'rgba(40,80,40,.12)'
      ctx.beginPath()
      ctx.ellipse(px + 16, py + 26, 12, 5, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = C.trunk
      ctx.fillRect(px + 13, py + 16, 6, 11)
      ctx.fillStyle = C.tree
      ctx.beginPath()
      ctx.arc(px + 16, py + 12, 12, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = C.treeLight
      ctx.beginPath()
      ctx.arc(px + 12, py + 8, 6, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'h':
      ctx.fillStyle = C.hedge
      rr(ctx, px + 1, py + 1, T - 2, T - 2, 9)
      ctx.fillStyle = C.hedgeLight
      rr(ctx, px + 4, py + 3, T - 10, 10, 5)
      break
    case 'b':
      ctx.fillStyle = C.wood
      ctx.fillRect(px + 2, py + 10, T - 4, 6)
      ctx.fillRect(px + 2, py + 18, T - 4, 6)
      ctx.fillStyle = C.woodDark
      ctx.fillRect(px + 2, py + 15, T - 4, 1)
      ctx.fillRect(px + 2, py + 23, T - 4, 1)
      break
    case 'f':
      ctx.fillStyle = C.waterRim
      ctx.fillRect(px, py, T, T)
      ctx.fillStyle = C.water
      ctx.fillRect(px + 3, py + 3, T - 6, T - 6)
      ctx.fillStyle = 'rgba(255,255,255,.6)'
      ctx.fillRect(px + 8, py + 9, 6, 2)
      break
    case 'd':
      ctx.fillStyle = C.woodTop
      ctx.fillRect(px + 2, py, T - 4, T)
      break
    case 'O':
      ctx.fillStyle = outdoor ? C.door : '#a9b2cc'
      rr(ctx, px + 3, py + 3, T - 6, T - 6, 6)
      ctx.fillStyle = 'rgba(255,255,255,.55)'
      ctx.fillRect(px + 8, py + 14, T - 16, 3)
      break
  }
}

function drawBuilding(ctx, b) {
  const x = b.x * TILE
  const y = b.y * TILE
  const w = b.w * TILE
  const h = b.h * TILE
  // soft ground shadow
  ctx.fillStyle = 'rgba(31,35,53,.08)'
  ctx.fillRect(x - 2, y + h - 4, w + 4, 8)
  // facade
  ctx.fillStyle = C.facade
  ctx.fillRect(x, y + h * 0.45, w, h * 0.55)
  // windows
  ctx.fillStyle = C.window
  for (let i = 0; i < b.w; i += 2) {
    if (i === Math.floor(b.w / 2) || i + 1 === Math.floor(b.w / 2)) continue
    rr(ctx, x + i * TILE + 8, y + h * 0.55, TILE + 16 > w ? 10 : 18, 22, 3)
  }
  // roof
  ctx.fillStyle = shade(b.color, 0.12)
  rr(ctx, x - 4, y, w + 8, h * 0.45, 6)
  ctx.fillStyle = shade(b.color, -0.05)
  rr(ctx, x - 4, y, w + 8, h * 0.1, 6)
  // entrance door (walk onto it to go inside)
  const dx = (b.x + Math.floor(b.w / 2)) * TILE
  const dy = (b.y + b.h - 1) * TILE
  ctx.fillStyle = C.door
  rr(ctx, dx + 2, dy - 10, TILE - 4, TILE + 10, 4)
  ctx.fillStyle = C.doorInner
  rr(ctx, dx + 5, dy - 7, TILE - 10, TILE + 7, 3)
  ctx.fillStyle = '#fff'
  ctx.fillRect(dx + TILE - 11, dy + 8, 3, 3)
  ctx.fillStyle = b.color
  rr(ctx, dx - 6, dy - 16, TILE + 12, 6, 3)
  // sign
  ctx.font = '700 18px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  ctx.fillText(b.name, x + w / 2, y + h * 0.3, w - 16)
  if (!b.district) drawLogo(ctx, b)
}

// ---- Company logos ---------------------------------------------------------
// Each company's logo stands on a white badge on top of its building. Set it
// with `logo:` in src/config.js (a file in public/logos/ or a web link). With
// no logo (or one that fails to load), the badge shows the company's initials.
const logos = new Map() // url -> {img, ok, waiters}
const uploaded = new Map() // company id -> logo uploaded in the app (logo.js); wins over config

/** Use `url` (or, with null, the config.js logo again) for company `id`. */
export function setUploadedLogo(id, url) {
  if (url) uploaded.set(id, url)
  else uploaded.delete(id)
}
const logoOf = b => (b.district ? '' : uploaded.get(b.id) || b.logo)

function loadLogo(url, onReady) {
  let e = logos.get(url)
  if (!e) {
    e = {img: new Image(), ok: false, done: false, waiters: []}
    logos.set(url, e)
    e.img.decoding = 'async'
    const finish = ok => {
      e.ok = ok
      e.done = true
      for (const fn of e.waiters.splice(0)) fn()
    }
    e.img.onload = () => finish(e.img.naturalWidth > 0)
    e.img.onerror = () => {
      console.warn(`Open Campus: could not load logo "${url.slice(0, 80)}", showing initials instead`)
      finish(false)
    }
    e.img.src = url
  }
  if (!e.done && onReady) e.waiters.push(onReady)
  return e
}

function initials(name) {
  const words = String(name).replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean)
  const s = words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)
  return s.toUpperCase()
}

const LOGO = 56 // badge size in pixels

function drawLogo(ctx, b) {
  const cx = b.x * TILE + (b.w * TILE) / 2
  const top = b.y * TILE - LOGO / 2 - 6 // half above the roof, half on it
  const left = cx - LOGO / 2
  // little post holding the sign
  ctx.fillStyle = shade(b.color, -0.25)
  ctx.fillRect(cx - 2, top + LOGO - 4, 4, 12)
  // badge
  ctx.fillStyle = 'rgba(31,35,53,.16)'
  rr(ctx, left, top + 3, LOGO, LOGO, 14)
  ctx.fillStyle = '#fff'
  rr(ctx, left, top, LOGO, LOGO, 14)
  ctx.strokeStyle = b.color
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.roundRect(left + 1.5, top + 1.5, LOGO - 3, LOGO - 3, 12.5)
  ctx.stroke()
  const url = logoOf(b)
  const e = url ? logos.get(url) : null
  if (e && e.ok) {
    const pad = 7
    const box = LOGO - pad * 2
    const iw = e.img.naturalWidth || box
    const ih = e.img.naturalHeight || box
    const k = Math.min(box / iw, box / ih)
    const dw = iw * k
    const dh = ih * k
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(left + 3, top + 3, LOGO - 6, LOGO - 6, 11)
    ctx.clip()
    ctx.drawImage(e.img, cx - dw / 2, top + LOGO / 2 - dh / 2, dw, dh)
    ctx.restore()
  } else {
    ctx.fillStyle = b.color
    ctx.font = '800 22px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(initials(b.name), cx, top + LOGO / 2 + 1, LOGO - 10)
  }
}

// `onChange` is called if the map should be painted again (a logo finished loading).
export function paintMap(map, onChange) {
  let waiting = 0
  for (const b of map.buildings || []) {
    const url = logoOf(b)
    if (url && !loadLogo(url).done) {
      waiting++
      loadLogo(url, () => {
        if (--waiting === 0 && onChange) onChange()
      })
    }
  }
  const c = document.createElement('canvas')
  c.width = map.w * TILE
  c.height = map.h * TILE
  const ctx = c.getContext('2d')
  C = {...PALETTE, ...(THEMES[themeGroup(map)][map.theme]?.pal || {})}
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) drawTile(ctx, map, map.grid[y][x], x, y)
  for (const b of map.buildings || []) drawBuilding(ctx, b)
  // decorations (decor-items.js): painted once here, so they cost nothing per frame
  if (map.decor?.length) drawDecor(ctx, map, C)
  // zone labels
  ctx.font = '600 12px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  for (const z of map.zones) {
    if (z.private) {
      ctx.strokeStyle = C.privateLine
      ctx.setLineDash([6, 4])
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(z.x * TILE + 2, z.y * TILE + 2, z.w * TILE - 4, z.h * TILE - 4, 8)
      ctx.stroke()
      ctx.setLineDash([])
    }
    const label = z.private ? `🔒 ${z.name}` : z.name
    const tw = ctx.measureText(label).width + 14
    ctx.fillStyle = C.labelBg
    rr(ctx, z.x * TILE + 6, z.y * TILE + 6, tw, 20, 10)
    ctx.fillStyle = C.label
    ctx.fillText(label, z.x * TILE + 13, z.y * TILE + 16.5)
  }
  C = PALETTE
  return c
}

const EMOTE_MS = 3500

export function drawAvatar(ctx, a, now, opts = {}) {
  const x = a.rx * TILE + TILE / 2
  const y = a.ry * TILE + TILE / 2
  // ring for "in conversation"
  if (opts.near) {
    ctx.strokeStyle = 'rgba(31,184,119,.9)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(x, y + 2, 16, 0, Math.PI * 2)
    ctx.stroke()
  }
  // shadow
  ctx.fillStyle = 'rgba(31,35,53,.14)'
  ctx.beginPath()
  ctx.ellipse(x, y + 13, 10, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  // body
  const bob = a.moving ? Math.sin(now / 70) * 1.5 : 0
  ctx.fillStyle = a.color
  rr(ctx, x - 9, y - 2 + bob, 18, 15, 6)
  // head
  ctx.fillStyle = '#f3d2b3'
  ctx.beginPath()
  ctx.arc(x, y - 7 + bob, 8, 0, Math.PI * 2)
  ctx.fill()
  // hair
  ctx.fillStyle = shade(a.color, -0.55)
  ctx.beginPath()
  ctx.arc(x, y - 9 + bob, 8, Math.PI, Math.PI * 2)
  ctx.fill()
  // eyes, facing direction
  if (a.dir !== 'up') {
    const off = a.dir === 'left' ? -3 : a.dir === 'right' ? 3 : 0
    ctx.fillStyle = '#2a2a2a'
    ctx.fillRect(x - 4 + off, y - 7 + bob, 2, 2)
    ctx.fillRect(x + 2 + off, y - 7 + bob, 2, 2)
  }
  // name tag
  ctx.font = '600 11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const label = (a.micOff ? '🔇 ' : '') + a.name + (a.away ? ' (away)' : '')
  const tw = ctx.measureText(label).width + 12
  ctx.fillStyle = 'rgba(31,35,53,.12)'
  rr(ctx, x - tw / 2, y - 30, tw, 16, 8)
  ctx.fillStyle = opts.self ? '#6c5ce7' : 'rgba(255,255,255,.95)'
  rr(ctx, x - tw / 2, y - 31, tw, 16, 8)
  ctx.fillStyle = opts.self ? '#fff' : '#1f2335'
  ctx.fillText(label, x, y - 23)
  // thought bubbles are drawn afterwards by drawThoughts(), on top of every avatar;
  // here we only need their height so emotes float above them
  const top = a.thought ? drawThought(ctx, a.thought, x, y - 33, true).top : y - 33
  // emote bubble
  if (a.emote && now - a.emoteAt < EMOTE_MS) {
    const t = (now - a.emoteAt) / EMOTE_MS
    ctx.globalAlpha = t > 0.8 ? (1 - t) * 5 : 1
    ctx.font = '22px system-ui, sans-serif'
    ctx.fillText(a.emote, x, top - 13 - t * 8)
    ctx.globalAlpha = 1
  }
}

// Thought bubble: a rounded card with two small "thinking" dots under it.
// bottom = y just above the name tag; lift = how much higher to float the card
// (to dodge a neighbour's bubble). Returns the card's box {top, left, right, bottom}
// (measureOnly: work that out without drawing).
// Every colour and size lives here so a restyle only touches this function.
const THOUGHT = {font: '500 11px system-ui, sans-serif', maxW: 120, lineH: 14, pad: 7, bg: 'rgba(255,255,255,.97)', line: 'rgba(31,35,53,.14)', text: '#1f2335'}
export function drawThought(ctx, text, x, bottom, measureOnly, lift = 0) {
  const T = THOUGHT
  ctx.save()
  ctx.font = T.font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // wrap into at most 2 lines, ending in an ellipsis if it does not fit
  const lines = []
  let cur = ''
  for (const word of text.split(' ')) {
    const next = cur ? cur + ' ' + word : word
    if (ctx.measureText(next).width <= T.maxW || !cur) cur = next
    else { lines.push(cur); cur = word }
  }
  if (cur) lines.push(cur)
  if (lines.length > 2) { lines.length = 2; lines[1] += '…' }
  for (let i = 0; i < lines.length; i++) {
    while (ctx.measureText(lines[i]).width > T.maxW && lines[i].length > 1) lines[i] = lines[i].slice(0, -2) + '…'
  }
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + T.pad * 2
  const h = lines.length * T.lineH + T.pad * 2 - 4
  const by = bottom - 9 - h - lift
  const box = {top: by, left: x - w / 2, right: x + w / 2, bottom: by + h}
  if (measureOnly) { ctx.restore(); return box }
  // dots
  ctx.fillStyle = T.bg
  ctx.strokeStyle = T.line
  ctx.lineWidth = 1
  for (const [dx, dy, r] of [[-4, -2.5, 2], [-1, -7, 3], ...(lift > 4 ? [[1, -7 - lift / 2, 3]] : [])]) {
    ctx.beginPath(); ctx.arc(x + dx, bottom + dy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  }
  // card
  ctx.shadowColor = 'rgba(31,35,53,.12)'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 2
  ctx.beginPath(); ctx.roundRect(x - w / 2, by, w, h, 9); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.stroke()
  ctx.fillStyle = T.text
  lines.forEach((l, i) => ctx.fillText(l, x, by + T.pad - 2 + T.lineH * (i + 0.5)))
  ctx.restore()
  return box
}

// Draws every thought bubble after the avatars, so a bubble is never hidden
// behind someone standing in front. `list` is in drawing order (yours last).
// Bubbles that would cover each other are lifted so all stay readable.
export function drawThoughts(ctx, list) {
  const placed = []
  const hits = b => placed.find(p => b.left < p.right + 2 && b.right > p.left - 2 && b.top < p.bottom + 2 && b.bottom > p.top - 2)
  for (const a of list) {
    if (!a.thought) continue
    const x = a.rx * TILE + TILE / 2
    const bottom = a.ry * TILE + TILE / 2 - 33
    let lift = 0
    for (let i = 0; i < 6; i++) {
      const p = hits(drawThought(ctx, a.thought, x, bottom, true, lift))
      if (!p) break
      lift = Math.max(lift + 1, bottom - 7 - p.top) // sit just above the bubble in the way
    }
    placed.push(drawThought(ctx, a.thought, x, bottom, false, lift))
  }
}
