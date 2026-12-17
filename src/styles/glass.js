// "Glass campus" office style: bright and minimal. Floor-to-ceiling glass in
// thin silver frames, pale stone floors, long pale-oak tables, white chairs,
// soft grey sofas and big trees in round white planters.
// Original pixel art drawn in code.
import {r, blob, hash, mix, shadow, put, sprite, box, hexOk} from '../pixel.js'

const T = 32
const isWall = ch => ch === '#' || ch === 'W'
const wallAt = (map, x, y) => isWall(map.grid[y]?.[x])
const FLOORS = new Set(['.', 'w', ',', '=', 'd', 'O', '1'])

const K = {
  stone: ['#eceae5', '#e8e6e1'], stoneSeam: '#dcd9d2', stoneHi: '#f6f5f2',
  oak: ['#e3cfa8', '#dec9a0', '#e8d6b2'], oakSeam: '#cdb68b',
  white: '#fbfbfa', wallTop: '#f3f3f1', wallSide: '#d9d9d6', wallLine: '#c9c9c5',
  frame: '#b9bec5', frameD: '#8e949c',
  glass: '#cfe8f1', glassL: '#f2fbfe', glassD: '#a9d2e2', glassTint: '#bfe1ee',
  ink: '#2b2f36', grey: '#8d939b', greyL: '#b8bdc4', greyD: '#6d737b',
  sofa: '#9aa1aa', sofaL: '#b4bac2', sofaD: '#7d848d',
  leaf: '#5d9a4a', leafL: '#7fbf5c', leafD: '#3f7a35', leafHi: '#a8db7d', trunk: '#8a6a4a',
  planter: '#f4f4f2', planterD: '#d3d3cf', soil: '#6a5440',
  screen: '#1f2228', screenOn: '#7cc0f0', screenL: '#d4ecff',
  accent: '#e8e8e6', paper: '#ffffff', mug: '#f0f0ee'
}

// ---------------------------------------------------------------- floors
function floor(ctx, map, kind, x, y) {
  const px = x * T
  const py = y * T
  if (kind === 'w') {
    // wide pale-oak boards, long and calm
    for (let j = 0; j < 2; j++) {
      const row = y * 2 + j
      const k = hash(row, (x + (row % 3)) >> 2)
      r(ctx, px, py + j * 16, T, 16, K.oak[Math.floor(k * 3)])
      r(ctx, px, py + j * 16 + 15, T, 1, K.oakSeam)
      if ((x + row * 3) % 4 === 0) r(ctx, px, py + j * 16, 1, 15, K.oakSeam)
      if (hash(x, row) < 0.4) r(ctx, px + 6 + (k * 14 | 0), py + j * 16 + 6, 10, 1, mix(K.oak[0], '#ffffff', 0.25))
    }
  } else if (kind === '=') {
    // a soft wool area rug, a pale tint of the company colour
    const base = mix(hexOk(map.color), '#eeeeea', 0.92)
    r(ctx, px, py, T, T, base)
    const g = map.grid
    const edge = (dx, dy) => g[y + dy]?.[x + dx] !== '='
    const e = mix(base, '#000000', 0.06)
    if (edge(0, -1)) r(ctx, px, py, T, 2, e)
    if (edge(0, 1)) r(ctx, px, py + T - 2, T, 2, e)
    if (edge(-1, 0)) r(ctx, px, py, 2, T, e)
    if (edge(1, 0)) r(ctx, px + T - 2, py, 2, T, e)
  } else {
    // large pale stone slabs, two to a tile, barely visible joints
    const k = hash(x, y)
    r(ctx, px, py, T, T, K.stone[(x + y) % 2])
    r(ctx, px, py, T, 1, K.stoneSeam)
    if (x % 2 === 0) r(ctx, px, py, 1, T, K.stoneSeam)
    if (k < 0.3) r(ctx, px + 4 + (k * 50 | 0) % 20, py + 8 + (k * 90 | 0) % 14, 6, 1, K.stoneHi)
  }
  // soft light, no heavy shadows: just a hint under walls
  if (wallAt(map, x, y - 1) && map.grid[y - 1][x] === '#') r(ctx, px, py, T, 2, 'rgba(40,50,60,.08)')
}

// ---------------------------------------------------------------- walls
// Solid walls are thin white stone; glass walls are clear panes in thin
// silver frames, so the rooms feel open.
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
  // the floor shows through glass
  const fl = (dx, dy) => { const c = map.grid[y + dy]?.[x + dx]; return c && !isWall(c) ? c : null }
  const under = fl(0, 1) || fl(0, -1) || fl(1, 0) || fl(-1, 0) || '.'
  if (glass) {
    floor(ctx, map, under === 'd' || under === 'O' || under === '1' ? '.' : under, x, y)
    if (vertical) {
      r(ctx, px + 13, py, 6, T, K.glassD)
      r(ctx, px + 14, py, 4, T, K.glass)
      r(ctx, px + 15, py + ((y * 9) % 18), 1, 10, K.glassL)
      if (y % 3 === 0) r(ctx, px + 12, py, 8, 2, K.frame)
    } else if (face) {
      // a tall pane seen from inside the room: mostly clear
      r(ctx, px, py + 8, T, 2, K.frame)
      r(ctx, px, py + 10, T, 20, 'rgba(191,225,238,.55)')
      r(ctx, px + 3 + ((x * 7) % 14), py + 12, 2, 14, 'rgba(255,255,255,.8)')
      r(ctx, px + 8 + ((x * 7) % 14), py + 12, 1, 8, 'rgba(255,255,255,.7)')
      if (x % 3 === 0) r(ctx, px, py + 8, 2, 22, K.frame)
      r(ctx, px, py + 29, T, 3, K.frameD)
    } else {
      r(ctx, px, py + 13, T, 6, K.glassD)
      r(ctx, px, py + 14, T, 4, K.glass)
      r(ctx, px + ((x * 11) % 22), py + 15, 8, 1, K.glassL)
      if (x % 3 === 0) r(ctx, px, py + 12, 2, 8, K.frame)
    }
    return
  }
  // white stone wall: a thin slab, mostly floor around it
  const thick = 10
  floor(ctx, map, under === 'd' || under === 'O' || under === '1' ? '.' : under, x, y)
  const cx = px + (T - thick) / 2
  const cy = py + (T - thick) / 2
  if (L || R || !vertical) r(ctx, L ? px : cx, cy, (L ? (T + thick) / 2 : 0) + (R ? (T - thick) / 2 + (L ? 0 : thick) : (L ? 0 : thick)), thick, K.wallTop)
  if (U || D || vertical) r(ctx, cx, U ? py : cy, thick, (U ? (T + thick) / 2 : 0) + (D ? (T - thick) / 2 + (U ? 0 : thick) : (U ? 0 : thick)), K.wallTop)
  if (!L && !R && !U && !D) r(ctx, cx, cy, thick, thick, K.wallTop)
  // crisp edges
  if (L || R || !vertical) { r(ctx, L ? px : cx, cy + thick - 1, L && R ? T : (L ? (T + thick) / 2 : (R ? (T + thick) / 2 : thick)), 1, K.wallLine) }
  if (face) { r(ctx, L ? px : cx, cy + thick, L && R ? T : (L ? (T + thick) / 2 : (R ? (T + thick) / 2 : thick)), 6, K.wallSide); r(ctx, L ? px : cx, cy + thick + 6, L && R ? T : (L ? (T + thick) / 2 : (R ? (T + thick) / 2 : thick)), 1, 'rgba(40,50,60,.12)') }
}

function doorway(ctx, map, x, y) {
  // open, frameless: a thin brushed-steel threshold
  const px = x * T
  const py = y * T
  const horiz = wallAt(map, x - 1, y) || wallAt(map, x + 1, y)
  if (horiz) r(ctx, px, py + 15, T, 2, K.frame)
  else r(ctx, px + 15, py, 2, T, K.frame)
}

function exitDoor(ctx, map, x, y) {
  // a big glass revolving door
  const px = x * T
  const py = y * T
  floor(ctx, map, '.', x, y)
  const first = map.grid[y][x - 1] !== 'O' && map.grid[y][x - 1] !== '1'
  r(ctx, px, py + 28, T, 4, K.greyL)
  // drawn once the second tile's floor is down, centred on the join
  if (!first) {
    blob(ctx, px, py + 14, 26, 13, K.frame)
    blob(ctx, px, py + 14, 24, 11, K.glass)
    r(ctx, px - 24, py + 13, 48, 2, K.frameD)
    r(ctx, px - 1, py + 3, 2, 22, K.frameD)
    blob(ctx, px, py + 14, 3, 3, K.frameD)
    r(ctx, px - 18, py + 6, 6, 1, K.glassL)
  }
}

// ---------------------------------------------------------------- furniture
function chairSprite(dir) {
  return sprite('gchair' + dir, 16, 18, c => {
    if (dir === 'up') {
      r(c, 3, 0, 10, 6, K.white); r(c, 3, 0, 10, 1, '#ffffff')
      r(c, 2, 6, 12, 6, K.white); r(c, 2, 11, 12, 1, K.wallLine)
      r(c, 3, 12, 1, 5, K.grey); r(c, 12, 12, 1, 5, K.grey)
    } else {
      r(c, 2, 2, 12, 8, K.white); r(c, 3, 3, 10, 1, '#ffffff')
      r(c, 2, 10, 12, 2, K.wallLine)
      r(c, 3, 12, 1, 5, K.grey); r(c, 12, 12, 1, 5, K.grey)
    }
  })
}
function chair(ctx, cx, by, dir = 'down') {
  shadow(ctx, cx, by - 1, 7, 1.5)
  put(ctx, chairSprite(dir), cx - 8, by - 18)
}

// Desks: long pale-oak benches, shared, with slim aluminium laptops.
function desk(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'D'
  const R = g[y][x + 1] === 'D'
  const x0 = px + (L ? 0 : 2)
  const w = T - (L ? 0 : 2) - (R ? 0 : 2)
  shadow(ctx, px + 16, py + 24, 15, 2)
  r(ctx, x0, py + 6, w, 15, K.oakSeam)
  r(ctx, x0, py + 6, w, 13, K.oak[0])
  r(ctx, x0, py + 6, w, 1, mix(K.oak[0], '#ffffff', 0.35))
  if (!L) r(ctx, x0 + 1, py + 21, 2, 6, K.grey)
  if (!R) r(ctx, x0 + w - 3, py + 21, 2, 6, K.grey)
  // slim silver laptop, open
  r(ctx, px + 10, py - 1, 13, 9, K.greyL)
  r(ctx, px + 11, py, 11, 7, K.screen)
  r(ctx, px + 12, py + 1, 9, 5, K.screenOn)
  r(ctx, px + 12, py + 1, 9, 1, K.screenL)
  r(ctx, px + 9, py + 8, 15, 3, '#d6d9dd')
  r(ctx, px + 10, py + 9, 13, 1, '#eceef0')
  const k = hash(x, y)
  if (k < 0.5) { r(ctx, px + (L ? 26 : 3), py + 10, 4, 5, K.mug); r(ctx, px + (L ? 27 : 4), py + 10, 2, 1, '#9b6b3f') }
  else { blob(ctx, px + (L ? 27 : 5), py + 12, 3, 2, K.leafL); r(ctx, px + (L ? 26 : 4), py + 13, 3, 3, K.planter) }
  const below = g[y + 1]?.[x]
  if (below && FLOORS.has(below) && below !== 'O') chair(ctx, px + 16, py + T + 14, 'down')
}

// Tables: one long pale-oak table, rounded ends, white chairs.
function table(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'T'
  const R = g[y][x + 1] === 'T'
  const U = g[y - 1]?.[x] === 'T'
  const D = g[y + 1]?.[x] === 'T'
  const a = L ? 0 : 4
  const b = R ? 0 : 4
  const top = U ? 0 : 6
  const bot = D ? 0 : 6
  if (!D) shadow(ctx, px + 16, py + T - 3, 15, 2)
  r(ctx, px + a, py + top, T - a - b, T - top - bot, K.oak[1])
  if (!U) r(ctx, px + a, py + top, T - a - b, 1, mix(K.oak[0], '#ffffff', 0.35))
  if (!D) r(ctx, px + a, py + T - bot - 2, T - a - b, 2, K.oakSeam)
  if (!L) { r(ctx, px + a - 1, py + top + 1, 1, T - top - bot - 2, K.oak[1]) }
  if (!R) { r(ctx, px + T - b, py + top + 1, 1, T - top - bot - 2, K.oak[1]) }
  const k = hash(x, y)
  if (k < 0.35) { r(ctx, px + 9, py + 10, 13, 8, K.greyL); r(ctx, px + 10, py + 11, 11, 6, K.screenOn) }
  else if (k < 0.55) { r(ctx, px + 13, py + 11, 5, 5, K.mug) }
  const free = ch => ch === '.' || ch === '=' || ch === 'w' || ch === ','
  if (!U && free(g[y - 1]?.[x])) chair(ctx, px + 16, py + 6, 'up')
  if (!D && free(g[y + 1]?.[x])) chair(ctx, px + 16, py + T + 14, 'down')
}

// Sofas: low, square, soft grey.
function sofa(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'S'
  const R = g[y][x + 1] === 'S'
  shadow(ctx, px + 16, py + T - 3, 15, 2)
  const a = L ? 0 : 2
  const w = T - a - (R ? 0 : 2)
  r(ctx, px + a, py + 6, w, 22, K.sofaD)
  r(ctx, px + a, py + 6, w, 7, K.sofa)
  r(ctx, px + a, py + 6, w, 1, K.sofaL)
  r(ctx, px + a + (L ? 0 : 3), py + 13, w - (L ? 0 : 3) - (R ? 0 : 3), 12, K.sofaL)
  r(ctx, px + 16, py + 14, 1, 10, K.sofa)
  if (!L) r(ctx, px + 2, py + 6, 3, 22, K.sofa)
  if (!R) r(ctx, px + T - 5, py + 6, 3, 22, K.sofa)
}

// Counters: white, seamless, with a coffee machine, a fruit bowl, a sink.
function counter(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'K'
  const R = g[y][x + 1] === 'K'
  shadow(ctx, px + 16, py + T - 2, 16, 2)
  const ix = px + (L ? 0 : 1)
  const iw = T - (L ? 0 : 1) - (R ? 0 : 1)
  r(ctx, ix, py + 4, iw, 24, K.white)
  r(ctx, ix, py + 4, iw, 1, '#ffffff')
  r(ctx, ix, py + 18, iw, 1, K.wallLine)
  r(ctx, ix, py + 27, iw, 1, K.wallLine)
  const k = (x * 7 + y) % 5
  if (k === 0) { r(ctx, px + 10, py - 4, 12, 14, '#c9ccd1'); r(ctx, px + 11, py - 3, 10, 5, K.ink); r(ctx, px + 14, py + 4, 4, 4, K.mug) }
  else if (k === 2) { r(ctx, px + 8, py + 7, 16, 8, '#e4e6e8'); r(ctx, px + 9, py + 8, 14, 6, '#d3d7db'); r(ctx, px + 15, py + 3, 2, 5, K.frameD) }
  else if (k === 3) { blob(ctx, px + 16, py + 11, 7, 3, '#e9e9e6'); r(ctx, px + 11, py + 8, 3, 3, '#e05a4f'); r(ctx, px + 15, py + 7, 3, 3, '#7cc15a'); r(ctx, px + 19, py + 8, 3, 3, '#f2c94c') }
}

// Trees: a big round canopy in a round white planter. Small plants: a
// white cylinder with a neat bush.
function plantSprite(tall) {
  const H = tall ? 52 : 28
  const W = tall ? 40 : 22
  return sprite('gplant' + (tall ? 't' : ''), W, H, c => {
    const m = W / 2
    if (tall) {
      blob(c, m, H - 5, 11, 4, K.planterD)
      r(c, m - 11, H - 9, 22, 6, K.planter)
      blob(c, m, H - 9, 11, 3, K.planter)
      blob(c, m, H - 9, 9, 2, K.soil)
      r(c, m - 1, H - 22, 3, 13, K.trunk)
      blob(c, m, 17, 18, 16, K.leafD)
      blob(c, m - 1, 15, 16, 14, K.leaf)
      blob(c, m - 4, 11, 9, 8, K.leafL)
      for (let i = 0; i < 12; i++) r(c, 6 + (i * 11) % 26, 4 + (i * 7) % 24, 2, 2, K.leafHi)
    } else {
      r(c, m - 6, H - 11, 12, 11, K.planter)
      r(c, m + 2, H - 11, 4, 11, K.planterD)
      r(c, m - 6, H - 11, 12, 1, '#ffffff')
      blob(c, m, H - 16, 8, 6, K.leafD)
      blob(c, m - 1, H - 17, 6, 5, K.leaf)
      r(c, m - 3, H - 20, 3, 2, K.leafHi)
    }
  })
}
function plant(ctx, cx, by, tall = false) {
  shadow(ctx, cx, by - 1, tall ? 13 : 7, 2)
  const s = plantSprite(tall)
  put(ctx, s, cx - (tall ? 20 : 11), by - (tall ? 52 : 28))
}

// ---------------------------------------------------------------- decorations
const decor = {
  plant: (ctx, x, y) => plant(ctx, x + 16, y + 30),
  tallplant: (ctx, x, y) => plant(ctx, x + 16, y + 30, true),
  divider: (ctx, x, y) => {
    // a long white planter of grasses
    r(ctx, x + 2, y + 18, 28, 10, K.planter)
    r(ctx, x + 2, y + 18, 28, 1, '#ffffff')
    r(ctx, x + 2, y + 27, 28, 1, K.planterD)
    for (let i = 4; i < 29; i += 2) r(ctx, x + i, y + 8 + (i * 5) % 7, 1, 10 - (i * 5) % 7, i % 4 ? K.leaf : K.leafL)
  },
  bookshelf: (ctx, x, y) => {
    // open white shelving with a few objects
    shadow(ctx, x + 16, y + 29, 13, 2)
    r(ctx, x + 3, y - 10, 26, 39, K.white)
    for (let s = 0; s < 4; s++) r(ctx, x + 3, y - 2 + s * 9, 26, 1, K.wallLine)
    r(ctx, x + 6, y - 8, 3, 6, K.ink); r(ctx, x + 10, y - 7, 2, 5, K.greyL); r(ctx, x + 20, y - 6, 5, 4, K.leaf)
    r(ctx, x + 7, y + 2, 8, 5, K.oak[0]); blob(ctx, x + 22, y + 4, 3, 3, K.greyL)
    r(ctx, x + 5, y + 11, 3, 7, '#e05a4f'); r(ctx, x + 9, y + 12, 2, 6, K.ink); r(ctx, x + 19, y + 13, 7, 5, K.oak[1])
  },
  armchair: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 28, 12, 2)
    r(ctx, x + 5, y + 6, 22, 21, K.sofaD)
    r(ctx, x + 5, y + 6, 22, 6, K.sofa)
    r(ctx, x + 8, y + 12, 16, 12, K.sofaL)
    r(ctx, x + 5, y + 6, 3, 21, K.sofa); r(ctx, x + 24, y + 6, 3, 21, K.sofa)
  },
  coffeetable: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 26, 12, 2)
    blob(ctx, x + 16, y + 17, 12, 7, K.oakSeam)
    blob(ctx, x + 16, y + 16, 12, 7, K.oak[0])
    r(ctx, x + 10, y + 14, 6, 4, K.paper)
    blob(ctx, x + 21, y + 15, 3, 2, K.leafL)
  },
  roundrug: (ctx, x, y) => { blob(ctx, x + 16, y + 16, 30, 22, '#e4e2dc'); blob(ctx, x + 16, y + 16, 28, 20, '#ecebe6') },
  rug: (ctx, x, y) => { r(ctx, x - 16, y - 8, 96, 48, '#e4e2dc'); r(ctx, x - 14, y - 6, 92, 44, '#ecebe6') },
  floorlamp: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 6, 1.5)
    blob(ctx, x + 16, y + 28, 5, 1, K.grey)
    r(ctx, x + 15, y - 6, 1, 34, K.grey)
    blob(ctx, x + 16, y - 8, 7, 3, K.white)
  },
  cabinet: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 12, 2)
    r(ctx, x + 3, y + 2, 26, 27, K.white)
    r(ctx, x + 3, y + 2, 26, 1, '#ffffff')
    r(ctx, x + 16, y + 4, 1, 24, K.wallLine)
    r(ctx, x + 3, y + 28, 26, 1, K.wallLine)
  },
  // a large display wall instead of a clock
  wallart: (ctx, x, y) => {
    r(ctx, x + 3, y + 6, 26, 16, K.ink)
    r(ctx, x + 4, y + 7, 24, 14, '#f2a65a')
    r(ctx, x + 4, y + 14, 24, 7, '#e56f8a')
    blob(ctx, x + 20, y + 11, 3, 3, '#ffe3a8')
  },
  stool: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 27, 6, 1.5)
    blob(ctx, x + 16, y + 14, 6, 4, K.oak[0])
    r(ctx, x + 15, y + 17, 2, 10, K.grey)
    r(ctx, x + 11, y + 26, 10, 1, K.grey)
  },
  roundtable: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 28, 11, 2)
    blob(ctx, x + 16, y + 13, 11, 7, K.white)
    r(ctx, x + 15, y + 19, 2, 9, K.grey)
    r(ctx, x + 14, y + 10, 4, 4, K.mug)
  },
  reception: (ctx, x, y) => {
    // one long white stone desk with rounded ends
    shadow(ctx, x + 48, y + 28, 46, 2)
    r(ctx, x + 6, y + 6, 84, 20, K.white)
    blob(ctx, x + 6, y + 16, 6, 10, K.white)
    blob(ctx, x + 90, y + 16, 6, 10, K.white)
    r(ctx, x + 2, y + 25, 92, 1, K.wallLine)
    r(ctx, x + 40, y + 1, 16, 9, K.greyL); r(ctx, x + 41, y + 2, 14, 6, K.screenOn)
    r(ctx, x + 70, y + 8, 10, 6, K.oak[0])
  },
  cooler: (ctx, x, y) => { shadow(ctx, x + 16, y + 29, 7, 1.5); r(ctx, x + 10, y + 2, 12, 27, K.white); r(ctx, x + 12, y + 6, 8, 6, K.glass); r(ctx, x + 14, y + 16, 4, 3, K.frameD) },
  vending: (ctx, x, y) => { shadow(ctx, x + 16, y + 29, 13, 2); r(ctx, x + 3, y - 10, 26, 39, K.white); r(ctx, x + 5, y - 8, 22, 24, K.glass); for (let j = 0; j < 4; j++) r(ctx, x + 7, y - 6 + j * 6, 18, 3, ['#e05a4f', '#7cc15a', '#f2c94c', '#5b8def'][j]) },
  fridge: (ctx, x, y) => { shadow(ctx, x + 16, y + 29, 12, 2); r(ctx, x + 4, y - 10, 24, 39, K.white); r(ctx, x + 4, y + 4, 24, 1, K.wallLine); r(ctx, x + 23, y - 6, 1, 8, K.grey); r(ctx, x + 23, y + 8, 1, 10, K.grey) },
  clock: (ctx, x, y) => { blob(ctx, x + 16, y + 14, 9, 9, K.white); blob(ctx, x + 16, y + 14, 8, 8, '#f6f6f4'); r(ctx, x + 16, y + 8, 1, 6, K.ink); r(ctx, x + 16, y + 14, 5, 1, K.ink) }
}

export default {
  id: 'glass',
  floor, wall, doorway, exitDoor, desk, table, sofa, counter, plant, chair, decor
}
