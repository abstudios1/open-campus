// "Grand hall" office style. Tall stone walls seen at a 3/4 angle (a wall
// two or three tiles high shows a tall front face), big daylight windows with
// sky, clouds and a city, warm wall lamps and soft light pools, cream stone
// slabs in the lobby, warm wood in the rooms, purple carpet for games and
// trees in stone pots. Walls stacked in the layout grid become tall walls.
// Original pixel art drawn in code.
import {r, blob, hash, mix, shadow, put, sprite, hexOk} from '../pixel.js'
import * as PX from '../pixel.js'
import {artImage, SURFACES} from '../art.js'
import {ITEMS} from '../decor-items.js'

const T = 32
const CAP = 10
const isWall = ch => ch === '#' || ch === 'W'
const wallAt = (map, x, y) => isWall(map.grid[y]?.[x])

const K = {
  ol: '#141826',
  cap: '#2a2f42', capL: '#3a4058', capD: '#1b1f2d', capHi: '#4b5270',
  face: ['#5d6079', '#585b73', '#64677f'], faceJ: '#3f4257', faceHi: '#73768f', faceTop: '#8184a0', skirt: '#262a3a',
  slab: ['#e9dfcd', '#e4d9c5', '#ede4d3'], slabHi: '#f6f0e4', slabLo: '#cdbfa6', slabJ: '#bcae94', border: '#8d8172', borderHi: '#a89b89',
  room: ['#d9b9a2', '#d4b39b'], roomLo: '#b8957c', roomJ: '#b48f77', roomHi: '#e8cdb9',
  purple: '#4b2f72', purpleL: '#5c3b89', purpleD: '#3a2459', purpleDot: '#7a58a8',
  gold: '#e3b54f', goldD: '#a87b2c', goldL: '#f6d98a',
  frame: '#2c3144', frameL: '#454b64',
  skyT: '#5aa9e6', skyB: '#cdeaf8', cloud: '#ffffff', cloudS: '#dceefa',
  city: ['#7d93b8', '#8aa1c4', '#6f86ad'], cityFar: '#a9bdd8', cityWin: '#d8e8f8',
  tree: '#3f8f4a', treeL: '#5aae5a', treeD: '#2c6b38',
  pot: '#c9ced8', potL: '#e6e9ef', potD: '#8d94a3',
  leaf: '#2f7d46', leafL: '#46a35b', leafD: '#1f5a33', leafHi: '#86d47e', trunk: '#5b3b26',
  leather: '#2b2f3b', leatherL: '#40465a', leatherD: '#1c1f28', leatherHi: '#5a6178'
}
const ob = (ctx, x, y, w, h, fill) => { r(ctx, x, y, w, h, K.ol); r(ctx, x + 1, y + 1, w - 2, h - 2, fill) }

// ---------------------------------------------------------------- floors
// rooms lit by daylight (a sunny window on their wall) or gallery lights:
// they skip the evening dimming so the picture stays clear
const brightZone = (map, z) => /gallery/i.test(z.name) || (map.art || []).some(([k, ax, ay]) => k === 'sunwin' && ax >= z.x - 1 && ax < z.x + z.w && ay < z.y && ay >= z.y - 4)
const zoneAt = (map, x, y) => map.zones?.find(z => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h)
function nearWall(map, x, y) {
  return wallAt(map, x, y - 1) || wallAt(map, x - 1, y) || wallAt(map, x + 1, y) || wallAt(map, x, y + 1)
}
function floor(ctx, map, kind, x, y) {
  const px = x * T
  const py = y * T
  const marble = kind === ',' && artImage(SURFACES.floor)
  if (marble) {
    // painted marble: 2x2-tile squares, pattern anchored to the map
    const S = T * 2
    const ox = (x * T) % (S * 2)
    const oy = (y * T) % (S * 2)
    ctx.save()
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(marble, ox / (S * 2) * marble.naturalWidth, oy / (S * 2) * marble.naturalHeight, marble.naturalWidth / 4, marble.naturalHeight / 4, px, py, T, T)
    ctx.restore()
    const g = map.grid
    const w = (dx, dy) => isWall(g[y + dy]?.[x + dx])
    if (w(0, -1)) { r(ctx, px, py, T, 5, K.border); r(ctx, px, py + 5, T, 1, K.borderHi) }
    if (w(-1, 0)) { r(ctx, px, py, 5, T, K.border); r(ctx, px + 5, py, 1, T, K.borderHi) }
    if (w(1, 0)) { r(ctx, px + T - 5, py, 5, T, K.border); r(ctx, px + T - 6, py, 1, T, K.borderHi) }
  } else if (kind === ',') {
    // big stone slabs, two tiles square, bevelled, with soft mottling
    const sx = x >> 1
    const sy = y >> 1
    const c = K.slab[Math.floor(hash(sx, sy) * 3)]
    r(ctx, px, py, T, T, c)
    for (let i = 0; i < 6; i++) {
      const h = hash(x * 7 + i, y * 3 - i)
      r(ctx, px + Math.floor(h * 28), py + Math.floor(hash(i, x + y) * 28), 3 + (i % 3), 2, mix(c, K.slabLo, 0.35))
    }
    if (x % 2 === 0) { r(ctx, px, py, 1, T, K.slabJ); r(ctx, px + 1, py, 1, T, K.slabHi) }
    if (y % 2 === 0) { r(ctx, px, py, T, 1, K.slabJ); r(ctx, px, py + 1, T, 1, K.slabHi) }
    if (x % 2 === 1) r(ctx, px + T - 1, py, 1, T, mix(c, K.slabLo, 0.5))
    if (y % 2 === 1) r(ctx, px, py + T - 1, T, 1, mix(c, K.slabLo, 0.5))
    // a darker stone band along the walls
    const g = map.grid
    const w = (dx, dy) => isWall(g[y + dy]?.[x + dx])
    if (w(0, -1)) { r(ctx, px, py, T, 6, K.border); r(ctx, px, py + 6, T, 1, K.borderHi) }
    if (w(-1, 0)) { r(ctx, px, py, 6, T, K.border); r(ctx, px + 6, py, 1, T, K.borderHi) }
    if (w(1, 0)) { r(ctx, px + T - 6, py, 6, T, K.border); r(ctx, px + T - 7, py, 1, T, K.borderHi) }
  } else if (kind === '=' && /death note/i.test(zoneAt(map, x, y)?.name || '')) {
    // the haunted room: near-black velvet with faint violet threads
    r(ctx, px, py, T, T, '#2b1d3e')
    for (let j = 0; j < T; j += 8) for (let i = ((j >> 3) % 2) * 4; i < T; i += 8) r(ctx, px + i + 1, py + j + 3, 3, 1, '#3a2752')
    for (let j = 6; j < T; j += 8) for (let i = 6; i < T; i += 8) r(ctx, px + i, py + j, 1, 1, '#4a2f6b')
  } else if (kind === '=') {
    r(ctx, px, py, T, T, K.purple)
    for (let j = 0; j < T; j += 8) for (let i = ((j >> 3) % 2) * 4; i < T; i += 8) { r(ctx, px + i + 1, py + j + 3, 3, 1, K.purpleL); r(ctx, px + i + 2, py + j + 2, 1, 3, K.purpleL) }
    for (let j = 6; j < T; j += 8) for (let i = 6; i < T; i += 8) r(ctx, px + i, py + j, 1, 1, K.purpleDot)
  } else if (kind === 'w' || kind === '.') {
    const z = map.zones?.find(z => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h)
    if (z && /library|meeting|^office \d/i.test(z.name)) { PX.floor(ctx, map, 'w', x, y); return }
    // warm beige stone tiles, a tile each, softly lit
    const c = K.room[(x + y) % 2]
    r(ctx, px, py, T, T, c)
    for (let i = 0; i < 4; i++) r(ctx, px + Math.floor(hash(x * 5 + i, y) * 26), py + Math.floor(hash(y * 3 + i, x) * 26), 4, 2, mix(c, K.roomLo, 0.4))
    r(ctx, px, py, T, 1, K.roomJ); r(ctx, px, py, 1, T, K.roomJ)
    r(ctx, px + 1, py + 1, T - 2, 1, K.roomHi); r(ctx, px + 1, py + 1, 1, T - 2, K.roomHi)
  } else {
    PX.floor(ctx, map, kind, x, y)
    return
  }
  if (wallAt(map, x, y - 1)) { r(ctx, px, py, T, 4, 'rgba(10,12,25,.30)'); r(ctx, px, py + 4, T, 3, 'rgba(10,12,25,.12)') }
}

// ---------------------------------------------------------------- walls
// A column of stacked wall tiles above a floor tile is one tall wall: a
// thin cap on top and a tall front face below it.
function stack(map, x, y) {
  let top = y
  let bot = y
  while (wallAt(map, x, top - 1)) top--
  while (wallAt(map, x, bot + 1)) bot++
  const below = map.grid[bot + 1]?.[x]
  const horiz = wallAt(map, x - 1, bot) || wallAt(map, x + 1, bot)
  const face = below != null && horiz
  return {top, bot, face}
}
function runOf(map, x, y, ch) {
  let a = x
  let b = x
  while (map.grid[y][a - 1] === ch) a--
  while (map.grid[y][b + 1] === ch) b++
  return [a, b]
}

// daylight view: sky, clouds, a far city and trees; drawn for the whole
// window and clipped to one column so neighbouring columns join up
function view(ctx, x0, y0, w, h, seed) {
  for (let j = 0; j < h; j++) r(ctx, x0, y0 + j, w, 1, mix(K.skyT, K.skyB, Math.min(1, j / (h * 0.75))))
  for (let i = 0; i < Math.max(2, w / 70); i++) {
    const cx = x0 + hash(seed, i) * w
    const cy = y0 + 8 + hash(i, seed) * h * 0.25
    blob(ctx, cx, cy + 2, 16, 4, K.cloudS); blob(ctx, cx - 6, cy, 9, 5, K.cloud); blob(ctx, cx + 6, cy - 1, 10, 6, K.cloud)
  }
  // far towers
  let bx = x0
  let i = 0
  while (bx < x0 + w) {
    const bw = 6 + Math.floor(hash(seed + 5, i) * 10)
    const bh = Math.floor(h * (0.2 + hash(i, seed + 5) * 0.25))
    r(ctx, bx, y0 + h - bh, bw - 1, bh, K.cityFar)
    bx += bw; i++
  }
  // near towers with windows
  bx = x0 - 4; i = 0
  while (bx < x0 + w) {
    const bw = 8 + Math.floor(hash(seed, i + 30) * 12)
    const bh = Math.floor(h * (0.25 + hash(i + 30, seed) * 0.35))
    const c = K.city[i % 3]
    r(ctx, bx, y0 + h - bh, bw, bh, c)
    r(ctx, bx, y0 + h - bh, bw, 1, mix(c, '#ffffff', 0.35))
    for (let wy = y0 + h - bh + 3; wy < y0 + h - 4; wy += 4) for (let wx = bx + 2; wx < bx + bw - 2; wx += 3) r(ctx, wx, wy, 1, 2, K.cityWin)
    if (hash(i, 77) < 0.3) r(ctx, bx + (bw >> 1), y0 + h - bh - 5, 1, 5, c)
    bx += bw + 1; i++
  }
  // trees in front
  for (let tx = x0 - 6; tx < x0 + w + 6; tx += 7) {
    const k = hash(tx, seed)
    blob(ctx, tx, y0 + h - 3, 6, 5 + k * 3, k < 0.5 ? K.treeD : K.tree)
    blob(ctx, tx - 1, y0 + h - 5 - k * 2, 3, 2, K.treeL)
  }
}

function wall(ctx, map, x, y, glass) {
  const px = x * T
  const py = y * T
  const L = wallAt(map, x - 1, y)
  const R = wallAt(map, x + 1, y)
  const U = wallAt(map, x, y - 1)
  const s = stack(map, x, y)
  if (!s.face) {
    // seen from above: a dark cap
    r(ctx, px, py, T, T, K.cap)
    if (!L) r(ctx, px, py, 2, T, K.capD)
    if (!R) r(ctx, px + T - 2, py, 2, T, K.capD)
    if (!U) r(ctx, px, py, T, 2, K.capL)
    if (glass) {
      const vert = !L && !R
      if (vert) { r(ctx, px + 9, py, 14, T, K.frame); r(ctx, px + 11, py, 10, T, K.skyB); r(ctx, px + 12, py + (y * 7) % 14, 2, 10, '#ffffff') }
      else { r(ctx, px, py + 9, T, 14, K.frame); r(ctx, px, py + 11, T, 10, K.skyB) }
    }
    return
  }
  const top = s.top * T
  const bottom = (s.bot + 1) * T
  // cap on the topmost tile
  if (y === s.top) {
    r(ctx, px, py, T, CAP, K.cap)
    r(ctx, px, py, T, 2, K.capL)
    if (!L) r(ctx, px, py, 2, CAP, K.capD)
    if (!R) r(ctx, px + T - 2, py, 2, CAP, K.capD)
  }
  const f0 = Math.max(py, top + CAP)
  const f1 = py + T
  const mw = artImage(SURFACES.wall)
  if (mw) {
    // painted marble panels between lit gold pillars, one module drawn over
    // the whole face height and repeated along the wall from x = 0
    const fh = bottom - top - CAP
    const mwid = Math.round(fh * 0.62)
    ctx.save()
    ctx.beginPath(); ctx.rect(px, f0, T, f1 - f0); ctx.clip()
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
    for (let mx = Math.floor(px / mwid) * mwid; mx < px + T; mx += mwid) ctx.drawImage(mw, mx, top + CAP, mwid, fh)
    ctx.restore()
  } else
  // stone face: big blocks, joints staggered
  for (let yy = f0; yy < f1; yy++) {
    const row = Math.floor((yy - top - CAP) / 12)
    const off = row % 2 ? 12 : 0
    const inRow = (yy - top - CAP) % 12
    for (let i = -24; i < T; i += 24) {
      const bx0 = Math.max(px, px + i + off)
      const bx1 = Math.min(px + T, px + i + off + 24)
      if (bx1 <= bx0) continue
      const c = K.face[Math.floor(hash(x * 4 + Math.floor((i + off) / 24), row) * 3)]
      r(ctx, bx0, yy, bx1 - bx0, 1, inRow === 0 ? K.faceHi : inRow === 11 ? K.faceJ : c)
      if (px + i + off >= px && px + i + off < px + T) r(ctx, px + i + off, yy, 1, 1, K.faceJ)
    }
  }
  if (!mw && y === s.top) { r(ctx, px, top + CAP, T, 2, K.faceTop); r(ctx, px, top + CAP + 2, T, 1, K.faceJ) }
  if (!mw && y === s.bot) { r(ctx, px, py + T - 5, T, 5, K.skirt); r(ctx, px, py + T - 5, T, 1, K.faceHi) }
  if (glass) {
    // one big window for a run of 'W' tiles in this row
    const [a, b] = runOf(map, x, y, 'W')
    const wx0 = a * T + 4
    const wx1 = (b + 1) * T - 4
    const wy0 = top + CAP + 6
    const wy1 = bottom - 8
    ctx.save()
    ctx.beginPath(); ctx.rect(px, Math.max(py, wy0), T, Math.min(f1, wy1) - Math.max(py, wy0)); ctx.clip()
    const pw = artImage(SURFACES.window)
    if (pw) {
      // painted floor-to-ceiling glass with the city behind it
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(pw, wx0 - 2, wy0 - 4, wx1 - wx0 + 4, wy1 - wy0 + 6)
      ctx.restore()
      if (y === s.bot) { r(ctx, Math.max(px, wx0 - 2), wy1, Math.min(px + T, wx1 + 2) - Math.max(px, wx0 - 2), 4, K.slabLo); r(ctx, Math.max(px, wx0 - 2), wy1, Math.min(px + T, wx1 + 2) - Math.max(px, wx0 - 2), 1, K.slabHi) }
      return
    }
    r(ctx, wx0, wy0, wx1 - wx0, wy1 - wy0, K.frame)
    view(ctx, wx0 + 3, wy0 + 3, wx1 - wx0 - 6, wy1 - wy0 - 6, a * 31 + s.top)
    // mullions and a transom
    for (let mx = a * T + T * 2; mx < (b + 1) * T - 8; mx += T * 2) r(ctx, mx - 2, wy0, 4, wy1 - wy0, K.frame)
    r(ctx, wx0, wy0 + Math.floor((wy1 - wy0) * 0.3), wx1 - wx0, 3, K.frame)
    // glare
    for (let gx = wx0 + 14; gx < wx1 - 10; gx += 37) for (let k = 0; k < 18; k++) r(ctx, gx + k, wy0 + 30 + k * 2, 3, 2, 'rgba(255,255,255,.18)')
    ctx.restore()
    if (y === s.bot) { r(ctx, Math.max(px, wx0 - 2), wy1, Math.min(px + T, wx1 + 2) - Math.max(px, wx0 - 2), 4, K.slabLo); r(ctx, Math.max(px, wx0 - 2), wy1, Math.min(px + T, wx1 + 2) - Math.max(px, wx0 - 2), 1, K.slabHi) }
  }
}

function doorway(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  // a door in a wall running up and down: the run of d tiles is vertical
  const sideWall = isWall(g[y][x - 1]) || isWall(g[y][x + 1]) || g[y][x - 1] === 'd' || g[y][x + 1] === 'd'
  if (!sideWall) {
    const first = g[y - 1]?.[x] !== 'd'
    const last = g[y + 1]?.[x] !== 'd'
    // threshold strip down the middle, gold-trimmed posts at both ends
    r(ctx, px + 10, py, 12, T, 'rgba(20,16,40,.22)'); r(ctx, px + 10, py, 1, T, K.goldD); r(ctx, px + 21, py, 1, T, K.goldD)
    if (first) { r(ctx, px + 2, py - 14, T - 4, 20, K.ol); r(ctx, px + 3, py - 13, T - 6, 18, K.cap); r(ctx, px + 3, py - 13, T - 6, 2, K.capHi); r(ctx, px + 3, py + 3, T - 6, 2, K.gold) }
    if (last) { r(ctx, px + 2, py + T - 8, T - 4, 12, K.ol); r(ctx, px + 3, py + T - 7, T - 6, 10, K.cap); r(ctx, px + 3, py + T - 7, T - 6, 2, K.gold) }
    return
  }
  const inStack = g[y - 1]?.[x] === 'd' || g[y + 1]?.[x] === 'd'
  if (inStack) {
    // grand glass doors, standing open, in a tall wall
    floor(ctx, map, ',', x, y)
    const first = g[y][x - 1] !== 'd'
    const last = g[y][x + 1] !== 'd'
    const upper = g[y + 1]?.[x] === 'd'
    if (upper) {
      r(ctx, px, py, T, 12, K.goldD); r(ctx, px, py + 2, T, 8, K.gold)
      r(ctx, px, py + 12, T, 20, K.frame)
      r(ctx, px + 3, py + 14, T - 6, 18, '#9fd6ee'); r(ctx, px + 6, py + 16, 4, 14, '#ffffff')
      r(ctx, px + 15, py + 12, 2, 20, K.frame)
      if (first) r(ctx, px, py, 3, T, K.goldD)
      if (last) r(ctx, px + T - 3, py, 3, T, K.goldD)
    } else {
      // doors slid open to the sides: glass edges, floor between
      if (first) { r(ctx, px, py, 8, T - 4, K.frame); r(ctx, px + 2, py, 4, T - 6, '#9fd6ee'); r(ctx, px, py, 3, T, K.goldD) }
      else if (last) { r(ctx, px + T - 8, py, 8, T - 4, K.frame); r(ctx, px + T - 6, py, 4, T - 6, '#9fd6ee'); r(ctx, px + T - 3, py, 3, T, K.goldD) }
      r(ctx, px, py + T - 4, T, 4, K.gold)
    }
    return
  }
  const horiz = wallAt(map, x - 1, y) || wallAt(map, x + 1, y) || g[y][x - 1] === 'd' || g[y][x + 1] === 'd'
  if (horiz) {
    // a wide opening: gold posts at both ends, a lintel and a carpet step
    const first = g[y][x - 1] !== 'd'
    const last = g[y][x + 1] !== 'd'
    r(ctx, px, py + 8, T, 24, '#7a1622'); r(ctx, px, py + 10, T, 1, K.gold); r(ctx, px, py + 29, T, 1, K.gold)
    r(ctx, px, py, T, 8, K.cap); r(ctx, px, py + 6, T, 2, K.gold)
    if (first) { r(ctx, px, py - 6, 7, T + 6, K.ol); r(ctx, px + 1, py - 5, 5, T + 4, K.gold); r(ctx, px + 2, py - 5, 2, T + 4, K.goldL) }
    if (last) { r(ctx, px + T - 7, py - 6, 7, T + 6, K.ol); r(ctx, px + T - 6, py - 5, 5, T + 4, K.gold); r(ctx, px + T - 5, py - 5, 2, T + 4, K.goldL) }
  } else {
    r(ctx, px, py, 4, T, K.capD); r(ctx, px + 3, py, 1, T, K.gold)
    r(ctx, px, py, T, 3, K.cap); r(ctx, px, py + T - 3, T, 3, K.cap)
  }
}

function exitDoor(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  floor(ctx, map, ',', x, y)
  r(ctx, px, py + 4, T, 28, '#8e1b26')
  r(ctx, px, py + 6, T, 1, K.gold)
  r(ctx, px, py + 28, T, 1, K.gold)
}

// ---------------------------------------------------------------- furniture
// Leather sofas, two seats wide, with buttoned backs.
function sofa(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'S'
  const R = g[y][x + 1] === 'S'
  shadow(ctx, px + 16, py + 30, 16, 3)
  const x0 = px + (L ? 0 : 2)
  const w = T - (L ? 0 : 2) - (R ? 0 : 2)
  r(ctx, x0, py, w, 30, K.ol)
  r(ctx, x0 + (L ? 0 : 1), py + 1, w - (L ? 0 : 1) - (R ? 0 : 1), 12, K.leatherL)
  r(ctx, x0 + (L ? 0 : 1), py + 1, w - (L ? 0 : 1) - (R ? 0 : 1), 2, K.leatherHi)
  for (let i = 6; i < T; i += 10) r(ctx, px + i, py + 7, 2, 2, K.leatherD)
  r(ctx, x0 + (L ? 0 : 1), py + 13, w - (L ? 0 : 1) - (R ? 0 : 1), 10, K.leather)
  r(ctx, x0 + (L ? 0 : 1), py + 13, w - (L ? 0 : 1) - (R ? 0 : 1), 1, K.leatherHi)
  r(ctx, x0 + (L ? 0 : 1), py + 23, w - (L ? 0 : 1) - (R ? 0 : 1), 6, K.leatherD)
  if (!L) { ob(ctx, px + 1, py + 6, 7, 23, K.leatherL); r(ctx, px + 2, py + 7, 5, 2, K.leatherHi) }
  if (!R) { ob(ctx, px + T - 8, py + 6, 7, 23, K.leatherL); r(ctx, px + T - 7, py + 7, 5, 2, K.leatherHi) }
  if (L && !R || !L && R) r(ctx, R ? px + T - 1 : px, py + 13, 1, 10, K.leatherD)
}

// Trees in tall stone pots, bushy leaves in clusters.
function plantSprite(tall) {
  const H = tall ? 58 : 34
  return sprite('hallplant2' + (tall ? 't' : ''), 32, H, c => {
    ob(c, 8, H - 15, 16, 15, K.pot)
    r(c, 9, H - 14, 4, 13, K.potL)
    r(c, 9, H - 4, 14, 3, K.potD)
    ob(c, 6, H - 17, 20, 4, K.potL)
    r(c, 8, H - 16, 16, 2, '#4a3527')
    const lf = (cx, cy, rr, col) => { blob(c, cx, cy, rr + 1, rr + 1, K.ol); blob(c, cx, cy, rr, rr, col) }
    if (tall) {
      r(c, 15, H - 30, 3, 15, K.trunk)
      lf(16, 18, 13, K.leafD)
      lf(9, 20, 7, K.leaf); lf(23, 21, 7, K.leaf); lf(16, 11, 8, K.leaf); lf(12, 26, 6, K.leafD); lf(21, 27, 6, K.leafD)
      lf(13, 9, 4, K.leafL); lf(20, 15, 4, K.leafL); lf(8, 17, 3, K.leafL)
      for (const [a, b] of [[11, 6], [19, 12], [7, 15], [24, 19], [14, 22]]) r(c, a, b, 2, 2, K.leafHi)
    } else {
      lf(10, H - 22, 6, K.leafD); lf(22, H - 22, 6, K.leafD); lf(16, H - 26, 7, K.leaf)
      lf(14, H - 29, 3, K.leafL); r(c, 13, H - 31, 2, 2, K.leafHi)
    }
  })
}
function plant(ctx, cx, by, tall = false) {
  shadow(ctx, cx, by - 1, 11, 3)
  put(ctx, plantSprite(tall), cx - 16, by - (tall ? 58 : 34))
}

// ---------------------------------------------------------------- wall art
function banner(ctx, map, x, y, i) {
  const s = stack(map, x, y)
  const top = s.top * T + CAP + 4
  const h = Math.min(78, (s.bot + 1) * T - top - 14)
  const cx = x * T + 16
  const cloth = i === 2 ? '#efe6d2' : i % 2 ? '#7d1a24' : '#1c2238'
  const accent = hexOk(map.color)
  r(ctx, cx - 16, top, 32, 3, K.goldD); r(ctx, cx - 17, top - 1, 3, 5, K.gold); r(ctx, cx + 14, top - 1, 3, 5, K.gold)
  r(ctx, cx - 13, top + 3, 26, h, K.ol)
  r(ctx, cx - 12, top + 3, 24, h - 1, cloth)
  r(ctx, cx - 12, top + 3, 3, h - 1, mix(cloth, '#ffffff', 0.15))
  r(ctx, cx - 10, top + 6, 20, 1, K.gold); r(ctx, cx - 10, top + h - 8, 20, 1, K.gold)
  for (let k = 0; k < 7; k++) r(ctx, cx - 12 + k, top + h + 2 + k, 24 - k * 2, 1, cloth)
  // our emblem: a diamond inside a ring, in the company colour
  const my = top + 6 + (h - 14) / 2
  blob(ctx, cx, my, 9, 9, K.gold); blob(ctx, cx, my, 8, 8, cloth)
  for (let k = 0; k <= 7; k++) { r(ctx, cx - (7 - k), my - k, (7 - k) * 2 + 1, 1, accent); r(ctx, cx - (7 - k), my + k, (7 - k) * 2 + 1, 1, accent) }
  for (let k = 0; k <= 3; k++) { r(ctx, cx - (3 - k), my - k, (3 - k) * 2 + 1, 1, mix(accent, '#ffffff', 0.45)) }
}
function screenArt(ctx, map, x, y, w) {
  const s = stack(map, x, y)
  const top = s.top * T + CAP + 8
  const h = Math.min(64, (s.bot + 1) * T - top - 14)
  const x0 = x * T + 4
  const W = w * T - 8
  r(ctx, x0 - 3, top - 3, W + 6, h + 6, K.ol); r(ctx, x0 - 2, top - 2, W + 4, h + 4, '#2a2f3e')
  for (let j = 0; j < h; j++) r(ctx, x0, top + j, W, 1, mix('#8f8ff0', '#e3d7ff', j / h))
  // a simple slide: title bar and a bar chart
  r(ctx, x0 + 10, top + 8, W * 0.4, 4, '#4a4aa8')
  for (let i = 0; i < 6; i++) {
    const bh = 10 + Math.floor(hash(i, x) * (h - 30))
    r(ctx, x0 + 14 + i * ((W - 28) / 6), top + h - 6 - bh, (W - 28) / 6 - 6, bh, i % 2 ? '#6b6bd8' : '#f0a640')
  }
  r(ctx, x0 + 10, top + h - 6, W - 20, 1, '#4a4aa8')
  r(ctx, x0, top, W, 1, 'rgba(255,255,255,.5)')
}
// an original anime-style character banner hanging on a tall wall
function anime(ctx, map, x, y, i) {
  const img = artImage(`hall/anime_${(i || 0) % 6}.webp`)
  if (!img) return
  const s = stack(map, x, y)
  const top = s.top * T + CAP - 2
  const h = Math.min(110, (s.bot + 1) * T - top + 6)
  const w = h * img.naturalWidth / img.naturalHeight
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = 'rgba(10,12,25,.25)'; ctx.fillRect(x * T + 16 - w / 2 + 3, top + 4, w, h - 8)
  ctx.drawImage(img, x * T + 16 - w / 2, top, w, h)
  ctx.restore()
}
// a painted city window set into the wall
function citywin(ctx, map, x, y, w) {
  const pw = artImage(SURFACES.window)
  if (!pw) return
  const s = stack(map, x, y)
  const top = s.top * T + CAP + 6
  const bottom = (s.bot + 1) * T - 8
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(pw, x * T + 2, top, w * T - 4, bottom - top)
  ctx.restore()
  r(ctx, x * T, bottom, w * T, 4, K.slabLo); r(ctx, x * T, bottom, w * T, 1, K.slabHi)
}
// a huge sticker on a wall, standing on the floor line, as big as the wall
function sticker(ctx, map, x, y, name) {
  const img = artImage(`hall/sticker_${name}.webp`)
  if (!img) return
  const s = stack(map, x, y)
  const bottom = (s.bot + 1) * T + 2
  // no higher than the wall itself: above it are the chairs of the room behind
  const h = Math.min(img.naturalHeight / 2, bottom - s.top * T - CAP)
  const w = img.naturalWidth / 2 * h / (img.naturalHeight / 2)
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  ctx.shadowColor = 'rgba(10,8,30,.35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3
  ctx.drawImage(img, Math.round(x * T + 48 - w / 2), Math.round(bottom - h), w, h)
  ctx.restore()
}
// a big sunny window (private offices)
function sunwin(ctx, map, x, y, w) {
  const pw = artImage(SURFACES.sunny)
  if (!pw) return
  const s = stack(map, x, y)
  const top = s.top * T + CAP + 4
  const bottom = (s.bot + 1) * T - 6
  r(ctx, x * T, top - 2, w * T, bottom - top + 4, '#2c3144')
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(pw, x * T + 2, top, w * T - 4, bottom - top)
  ctx.restore()
  r(ctx, x * T - 2, bottom, w * T + 4, 4, '#e8e2d6'); r(ctx, x * T - 2, bottom, w * T + 4, 1, '#ffffff')
}
function silhouettes(ctx, map, x, y, w) {
  const s = stack(map, x, y)
  const base = (s.bot + 1) * T - 8
  for (let i = 0; i < w * 2; i++) {
    const sx = x * T + 10 + i * 15 + (i % 2) * 3
    const sh = 34 + Math.floor(hash(i, x) * 12)
    blob(ctx, sx, base - sh, 4, 5, '#22263a')
    r(ctx, sx - 6, base - sh + 5, 12, sh - 10, '#22263a')
    r(ctx, sx - 5, base - 6, 4, 6, '#22263a'); r(ctx, sx + 1, base - 6, 4, 6, '#22263a')
  }
}
function shelves(ctx, map, x, y, w) {
  const s = stack(map, x, y)
  const top = s.top * T + CAP + 6
  const bottom = (s.bot + 1) * T - 6
  const x0 = x * T + 2
  const W = w * T - 4
  r(ctx, x0 - 2, top - 2, W + 4, bottom - top + 2, '#3a2418')
  r(ctx, x0, top, W, bottom - top - 2, '#24160f')
  const cols = ['#c8323c', '#3a6ee8', '#e8b04b', '#3fae6a', '#e8e0c8', '#7a4fd0', '#d87a3a']
  for (let sy = top + 2, s2 = 0; sy + 12 < bottom; sy += 14, s2++) {
    let bx = x0 + 2
    let i = 0
    while (bx < x0 + W - 4) {
      const bw = 2 + (i + s2) % 3
      const bh = 8 + Math.floor(hash(bx, sy) * 4)
      r(ctx, bx, sy + 12 - bh, bw, bh, cols[(i * 3 + s2 + x) % cols.length])
      r(ctx, bx, sy + 12 - bh, 1, bh, 'rgba(255,255,255,.2)')
      bx += bw + 1; i++
      if (hash(i, sy + x) < 0.08) bx += 5
    }
    r(ctx, x0, sy + 12, W, 2, '#8a5a35'); r(ctx, x0, sy + 12, W, 1, '#b07a4a')
  }
}
function dart(ctx, map, x, y) {
  const s = stack(map, x, y)
  const cy = s.top * T + CAP + ((s.bot + 1) * T - s.top * T - CAP) / 2 - 2
  const cx = x * T + 16
  blob(ctx, cx, cy, 13, 13, K.ol); blob(ctx, cx, cy, 12, 12, '#2b2b2b')
  for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; r(ctx, cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, 2, 2, k % 2 ? '#c8323c' : '#1f8a56') }
  blob(ctx, cx, cy, 7, 7, '#e8d9b0'); blob(ctx, cx, cy, 4, 4, '#c8323c'); blob(ctx, cx, cy, 2, 2, '#1f8a56')
  r(ctx, cx + 3, cy - 5, 5, 1, '#ffd23f'); r(ctx, cx - 6, cy + 2, 5, 1, '#3a6ee8')
}
function landscape(ctx, map, x, y, w) {
  const s = stack(map, x, y)
  const top = s.top * T + CAP + 6
  const bottom = (s.bot + 1) * T - 8
  const x0 = x * T + 4
  const W = w * T - 8
  r(ctx, x0 - 3, top - 3, W + 6, bottom - top + 6, '#3a2418')
  const H = bottom - top
  for (let j = 0; j < H; j++) r(ctx, x0, top + j, W, 1, mix(K.skyT, K.skyB, j / H))
  blob(ctx, x0 + W * 0.3, top + 8, 9, 3, '#ffffff'); blob(ctx, x0 + W * 0.7, top + 12, 7, 3, '#ffffff')
  for (let i = 0; i < W; i++) {
    const h1 = Math.round(H * 0.35 + Math.sin(i / 9) * 5)
    const h2 = Math.round(H * 0.2 + Math.sin(i / 5 + 2) * 3)
    r(ctx, x0 + i, top + H - h1, 1, h1, '#6f9a6a')
    r(ctx, x0 + i, top + H - h2, 1, h2, '#3f7f45')
  }
  r(ctx, x0 + W / 2 - 1, top, 2, H, '#3a2418')
}
function bar(ctx, map, x, y, w) {
  const s = stack(map, x, y)
  const top = s.top * T + CAP + 6
  const bottom = (s.bot + 1) * T - 6
  r(ctx, x * T + 2, top - 2, w * T - 4, bottom - top + 2, '#2a1a10')
  bottles(ctx, x * T + 4, top, w * T - 8, Math.max(2, Math.floor((bottom - top) / 13)), 13, x)
}
function bottles(ctx, x0, y0, W, rows, step, seed) {
  const cols = ['#3fae6a', '#c8a03a', '#8e1b26', '#3a6ee8', '#e8e0c8', '#7a4fd0', '#d87a3a', '#9fd6ee']
  for (let s = 0; s < rows; s++) {
    const sy = y0 + s * step
    let bx = x0 + 2
    let i = 0
    while (bx < x0 + W - 5) {
      const kind = (i * 7 + s * 3 + seed) % 5
      const c = cols[(i * 3 + s + seed) % cols.length]
      if (kind === 0) r(ctx, bx, sy + step - 9, 5, 6, '#f4f1ea')
      else { r(ctx, bx + 1, sy + 2, 2, 3, c); r(ctx, bx, sy + 5, 4, step - 8, c); r(ctx, bx, sy + 5, 1, step - 8, 'rgba(255,255,255,.35)') }
      bx += 6; i++
    }
    r(ctx, x0, sy + step - 3, W, 3, '#b07a4a'); r(ctx, x0, sy + step - 3, W, 1, '#ddb07f')
  }
}
function lamp(ctx, cx, cy) {
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 46)
  g.addColorStop(0, 'rgba(255,214,140,.55)'); g.addColorStop(0.35, 'rgba(255,200,120,.18)'); g.addColorStop(1, 'rgba(255,200,120,0)')
  ctx.fillStyle = g; ctx.fillRect(cx - 46, cy - 46, 92, 92)
  r(ctx, cx - 3, cy - 5, 7, 10, K.goldD); r(ctx, cx - 2, cy - 4, 5, 7, '#fff3c8'); r(ctx, cx - 1, cy + 5, 3, 3, K.goldD)
}

// shop fronts of the grand-hall plaza: one painted front per company over
// its three rows of wall, doors in the middle; an empty one has its lights off
function shopFront(ctx, map, b, i, empty) {
  const img = artImage(SURFACES.shop[i % SURFACES.shop.length])
  if (!img) return
  const x0 = b.x * T + 2
  const y0 = b.y * T + CAP - 2
  const w = b.w * T - 4
  const h = (b.y + b.h) * T - y0
  ctx.save()
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  shadow(ctx, b.x * T + b.w * T / 2, (b.y + b.h) * T + 2, b.w * T / 2, 4)
  ctx.drawImage(img, x0, y0, w, h)
  if (empty) { ctx.fillStyle = 'rgba(16,20,36,.55)'; ctx.fillRect(x0, y0, w, h) }
  ctx.restore()
}

// ------------------------------------------------------------- depth
// Soft shadows that make the flat map read as 3D: every standing object
// casts a shadow down and to the right onto the floor.
function objectShadows(ctx, map) {
  ctx.save()
  for (const d of map.decor || []) {
    const it = ITEMS[d.k]
    if (!it || it.layer === 'floor' || it.layer === 'wall') continue
    const w = (it.w || 1) * T
    const h = (it.h || 1) * T
    const float = /ghost/.test(d.k)
    const cx = d.x * T + w / 2 + 10
    const cy = d.y * T + h + (float ? 10 : 6)
    const rx = w * 0.6 + 4
    const ry = Math.max(10, Math.min(h, 3 * T) * 0.32)
    // soft edge: stacked ellipses, each a little smaller and darker
    const a = float ? 0.07 : 0.12
    for (let i = 0; i < 4; i++) {
      const k = 1 - i * 0.18
      ctx.fillStyle = `rgba(10,8,30,${a})`
      ctx.beginPath(); ctx.ellipse(cx, cy, rx * k, ry * k, 0, 0, Math.PI * 2); ctx.fill()
    }
  }
  ctx.restore()
}
// Walls cast shade onto the floor at their foot and along their sides, and
// tall wall faces are lit from above, darker towards the floor.
function wallDepth(ctx, map) {
  const g = map.grid
  const floorish = ch => ch != null && !isWall(ch)
  ctx.save()
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const ch = g[y][x]
    const px = x * T
    const py = y * T
    if (isWall(ch)) {
      const s = stack(map, x, y)
      if (s.face && y === s.bot && floorish(g[y + 1]?.[x])) {
        const top = s.top * T + CAP
        const gr = ctx.createLinearGradient(0, top, 0, py + T)
        gr.addColorStop(0, 'rgba(255,240,220,.10)'); gr.addColorStop(0.55, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,8,30,.30)')
        ctx.fillStyle = gr
        ctx.fillRect(px, top, T, py + T - top)
      }
      continue
    }
    if (!floorish(ch)) continue
    if (isWall(g[y - 1]?.[x])) {
      const gr = ctx.createLinearGradient(0, py, 0, py + 40)
      gr.addColorStop(0, 'rgba(10,8,30,.55)'); gr.addColorStop(0.35, 'rgba(10,8,30,.22)'); gr.addColorStop(1, 'rgba(10,8,30,0)')
      ctx.fillStyle = gr; ctx.fillRect(px, py, T, 40)
    }
    if (isWall(g[y][x - 1])) {
      const gr = ctx.createLinearGradient(px, 0, px + 20, 0)
      gr.addColorStop(0, 'rgba(10,8,30,.40)'); gr.addColorStop(1, 'rgba(10,8,30,0)')
      ctx.fillStyle = gr; ctx.fillRect(px, py, 20, T)
    }
    if (isWall(g[y][x + 1])) {
      const gr = ctx.createLinearGradient(px + T, 0, px + T - 10, 0)
      gr.addColorStop(0, 'rgba(10,8,30,.18)'); gr.addColorStop(1, 'rgba(10,8,30,0)')
      ctx.fillStyle = gr; ctx.fillRect(px + T - 10, py, 10, T)
    }
  }
  ctx.restore()
}

function beforeDecor(ctx, map) {
  wallDepth(ctx, map)
  ;(map.buildings || []).forEach((b, i) => b.front && shopFront(ctx, map, b, i, false))
  ;(map.plots || []).forEach((p, i) => p.front && shopFront(ctx, map, p, i + 1, true))
}

// After everything is painted: wall art, lamps, light and shade.
function after(ctx, map) {
  const g = map.grid
  let bi = 0
  for (const [k, x, y, w] of map.art || []) {
    if (k === 'banner') banner(ctx, map, x, y, (bi++) % 2)
    else if (k === 'screen') screenArt(ctx, map, x, y, w || 4)
    else if (k === 'silhouettes') silhouettes(ctx, map, x, y, w || 4)
    else if (k === 'citywin') citywin(ctx, map, x, y, w || 4)
    else if (k === 'sunwin') sunwin(ctx, map, x, y, w || 4)
    else if (k === 'sticker') sticker(ctx, map, x, y, w)
    else if (k === 'anime') anime(ctx, map, x, y, w)
    else if (k === 'shelves') shelves(ctx, map, x, y, w || 2)
    else if (k === 'dart') dart(ctx, map, x, y)
    else if (k === 'landscape') landscape(ctx, map, x, y, w || 2)
    else if (k === 'bar') bar(ctx, map, x, y, w || 2)
    else if (k === 'bannerc') banner(ctx, map, x, y, 2)
  }
  redrawDesks(ctx, map)
  // tall pieces standing against a wall would hide behind the wall pictures:
  // draw them again on top
  for (const d of map.decor || []) {
    const it = ITEMS[d.k]
    if (!it?.art || it.layer !== 'obj' || !isWall(g[d.y - 1]?.[d.x])) continue
    if (!(map.art || []).some(([k, ax, ay, aw]) => d.x + (it.w || 1) > ax && d.x < ax + (aw || 1) && d.y - 3 <= ay)) continue
    it.draw(ctx, d.x * T, d.y * T, d)
  }
  const used = new Set((map.art || []).flatMap(([k, x, y, w]) => Array.from({length: k === 'banner' || k === 'bannerc' || k === 'anime' || k === 'dart' ? 1 : (w || 2)}, (_, i) => x + i + ',' + y)))
  // daylight pools under the big windows
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (g[y][x] !== 'W' || isWall(g[y + 1]?.[x]) || g[y + 1]?.[x] == null) continue
    const s = stack(map, x, y)
    if (!s.face) continue
    const gr = ctx.createLinearGradient(0, (y + 1) * T, 0, (y + 4) * T)
    gr.addColorStop(0, 'rgba(150,170,255,.22)'); gr.addColorStop(1, 'rgba(150,170,255,0)')
    ctx.fillStyle = gr
    ctx.fillRect(x * T - 6, (y + 1) * T, T + 12, 3 * T)
  }
  // warm lamps on the tall faces, between windows and pictures
  const glows = []
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (g[y][x] !== '#' || isWall(g[y + 1]?.[x]) || g[y + 1]?.[x] == null) continue
    const s = stack(map, x, y)
    if (!s.face || (x + s.top) % 3 !== 1) continue
    let busy = false
    for (let yy = s.top; yy <= s.bot; yy++) for (let dx = -1; dx <= 1; dx++) if (used.has(x + dx + ',' + yy) || g[yy][x + dx] === 'W') busy = true
    if (busy) continue
    const h = (s.bot + 1 - s.top) * T
    lamp(ctx, x * T + 16, s.top * T + CAP + Math.min(26, h * 0.4))
    glows.push([x * T + 16, s.top * T + CAP + Math.min(26, h * 0.4), 70, 'warm'])
  }
  // soft shade in room corners
  for (const z of map.zones || []) {
    if (brightZone(map, z)) continue
    const cx = (z.x + z.w / 2) * T
    const cy = (z.y + z.h / 2) * T
    const rad = Math.max(z.w, z.h) * T * 0.75
    const gr = ctx.createRadialGradient(cx, cy, rad * 0.35, cx, cy, rad)
    gr.addColorStop(0, 'rgba(30,20,60,0)'); gr.addColorStop(1, 'rgba(30,20,60,.22)')
    ctx.fillStyle = gr
    ctx.fillRect(z.x * T, z.y * T, z.w * T, z.h * T)
  }
  for (const [k, x, y, w] of map.art || []) {
    if (k !== 'sunwin') continue
    const s = stack(map, x, y)
    for (let i = 0; i < (w || 4); i++) glows.push([(x + i) * T + 16, (s.bot + 1) * T + 14, 44, 'sun'])
  }
  evening(ctx, map, glows)
}

// Evening mood: the hall a shade darker, with warm pools of light round the
// lamps and lanterns and a cool glow from the fountain and display cases.
const GLOW = {
  psconce: [16, 8, 90, 'warm'], plantern: [16, 0, 80, 'warm'], ppillar: [16, 0, 70, 'warm'], floorlamp: [16, 0, 80, 'warm'],
  pfountain: [96, 50, 150, 'cool'], pcaseblue: [16, 4, 55, 'cool'], pcasegreen: [16, 4, 55, 'cool'], pcasepurple: [16, 4, 55, 'violet'],
  panimecase: [16, 4, 55, 'violet'], pcrystallamp: [16, 0, 90, 'violet'],
  pghost: [16, -20, 70, 'ghost'], pghost2: [16, -16, 70, 'ghost'], pblackcandles: [16, -10, 70, 'violet'],
  pcandelabra: [16, -10, 70, 'warm'], pspotlight: [16, -30, 80, 'warm'], pghostarcade: [16, 0, 55, 'ghost'], pseancetable: [32, 0, 60, 'violet']
}
const TINT = {sun: '255,214,150', warm: '255,190,110', cool: '120,220,255', violet: '190,140,255', ghost: '150,255,220'}
function evening(ctx, map, glows) {
  ctx.save()
  // dim everything except the bright rooms (and their back wall)
  const bright = (map.zones || []).filter(z => brightZone(map, z))
  ctx.beginPath()
  ctx.rect(0, 0, map.w * T, map.h * T)
  for (const z of bright) { const top = z.y - 2; ctx.rect((z.x + z.w) * T, top * T, -z.w * T, (z.h + 2) * T) }
  ctx.fillStyle = 'rgba(16,20,52,.30)'
  ctx.fill('evenodd')
  // a touch of warm daylight in the bright rooms
  for (const z of bright) { ctx.fillStyle = /gallery/i.test(z.name) ? 'rgba(255,255,255,.04)' : 'rgba(255,240,220,.06)'; ctx.fillRect(z.x * T, (z.y - 2) * T, z.w * T, (z.h + 2) * T) }
  for (const d of map.decor || []) {
    const gl = GLOW[d.k]
    if (gl) glows.push([d.x * T + gl[0], d.y * T + gl[1], gl[2], gl[3]])
  }
  ctx.globalCompositeOperation = 'lighter'
  for (const [x, y, rad, kind] of glows) {
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rad)
    gr.addColorStop(0, `rgba(${TINT[kind]},.30)`); gr.addColorStop(0.5, `rgba(${TINT[kind]},.10)`); gr.addColorStop(1, `rgba(${TINT[kind]},0)`)
    ctx.fillStyle = gr
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
  ctx.restore()
}

// ------------------------------------------------- painted furniture
// Desks, meeting tables and the side-room furniture use painted pictures
// (public/art/hall/), drawn at half their pixel size like the other pieces.
const F = SURFACES.furniture
function pic(ctx, file, cx, by, scale = 1, flip = false) {
  const img = artImage(file)
  if (!img) return false
  const w = img.naturalWidth / 2 * scale
  const h = img.naturalHeight / 2 * scale
  ctx.save()
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  if (flip) { ctx.translate(Math.round(cx + w / 2), Math.round(by - h)); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, w, h) }
  else ctx.drawImage(img, Math.round(cx - w / 2), Math.round(by - h), w, h)
  ctx.restore()
  return true
}
const seatFloor = ch => ch === '.' || ch === '=' || ch === 'w' || ch === ','
// a run of desks (DD) is one painted desk with two screens; its chair stands
// on each seat tile below
function desk(ctx, map, x, y) {
  const g = map.grid
  if (!artImage(F.desk)) return PX.desk(ctx, map, x, y)
  if (g[y][x - 1] !== 'D') {
    let n = 1
    while (g[y][x + n] === 'D') n++
    shadow(ctx, x * T + n * T / 2, (y + 1) * T - 1, n * T / 2, 3)
    pic(ctx, F.desk, x * T + n * T / 2, (y + 1) * T + 3, n / 2)
  }
  if (seatFloor(g[y + 1]?.[x])) { shadow(ctx, x * T + 16, (y + 2) * T - 4, 9, 2); pic(ctx, F.chair, x * T + 16, (y + 2) * T - 2, 0.62) }
}
// screens of a desk against a wall would hide behind the wall pictures,
// so after() draws those desks again on top
const lateDesk = (map, x, y) => isWall(map.grid[y - 1]?.[x]) && map.grid[y][x - 1] !== 'D'
function redrawDesks(ctx, map) {
  const g = map.grid
  if (!artImage(F.desk)) return
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (g[y][x] !== 'D' || !lateDesk(map, x, y)) continue
    let n = 1
    while (g[y][x + n] === 'D') n++
    pic(ctx, F.desk, x * T + n * T / 2, (y + 1) * T + 3, n / 2)
  }
}
// a block of T tiles is one long painted table with chairs round it
function table(ctx, map, x, y) {
  const g = map.grid
  if (map.kind === 'plaza' || !artImage(F.table)) return PX.table(ctx, map, x, y)
  if (g[y][x - 1] === 'T' || g[y - 1]?.[x] === 'T') return
  let w = 1
  let h = 1
  while (g[y][x + w] === 'T') w++
  while (g[y + h]?.[x] === 'T') h++
  const study = /meeting/i.test(zoneAt(map, x, y)?.name || '') && artImage(F.oaktable)
  const chairUp = study ? F.meshFront : F.chair
  const chairDown = study ? F.meshBack : F.chair
  const cs = study ? 0.95 : 0.62
  for (let i = 0; i < w; i++) if (seatFloor(g[y - 1]?.[x + i])) pic(ctx, chairUp, (x + i) * T + 16, y * T + (study ? 10 : 6), cs)
  shadow(ctx, (x + w / 2) * T, (y + h) * T - 2, w * T / 2, 5)
  const img = study || artImage(F.table)
  ctx.save()
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, x * T - 4, y * T - 6, w * T + 8, h * T + 8) // seen from above, straight
  ctx.restore()
  for (let i = 0; i < w; i++) if (seatFloor(g[y + h]?.[x + i])) { shadow(ctx, (x + i) * T + 16, (y + h + 1) * T - 4, 9, 2); pic(ctx, chairDown, (x + i) * T + 16, (y + h + 1) * T + (study ? 4 : -2), cs) }
}
// decorations drawn from a painted picture: [file, scale, sink, footprint w]
const painted = (file, scale = 1, sink = 3, w = 1) => (ctx, x, y) => {
  shadow(ctx, x + w * 16, y + 30, w * 13, 3)
  pic(ctx, file, x + w * 16, y + T + sink, scale)
}

const decor = {
  tallshelf: painted(F.bookshelf, 1, 2),
  coffeebar: painted(F.coffeebar, 1, 3, 2),
  cooler: painted(F.fridge, 1, 3),
  roundtable: painted(F.cafetable, 1, 2),
  stool: painted(F.stool, 1, 0),
  armchair: painted(F.armchair, 1, 2),
  floorlamp: painted(F.lamp, 1, 2),
  pooltable: painted(F.pool, 1.3, 6, 2),
  beanbag: (ctx, x, y, o) => {
    if (artImage(F.beanbag)) { shadow(ctx, x + 16, y + 29, 15, 3); pic(ctx, F.beanbag, x + 16, y + T + 1); return }
    let c = o?.tint || '#7a4fd0'
    { const n = parseInt(c.slice(1), 16); const R = n >> 16, G = (n >> 8) & 255, B = n & 255; if (G > R + 10 && G >= B - 10) c = '#7a4fd0' } // no green in the hall
    shadow(ctx, x + 16, y + 29, 15, 3)
    blob(ctx, x + 16, y + 20, 16, 12, K.ol)
    blob(ctx, x + 16, y + 20, 15, 11, mix(c, '#000000', 0.25))
    blob(ctx, x + 16, y + 18, 14, 10, c)
    blob(ctx, x + 13, y + 14, 8, 5, mix(c, '#ffffff', 0.3))
    blob(ctx, x + 18, y + 20, 7, 4, mix(c, '#000000', 0.15))
    r(ctx, x + 9, y + 12, 3, 2, mix(c, '#ffffff', 0.55))
  },
  arcade: (ctx, x, y, o) => {
    const c = o?.tint || '#3a6ee8'
    shadow(ctx, x + 16, y + 30, 14, 3)
    ob(ctx, x + 3, y - 26, 26, 56, '#1c1f2c')
    r(ctx, x + 5, y - 24, 22, 8, c); r(ctx, x + 7, y - 22, 18, 4, mix(c, '#ffffff', 0.55))
    r(ctx, x + 6, y - 14, 20, 17, '#0e1220')
    r(ctx, x + 8, y - 12, 16, 13, '#2a3a8a')
    r(ctx, x + 10, y - 9, 3, 3, '#ffd23f'); r(ctx, x + 16, y - 6, 4, 2, '#7fe3a0'); r(ctx, x + 20, y - 10, 2, 2, '#ff5d8f'); r(ctx, x + 9, y - 3, 14, 1, '#9fd6ee')
    ob(ctx, x + 4, y + 3, 24, 8, mix(c, '#000000', 0.3))
    r(ctx, x + 9, y + 4, 2, 4, '#2b2b2b'); blob(ctx, x + 10, y + 4, 2, 2, '#e8453c')
    r(ctx, x + 16, y + 6, 2, 2, '#ffd23f'); r(ctx, x + 20, y + 6, 2, 2, '#7fe3a0'); r(ctx, x + 24, y + 6, 2, 2, '#3a6ee8')
    r(ctx, x + 5, y + 11, 22, 18, mix(c, '#000000', 0.15)); r(ctx, x + 5, y + 11, 3, 18, mix(c, '#ffffff', 0.2))
    r(ctx, x + 12, y + 18, 8, 6, '#141826'); r(ctx, x + 13, y + 20, 6, 1, '#e3b54f')
  },
  plant: (ctx, x, y) => plant(ctx, x + 16, y + 30),
  tallplant: (ctx, x, y) => plant(ctx, x + 16, y + 30, true)
}

export default {id: 'hall', scale: 2, floor, wall, doorway, exitDoor, sofa, plant, desk, table, decor, beforeDecor, underObjects: objectShadows, after}
