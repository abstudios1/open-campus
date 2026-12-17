// "Adventure guild" office style: an original anime look. Bold dark
// outlines, bright flat colours with one hard shadow tone (cel shading),
// timber-framed walls, quest boards, lanterns, barrels and banners.
// Original pixel art drawn in code; not based on any existing show.
import {r, blob, hash, mix, shadow, put, sprite, hexOk} from '../pixel.js'

const T = 32
const isWall = ch => ch === '#' || ch === 'W'
const wallAt = (map, x, y) => isWall(map.grid[y]?.[x])
const FLOORS = new Set(['.', 'w', ',', '=', 'd', 'O', '1'])

const K = {
  ol: '#1a1420',
  plank: ['#e8a15a', '#df964f'], plankS: '#b8703a', plankHi: '#f6c286',
  flag: ['#9fd3c7', '#93c9bd'], flagS: '#6fa89b', flagHi: '#c9efe6',
  beam: '#6b3a2a', beamL: '#8c5038', plaster: '#fff4dc', plasterS: '#f0d9b0',
  roof: '#3fb6c9',
  teal: '#2fb5a8', tealS: '#1f8a80', orange: '#ff8a3d', orangeS: '#d8662a', yellow: '#ffd23f', yellowS: '#e0a920',
  pink: '#ff5d8f', pinkS: '#d23f6e', purple: '#7c5cff', purpleS: '#5a3fd0', red: '#e8453c', redS: '#b5302a',
  wood: '#c8783f', woodS: '#9a5428', woodHi: '#e99a5a', dark: '#4a2a20',
  paper: '#fffaf0', paperS: '#e9dcc0',
  leaf: '#4cd068', leafS: '#2f9e4a', leafHi: '#a6f28a',
  glass: '#7fe0ff', glassHi: '#e6fbff', crystal: '#b98cff', crystalHi: '#f0e3ff',
  metal: '#a9b4c2', metalS: '#7a8698'
}
// a filled shape with a bold outline
const ob = (ctx, x, y, w, h, fill) => { r(ctx, x, y, w, h, K.ol); r(ctx, x + 1, y + 1, w - 2, h - 2, fill) }

// ---------------------------------------------------------------- floors
function floor(ctx, map, kind, x, y) {
  const px = x * T
  const py = y * T
  if (kind === 'w' || kind === '.') {
    // chunky planks with bold seams and a bright highlight
    for (let j = 0; j < 4; j++) {
      const row = y * 4 + j
      r(ctx, px, py + j * 8, T, 8, K.plank[(row + (x >> 1)) % 2])
      r(ctx, px, py + j * 8 + 7, T, 1, K.ol)
      r(ctx, px, py + j * 8 + 6, T, 1, K.plankS)
      r(ctx, px + 2, py + j * 8 + 1, 6, 1, K.plankHi)
      if ((x * 3 + row) % 4 === 0) { r(ctx, px + 20, py + j * 8, 1, 7, K.ol); r(ctx, px + 23, py + j * 8 + 3, 1, 1, K.dark); r(ctx, px + 26, py + j * 8 + 3, 1, 1, K.dark) }
    }
  } else if (kind === '=') {
    // a guild banner rug: company colour, bold border, a big star emblem
    const base = hexOk(map.color)
    const g = map.grid
    const edge = (dx, dy) => g[y + dy]?.[x + dx] !== '='
    r(ctx, px, py, T, T, base)
    r(ctx, px, py + 20, T, 12, mix(base, '#000000', 0.22))
    if (edge(0, -1)) { r(ctx, px, py, T, 4, K.yellow); r(ctx, px, py + 4, T, 1, K.ol) }
    if (edge(0, 1)) { r(ctx, px, py + T - 4, T, 4, K.yellow); r(ctx, px, py + T - 5, T, 1, K.ol) }
    if (edge(-1, 0)) { r(ctx, px, py, 4, T, K.yellow); r(ctx, px + 4, py, 1, T, K.ol) }
    if (edge(1, 0)) { r(ctx, px + T - 4, py, 4, T, K.yellow); r(ctx, px + T - 5, py, 1, T, K.ol) }
    if ((x + y * 2) % 4 === 0) { // little four-point star
      r(ctx, px + 15, py + 9, 2, 14, K.yellow); r(ctx, px + 9, py + 15, 14, 2, K.yellow); r(ctx, px + 13, py + 13, 6, 6, K.yellow); r(ctx, px + 15, py + 15, 2, 2, K.ol)
    }
  } else {
    // bright flagstones with outlines, like a courtyard
    r(ctx, px, py, T, T, K.ol)
    const off = (y % 2) * 8
    for (let j = 0; j < 2; j++) for (let i = -1; i < 2; i++) {
      const sx = px + i * 16 + (j ? off : 0)
      const c = K.flag[(hash(x * 2 + i, y * 2 + j) * 2) | 0]
      const x0 = Math.max(px, sx + 1)
      const x1 = Math.min(px + T, sx + 16)
      if (x1 <= x0) continue
      r(ctx, x0, py + j * 16 + 1, x1 - x0, 14, c)
      r(ctx, x0, py + j * 16 + 12, x1 - x0, 3, K.flagS)
      r(ctx, x0 + 1, py + j * 16 + 2, Math.min(4, x1 - x0 - 1), 1, K.flagHi)
    }
  }
  if (wallAt(map, x, y - 1)) r(ctx, px, py, T, 5, 'rgba(26,20,32,.35)')
}

// ---------------------------------------------------------------- walls
// Timber-framed walls: cream plaster between dark beams; windows are round
// with bright glass.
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
  const topH = face ? 12 : T
  // top: a thick roof-tile ridge in teal
  r(ctx, px, py, T, topH, K.ol)
  r(ctx, px + (L ? 0 : 1), py + (U ? 0 : 1), T - (L ? 0 : 1) - (R ? 0 : 1), topH - (U ? 0 : 1) - (face || D ? 0 : 1), K.roof)
  for (let j = 4; j < topH; j += 6) r(ctx, px, py + j, T, 1, '#2a8a9a')
  for (let i = (y % 2) * 4; i < T; i += 8) r(ctx, px + i, py + 1, 3, Math.min(topH - 2, 2), '#8fe3ef')
  if (vertical && glass) { ob(ctx, px + 9, py + 6, 14, 20, K.glass); r(ctx, px + 12, py + 9, 3, 6, K.glassHi) }
  if (face) {
    // plaster face with timber beams
    r(ctx, px, py + 12, T, 20, K.plaster)
    r(ctx, px, py + 26, T, 6, K.plasterS)
    r(ctx, px, py + 12, T, 2, K.beam)
    r(ctx, px, py + 29, T, 3, K.beam)
    r(ctx, px, py + 31, T, 1, K.ol)
    if (!L) r(ctx, px, py + 12, 3, 20, K.beam)
    if (!R) r(ctx, px + T - 3, py + 12, 3, 20, K.beam)
    if (glass) {
      // a round window
      blob(ctx, px + 16, py + 20, 7, 6, K.ol)
      blob(ctx, px + 16, py + 20, 6, 5, K.beamL)
      blob(ctx, px + 16, py + 20, 4, 4, K.glass)
      r(ctx, px + 13, py + 17, 2, 2, K.glassHi)
      r(ctx, px + 15, py + 16, 1, 9, K.beam); r(ctx, px + 12, py + 20, 9, 1, K.beam)
    } else {
      if (x % 3 === 0) { r(ctx, px + 15, py + 12, 3, 17, K.beam) }
      else if (x % 3 === 1) { // diagonal brace
        for (let i = 0; i < 14; i++) r(ctx, px + 4 + i * 2, py + 27 - i, 2, 2, K.beam)
      } else if ((x + y) % 2 === 0) { // a small pennant banner
        r(ctx, px + 9, py + 14, 14, 2, K.ol)
        for (let i = 0; i < 6; i++) r(ctx, px + 10 + i, py + 16 + i, 12 - i * 2, 1, [K.pink, K.teal, K.orange][x % 3])
      }
    }
  }
}

function doorway(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const horiz = wallAt(map, x - 1, y) || wallAt(map, x + 1, y)
  if (horiz) {
    ob(ctx, px, py + 24, T, 7, K.woodS)
    if (wallAt(map, x - 1, y)) ob(ctx, px, py, 5, T, K.beam)
    if (wallAt(map, x + 1, y)) ob(ctx, px + T - 5, py, 5, T, K.beam)
  } else {
    ob(ctx, px, py, 6, T, K.woodS)
  }
}

function exitDoor(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  floor(ctx, map, 'w', x, y)
  const first = map.grid[y][x - 1] !== 'O' && map.grid[y][x - 1] !== '1'
  ob(ctx, px, py, T, 24, K.beam)
  ob(ctx, px + (first ? 3 : 0), py + 3, T - 3, 20, K.red)
  r(ctx, px + (first ? 4 : 1), py + 18, T - 5, 4, K.redS)
  for (let j = 7; j < 20; j += 6) r(ctx, px + (first ? 4 : 1), py + j, T - 5, 1, K.ol)
  ob(ctx, first ? px + T - 7 : px + 3, py + 10, 4, 4, K.yellow)
  ob(ctx, px, py + 24, T, 8, K.teal)
}

// ---------------------------------------------------------------- furniture
function chairSprite(dir) {
  return sprite('hchair' + dir, 18, 21, c => {
    if (dir === 'up') {
      ob(c, 2, 0, 14, 9, K.wood); r(c, 3, 1, 12, 2, K.woodHi)
      ob(c, 1, 8, 16, 7, K.orange); r(c, 2, 12, 14, 2, K.orangeS)
      r(c, 2, 15, 3, 6, K.ol); r(c, 13, 15, 3, 6, K.ol); r(c, 3, 15, 1, 5, K.woodS); r(c, 14, 15, 1, 5, K.woodS)
    } else {
      ob(c, 2, 1, 14, 12, K.wood); r(c, 3, 2, 12, 2, K.woodHi); r(c, 3, 9, 12, 3, K.woodS)
      ob(c, 6, 4, 6, 5, K.orange)
      ob(c, 1, 12, 16, 4, K.orangeS)
      r(c, 2, 16, 3, 5, K.ol); r(c, 13, 16, 3, 5, K.ol)
    }
  })
}
function chair(ctx, cx, by, dir = 'down') {
  shadow(ctx, cx, by - 1, 8)
  put(ctx, chairSprite(dir), cx - 9, by - 21)
}

// Desks: chunky wood with a scroll, a glowing crystal and a map.
function desk(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'D'
  const R = g[y][x + 1] === 'D'
  const x0 = px + (L ? 0 : 1)
  const w = T - (L ? 0 : 1) - (R ? 0 : 1)
  shadow(ctx, px + 16, py + 30, 15)
  r(ctx, x0, py + 5, w, 24, K.ol)
  r(ctx, x0 + (L ? 0 : 1), py + 6, w - (L ? 0 : 1) - (R ? 0 : 1), 14, K.wood)
  r(ctx, x0 + (L ? 0 : 1), py + 6, w - (L ? 0 : 1) - (R ? 0 : 1), 2, K.woodHi)
  r(ctx, x0 + (L ? 0 : 1), py + 20, w - (L ? 0 : 1) - (R ? 0 : 1), 8, K.woodS)
  r(ctx, x0 + (L ? 0 : 1), py + 20, w - (L ? 0 : 1) - (R ? 0 : 1), 1, K.ol)
  ob(ctx, px + 12, py + 21, 8, 5, K.yellow)
  // a glowing crystal ball on a stand (their "computer")
  r(ctx, px + 11, py + 8, 10, 4, K.ol); r(ctx, px + 12, py + 9, 8, 2, K.beamL)
  blob(ctx, px + 16, py + 3, 7, 7, K.ol)
  blob(ctx, px + 16, py + 3, 6, 6, K.crystal)
  blob(ctx, px + 15, py + 2, 3, 3, K.crystalHi)
  r(ctx, px + 13, py, 2, 2, '#ffffff')
  const k = hash(x, y)
  if (k < 0.5) { ob(ctx, px + (L ? 23 : 2), py + 9, 8, 9, K.paper); r(ctx, px + (L ? 24 : 3), py + 11, 6, 1, K.red); r(ctx, px + (L ? 24 : 3), py + 13, 4, 1, K.teal); r(ctx, px + (L ? 27 : 6), py + 14, 2, 2, K.red) } // map
  else { ob(ctx, px + (L ? 22 : 2), py + 11, 9, 5, K.paperS); ob(ctx, px + (L ? 21 : 1), py + 10, 3, 7, K.beamL); ob(ctx, px + (L ? 29 : 9), py + 10, 3, 7, K.beamL) } // scroll
  const below = g[y + 1]?.[x]
  if (below && FLOORS.has(below) && below !== 'O') chair(ctx, px + 16, py + T + 18, 'down')
}

// Tables: the quest table, with a big map, dice and a sword.
function table(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'T'
  const R = g[y][x + 1] === 'T'
  const U = g[y - 1]?.[x] === 'T'
  const D = g[y + 1]?.[x] === 'T'
  const a = L ? 0 : 2
  const b = R ? 0 : 2
  const top = U ? 0 : 4
  const bot = D ? 0 : 6
  if (!D) shadow(ctx, px + 16, py + T - 2, 15)
  r(ctx, px + a, py + top, T - a - b, T - top - bot, K.ol)
  r(ctx, px + a + (L ? 0 : 1), py + top + (U ? 0 : 1), T - a - b - (L ? 0 : 1) - (R ? 0 : 1), T - top - bot - (U ? 0 : 1) - (D ? 0 : 1), K.wood)
  if (!D) { r(ctx, px + a + (L ? 0 : 1), py + T - bot - 6, T - a - b - (L ? 0 : 1) - (R ? 0 : 1), 5, K.woodS) }
  if (!U) r(ctx, px + a + 1, py + top + 1, T - a - b - 2, 2, K.woodHi)
  // a big parchment map spread across the middle tiles
  if ((U || D) || (L && R)) {
    r(ctx, px + (L ? 0 : 5), py + (U ? 0 : 7), T - (L ? 0 : 5) - (R ? 0 : 5), T - (U ? 0 : 7) - (D ? 0 : 12), K.paperS)
    if (hash(x, y) < 0.5) { r(ctx, px + 8, py + 12, 6, 1, K.red); r(ctx, px + 14, py + 12, 1, 5, K.red); ob(ctx, px + 18, py + 10, 4, 4, K.red) }
    else { blob(ctx, px + 14, py + 14, 5, 3, K.teal); r(ctx, px + 20, py + 9, 3, 3, K.leafS) }
  }
  const k = hash(y, x)
  if (k < 0.2) { ob(ctx, px + 22, py + 10, 6, 6, K.paper); r(ctx, px + 24, py + 12, 2, 2, K.ol) } // a die
  const free = ch => ch === '.' || ch === '=' || ch === 'w' || ch === ','
  if (!U && free(g[y - 1]?.[x])) chair(ctx, px + 16, py + 5, 'up')
  if (!D && free(g[y + 1]?.[x])) chair(ctx, px + 16, py + T + 18, 'down')
}

// Sofas: a wooden bench with big bright cushions.
function sofa(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'S'
  const R = g[y][x + 1] === 'S'
  shadow(ctx, px + 16, py + T - 1, 15)
  r(ctx, px + (L ? 0 : 1), py + 2, T - (L ? 0 : 1) - (R ? 0 : 1), 27, K.ol)
  r(ctx, px + (L ? 0 : 2), py + 3, T - (L ? 0 : 2) - (R ? 0 : 2), 9, K.wood)
  r(ctx, px + (L ? 0 : 2), py + 3, T - (L ? 0 : 2) - (R ? 0 : 2), 2, K.woodHi)
  r(ctx, px + (L ? 0 : 2), py + 12, T - (L ? 0 : 2) - (R ? 0 : 2), 16, K.woodS)
  const c = [K.pink, K.teal, K.yellow, K.purple][(x + y) % 4]
  ob(ctx, px + 4, py + 11, 24, 13, c)
  r(ctx, px + 5, py + 19, 22, 4, mix(c, '#000000', 0.2))
  r(ctx, px + 6, py + 13, 6, 2, '#ffffff')
}

// Counters: a tavern bar with mugs, a barrel tap and a fruit basket.
function counter(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'K'
  const R = g[y][x + 1] === 'K'
  shadow(ctx, px + 16, py + T - 1, 16)
  r(ctx, px, py + 3, T, 27, K.ol)
  r(ctx, px + (L ? 0 : 1), py + 4, T - (L ? 0 : 1) - (R ? 0 : 1), 10, K.woodHi)
  r(ctx, px + (L ? 0 : 1), py + 14, T - (L ? 0 : 1) - (R ? 0 : 1), 15, K.wood)
  r(ctx, px, py + 14, T, 1, K.ol)
  for (let i = 4; i < T; i += 10) r(ctx, px + i, py + 15, 1, 14, K.woodS)
  const k = (x * 7 + y) % 4
  if (k === 0) { ob(ctx, px + 8, py - 6, 16, 18, K.wood); r(ctx, px + 9, py - 1, 14, 2, K.metal); r(ctx, px + 9, py + 6, 14, 2, K.metal); ob(ctx, px + 14, py + 8, 4, 4, K.yellow) } // barrel
  else if (k === 1) { for (const i of [6, 18]) { ob(ctx, px + i, py + 4, 8, 9, K.paper); r(ctx, px + i + 1, py + 4, 6, 2, '#ffffff'); ob(ctx, px + i + 7, py + 6, 3, 5, K.paper) } } // mugs
  else if (k === 2) { ob(ctx, px + 7, py + 6, 18, 7, K.beamL); ob(ctx, px + 9, py + 2, 5, 5, K.red); ob(ctx, px + 14, py + 1, 5, 5, K.yellow); ob(ctx, px + 19, py + 3, 5, 5, K.leaf) } // fruit
}

// Plants: big cartoon leaves with bold outlines.
function plantSprite(tall) {
  const H = tall ? 44 : 30
  return sprite('hplant' + (tall ? 't' : ''), 26, H, c => {
    ob(c, 7, H - 11, 12, 11, K.orange)
    r(c, 8, H - 4, 10, 3, K.orangeS)
    ob(c, 6, H - 12, 14, 3, K.orangeS)
    const leaf = (cx, cy, rx, ry, col) => { blob(c, cx, cy, rx + 1, ry + 1, K.ol); blob(c, cx, cy, rx, ry, col) }
    if (tall) {
      leaf(13, 9, 7, 8, K.leafS); leaf(7, 18, 6, 6, K.leaf); leaf(19, 17, 6, 6, K.leaf); leaf(13, 24, 6, 5, K.leafS)
      leaf(12, 8, 4, 4, K.leaf); r(c, 10, 5, 3, 2, K.leafHi); r(c, 5, 15, 2, 2, K.leafHi)
    } else {
      leaf(8, H - 18, 5, 5, K.leafS); leaf(18, H - 18, 5, 5, K.leafS); leaf(13, H - 22, 5, 6, K.leaf)
      r(c, 11, H - 25, 3, 2, K.leafHi)
    }
  })
}
function plant(ctx, cx, by, tall = false) {
  shadow(ctx, cx, by - 1, 9)
  put(ctx, plantSprite(tall), cx - 13, by - (tall ? 44 : 30))
}

// ---------------------------------------------------------------- decorations
const decor = {
  plant: (ctx, x, y) => plant(ctx, x + 16, y + 30),
  tallplant: (ctx, x, y) => plant(ctx, x + 16, y + 30, true),
  // a quest board with pinned notices
  wallart: (ctx, x, y) => {
    ob(ctx, x + 2, y + 3, 28, 22, K.beam)
    r(ctx, x + 4, y + 5, 24, 18, K.woodS)
    for (const [i, j, c] of [[5, 6, K.paper], [16, 7, K.yellow], [8, 14, K.pink], [19, 15, K.paper]]) { ob(ctx, x + i, y + j, 8, 7, c); r(ctx, x + i + 3, y + j + 1, 2, 2, K.red) }
  },
  whiteboard: (ctx, x, y) => {
    ob(ctx, x + 1, y + 2, 30, 24, K.beam)
    r(ctx, x + 3, y + 4, 26, 20, '#2f4a3a') // chalkboard
    r(ctx, x + 6, y + 8, 12, 1, '#e8f5e0'); r(ctx, x + 6, y + 12, 16, 1, '#e8f5e0'); r(ctx, x + 6, y + 16, 9, 1, K.yellow)
  },
  bookshelf: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 14)
    ob(ctx, x + 2, y - 12, 28, 41, K.beam)
    r(ctx, x + 4, y - 10, 24, 37, K.dark)
    const books = [K.red, K.teal, K.yellow, K.purple, K.orange, K.pink, K.leaf]
    for (let s = 0; s < 4; s++) {
      const sy = y - 10 + s * 9
      for (let i = 0; i < 6; i++) { const h = 7 - (i * 3 + s) % 3; r(ctx, x + 4 + i * 4, sy + 8 - h, 3, h, books[(i + s * 2) % 7]); r(ctx, x + 4 + i * 4, sy + 8 - h, 3, 1, K.ol) }
      r(ctx, x + 4, sy + 8, 24, 1, K.ol)
    }
  },
  armchair: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 13)
    ob(ctx, x + 3, y + 2, 26, 27, K.purple)
    r(ctx, x + 4, y + 3, 24, 3, '#a48cff')
    ob(ctx, x + 8, y + 12, 16, 13, '#a48cff')
    r(ctx, x + 4, y + 22, 24, 6, K.purpleS)
    ob(ctx, x + 3, y + 10, 6, 18, K.purple); ob(ctx, x + 23, y + 10, 6, 18, K.purple)
  },
  coffeetable: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 27, 13)
    ob(ctx, x + 3, y + 10, 26, 16, K.wood)
    r(ctx, x + 4, y + 20, 24, 5, K.woodS)
    ob(ctx, x + 7, y + 12, 8, 6, K.paper)
    ob(ctx, x + 18, y + 11, 7, 7, K.crystal); r(ctx, x + 19, y + 12, 2, 2, '#ffffff')
  },
  roundrug: (ctx, x, y) => { blob(ctx, x + 16, y + 16, 30, 22, K.ol); blob(ctx, x + 16, y + 16, 29, 21, K.teal); blob(ctx, x + 16, y + 16, 22, 15, K.yellow); blob(ctx, x + 16, y + 16, 20, 13, K.teal) },
  rug: (ctx, x, y) => { r(ctx, x - 16, y - 8, 96, 48, K.ol); r(ctx, x - 15, y - 7, 94, 46, K.pink); r(ctx, x - 10, y - 2, 84, 36, K.yellow); r(ctx, x - 8, y, 80, 32, K.pink) },
  // a hanging-style lantern on a post
  floorlamp: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 6)
    r(ctx, x + 14, y - 2, 4, 31, K.ol); r(ctx, x + 15, y - 2, 2, 30, K.beamL)
    ob(ctx, x + 9, y - 14, 14, 14, K.yellow)
    r(ctx, x + 11, y - 12, 10, 10, '#fff3a0')
    r(ctx, x + 8, y - 15, 16, 3, K.ol)
  },
  // a treasure chest
  cabinet: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 13)
    ob(ctx, x + 3, y + 8, 26, 21, K.wood)
    ob(ctx, x + 3, y + 4, 26, 9, K.woodHi)
    r(ctx, x + 4, y + 13, 24, 2, K.ol)
    r(ctx, x + 8, y + 4, 3, 25, K.yellowS); r(ctx, x + 21, y + 4, 3, 25, K.yellowS)
    ob(ctx, x + 13, y + 11, 6, 7, K.yellow)
  },
  // a water barrel instead of a cooler
  cooler: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 10)
    ob(ctx, x + 6, y + 4, 20, 25, K.wood)
    r(ctx, x + 7, y + 9, 18, 2, K.metal); r(ctx, x + 7, y + 21, 18, 2, K.metal)
    blob(ctx, x + 16, y + 5, 9, 3, K.ol); blob(ctx, x + 16, y + 5, 8, 2, K.glass)
  },
  // a potion shelf instead of a vending machine
  vending: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 14)
    ob(ctx, x + 2, y - 12, 28, 41, K.beam)
    r(ctx, x + 4, y - 10, 24, 37, K.dark)
    const cols = [K.pink, K.teal, K.yellow, K.purple, K.leaf, K.orange]
    for (let s = 0; s < 4; s++) { for (let i = 0; i < 3; i++) { const c = cols[(i + s * 2) % 6]; ob(ctx, x + 5 + i * 8, y - 8 + s * 9, 6, 7, c); r(ctx, x + 7 + i * 8, y - 9 + s * 9, 2, 2, K.paperS) } r(ctx, x + 4, y - 1 + s * 9, 24, 1, K.ol) }
  },
  fridge: (ctx, x, y) => decor.cabinet(ctx, x, y),
  divider: (ctx, x, y) => {
    // a row of crates with plants
    ob(ctx, x + 2, y + 16, 28, 13, K.wood)
    r(ctx, x + 3, y + 22, 26, 1, K.woodS)
    blob(ctx, x + 9, y + 13, 6, 5, K.ol); blob(ctx, x + 9, y + 13, 5, 4, K.leaf)
    blob(ctx, x + 22, y + 12, 6, 6, K.ol); blob(ctx, x + 22, y + 12, 5, 5, K.leafS)
  },
  stool: (ctx, x, y) => chair(ctx, x + 16, y + 28, 'up'),
  roundtable: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 28, 12)
    ob(ctx, x + 4, y + 6, 24, 18, K.wood)
    r(ctx, x + 5, y + 18, 22, 5, K.woodS)
    ob(ctx, x + 12, y + 8, 8, 8, K.paper); r(ctx, x + 13, y + 8, 6, 2, '#ffffff')
  },
  reception: (ctx, x, y) => {
    // the guild's front desk: a long counter with a bell and a sign
    shadow(ctx, x + 48, y + 30, 46)
    r(ctx, x + 1, y + 5, 94, 25, K.ol)
    r(ctx, x + 2, y + 6, 92, 8, K.woodHi)
    r(ctx, x + 2, y + 14, 92, 15, K.wood)
    r(ctx, x + 1, y + 14, 94, 1, K.ol)
    for (let i = 8; i < 92; i += 16) ob(ctx, x + i, y + 17, 10, 9, K.woodS)
    ob(ctx, x + 60, y + 1, 9, 7, K.yellow); r(ctx, x + 63, y - 1, 3, 2, K.ol) // bell
    ob(ctx, x + 22, y - 10, 30, 14, K.teal); r(ctx, x + 25, y - 6, 24, 2, K.paper); r(ctx, x + 25, y - 2, 16, 1, K.paper) // sign
  },
  clock: (ctx, x, y) => { blob(ctx, x + 16, y + 14, 9, 9, K.ol); blob(ctx, x + 16, y + 14, 8, 8, K.yellow); blob(ctx, x + 16, y + 14, 6, 6, K.paper); r(ctx, x + 16, y + 9, 1, 5, K.ol); r(ctx, x + 16, y + 14, 4, 1, K.ol) }
}

export default {
  id: 'guild',
  floor, wall, doorway, exitDoor, desk, table, sofa, counter, plant, chair, decor
}
