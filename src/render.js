// Canvas drawing: each map is painted once to an off-screen canvas, then
// avatars and labels are drawn on top every frame.
//
// Look: "Warm and lively". Flat 2D illustration seen slightly from the front
// (walls and furniture show a front side and a soft shadow). Everything is
// drawn with code, no image files, so nothing extra has to download.
import {drawDecor, THEMES, themeGroup, roomLook, zoneTitle} from './decor-items.js'
import config from './config.js'
import * as PX from './pixel.js'
import {registerHallItems} from './hall-items.js'
import {registerArtItems, artReady, loadAll as loadArt} from './art.js'
import {STYLES as OFFICE_STYLES} from './styles/index.js'
import {resolveLook} from './avatars.js'
import {drawCharacter} from './avatar-art.js' // the illustrated look's people

// Time for one step of one tile, in ms. Walking speed: lower is faster.
// (Was 140; made 1.5x faster on request, then 2x faster again.)
export const STEP_MS = Math.round(140 / 3)
// Leg-swing pace stays at the earlier step time, so fast walking doesn't
// make legs flicker.
const LEG_MS = Math.round(140 / 1.5)
// The first tile from standing still: eases in over twice the step time, so it
// ends exactly at full walking speed (no jolt).
export const START_MS = STEP_MS * 2
// People are placed on the same screen-pixel grid as the camera. Rounding them
// to whole map pixels instead made them wobble against the view while walking.
let snapK = 1
export function setPixelSnap(k) { snapK = k > 0 ? k : 1; PX.setSnap(snapK) }
const snap = v => Math.round(v * snapK) / snapK

// 'pixel' (default): detailed pixel art (pixel.js). 'illustrated': the soft
// drawn look below. Set `artStyle` in config.js.
export const PIXEL = (config.artStyle || 'pixel') === 'pixel'
PX.registerNewItems()
registerHallItems()
registerArtItems()
PX.setLookResolver(resolveLook)
if (PIXEL) PX.usePixelDecor()

export const TILE = 32

export function shade(hex, amt) {
  const n = parseInt(String(hex).slice(1), 16)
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
function circ(ctx, x, y, r) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}
function ell(ctx, x, y, rx, ry, a = 0) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, a, 0, Math.PI * 2)
  ctx.fill()
}
// Same pseudo-random value for the same tile on every computer.
function hash(a, b) {
  let h = (a * 374761393 + b * 668265263) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
  return (h & 0xffff) / 0xffff
}
// A soft drop shadow under something that stands on the floor.
function soft(ctx, fn, blur = 6, dy = 2, a = 0.2) {
  ctx.save()
  ctx.shadowColor = `rgba(50,35,70,${a})`
  ctx.shadowBlur = blur * K
  ctx.shadowOffsetY = dy * K
  fn()
  ctx.restore()
}
let K = 1 // paint scale, so blurs look the same at any resolution

// World palette. Change these to restyle the map.
export const PALETTE = {
  // indoor floors (wood planks); the Decorate panel's floor themes change these
  floorA: '#f0dfc8', floorB: '#ecd8bd', floorSeam: 'rgba(140,100,60,.12)',
  // outdoors
  grassA: '#c9e8b8', grassB: '#c3e4b1', grassTuft: '#acd699',
  pathA: '#f1ece5', pathB: '#ebe5dc', curb: '#d9d3ca',
  road: '#aeb2c1', roadLine: 'rgba(255,255,255,.9)',
  // walls
  wallFace: '#fbf7f1', wallLow: '#efe6da', base: '#d6c4ac', cap: '#d6cfe2', capEdge: '#ada3c4',
  // furniture
  wood: '#d6bd9c', woodTop: '#f3e6d3', woodDark: '#b99670',
  screen: '#2f2c3c', screenGlow: '#9fd0ff',
  counter: '#a9c3b6', counterTop: '#fbfaf8',
  pot: '#e9967a', leaf: '#4fae74', leafLight: '#69c38a',
  tree: '#5db67a', treeLight: '#7ccb91', trunk: '#a7795a',
  hedge: '#6fbf86', hedgeLight: '#8fd2a1',
  water: '#9fd8f5', waterRim: '#e4ddd2',
  facade: '#fdfaf5', window: '#bfe0f7', door: '#3d3a52', doorInner: '#b9e0f7',
  label: '#5b5675', labelBg: 'rgba(255,255,255,.9)', privateLine: 'rgba(91,108,255,.45)'
}
let C = PALETTE // the palette in use (PALETTE plus the map's floor / season look)

const WALLS = new Set(['#'])
const isWall = (map, x, y) => y >= 0 && y < map.h && x >= 0 && x < map.w && WALLS.has(map.grid[y][x])

// ---------------------------------------------------------------- ground
// First pass: what you walk on. Nothing here sticks out of its tile.
function drawGround(ctx, map, ch, x, y) {
  const T = TILE
  const px = x * T
  const py = y * T
  const outdoor = map.kind === 'plaza'
  if (outdoor) {
    if (ch === 'a' || ch === 'z' || ch === 'Z') return road(ctx, map, ch, x, y)
    if (ch === 'r' || ch === 'O' || ch === 'b' || ch === 'T' || ch === 'K' || ch === 'f') return paving(ctx, map, x, y)
    if (ch === 'p') return carpet(ctx, px, py, '#dfe5f5')
    // grass with a few tufts
    ctx.fillStyle = hash(x, y) < 0.5 ? C.grassA : C.grassB
    ctx.fillRect(px, py, T, T)
    if (hash(y + 7, x) < 0.2) {
      ctx.fillStyle = C.grassTuft
      ctx.fillRect(px + 9, py + 13, 1.5, 5)
      ctx.fillRect(px + 12, py + 11, 1.5, 7)
      ctx.fillRect(px + 15, py + 14, 1.5, 4)
    }
    return
  }
  if (ch === '=') return carpet(ctx, px, py, shade(map.color, 0.84))
  // wood planks: 4 planks per tile, staggered joints
  const ph = T / 4
  for (let j = 0; j < 4; j++) {
    const row = y * 4 + j
    const k = hash(x * 3 + (row % 3), row)
    ctx.fillStyle = k < 0.45 ? C.floorA : k < 0.9 ? C.floorB : shade(C.floorA, 0.12)
    ctx.fillRect(px, py + j * ph, T, ph)
    ctx.fillStyle = C.floorSeam
    ctx.fillRect(px, py + j * ph + ph - 1, T, 1)
    if ((x + row * 2) % 3 === 0) ctx.fillRect(px + ((row * 11) % T), py + j * ph, 1, ph)
  }
  // a soft shade along walls above
  if (isWall(map, x, y - 1)) {
    const g = ctx.createLinearGradient(0, py, 0, py + T * 0.6)
    g.addColorStop(0, 'rgba(60,40,80,.13)')
    g.addColorStop(1, 'rgba(60,40,80,0)')
    ctx.fillStyle = g
    ctx.fillRect(px, py, T, T * 0.6)
  }
}

function carpet(ctx, px, py, color) {
  const T = TILE
  ctx.fillStyle = color
  ctx.fillRect(px, py, T, T)
  ctx.fillStyle = 'rgba(70,80,140,.06)'
  for (let j = 2; j < T; j += 6) for (let i = (j / 2) % 6; i < T; i += 6) ctx.fillRect(px + i, py + j, 2, 2)
}

function paving(ctx, map, x, y) {
  const T = TILE
  const px = x * T
  const py = y * T
  ctx.fillStyle = (x + y) % 2 ? C.pathA : C.pathB
  ctx.fillRect(px, py, T, T)
  ctx.fillStyle = 'rgba(120,100,80,.09)'
  ctx.fillRect(px, py, T, 1)
  ctx.fillRect(px, py, 1, T)
  // kerb where the paving meets a road
  const g = map.grid
  ctx.fillStyle = C.curb
  if ('azZ'.includes(g[y + 1]?.[x])) ctx.fillRect(px, py + T - 3, T, 3)
  if ('azZ'.includes(g[y - 1]?.[x])) ctx.fillRect(px, py, T, 3)
  if ('azZ'.includes(g[y]?.[x + 1])) ctx.fillRect(px + T - 3, py, 3, T)
  if ('azZ'.includes(g[y]?.[x - 1])) ctx.fillRect(px, py, 3, T)
}

function road(ctx, map, ch, x, y) {
  const T = TILE
  const px = x * T
  const py = y * T
  const g = map.grid
  const isRoad = (i, j) => 'azZ'.includes(g[j]?.[i])
  ctx.fillStyle = C.road
  ctx.fillRect(px, py, T, T)
  ctx.fillStyle = 'rgba(255,255,255,.04)'
  if (hash(x, y) < 0.3) ctx.fillRect(px + 6, py + 9, 3, 2)
  ctx.fillStyle = C.roadLine
  if (ch === 'z') { // crossing a north-south road: bars run up and down
    for (let i = 3; i < T; i += 8) ctx.fillRect(px + i, py + 4, 4, T - 8)
    return
  }
  if (ch === 'Z') {
    for (let j = 3; j < T; j += 8) ctx.fillRect(px + 4, py + j, T - 8, 4)
    return
  }
  // dashed centre line: between the two lanes of a 2-tile road, away from junctions
  const ns = isRoad(x, y - 1) && isRoad(x, y + 1) && !isRoad(x - 1, y) !== !isRoad(x + 1, y)
  const ew = isRoad(x - 1, y) && isRoad(x + 1, y) && !isRoad(x, y - 1) !== !isRoad(x, y + 1)
  const junction = (isRoad(x - 1, y) || isRoad(x + 1, y)) && (isRoad(x, y - 1) || isRoad(x, y + 1)) && !(ns || ew)
  if (junction) return
  if (ew) {
    if (x % 2) ctx.fillRect(px + 4, isRoad(x, y + 1) ? py + T - 1.5 : py, T - 8, 1.5)
  } else if (ns) {
    if (y % 2) ctx.fillRect(isRoad(x + 1, y) ? px + T - 1.5 : px, py + 4, 1.5, T - 8)
  }
}

// ---------------------------------------------------------------- objects
// Second pass, row by row from the top, so things lower down overlap the
// ones behind them. Objects may stick up out of their tile.
function drawThing(ctx, map, ch, x, y) {
  const T = TILE
  const px = x * T
  const py = y * T
  const g = map.grid
  switch (ch) {
    case '#': return wall(ctx, map, x, y)
    case 'D': return desk(ctx, map, x, y)
    case 'T': return table(ctx, map, x, y)
    case 'S': return sofa(ctx, map, x, y)
    case 'K': return counter(ctx, map, x, y)
    case 'P': return plant(ctx, px + 16, py + 28, 30)
    case 't': return tree(ctx, px + 16, py + 28, 1)
    case 'h': {
      // hedge: joins up with its neighbours
      const L = g[y][x - 1] === 'h'
      const R = g[y][x + 1] === 'h'
      soft(ctx, () => { ctx.fillStyle = shade(C.hedge, -0.12); rr(ctx, px + (L ? 0 : 2), py + 8, T - (L ? 0 : 2) - (R ? 0 : 2), T - 10, 9) }, 5, 2, 0.15)
      ctx.fillStyle = C.hedge
      rr(ctx, px + (L ? 0 : 2), py + 3, T - (L ? 0 : 2) - (R ? 0 : 2), T - 12, 9)
      ctx.fillStyle = C.hedgeLight
      circ(ctx, px + 10, py + 9, 4)
      circ(ctx, px + 22, py + 11, 3)
      return
    }
    case 'b': return bench(ctx, px, py)
    case 'f': return fountain(ctx, map, x, y)
    case 'd': { // inner doorway: a light frame on the floor
      ctx.fillStyle = 'rgba(120,100,80,.18)'
      ctx.fillRect(px + 2, py + 2, T - 4, 3)
      return
    }
    case 'O': {
      if (map.kind === 'plaza') {
        if (map.buildings?.some(b => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)) return // drawn with the building
        // gate in the hedge (district exit)
        ctx.fillStyle = '#b8a7d9'
        rr(ctx, px + 2, py + 6, 5, T - 6, 2)
        rr(ctx, px + T - 7, py + 6, 5, T - 6, 2)
        ctx.fillStyle = 'rgba(91,108,255,.18)'
        rr(ctx, px + 7, py + 8, T - 14, T - 10, 4)
        return
      }
      // office exit: an opening in the wall with a doormat
      ctx.fillStyle = C.wallLow
      ctx.fillRect(px, py, T, T)
      ctx.fillStyle = shade(C.floorA, -0.08)
      ctx.fillRect(px + 2, py, T - 4, T)
      ctx.fillStyle = '#cbb79c'
      rr(ctx, px + 3, py + 4, T - 6, T - 10, 4)
      return
    }
  }
}

function wall(ctx, map, x, y) {
  const T = TILE
  const px = x * T
  const py = y * T
  const below = y + 1 < map.h ? map.grid[y + 1][x] : null
  // a wall shows its painted front when there is room below it, except where a
  // north-south wall passes over a doorway (there you only see its top)
  const vertical = !isWall(map, x - 1, y) && !isWall(map, x + 1, y) && isWall(map, x, y - 1)
  const face = below != null && !WALLS.has(below) && !vertical
  if (face) {
    // front of the wall, seen from the room: cap, painted wall, wainscot, skirting
    ctx.fillStyle = C.wallFace
    ctx.fillRect(px, py, T, T)
    ctx.fillStyle = 'rgba(150,130,110,.06)'
    if (x % 2) ctx.fillRect(px, py, 1, T)
    ctx.fillStyle = C.wallLow
    ctx.fillRect(px, py + T * 0.62, T, T * 0.38)
    ctx.fillStyle = 'rgba(255,255,255,.75)'
    ctx.fillRect(px, py + T * 0.62, T, 1.5)
    ctx.fillStyle = C.base
    ctx.fillRect(px, py + T - 3, T, 3)
    ctx.fillStyle = C.cap
    ctx.fillRect(px, py, T, 7)
    ctx.fillStyle = C.capEdge
    ctx.fillRect(px, py + 6, T, 1.5)
    // where a wall face ends next to a vertical wall, show its edge
    if (isWall(map, x - 1, y + 1)) { ctx.fillStyle = C.capEdge; ctx.fillRect(px, py, 1.5, T) }
    if (isWall(map, x + 1, y + 1)) { ctx.fillStyle = C.capEdge; ctx.fillRect(px + T - 1.5, py, 1.5, T) }
    return
  }
  // seen from above: the top of the wall
  ctx.fillStyle = C.cap
  ctx.fillRect(px, py, T, T)
  ctx.fillStyle = C.capEdge
  const open = (i, j) => !isWall(map, i, j) && i >= 0 && j >= 0 && i < map.w && j < map.h
  if (open(x - 1, y)) ctx.fillRect(px, py, 1.5, T)
  if (open(x + 1, y)) ctx.fillRect(px + T - 1.5, py, 1.5, T)
  if (open(x, y - 1)) ctx.fillRect(px, py, T, 1.5)
  if (y === map.h - 1 || open(x, y + 1)) ctx.fillRect(px, py + T - 1.5, T, 1.5)
}

// Desks come in pairs (DD): the monitor faces the open side.
function desk(ctx, map, x, y) {
  const T = TILE
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'D'
  const R = g[y][x + 1] === 'D'
  soft(ctx, () => { ctx.fillStyle = C.wood; rr(ctx, px + (L ? 0 : 2), py + 8, T - (L ? 0 : 2) - (R ? 0 : 2), T - 9, L ? (R ? 0 : [0, 4, 4, 0]) : R ? [4, 0, 0, 4] : 4) })
  ctx.fillStyle = C.woodTop
  rr(ctx, px + (L ? 0 : 2), py + 4, T - (L ? 0 : 2) - (R ? 0 : 2), T - 13, L ? (R ? 0 : [0, 4, 4, 0]) : R ? [4, 0, 0, 4] : 4)
  // monitor (one per desk tile)
  ctx.fillStyle = '#6c6880'
  ctx.fillRect(px + 15, py + 6, 2, 5)
  ctx.fillStyle = C.screen
  rr(ctx, px + 7, py - 6, 18, 13, 2.5)
  const gr = ctx.createLinearGradient(px + 7, 0, px + 25, 0)
  gr.addColorStop(0, C.screenGlow)
  gr.addColorStop(1, '#c4b4ff')
  ctx.fillStyle = gr
  rr(ctx, px + 9, py - 4, 14, 8, 1.5)
  ctx.fillStyle = 'rgba(255,255,255,.7)'
  ctx.fillRect(px + 11, py - 2, 7, 1.5)
  ctx.fillRect(px + 11, py + 1, 4, 1.5)
  // keyboard and a mug
  ctx.fillStyle = '#fff'
  rr(ctx, px + 9, py + 13, 14, 3.5, 1)
  ctx.fillStyle = (x + y) % 3 ? '#ff9f7a' : '#7cc6a4'
  circ(ctx, px + (L ? 27 : 5), py + 12, 2.5)
  // chair in front (drawn on the floor tile below, if it is free)
  if (y + 1 < map.h && '.='.includes(g[y + 1][x])) chair(ctx, px + 16, py + T + 10, (x + y) % 2 ? '#3f4a6e' : '#4b5683')
}

// a chair on the far side of a table: you see its seat and its back
function chairBack(ctx, cx, cy, c) {
  ctx.fillStyle = c
  rr(ctx, cx - 8, cy - 6, 16, 8, 4)
  ctx.fillStyle = shade(c, 0.18)
  rr(ctx, cx - 8, cy - 1, 16, 6, 3)
}

function chair(ctx, cx, cy, c) {
  ctx.fillStyle = 'rgba(50,35,70,.14)'
  ell(ctx, cx, cy + 8, 9, 3)
  ctx.fillStyle = shade(c, 0.15)
  rr(ctx, cx - 8, cy - 5, 16, 9, 4)
  ctx.fillStyle = c
  rr(ctx, cx - 8, cy - 1, 16, 9, 4)
}

// Meeting / café tables join up into one big table.
function table(ctx, map, x, y) {
  const T = TILE
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'T'
  const R = g[y][x + 1] === 'T'
  const U = g[y - 1]?.[x] === 'T'
  const Dn = g[y + 1]?.[x] === 'T'
  const r = [!L && !U ? 10 : 0, !R && !U ? 10 : 0, !R && !Dn ? 10 : 0, !L && !Dn ? 10 : 0]
  const x0 = px + (L ? 0 : 3)
  const w = T - (L ? 0 : 3) - (R ? 0 : 3)
  if (!Dn) soft(ctx, () => { ctx.fillStyle = C.wood; rr(ctx, x0, py + (U ? 0 : 6), w, T - (U ? 0 : 6) - 2, [0, 0, r[2], r[3]]) })
  ctx.fillStyle = '#f6ead8'
  rr(ctx, x0, py + (U ? 0 : 3), w, T - (U ? 0 : 3) - (Dn ? 0 : 8), r)
  if (map.kind === 'plaza' && !L && !R && !U && !Dn) { // café table: a cup
    ctx.fillStyle = '#fff'
    circ(ctx, px + 13, py + 12, 3.5)
  }
  if (!U && !L && hash(x, y) < 0.6) { ctx.fillStyle = '#b3a9c9'; rr(ctx, px + 8, py + 8, 10, 7, 1.5) }
  // chairs along the long sides of meeting tables
  if (map.kind !== 'plaza') {
    const free = ch => ch === '.' || ch === '='
    if (!U && free(g[y - 1]?.[x])) chairBack(ctx, px + 16, py - 4, '#ef8a62')
    if (!Dn && free(g[y + 1]?.[x])) chair(ctx, px + 16, py + T + 6, '#ef8a62')
  }
}

function sofa(ctx, map, x, y) {
  const T = TILE
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'S'
  const R = g[y][x + 1] === 'S'
  const base = /^#[0-9a-f]{6}$/i.test(map.color || '') ? map.color : '#7fb6a4'
  const c = '#' + [1, 3, 5].map(i => Math.round(parseInt(base.slice(i, i + 2), 16) * 0.55 + 255 * 0.45).toString(16).padStart(2, '0')).join('')
  const x0 = px + (L ? 0 : 1)
  const w = T - (L ? 0 : 1) - (R ? 0 : 1)
  const rad = [L ? 0 : 8, R ? 0 : 8, R ? 0 : 8, L ? 0 : 8]
  soft(ctx, () => { ctx.fillStyle = shade(c, -0.14); rr(ctx, x0, py + 4, w, T - 6, rad) })
  ctx.fillStyle = shade(c, -0.05)
  rr(ctx, x0, py + 2, w, 12, rad)
  ctx.fillStyle = shade(c, 0.12)
  rr(ctx, x0 + (L ? 0 : 5), py + 13, w - (L ? 0 : 5) - (R ? 0 : 5), 11, 4)
  ctx.fillStyle = shade(c, -0.18)
  if (!L) rr(ctx, x0, py + 8, 6, T - 12, 3)
  if (!R) rr(ctx, x0 + w - 6, py + 8, 6, T - 12, 3)
  if (!L) { ctx.fillStyle = '#ffd57e'; rr(ctx, x0 + 7, py + 6, 9, 8, 3) }
}

function counter(ctx, map, x, y) {
  const T = TILE
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'K'
  const R = g[y][x + 1] === 'K'
  ctx.fillStyle = C.counter
  ctx.fillRect(px, py + 10, T, T - 12)
  ctx.fillStyle = 'rgba(255,255,255,.35)'
  ctx.fillRect(px + T / 2 - 0.75, py + 16, 1.5, 8)
  ctx.fillStyle = 'rgba(50,35,70,.12)'
  ctx.fillRect(px, py + T - 3, T, 3)
  ctx.fillStyle = C.counterTop
  ctx.fillRect(px, py + 2, T, 10)
  ctx.fillStyle = 'rgba(0,0,0,.06)'
  ctx.fillRect(px, py + 11, T, 1)
  if (!L) ctx.fillRect(px, py + 2, 1, T - 4)
  if (!R) ctx.fillRect(px + T - 1, py + 2, 1, T - 4)
  // a few things on top
  const k = (x * 7 + y) % 4
  if (k === 0) { ctx.fillStyle = '#dfe3ea'; rr(ctx, px + 6, py + 4, 20, 6, 2); ctx.fillStyle = '#9aa3b5'; ctx.fillRect(px + 15, py - 2, 2, 7) }
  if (k === 2) { ctx.fillStyle = '#3a3646'; rr(ctx, px + 9, py - 6, 13, 15, 3); ctx.fillStyle = '#ff8a5b'; circ(ctx, px + 15.5, py - 2, 1.8) }
  if (k === 3) { ctx.fillStyle = '#f5c45e'; circ(ctx, px + 12, py + 6, 3); ctx.fillStyle = '#ef6b5b'; circ(ctx, px + 17, py + 6, 3); ctx.fillStyle = '#7cc6a4'; circ(ctx, px + 14.5, py + 3.5, 3) }
}

export function plant(ctx, cx, by, s) {
  const k = s / 30
  ctx.fillStyle = 'rgba(50,35,70,.16)'
  ell(ctx, cx, by, 9 * k, 3 * k)
  ctx.fillStyle = C.pot
  rr(ctx, cx - 7 * k, by - 11 * k, 14 * k, 11 * k, 3 * k)
  ctx.fillStyle = shade(C.pot, 0.15)
  rr(ctx, cx - 8 * k, by - 12 * k, 16 * k, 3.5 * k, 2 * k)
  const leaves = [[-8, -21, -0.6], [8, -22, 0.6], [0, -27, 0], [-5, -17, -1.1], [6, -16, 1.1], [-2, -24, -0.25], [3, -24, 0.3]]
  leaves.forEach(([dx, dy, a], i) => {
    ctx.fillStyle = i % 2 ? C.leaf : C.leafLight
    ell(ctx, cx + dx * k, by + dy * k, 4 * k, 9.5 * k, a)
  })
}

export function tree(ctx, cx, by, s = 1) {
  ctx.fillStyle = 'rgba(40,60,40,.16)'
  ell(ctx, cx, by - 1, 13 * s, 4.5 * s)
  ctx.fillStyle = C.trunk
  rr(ctx, cx - 2.5 * s, by - 15 * s, 5 * s, 15 * s, 2)
  ctx.fillStyle = shade(C.tree, -0.1)
  circ(ctx, cx - 9 * s, by - 20 * s, 9.5 * s)
  circ(ctx, cx + 9 * s, by - 20 * s, 9.5 * s)
  ctx.fillStyle = C.tree
  circ(ctx, cx, by - 29 * s, 13 * s)
  circ(ctx, cx, by - 19 * s, 10 * s)
  ctx.fillStyle = C.treeLight
  circ(ctx, cx - 4 * s, by - 33 * s, 4.5 * s)
}

function bench(ctx, px, py) {
  ctx.fillStyle = 'rgba(40,40,70,.14)'
  rr(ctx, px + 3, py + 24, 26, 4, 2)
  ctx.fillStyle = '#c99b6d'
  rr(ctx, px + 2, py + 9, 28, 5, 2)
  rr(ctx, px + 2, py + 16, 28, 6, 2)
  ctx.fillStyle = '#6f6a85'
  ctx.fillRect(px + 5, py + 21, 3, 5)
  ctx.fillRect(px + 24, py + 21, 3, 5)
}

// The fountain is a 2 x 2 block of 'f': draw it once, from its top-left tile.
function fountain(ctx, map, x, y) {
  const g = map.grid
  if (g[y][x - 1] === 'f' || g[y - 1]?.[x] === 'f') return
  let w = 0
  while (g[y][x + w] === 'f') w++
  let h = 0
  while (g[y + h]?.[x] === 'f') h++
  const T = TILE
  const cx = (x + w / 2) * T
  const cy = (y + h / 2) * T
  const rx = (w / 2) * T + 10
  const ry = (h / 2) * T + 4
  ctx.fillStyle = 'rgba(40,40,70,.12)'
  ell(ctx, cx, cy + 8, rx + 2, ry)
  ctx.fillStyle = shade(C.waterRim, -0.08)
  ell(ctx, cx, cy + 4, rx, ry)
  ctx.fillStyle = C.waterRim
  ell(ctx, cx, cy, rx, ry)
  const gr = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx)
  gr.addColorStop(0, '#e2f6ff')
  gr.addColorStop(1, C.water)
  ctx.fillStyle = gr
  ell(ctx, cx, cy, rx - 7, ry - 6)
  ctx.strokeStyle = 'rgba(255,255,255,.7)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.ellipse(cx, cy + 3, rx * 0.5, ry * 0.45, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = C.waterRim
  ell(ctx, cx, cy - 2, 9, 6)
  ctx.fillStyle = 'rgba(255,255,255,.9)'
  ell(ctx, cx, cy - 12, 3.5, 10)
}

// ---------------------------------------------------------------- buildings
// A company building on the city map: roof with its name sign and logo on
// top, a front with windows, an awning and the entrance (walk onto it).
function drawBuilding(ctx, b) {
  const T = TILE
  const x = b.x * T
  const y = b.y * T
  const w = b.w * T
  const h = b.h * T
  const faceH = T * 2.55
  const roofH = h - faceH
  const col = b.color || '#7a8cff'
  // ground shadow
  ctx.fillStyle = 'rgba(40,40,70,.14)'
  rr(ctx, x + 5, y + h - 5, w, 10, 6)
  // front wall
  ctx.fillStyle = C.facade
  ctx.fillRect(x, y + roofH, w, faceH)
  ctx.fillStyle = shade(col, 0.86)
  ctx.fillRect(x, y + h - 9, w, 9)
  // windows, two floors; the ground floor leaves room for the door
  const doorW = T * 1.15
  const dx = x + w / 2 - doorW / 2
  const cols = Math.max(3, Math.round(b.w * 0.9))
  const cw = (w - 20) / cols
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < cols; i++) {
      const wx = x + 10 + i * cw + 3
      const ww = cw - 6
      if (r === 1 && wx + ww > dx - 8 && wx < dx + doorW + 8) continue
      const wy = y + roofH + 9 + r * 30
      const gr = ctx.createLinearGradient(0, wy, 0, wy + 20)
      gr.addColorStop(0, '#d3ecfc')
      gr.addColorStop(1, '#a9d3f2')
      ctx.fillStyle = gr
      rr(ctx, wx, wy, ww, 20, 2.5)
      ctx.fillStyle = 'rgba(255,255,255,.55)'
      ctx.beginPath()
      ctx.moveTo(wx + 3, wy + 17)
      ctx.lineTo(wx + ww * 0.42, wy + 2)
      ctx.lineTo(wx + ww * 0.58, wy + 2)
      ctx.lineTo(wx + 8, wy + 17)
      ctx.fill()
      ctx.fillStyle = 'rgba(120,110,150,.18)'
      ctx.fillRect(wx - 1, wy + 20, ww + 2, 2.5) // sill
    }
  }
  // entrance: glass doors, coloured awning, two planters
  ctx.fillStyle = C.door
  rr(ctx, dx, y + h - T * 1.1, doorW, T * 1.1, [5, 5, 0, 0])
  ctx.fillStyle = C.doorInner
  rr(ctx, dx + 3, y + h - T * 1.1 + 3, doorW / 2 - 4.5, T * 1.1 - 3, [3, 0, 0, 0])
  rr(ctx, dx + doorW / 2 + 1.5, y + h - T * 1.1 + 3, doorW / 2 - 4.5, T * 1.1 - 3, [0, 3, 0, 0])
  ctx.fillStyle = col
  rr(ctx, dx - 10, y + h - T * 1.1 - 9, doorW + 20, 10, 4)
  ctx.fillStyle = shade(col, -0.18)
  ctx.fillRect(dx - 10, y + h - T * 1.1, doorW + 20, 2)
  for (const pxx of [dx - 17, dx + doorW + 5]) {
    ctx.fillStyle = C.pot
    rr(ctx, pxx, y + h - 12, 12, 10, 2.5)
    ctx.fillStyle = C.leaf
    circ(ctx, pxx + 6, y + h - 15, 6.5)
    ctx.fillStyle = C.leafLight
    circ(ctx, pxx + 4, y + h - 17, 2.5)
  }
  // roof
  ctx.fillStyle = shade(col, 0.22)
  rr(ctx, x - 3, y, w + 6, roofH + 3, [9, 9, 2, 2])
  ctx.fillStyle = shade(col, 0.42)
  rr(ctx, x + 5, y + 5, w - 10, roofH - 9, 6)
  ctx.fillStyle = shade(col, -0.12)
  ctx.fillRect(x - 3, y + roofH - 2, w + 6, 5)
  // rooftop: a little garden and an air unit
  ctx.fillStyle = '#86c99a'
  rr(ctx, x + 12, y + 11, 40, 18, 7)
  ctx.fillStyle = '#6ab585'
  for (let i = 0; i < 3; i++) circ(ctx, x + 20 + i * 12, y + 20, 5)
  ctx.fillStyle = '#eef0f5'
  rr(ctx, x + w - 40, y + 11, 26, 18, 3)
  ctx.fillStyle = '#d5d8e3'
  circ(ctx, x + w - 27, y + 20, 6)
  drawSign(ctx, b, roofH)
}

function drawSign(ctx, b, roofH) {
  const T = TILE
  if (b.front) {
    // a shop front in the grand hall: the name on its sign board
    ctx.font = '700 12px Inter, system-ui, sans-serif'
    const w = b.w * T
    const tw = Math.min(ctx.measureText(b.name).width, w - 50)
    const sw = tw + 40
    const sh = 22
    const sx = b.x * T + w / 2 - sw / 2
    const sy = b.y * T + 13
    soft(ctx, () => { ctx.fillStyle = '#fff'; rr(ctx, sx, sy, sw, sh, sh / 2) }, 6, 2, 0.3)
    drawLogo(ctx, b, sx + 12, sy + sh / 2, 9)
    ctx.fillStyle = '#2c2a3a'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(b.name, sx + 26, sy + sh / 2 + 0.5, w - 50)
    return
  }
  const x = b.x * T
  const y = b.y * T
  const w = b.w * T
  // the name sign on the roof edge, with the logo in a circle
  ctx.font = '700 13px Inter, system-ui, sans-serif'
  const name = b.name
  const tw = Math.min(ctx.measureText(name).width, w - 70)
  const sw = tw + 46
  const sh = 26
  const sx = x + w / 2 - sw / 2
  const sy = y + roofH - sh - 9
  soft(ctx, () => { ctx.fillStyle = '#fff'; rr(ctx, sx, sy, sw, sh, sh / 2) }, 8, 3, 0.25)
  drawLogo(ctx, b, sx + 13, sy + sh / 2, 10)
  ctx.fillStyle = '#2c2a3a'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(name, sx + 29, sy + sh / 2 + 0.5, w - 70)
  // the big logo board on the front of the building, under (or above) the name
  if (!b.district) {
    const top = roofH < 60 ? sy + sh + 14 : sy - BOARD - 12
    drawLogoBoard(ctx, b, x + w / 2, top)
  }
  if (b.district) {
    ctx.font = '600 10px Inter, system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,.95)'
    ctx.textAlign = 'center'
    ctx.fillText('Whole district inside', x + w / 2, y + 40)
  }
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


// A round logo badge: the company's picture, or its initials.
function drawLogo(ctx, b, cx, cy, r) {
  const url = logoOf(b)
  const e = url ? logos.get(url) : null
  ctx.fillStyle = b.color || '#7a8cff'
  circ(ctx, cx, cy, r)
  if (e && e.ok) {
    ctx.fillStyle = '#fff'
    circ(ctx, cx, cy, r)
    const iw = e.img.naturalWidth || 1
    const ih = e.img.naturalHeight || 1
    const box = r * 1.7
    const k = Math.min(box / iw, box / ih)
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.clip()
    ctx.drawImage(e.img, cx - (iw * k) / 2, cy - (ih * k) / 2, iw * k, ih * k)
    ctx.restore()
    ctx.strokeStyle = b.color || '#7a8cff'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
  } else {
    ctx.fillStyle = '#fff'
    ctx.font = `800 ${Math.round(r * 0.95)}px Inter, system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(b.district ? '⌂' : initials(b.name), cx, cy + 0.5, r * 1.7)
  }
}

// A big square board with the company's logo (or its initials), mounted on
// the front of its building so it can be read from far away.
const BOARD = 112 // board size in map pixels (a building is 416 wide)
function drawLogoBoard(ctx, b, cx, top) {
  const col = b.color || '#7a8cff'
  const left = cx - BOARD / 2
  const url = logoOf(b)
  const e = url ? logos.get(url) : null
  const ok = e && e.ok
  // two brackets holding it to the wall
  ctx.fillStyle = '#2b3550'
  ctx.fillRect(left + 18, top - 6, 6, 10)
  ctx.fillRect(left + BOARD - 24, top - 6, 6, 10)
  soft(ctx, () => { ctx.fillStyle = '#1c2236'; rr(ctx, left - 3, top - 3, BOARD + 6, BOARD + 6, 20) }, 12, 4, 0.35)
  ctx.fillStyle = col
  rr(ctx, left, top, BOARD, BOARD, 17)
  ctx.fillStyle = ok ? '#fff' : shade(col, 0.08)
  rr(ctx, left + 6, top + 6, BOARD - 12, BOARD - 12, 12)
  if (ok) {
    const box = BOARD - 24
    const iw = e.img.naturalWidth || box
    const ih = e.img.naturalHeight || box
    const k = Math.min(box / iw, box / ih)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(left + 6, top + 6, BOARD - 12, BOARD - 12, 12)
    ctx.clip()
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(e.img, cx - (iw * k) / 2, top + BOARD / 2 - (ih * k) / 2, iw * k, ih * k)
    ctx.restore()
  } else {
    ctx.fillStyle = '#fff'
    ctx.font = '800 46px Inter, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(initials(b.name), cx, top + BOARD / 2 + 2, BOARD - 22)
  }
}

// How sharp the cached map pictures are. Higher = crisper on big / retina
// screens, but more memory; capped so huge maps stay light.
function paintScale(map) {
  const want = Math.min(2.5, (globalThis.devicePixelRatio || 1) * 1.6)
  const px = map.w * TILE * map.h * TILE
  let s = Math.max(1, Math.round(want * 4) / 4)
  while (s > 1 && px * s * s > 16e6) s -= 0.25
  return s
}

// `onChange` is called if the map should be painted again (a logo finished loading).
export function paintMap(map, onChange) {
  if (PIXEL) return paintPixel(map, onChange)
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
  const S = paintScale(map)
  K = S
  const c = document.createElement('canvas')
  c.width = Math.round(map.w * TILE * S)
  c.height = Math.round(map.h * TILE * S)
  const ctx = c.getContext('2d')
  ctx.scale(S, S)
  C = {...PALETTE, ...(THEMES[themeGroup(map)][map.theme]?.pal || {})}
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) drawGround(ctx, map, map.grid[y][x], x, y)
  for (const b of map.buildings || []) drawBuilding(ctx, b)
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) drawThing(ctx, map, map.grid[y][x], x, y)
  // decorations (decor-items.js): painted once here, so they cost nothing per frame
  if (map.decor?.length) drawDecor(ctx, map, C)
  // zone labels
  for (const z of map.zones) {
    if (z.private) {
      ctx.strokeStyle = C.privateLine
      ctx.setLineDash([6, 5])
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(z.x * TILE + 3, z.y * TILE + 3, z.w * TILE - 6, z.h * TILE - 6, 10)
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.font = '600 11px Inter, system-ui, sans-serif'
    const label = zoneTitle(z)
    const tw = ctx.measureText(label).width + (z.private ? 30 : 18)
    const lx = z.x * TILE + 7
    const ly = z.y * TILE + 7
    soft(ctx, () => { ctx.fillStyle = C.labelBg; rr(ctx, lx, ly, tw, 20, 10) }, 4, 1, 0.12)
    ctx.fillStyle = C.label
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    if (z.private) lock(ctx, lx + 10, ly + 10)
    ctx.fillText(label, lx + (z.private ? 20 : 9), ly + 10.5)
  }
  C = PALETTE
  K = 1
  c.scale = S
  return c
}

// ---------------------------------------------------------------- pixel look
// The map is painted at 1 picture pixel per world pixel (small and fast) and
// shown with crisp pixels. Text (signs, room names) is drawn on top every
// frame by `overlay`, so it stays sharp at any zoom.
const OUT_FLOOR = {a: 'road', z: 'road', Z: 'road', r: 'pave', O: 'pave', b: 'pave', T: 'pave', K: 'pave', f: 'pave', p: 'pave', B: 'pave'}
function paintPixel(map, onChange) {
  let waiting = 0
  for (const b of map.buildings || []) {
    const url = logoOf(b)
    if (url && !loadLogo(url).done) {
      waiting++
      loadLogo(url, () => { if (--waiting === 0 && onChange) onChange() })
    }
  }
  const theme = THEMES[themeGroup(map)][map.theme]
  // painted-art styles are painted at twice the size, so the art stays sharp
  const S0 = theme?.style && OFFICE_STYLES[theme.style]?.scale || 1
  if (S0 > 1) { loadArt(); if (!artReady(onChange)) { /* painted again when the pictures arrive */ } }
  const c = document.createElement('canvas')
  c.width = map.w * TILE * S0
  c.height = map.h * TILE * S0
  const ctx = c.getContext('2d')
  ctx.scale(S0, S0)
  ctx.imageSmoothingEnabled = false
  const basePal = {...PX.PX, ...(theme?.px || {})}
  PX.usePalette(basePal)
  // an office style swaps the shapes too (src/styles/)
  const style = theme?.style && OFFICE_STYLES[theme.style]
  PX.useStyle(style)
  const P = style ? {...PX, ...style} : PX
  C = {...PALETTE, ...(theme?.pal || {})}
  const g = map.grid
  const plaza = map.kind === 'plaza' && !map.indoor
  // ground
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const ch = g[y][x]
    if (plaza) {
      const f = OUT_FLOOR[ch]
      if (f === 'road') PX.road(ctx, map, ch, x, y)
      else if (f === 'pave') PX.paving(ctx, map, x, y)
      else PX.grass(ctx, x, y)
      continue
    }
    if (ch === '#' || ch === 'W') continue
    if (ch === 'O') { P.exitDoor(ctx, map, x, y); continue }
    // a renamed / recoloured private office (decor-items.js, roomLook)
    const look = roomLook(map, x, y, false)
    if (look) {
      PX.usePalette({...basePal, ...look.px})
      const m = look.kind === '=' ? Object.assign(Object.create(map), {color: look.color}) : map
      P.floor(ctx, m, look.kind || PX.floorAt(map, x, y), x, y)
      PX.usePalette(basePal)
    } else P.floor(ctx, map, PX.floorAt(map, x, y), x, y)
    if (ch === 'd') P.doorway(ctx, map, x, y)
  }
  if (plaza) {
    for (const b of map.buildings || []) PX.building(ctx, b, map)
    for (const p of map.plots || []) PX.plot(ctx, p)
  }
  // walls and objects, row by row so nearer things overlap farther ones
  for (let y = 0; y < map.h; y++) {
    if (!plaza) for (let x = 0; x < map.w; x++) {
      const ch = g[y][x]
      if (ch !== '#' && ch !== 'W') continue
      const look = roomLook(map, x, y, true)
      if (look) PX.usePalette({...basePal, ...look.px})
      P.wall(ctx, map, x, y, ch === 'W')
      if (look) PX.usePalette(basePal)
    }
    for (let x = 0; x < map.w; x++) {
      const px = x * TILE
      const py = y * TILE
      switch (g[y][x]) {
        case 'D': P.desk(ctx, map, x, y); break
        case 'T': P.table(ctx, map, x, y); break
        case 'S': P.sofa(ctx, map, x, y); break
        case 'K': P.counter(ctx, map, x, y); break
        case 'P': P.plant(ctx, px + 16, py + 30, true); break
        case 't': PX.tree(ctx, px + 16, py + 30, (x + y) % 3 === 0 ? 1 : 0); break
        case 'h': PX.hedge(ctx, map, x, y); break
        case 'b': PX.bench(ctx, px, py); break
        case 'f': PX.fountain(ctx, map, x, y); break
      }
    }
  }
  if (style?.beforeDecor) style.beforeDecor(ctx, map)
  if (map.decor?.length) drawDecor(ctx, map, C, style?.underObjects)
  if (style?.after) style.after(ctx, map)
  PX.useStyle(null)
  PX.usePalette(PX.PX)
  C = PALETTE
  c.scale = S0
  c.pixel = true
  c.overlay = octx => overlay(octx, map)
  return c
}

function overlay(ctx, map) {
  for (const b of map.buildings || []) drawSign(ctx, b, 28)
  for (const p of map.plots || []) {
    const cx = (p.x + p.w / 2) * TILE - (p.front ? 0 : 20)
    const cy = (p.y + p.h / 2) * TILE - (p.front ? -4 : 8)
    ctx.font = '700 11px Inter, system-ui, sans-serif'
    const t = 'AVAILABLE · ready for a new company'
    const tw = ctx.measureText(t).width + 20
    ctx.fillStyle = 'rgba(27,33,49,.88)'
    rr(ctx, cx - tw / 2, cy - 11, tw, 22, 11)
    ctx.fillStyle = '#7fe3f5'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(t, cx, cy + 0.5)
  }
  for (const z of map.zones) {
    if (z.private) {
      ctx.strokeStyle = 'rgba(127,211,234,.5)'
      ctx.setLineDash([6, 5])
      ctx.lineWidth = 1.5
      ctx.strokeRect(z.x * TILE + 3, z.y * TILE + 3, z.w * TILE - 6, z.h * TILE - 6)
      ctx.setLineDash([])
    }
    ctx.font = '600 11px Inter, system-ui, sans-serif'
    const zname = zoneTitle(z)
    const tw = ctx.measureText(zname).width + (z.private ? 30 : 18)
    // tag: 'bottom' puts the name at the bottom middle, clear of furniture
    // standing against the back wall
    const lx = z.tag === 'bottom' ? Math.round((z.x + z.w / 2) * TILE - tw / 2) : z.x * TILE + 7
    const ly = z.tag === 'bottom' ? (z.y + z.h) * TILE - 27 : z.y * TILE + 7
    ctx.fillStyle = 'rgba(27,33,49,.82)'
    rr(ctx, lx, ly, tw, 20, 6)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    if (z.private) {
      const keep = C
      C = {...C, label: '#ffffff'}
      lock(ctx, lx + 10, ly + 10)
      C = keep
    }
    ctx.fillStyle = '#ffffff'
    ctx.fillText(zname, lx + (z.private ? 20 : 9), ly + 10.5)
  }
}

function lock(ctx, cx, cy) {
  ctx.fillStyle = C.label
  rr(ctx, cx - 4, cy - 1, 8, 6, 1.5)
  ctx.strokeStyle = C.label
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(cx, cy - 2, 2.6, Math.PI, 0)
  ctx.stroke()
}

// ---------------------------------------------------------------- people
// Each person's skin tone, hair colour and hair style are picked from their
// name, so everyone looks the same to everybody, with no extra data sent.
const SKIN = ['#f6d3b8', '#f2c9a5', '#e7b48f', '#d9a07b', '#b9825e', '#8a5a3c', '#6e4630']
const HAIR = ['#2b2118', '#1c1c1c', '#4a3020', '#6b3b20', '#8b5a2b', '#c58b4b', '#e7c27a', '#a84a3a', '#5b5b6b']
const STYLES = ['short', 'long', 'bun', 'curly', 'short', 'bob']
function strHash(s) {
  let h = 2166136261
  for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619)
  return h >>> 0
}
const looks = new Map()
export function lookOf(name) {
  let l = looks.get(name)
  if (!l) {
    const h = strHash(name || '?')
    l = {skin: SKIN[h % SKIN.length], hair: HAIR[(h >>> 5) % HAIR.length], style: STYLES[(h >>> 11) % STYLES.length]}
    if (looks.size > 500) looks.clear()
    looks.set(name, l)
  }
  return l
}

const EMOTE_MS = 3500

function drawPixelAvatar(ctx, a, now, opts) {
  const cx = snap(a.rx * TILE + TILE / 2)
  const by = snap(a.ry * TILE + TILE - 2) // feet
  if (!a.sit && (opts.near || opts.self)) {
    ctx.strokeStyle = opts.near ? 'rgba(34,192,122,.95)' : 'rgba(127,211,234,.9)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.ellipse(cx, by - 1, 13, 5, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  if (!a.sit) {
    ctx.fillStyle = 'rgba(20,25,40,.25)'
    ell(ctx, cx, by - 1, 10, 3.5)
  }
  ctx.globalAlpha = a.away ? 0.6 : 1
  PX.person(ctx, a, cx, by, now / LEG_MS)
  ctx.globalAlpha = 1
  if (opts.noTag) return // picker previews
  nameTag(ctx, a, now, opts, cx, by - TAG_LIFT + 2)
}

// name tag: a dark pill (yours is blue) with a status dot; then the emote
function nameTag(ctx, a, now, opts, cx, tagY) {
  ctx.font = '600 10.5px Inter, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const label = a.name + (a.away ? ' · away' : '')
  const tw = ctx.measureText(label).width + 22 + (a.micOff ? 12 : 0)
  ctx.fillStyle = opts.self ? '#5b6cff' : 'rgba(27,33,49,.86)'
  rr(ctx, cx - tw / 2, tagY, tw, 17, 5)
  ctx.fillStyle = a.away ? '#f5b84a' : '#22c07a'
  circ(ctx, cx - tw / 2 + 8, tagY + 8.5, 3)
  ctx.fillStyle = '#fff'
  ctx.fillText(label, cx + 3 - (a.micOff ? 6 : 0), tagY + 9)
  if (a.micOff) micOff(ctx, cx + tw / 2 - 11, tagY + 8.5, opts.self ? '#fff' : '#ff8a8d')
  const above = a.thought ? drawThought(ctx, a.thought, cx, tagY - 2, true).top : tagY
  if (a.emote && now - a.emoteAt < EMOTE_MS) {
    const t = (now - a.emoteAt) / EMOTE_MS
    ctx.globalAlpha = t > 0.8 ? (1 - t) * 5 : 1
    const ey = above - 18 - t * 8
    ctx.fillStyle = '#fff'
    circ(ctx, cx, ey, 14)
    ctx.beginPath()
    ctx.moveTo(cx - 4, ey + 11)
    ctx.lineTo(cx, ey + 18)
    ctx.lineTo(cx + 4, ey + 11)
    ctx.fill()
    ctx.font = '17px system-ui, sans-serif'
    ctx.fillText(a.emote, cx, ey + 1)
    ctx.globalAlpha = 1
  }
}

// Height of the name tag above the feet (thought bubbles sit on top of it).
export const TAG_LIFT = PIXEL ? 56 : 67

export function drawAvatar(ctx, a, now, opts = {}) {
  if (PIXEL) return drawPixelAvatar(ctx, a, now, opts)
  const cx = a.rx * TILE + TILE / 2
  // seated (see seats.js): a.sit.dy nudges the person onto the cushion
  const sit = a.sit || null
  const by = a.ry * TILE + TILE - 3 + (sit ? sit.dy || 0 : 0) // feet
  const L = lookOf(a.name)
  // "in conversation" ring on the ground
  if (opts.near) {
    ctx.strokeStyle = 'rgba(34,192,122,.9)'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.ellipse(cx, by, 15, 6, 0, 0, Math.PI * 2)
    ctx.stroke()
  } else if (opts.self) {
    ctx.strokeStyle = 'rgba(91,108,255,.55)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.ellipse(cx, by, 14, 5.5, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  // shadow
  ctx.fillStyle = 'rgba(50,35,70,.2)'
  if (!sit) ell(ctx, cx, by, 11, 4)
  ctx.globalAlpha = a.away ? 0.6 : 1
  // the person's chosen character (avatars.js), drawn by avatar-art.js
  const {hy: headY, hr, lift} = drawCharacter(ctx, a, resolveLook(a, L), cx, by, now)
  const hy = headY + lift // name tag stays at the same height when flying
  ctx.globalAlpha = 1
  if (opts.noTag) return // picker previews
  // name tag: a white pill (yours is blue), with a status dot
  const tagY = hy - hr - 22
  ctx.font = '600 10.5px Inter, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const label = a.name + (a.away ? ' · away' : '')
  const tw = ctx.measureText(label).width + 22 + (a.micOff ? 12 : 0)
  ctx.fillStyle = 'rgba(50,35,70,.14)'
  rr(ctx, cx - tw / 2, tagY + 1.5, tw, 17, 8.5)
  ctx.fillStyle = opts.self ? '#5b6cff' : 'rgba(255,255,255,.97)'
  rr(ctx, cx - tw / 2, tagY, tw, 17, 8.5)
  ctx.fillStyle = a.away ? '#f5b84a' : '#22c07a'
  circ(ctx, cx - tw / 2 + 8, tagY + 8.5, 3)
  ctx.fillStyle = opts.self ? '#fff' : '#2c2a3a'
  ctx.fillText(label, cx + 3 - (a.micOff ? 6 : 0), tagY + 9)
  if (a.micOff) micOff(ctx, cx + tw / 2 - 11, tagY + 8.5, opts.self ? '#fff' : '#e5484d')
  // thought bubbles are drawn afterwards by drawThoughts(), on top of every avatar;
  // here we only need their height so emotes float above them
  const above = a.thought ? drawThought(ctx, a.thought, cx, tagY - 2, true).top : tagY
  // emote bubble
  if (a.emote && now - a.emoteAt < EMOTE_MS) {
    const t = (now - a.emoteAt) / EMOTE_MS
    ctx.globalAlpha = t > 0.8 ? (1 - t) * 5 : 1
    const ey = above - 18 - t * 8
    ctx.fillStyle = '#fff'
    circ(ctx, cx, ey, 14)
    ctx.beginPath()
    ctx.moveTo(cx - 4, ey + 11)
    ctx.lineTo(cx, ey + 18)
    ctx.lineTo(cx + 4, ey + 11)
    ctx.fill()
    ctx.font = '17px system-ui, sans-serif'
    ctx.fillText(a.emote, cx, ey + 1)
    ctx.globalAlpha = 1
  }
}

function micOff(ctx, x, y, c) {
  ctx.strokeStyle = c
  ctx.fillStyle = c
  ctx.lineWidth = 1.3
  rr(ctx, x - 1.8, y - 4.5, 3.6, 6, 1.8)
  ctx.beginPath()
  ctx.arc(x, y, 3.6, 0.1, Math.PI - 0.1)
  ctx.moveTo(x - 4.5, y - 5)
  ctx.lineTo(x + 4.5, y + 4)
  ctx.stroke()
}

// Thought bubble: a rounded card with two small "thinking" dots under it.
// bottom = y just above the name tag; lift = how much higher to float the card
// (to dodge a neighbour's bubble). Returns the card's box {top, left, right, bottom}
// (measureOnly: work that out without drawing).
// Every colour and size lives here so a restyle only touches this function.
const THOUGHT = {font: '600 15px Inter, system-ui, sans-serif', maxW: 190, lineH: 19, pad: 10, maxLines: 3, bg: 'rgba(255,255,255,.97)', line: 'rgba(60,40,110,.14)', text: '#2c2a3a'}
export function drawThought(ctx, text, x, bottom, measureOnly, lift = 0) {
  const T = THOUGHT
  ctx.save()
  ctx.font = T.font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // wrap into at most T.maxLines lines, ending in an ellipsis if it does not fit
  const lines = []
  let cur = ''
  for (const word of text.split(' ')) {
    const next = cur ? cur + ' ' + word : word
    if (ctx.measureText(next).width <= T.maxW || !cur) cur = next
    else { lines.push(cur); cur = word }
  }
  if (cur) lines.push(cur)
  if (lines.length > T.maxLines) { lines.length = T.maxLines; lines[T.maxLines - 1] += '…' }
  for (let i = 0; i < lines.length; i++) {
    while (ctx.measureText(lines[i]).width > T.maxW && lines[i].length > 1) lines[i] = lines[i].slice(0, -2) + '…'
  }
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + T.pad * 2
  const h = lines.length * T.lineH + T.pad * 2 - 4
  const by = bottom - 12 - h - lift
  const box = {top: by, left: x - w / 2, right: x + w / 2, bottom: by + h}
  if (measureOnly) { ctx.restore(); return box }
  // dots
  ctx.fillStyle = T.bg
  ctx.strokeStyle = T.line
  ctx.lineWidth = 1
  for (const [dx, dy, r] of [[-5, -3, 2.5], [-1, -9, 3.5], ...(lift > 4 ? [[1, -9 - lift / 2, 3.5]] : [])]) {
    ctx.beginPath(); ctx.arc(x + dx, bottom + dy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  }
  // card
  ctx.shadowColor = 'rgba(31,35,53,.12)'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 2
  ctx.beginPath(); ctx.roundRect(x - w / 2, by, w, h, 12); ctx.fill()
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
    const bottom = a.ry * TILE + TILE - TAG_LIFT - 2 // just above the name tag (see drawAvatar)
    let lift = 0
    for (let i = 0; i < 6; i++) {
      const p = hits(drawThought(ctx, a.thought, x, bottom, true, lift))
      if (!p) break
      lift = Math.max(lift + 1, bottom - 9 - p.top) // sit just above the bubble in the way
    }
    placed.push(drawThought(ctx, a.thought, x, bottom, false, lift))
  }
}
