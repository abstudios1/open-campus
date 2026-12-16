// "Grand hall" office style: dark navy stone walls, tall windows looking out
// on a night-blue city skyline, cream marble in the lobby, warm wood in the
// rooms, a purple carpet for the game room and trees in big stone pots.
// Furniture (desks, tables, counters) keeps the standard pixel drawings.
// Original pixel art drawn in code.
import {r, blob, hash, mix, shadow, put, sprite, hexOk} from '../pixel.js'
import * as PX from '../pixel.js'

const T = 32
const isWall = ch => ch === '#' || ch === 'W'
const wallAt = (map, x, y) => isWall(map.grid[y]?.[x])

const K = {
  ol: '#121624',
  top: '#262c3f', topL: '#323a52', topD: '#1a1f2e',
  stone: ['#2f3650', '#2a3149', '#343c57'], stoneJ: '#1c2233', stoneHi: '#47506c',
  marble: ['#ece6da', '#e6dfd1'], marbleJ: '#cfc6b4', vein: '#d8d0c0', marbleHi: '#f7f3ec',
  inlay: '#b99a5b',
  purple: '#4a2f6e', purpleL: '#5b3c85', purpleD: '#3a2457', purpleDot: '#7a58a8',
  gold: '#e3b54f', goldD: '#a87b2c',
  sky: ['#1d2b55', '#2a3d70', '#3f5590'], city: '#141c36', cityL: '#1f2a4a', lit: '#ffd77a', litB: '#9fd8ff',
  pot: '#9aa1b2', potL: '#bfc5d2', potD: '#6c7386',
  leaf: '#2f7d46', leafL: '#45a05a', leafD: '#1f5a33', leafHi: '#7fd07a', trunk: '#5b3b26',
  glass: '#8fd0ea', glassL: '#d9f4ff', glassD: '#4f95b5'
}
const ob = (ctx, x, y, w, h, fill) => { r(ctx, x, y, w, h, K.ol); r(ctx, x + 1, y + 1, w - 2, h - 2, fill) }

// ---------------------------------------------------------------- floors
function floor(ctx, map, kind, x, y) {
  const px = x * T
  const py = y * T
  if (kind === ',') {
    // cream marble slabs with soft veins and a gold inlay every few tiles
    r(ctx, px, py, T, T, K.marble[(x + y) % 2])
    r(ctx, px, py, T, 1, K.marbleJ); r(ctx, px, py, 1, T, K.marbleJ)
    const k = hash(x, y)
    for (let i = 0; i < 14; i++) r(ctx, px + 3 + i * 2, py + 6 + Math.round(Math.sin(i * 0.7 + k * 6) * 4 + k * 14), 2, 1, K.vein)
    r(ctx, px + 2, py + 2, 6, 1, K.marbleHi)
    if ((x + y) % 4 === 0) { // small gold diamond where four slabs meet
      for (let i = 0; i < 3; i++) r(ctx, px - i, py - 2 + i, 1 + i * 2, 1, K.inlay)
      for (let i = 0; i < 3; i++) r(ctx, px - 2 + i, py + 1 + i, 5 - i * 2, 1, K.inlay)
    }
  } else if (kind === '=') {
    // deep purple carpet with a small diamond weave
    r(ctx, px, py, T, T, K.purple)
    for (let j = 0; j < T; j += 8) for (let i = ((j >> 3) % 2) * 4; i < T; i += 8) { r(ctx, px + i + 1, py + j + 3, 3, 1, K.purpleL); r(ctx, px + i + 2, py + j + 2, 1, 3, K.purpleL) }
    for (let j = 6; j < T; j += 8) for (let i = 6; i < T; i += 8) r(ctx, px + i, py + j, 1, 1, K.purpleDot)
    const g = map.grid
    const edge = (dx, dy) => g[y + dy]?.[x + dx] !== '=' && !'DTSKP'.includes(g[y + dy]?.[x + dx] || '#')
    if (edge(0, -1)) r(ctx, px, py, T, 2, K.purpleD)
    if (edge(0, 1)) r(ctx, px, py + T - 2, T, 2, K.purpleD)
  } else {
    PX.floor(ctx, map, kind, x, y)
    return
  }
  if (wallAt(map, x, y - 1)) { r(ctx, px, py, T, 4, 'rgba(10,12,25,.32)'); r(ctx, px, py + 4, T, 2, 'rgba(10,12,25,.14)') }
  if (wallAt(map, x - 1, y)) r(ctx, px, py, 2, T, 'rgba(10,12,25,.18)')
}

// ---------------------------------------------------------------- walls
// Thick dark stone; outside windows show a city at dusk; warm wall lamps.
function skyline(ctx, x, y, w, h, seed, tallest = 0.85) {
  for (let j = 0; j < h; j++) r(ctx, x, y + j, w, 1, K.sky[Math.min(2, Math.floor((j / h) * 3))])
  for (let i = 0; i < 3; i++) r(ctx, x + Math.floor(hash(seed, i + 9) * w), y + 2 + Math.floor(hash(i, seed + 3) * h * 0.3), 1, 1, '#ffffff')
  let bx = x
  let i = 0
  while (bx < x + w) {
    const bw = 4 + Math.floor(hash(seed, i) * 6)
    const bh = Math.floor(h * (tallest - 0.5 + hash(i, seed) * 0.5))
    const c = i % 2 ? K.city : K.cityL
    r(ctx, bx, y + h - bh, Math.min(bw, x + w - bx), bh, c)
    for (let wy = y + h - bh + 2; wy < y + h - 1; wy += 3) for (let wx = bx + 1; wx < Math.min(bx + bw - 1, x + w); wx += 2) {
      const hh = hash(wx, wy + seed)
      if (hh < 0.35) r(ctx, wx, wy, 1, 1, hh < 0.1 ? K.litB : K.lit)
    }
    bx += bw
    i++
  }
}
function wall(ctx, map, x, y, glass) {
  const px = x * T
  const py = y * T
  const L = wallAt(map, x - 1, y)
  const R = wallAt(map, x + 1, y)
  const U = wallAt(map, x, y - 1)
  const D = wallAt(map, x, y + 1)
  const vertical = (U || D) && !L && !R
  const below = map.grid[y + 1]?.[x]
  const face = below != null && !isWall(below) && !vertical
  const topH = face ? 8 : T
  // top: dark slate cap with a lighter rim
  r(ctx, px, py, T, topH, K.top)
  if (!U) r(ctx, px, py, T, 2, K.topL)
  if (!L) r(ctx, px, py, 2, topH, K.topD)
  if (!R) r(ctx, px + T - 2, py, 2, topH, K.topD)
  if (!D && !face) r(ctx, px, py + T - 2, T, 2, K.topD)
  if (!face && (L || R) && (U || D)) { r(ctx, px + 6, py + 6, T - 12, T - 12, K.topL); r(ctx, px + 8, py + 8, T - 16, 2, K.stoneHi) }
  // the upper half of a two-tile-tall window (a glass wall above a window)
  if (glass && below === 'W' && !vertical && map.grid[y + 2]?.[x] != null && !isWall(map.grid[y + 2][x])) {
    const a = L ? 0 : 3
    const b = R ? 0 : 3
    r(ctx, px + a, py + 4, T - a - b, T - 4, K.goldD)
    ctx.save(); ctx.beginPath(); ctx.rect(px + a + 1, py + 5, T - a - b - 2, T - 5); ctx.clip()
    skyline(ctx, px + a + 1, py + 5, T - a - b - 2, T - 5 + 23, x * 13, 0.55)
    ctx.restore()
    r(ctx, px + 15, py + 5, 2, T - 5, K.goldD)
    r(ctx, px + a, py + 4, T - a - b, 2, K.gold)
    return
  }
  if (!face && glass) {
    if (vertical) { r(ctx, px + 10, py, 12, T, K.glassD); r(ctx, px + 12, py, 8, T, K.glass); r(ctx, px + 13, py + (y * 7) % 14, 2, 10, K.glassL) }
    else { r(ctx, px, py + 10, T, 10, K.glassD); r(ctx, px, py + 12, T, 6, K.glass); r(ctx, px + (x * 11) % 20, py + 13, 8, 2, K.glassL) }
  }
  if (!face) return
  // front face: 24 px of stone blocks
  const fy = py + 8
  for (let j = 0; j < 3; j++) {
    const off = j % 2 ? 8 : 0
    for (let i = -8; i < T; i += 16) {
      const bx = Math.max(px, px + i + off)
      const bw = Math.min(px + T, px + i + off + 16) - bx
      if (bw <= 0) continue
      r(ctx, bx, fy + j * 8, bw, 8, K.stone[Math.floor(hash(x * 3 + i, y * 5 + j) * 3)])
      r(ctx, bx, fy + j * 8, bw, 1, K.stoneHi)
      r(ctx, bx, fy + j * 8 + 7, bw, 1, K.stoneJ)
      if (px + i + off >= px) r(ctx, px + i + off, fy + j * 8, 1, 8, K.stoneJ)
    }
  }
  r(ctx, px, py + 30, T, 2, K.ol)
  if (glass) {
    // a tall window: gold frame, city skyline, mullion
    const a = L ? 0 : 3
    const b = R ? 0 : 3
    const tall = map.grid[y - 1]?.[x] === 'W'
    r(ctx, px + a, py + (tall ? 0 : 3), T - a - b, tall ? 28 : 25, K.goldD)
    if (tall) {
      ctx.save(); ctx.beginPath(); ctx.rect(px + a + 1, py, T - a - b - 2, 27); ctx.clip()
      skyline(ctx, px + a + 1, py - (T - 5), T - a - b - 2, T - 5 + 27, x * 13, 0.55)
      ctx.restore()
    } else skyline(ctx, px + a + 1, py + 4, T - a - b - 2, 23, x * 13 + y)
    r(ctx, px + 15, py + (tall ? 0 : 4), 2, tall ? 27 : 23, K.goldD)
    if (!tall) r(ctx, px + a, py + 15, T - a - b, 1, K.goldD)
    r(ctx, px + a, py + 27, T - a - b, 2, K.gold)
  } else if ((x + y * 3) % 4 === 1) {
    // warm wall lamp
    blob(ctx, px + 16, py + 18, 10, 9, 'rgba(255,200,110,.10)')
    blob(ctx, px + 16, py + 18, 6, 5, 'rgba(255,210,130,.18)')
    ob(ctx, px + 13, py + 13, 7, 9, K.gold)
    r(ctx, px + 14, py + 14, 5, 5, '#fff1c4')
    r(ctx, px + 15, py + 22, 3, 3, K.goldD)
  }
}

function doorway(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const horiz = wallAt(map, x - 1, y) || wallAt(map, x + 1, y)
  if (horiz) {
    r(ctx, px, py + 26, T, 6, K.topD)
    r(ctx, px, py + 26, T, 1, K.gold)
    if (wallAt(map, x - 1, y)) { r(ctx, px, py, 4, T, K.top); r(ctx, px + 3, py, 1, T, K.gold) }
    if (wallAt(map, x + 1, y)) { r(ctx, px + T - 4, py, 4, T, K.top); r(ctx, px + T - 4, py, 1, T, K.gold) }
  } else {
    r(ctx, px, py, 5, T, K.topD)
    r(ctx, px + 4, py, 1, T, K.gold)
  }
}

// The way out: tall glass doors in a gold frame, a red mat in front.
function exitDoor(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  floor(ctx, map, ',', x, y)
  const left = map.grid[y][x - 1] !== 'O'
  r(ctx, px, py, T, 22, K.top)
  r(ctx, px + (left ? 3 : 0), py + 1, T - 3, 20, K.gold)
  r(ctx, px + (left ? 4 : 1), py + 2, T - 5, 18, K.glassD)
  r(ctx, px + (left ? 5 : 2), py + 3, T - 7, 16, K.glass)
  r(ctx, px + (left ? 8 : 5), py + 4, 3, 12, K.glassL)
  r(ctx, left ? px + T - 4 : px + 2, py + 9, 2, 6, K.gold)
  r(ctx, px, py + 22, T, 10, '#8e1b26')
  r(ctx, px, py + 23, T, 1, K.gold)
  r(ctx, px, py + 30, T, 1, K.gold)
}

// ---------------------------------------------------------------- plants
// Round trees in tall stone pots.
function plantSprite(tall) {
  const H = tall ? 52 : 32
  return sprite('hallplant' + (tall ? 't' : ''), 30, H, c => {
    ob(c, 7, H - 13, 16, 13, K.pot)
    r(c, 8, H - 12, 3, 11, K.potL)
    r(c, 8, H - 4, 14, 3, K.potD)
    ob(c, 6, H - 15, 18, 4, K.potL)
    r(c, 8, H - 14, 14, 2, '#3a2a1e')
    const lf = (cx, cy, rx, ry, col) => { blob(c, cx, cy, rx + 1, ry + 1, K.ol); blob(c, cx, cy, rx, ry, col) }
    if (tall) {
      r(c, 14, H - 26, 3, 12, K.trunk)
      lf(15, 14, 12, 11, K.leafD); lf(10, 17, 7, 6, K.leaf); lf(20, 16, 7, 7, K.leaf); lf(15, 9, 8, 7, K.leafL)
      r(c, 11, 6, 3, 2, K.leafHi); r(c, 19, 11, 2, 2, K.leafHi); r(c, 7, 15, 2, 2, K.leafHi)
    } else {
      lf(10, H - 20, 6, 5, K.leafD); lf(20, H - 20, 6, 5, K.leafD); lf(15, H - 24, 6, 6, K.leaf)
      r(c, 13, H - 28, 3, 2, K.leafHi)
    }
  })
}
function plant(ctx, cx, by, tall = false) {
  shadow(ctx, cx, by - 1, 10)
  put(ctx, plantSprite(tall), cx - 15, by - (tall ? 52 : 32))
}

const decor = {
  plant: (ctx, x, y) => plant(ctx, x + 16, y + 30),
  tallplant: (ctx, x, y) => plant(ctx, x + 16, y + 30, true)
}

export default {id: 'hall', floor, wall, doorway, exitDoor, plant, decor}
