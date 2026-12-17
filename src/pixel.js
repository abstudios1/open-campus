// "Pixel office" look: detailed pixel art seen from above at a slight angle,
// like a classic top-down game. Navy walls with glass windows, wood, carpet
// and tile floors, outlined furniture and people.
//
// Everything is drawn with code at 1 picture pixel per world pixel (32 per
// tile), with no image files to download. render.js paints a map once into a
// small picture and the game scales it up with crisp (non-blurred) pixels.
//
// All colours live in PX below: change them to restyle the whole world.
import {ITEMS} from './decor-items.js'

const T = 32

export const PX = {
  ol: '#1b2131', // outline round people and furniture
  // walls
  navy: '#2c3f5f', navyL: '#3e5680', navyD: '#1f2c44', navyHi: '#5d79a8', face: '#263754',
  glass: '#7fd3ea', glassL: '#c4f1fb', glassD: '#4aa3c2',
  // floors
  wood: ['#9a6640', '#8f5d39', '#a56f46'], woodSeam: '#6b4125', woodGrain: '#835532',
  carpet: ['#5f6a7b', '#5a6575'], carpetDot: '#6b7789', carpetDark: '#545e6d',
  tile: ['#ebe8e1', '#e5e1d9'], grout: '#cfcac0', tileHi: '#f6f4ef',
  // furniture
  desk: '#bb8550', deskL: '#cf9a63', deskD: '#8a5a31', deskFront: '#7a4e2a',
  metal: '#8f98a9', metalL: '#c5cbd6', metalD: '#5e6778', dark: '#2a2f3c',
  screen: '#1d2433', screenOn: '#4fa9e6', screenL: '#a6dcff', screenUi: '#e8f6ff',
  chair: '#2d3e62', chairL: '#40598a', chairD: '#1f2b45',
  sofa: '#2f4b7d', sofaL: '#4265a1', sofaD: '#223860',
  leaf: '#3e8c3c', leafL: '#5fb04a', leafD: '#2a652b', leafHi: '#93d46a',
  pot: '#e3e0d9', potD: '#b0aba1', soil: '#5a4030',
  counterTop: '#eeece8', counterFront: '#39404f', counterLine: '#4b5466',
  paper: '#fbfbf8', red: '#d9534f', yellow: '#f2c94c', green: '#4cbf6b',
  // outdoors
  grass: ['#7cc35d', '#76bd57'], grassD: '#5fa647', grassL: '#9ad673',
  road: '#4d525e', roadL: '#565b68', roadD: '#444954', lane: '#eef0f2', kerb: '#9ba2ad',
  pave: ['#cfd3da', '#c8ccd4'], paveLine: '#b2b8c2',
  trunk: '#7a5032', water: '#5ab8e6', waterL: '#a9e3fb', stone: '#b8bcc6', stoneD: '#8e94a0',
  roof: '#8b93a2', roofL: '#a3aab7', roofD: '#6e7584'
}
let C = PX
export function usePalette(p) { C = p }

// Office styles (src/styles/*.js) swap the SHAPES of walls, floors and
// furniture, not just their colours. Set while one map is painted.
let STYLE = null
export function useStyle(s) { STYLE = s || null }
export const currentStyle = () => STYLE
export const pal = () => C

// ---------------------------------------------------------------- helpers
export function r(ctx, x, y, w, h, c) {
  ctx.fillStyle = c
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}
// A pixel "ellipse": rows of rectangles, no blurry edges.
export function blob(ctx, cx, cy, rx, ry, c) {
  ctx.fillStyle = c
  for (let j = -ry; j <= ry; j++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j / (ry + 0.5)) ** 2)))
    ctx.fillRect(Math.round(cx - w), Math.round(cy + j), w * 2, 1)
  }
}
export function hash(a, b) {
  let h = (a * 374761393 + b * 668265263) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
  return (h & 0xffff) / 0xffff
}
export function mix(a, b, t) {
  const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16))
  const A = p(a)
  const B = p(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
export const hexOk = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#4f6bff')

// Small pictures (people, plants, chairs…) are drawn once into their own
// canvas, given a 1-pixel dark outline, and reused.
const sprites = new Map()
export function sprite(key, w, h, draw, outline = true) {
  if (STYLE) key = STYLE.id + '|' + key
  let c = sprites.get(key)
  if (c) return c
  if (sprites.size > 600) sprites.clear()
  c = document.createElement('canvas')
  c.width = w + 2
  c.height = h + 2
  const x = c.getContext('2d')
  x.translate(1, 1)
  draw(x)
  if (outline) outlineCanvas(c, C.ol)
  sprites.set(key, c)
  return c
}
function outlineCanvas(c, col) {
  const x = c.getContext('2d')
  const W = c.width
  const H = c.height
  const img = x.getImageData(0, 0, W, H)
  const a = img.data
  const n = parseInt(col.slice(1), 16)
  const solid = i => a[i * 4 + 3] > 140
  const add = []
  for (let y = 0; y < H; y++) {
    for (let i = 0; i < W; i++) {
      const k = y * W + i
      if (a[k * 4 + 3] > 140) continue
      if ((i > 0 && solid(k - 1)) || (i < W - 1 && solid(k + 1)) || (y > 0 && solid(k - W)) || (y < H - 1 && solid(k + W))) add.push(k)
    }
  }
  for (const k of add) {
    a[k * 4] = n >> 16
    a[k * 4 + 1] = (n >> 8) & 255
    a[k * 4 + 2] = n & 255
    a[k * 4 + 3] = 255
  }
  x.putImageData(img, 0, 0)
}
export function put(ctx, s, x, y) {
  ctx.drawImage(s, Math.round(x) - 1, Math.round(y) - 1)
}
export function shadow(ctx, cx, cy, rx, ry = 2) {
  blob(ctx, cx, cy, rx, ry, 'rgba(20,25,40,.22)')
}

// ---------------------------------------------------------------- floors
const FLOORS = new Set(['.', 'w', ',', '=', 'd', 'O', '1'])
// The floor under a piece of furniture: the floor next to it.
export function floorAt(map, x, y) {
  const g = map.grid
  const ch = g[y]?.[x]
  if (ch === '.' || ch === 'w' || ch === ',' || ch === '=') return ch
  for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1], [0, 2], [-2, 0], [2, 0], [1, 1], [-1, 1]]) {
    const n = g[y + dy]?.[x + dx]
    if (n === '.' || n === 'w' || n === ',' || n === '=') return n
  }
  return '.'
}
const isWallCh = ch => ch === '#' || ch === 'W'
const wallAt = (map, x, y) => isWallCh(map.grid[y]?.[x])

export function floor(ctx, map, kind, x, y) {
  const px = x * T
  const py = y * T
  if (kind === 'w') {
    // wood planks, 4 to a tile, joints staggered
    for (let j = 0; j < 4; j++) {
      const row = y * 4 + j
      const k = hash((x * 2 + (row % 2)) >> 1, row)
      r(ctx, px, py + j * 8, T, 8, C.wood[Math.floor(k * 3)])
      r(ctx, px, py + j * 8 + 7, T, 1, C.woodSeam)
      if (hash(row, x) < 0.5) r(ctx, px + 4 + Math.floor(k * 18), py + j * 8 + 3, 7, 1, C.woodGrain)
      const jx = ((row * 13) % 32)
      if ((x + row) % 2 === 0) r(ctx, px + jx, py + j * 8, 1, 7, C.woodSeam)
    }
  } else if (kind === ',') {
    // light tiles, 2 x 2 to a tile
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      r(ctx, px + i * 16, py + j * 16, 16, 16, C.tile[(x * 2 + i + y * 2 + j) % 2])
      r(ctx, px + i * 16, py + j * 16, 16, 1, C.grout)
      r(ctx, px + i * 16, py + j * 16, 1, 16, C.grout)
      r(ctx, px + i * 16 + 1, py + j * 16 + 1, 4, 1, C.tileHi)
    }
  } else if (kind === '=') {
    // company carpet: the company colour, darkened, with a woven pattern
    const base = mix(hexOk(map.color), '#39414f', 0.68)
    r(ctx, px, py, T, T, base)
    const dot = mix(base, '#ffffff', 0.12)
    for (let j = 1; j < T; j += 4) for (let i = (j >> 2) % 2 ? 1 : 3; i < T; i += 4) r(ctx, px + i, py + j, 1, 1, dot)
  } else {
    // grey office carpet with a fine fleck
    r(ctx, px, py, T, T, C.carpet[(x + y) % 2 ? 0 : 1] )
    r(ctx, px, py, T, T, C.carpet[0])
    for (let j = 0; j < T; j += 3) for (let i = (j % 2) * 2; i < T; i += 5) {
      const h = hash(px + i, py + j)
      if (h < 0.35) r(ctx, px + i, py + j, 1, 1, C.carpetDot)
      else if (h > 0.8) r(ctx, px + i, py + j, 1, 1, C.carpetDark)
    }
  }
  // shade under the wall above
  if (wallAt(map, x, y - 1)) {
    r(ctx, px, py, T, 3, 'rgba(10,15,30,.28)')
    r(ctx, px, py + 3, T, 2, 'rgba(10,15,30,.12)')
  }
  if (wallAt(map, x - 1, y)) r(ctx, px, py, 2, T, 'rgba(10,15,30,.16)')
}

// ---------------------------------------------------------------- walls
// Thick navy walls seen from above with a short front face; 'W' tiles are
// glass (windows in outside walls, glass partitions inside).
export function wall(ctx, map, x, y, glass) {
  const px = x * T
  const py = y * T
  const L = wallAt(map, x - 1, y)
  const R = wallAt(map, x + 1, y)
  const U = wallAt(map, x, y - 1)
  const D = wallAt(map, x, y + 1)
  const vertical = (U || D) && !L && !R
  const below = map.grid[y + 1]?.[x]
  const face = below != null && !isWallCh(below) && !vertical
  const topH = face ? (glass ? 12 : 20) : T
  // top of the wall
  r(ctx, px, py, T, topH, C.navy)
  // rim where the wall meets the floor
  if (!L) r(ctx, px, py, 2, topH, C.navyD)
  if (!R) r(ctx, px + T - 2, py, 2, topH, C.navyD)
  if (!U) r(ctx, px, py, T, 2, C.navyL)
  if (!D && !face) r(ctx, px, py + T - 2, T, 2, C.navyD)
  if (glass && face) {
    // glass wall seen from the room: a tall pane with frames
  } else if (glass) {
    if (vertical) {
      r(ctx, px + 9, py, 14, T, C.glassD)
      r(ctx, px + 11, py, 10, T, C.glass)
      r(ctx, px + 12, py + ((y * 7) % 12), 2, 10, C.glassL)
      r(ctx, px + 9, py + T - 2, 14, 2, C.navyD)
    } else {
      r(ctx, px, py + 6, T, 9, C.glassD)
      r(ctx, px, py + 7, T, 7, C.glass)
      r(ctx, px + ((x * 11) % 20), py + 8, 8, 2, C.glassL)
      r(ctx, px + T - 2, py + 6, 2, 9, C.navyD)
    }
  } else if (!vertical) {
    r(ctx, px, py + 9, T, 1, C.navyD) // panel line along the wall top
  }
  // corner posts
  if ((L || R) && (U || D)) {
    r(ctx, px + 4, py + 2, T - 8, Math.min(topH, T) - 6, C.navyL)
    r(ctx, px + 6, py + 4, T - 12, 3, C.navyHi)
  }
  if (face) {
    // the wall's front, seen from the room
    if (glass) {
      r(ctx, px, py + 12, T, 20, C.navyD)
      r(ctx, px + (L ? 0 : 2), py + 13, T - (L ? 0 : 2) - (R ? 0 : 2), 16, C.glassD)
      r(ctx, px + (L ? 0 : 3), py + 14, T - (L ? 0 : 3) - (R ? 0 : 3), 14, C.glass)
      r(ctx, px + 15, py + 13, 2, 16, C.glassD)
      r(ctx, px + 4 + ((x * 5) % 8), py + 15, 2, 8, C.glassL)
      r(ctx, px + 7 + ((x * 5) % 8), py + 15, 1, 4, C.glassL)
      r(ctx, px + 20, py + 15, 2, 6, C.glassL)
    } else {
      r(ctx, px, py + 20, T, 12, C.face)
      r(ctx, px, py + 20, T, 1, C.navyHi)
    }
    r(ctx, px, py + 30, T, 2, C.navyD)
  }
}

// Doorways: open floor with a wooden door frame.
export function doorway(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const horiz = wallAt(map, x - 1, y) || wallAt(map, x + 1, y)
  if (horiz) {
    r(ctx, px, py + 26, T, 6, '#a77a4c')
    r(ctx, px, py + 26, T, 1, '#d1a070')
    if (wallAt(map, x - 1, y)) r(ctx, px, py, 3, 32, '#6e4a2b')
    if (wallAt(map, x + 1, y)) r(ctx, px + T - 3, py, 3, 32, '#6e4a2b')
  } else {
    r(ctx, px, py, 5, T, '#a77a4c')
    r(ctx, px + 4, py, 1, T, '#d1a070')
    r(ctx, px, py, T, 3, '#6e4a2b')
    r(ctx, px, py + T - 3, T, 3, '#6e4a2b')
  }
}

// The way out of an office: glass double doors and a mat.
export function exitDoor(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const left = map.grid[y][x - 1] !== 'O'
  r(ctx, px, py, T, T, C.tile[0])
  r(ctx, px, py, T, 20, C.navyD)
  r(ctx, px + (left ? 3 : 0), py + 2, T - 3, 16, C.glassD)
  r(ctx, px + (left ? 5 : 1), py + 4, T - 6, 12, C.glass)
  r(ctx, px + (left ? 8 : 4), py + 5, 3, 9, C.glassL)
  r(ctx, left ? px + T - 3 : px + 1, py + 8, 2, 5, '#d8b36a')
  r(ctx, px, py + 22, T, 10, '#3b4357')
  for (let i = 2; i < T; i += 4) r(ctx, px + i, py + 24, 2, 6, '#475069')
}

// ---------------------------------------------------------------- furniture
function chairSprite(dir) {
  return sprite('chair' + dir, 18, 20, c => {
    if (dir === 'up') { // seen from the front: back rest on top
      r(c, 2, 0, 14, 9, C.chair)
      r(c, 3, 1, 12, 2, C.chairL)
      r(c, 1, 8, 16, 7, C.chairL)
      r(c, 2, 9, 14, 4, C.chair)
      r(c, 0, 9, 2, 5, C.chairD)
      r(c, 16, 9, 2, 5, C.chairD)
      r(c, 8, 15, 2, 3, C.metalD)
      r(c, 3, 17, 12, 2, C.dark)
    } else { // seen from behind
      r(c, 1, 3, 16, 9, C.chair)
      r(c, 2, 4, 14, 2, C.chairL)
      r(c, 3, 11, 12, 4, C.chairD)
      r(c, 8, 15, 2, 3, C.metalD)
      r(c, 3, 17, 12, 2, C.dark)
    }
  })
}
export function chair(ctx, cx, by, dir = 'down') {
  shadow(ctx, cx, by - 1, 8)
  put(ctx, chairSprite(dir), cx - 9, by - 20)
}

// Desks: DD pairs join. Monitor at the back, chair on the tile below.
export function desk(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'D'
  const R = g[y][x + 1] === 'D'
  const x0 = px + (L ? 0 : 1)
  const w = T - (L ? 0 : 1) - (R ? 0 : 1)
  shadow(ctx, px + 16, py + 29, 15)
  // body and top
  r(ctx, x0, py + 6, w, 22, C.ol)
  r(ctx, x0 + (L ? 0 : 1), py + 7, w - (L ? 0 : 1) - (R ? 0 : 1), 13, C.desk)
  r(ctx, x0 + (L ? 0 : 1), py + 7, w - (L ? 0 : 1) - (R ? 0 : 1), 1, C.deskL)
  r(ctx, x0 + (L ? 0 : 1), py + 20, w - (L ? 0 : 1) - (R ? 0 : 1), 7, C.deskFront)
  r(ctx, x0 + (L ? 0 : 1), py + 20, w - (L ? 0 : 1) - (R ? 0 : 1), 1, C.deskD)
  // drawer unit on the outside end
  if (!L || !R) {
    const dx = !L ? x0 + 2 : x0 + w - 11
    r(ctx, dx, py + 20, 9, 7, C.metalD)
    r(ctx, dx + 1, py + 21, 7, 2, C.metal)
    r(ctx, dx + 1, py + 24, 7, 2, C.metal)
    r(ctx, dx + 4, py + 22, 1, 1, C.dark)
  }
  // a divider between neighbouring desks
  if (R) r(ctx, px + T - 1, py + 1, 2, 19, '#5e8f5a')
  // monitor
  r(ctx, px + 15, py + 8, 3, 4, C.metalD)
  r(ctx, px + 11, py + 11, 11, 2, C.metalD)
  r(ctx, px + 6, py - 6, 21, 15, C.ol)
  r(ctx, px + 7, py - 5, 19, 12, C.screen)
  r(ctx, px + 8, py - 4, 17, 10, C.screenOn)
  r(ctx, px + 8, py - 4, 17, 2, C.screenL)
  r(ctx, px + 10, py, 8, 1, C.screenUi)
  r(ctx, px + 10, py + 2, 11, 1, C.screenUi)
  r(ctx, px + 19, py - 1, 4, 4, '#ffd36b')
  // keyboard, mouse, a mug or papers
  r(ctx, px + 9, py + 14, 13, 4, C.ol)
  r(ctx, px + 10, py + 15, 11, 2, C.metalL)
  r(ctx, px + 24, py + 15, 2, 3, C.metalL)
  const k = hash(x, y)
  if (k < 0.5) { r(ctx, px + (L ? 27 : 2), py + 11, 4, 5, C.ol); r(ctx, px + (L ? 28 : 3), py + 12, 2, 3, k < 0.25 ? C.red : C.paper) }
  else { r(ctx, px + (L ? 25 : 1), py + 9, 6, 8, C.paper); r(ctx, px + (L ? 26 : 2), py + 11, 4, 1, C.metal) }
  // chair in front, if the tile below is floor
  const below = g[y + 1]?.[x]
  if (below && FLOORS.has(below) && below !== 'O') chair(ctx, px + 16, py + T + 18, 'down')
}

// Meeting tables join into one big table, with chairs round it.
export function table(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'T'
  const R = g[y][x + 1] === 'T'
  const U = g[y - 1]?.[x] === 'T'
  const D = g[y + 1]?.[x] === 'T'
  const outdoor = map.kind === 'plaza'
  const a = L ? 0 : 3
  const b = R ? 0 : 3
  const top = U ? 0 : 6
  const bot = D ? 0 : 7
  if (!D) shadow(ctx, px + 16, py + T - 3, 15)
  r(ctx, px + a, py + top, T - a - b, T - top - bot + (D ? 0 : 1), C.ol)
  r(ctx, px + a + (L ? 0 : 1), py + top + (U ? 0 : 1), T - a - b - (L ? 0 : 1) - (R ? 0 : 1), T - top - bot - (U ? 0 : 1) - (D ? 0 : 5), outdoor ? '#e9e6df' : C.desk)
  if (!U) r(ctx, px + a + (L ? 0 : 1), py + top + 1, T - a - b - (L ? 0 : 1) - (R ? 0 : 1), 1, outdoor ? '#ffffff' : C.deskL)
  if (!D) r(ctx, px + a + (L ? 0 : 1), py + T - bot - 4, T - a - b - (L ? 0 : 1) - (R ? 0 : 1), 4, outdoor ? C.metal : C.deskFront)
  // papers, a tablet, a cup
  const k = hash(x, y)
  if (k < 0.3) { r(ctx, px + 8, py + 10, 8, 10, C.paper); r(ctx, px + 9, py + 12, 5, 1, C.metal); r(ctx, px + 9, py + 14, 4, 1, C.metal) }
  else if (k < 0.45) { r(ctx, px + 12, py + 11, 10, 7, C.ol); r(ctx, px + 13, py + 12, 8, 5, C.screenOn) }
  else if (k < 0.6) { r(ctx, px + 14, py + 12, 4, 4, C.paper); r(ctx, px + 15, py + 13, 2, 2, '#8b5a33') }
  if (outdoor) return
  const free = ch => ch === '.' || ch === '=' || ch === 'w' || ch === ','
  if (!U && free(g[y - 1]?.[x])) chair(ctx, px + 16, py + 6, 'up')
  if (!D && free(g[y + 1]?.[x])) chair(ctx, px + 16, py + T + 18, 'down')
}

// Sofas: SSS joins into one long sofa.
export function sofa(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'S'
  const R = g[y][x + 1] === 'S'
  shadow(ctx, px + 16, py + T - 2, 15)
  const a = L ? 0 : 1
  const w = T - a - (R ? 0 : 1)
  r(ctx, px + a, py + 2, w, 28, C.ol)
  r(ctx, px + a + (L ? 0 : 1), py + 3, w - (L ? 0 : 1) - (R ? 0 : 1), 11, C.sofa)
  r(ctx, px + a + (L ? 0 : 1), py + 3, w - (L ? 0 : 1) - (R ? 0 : 1), 2, C.sofaL)
  r(ctx, px + a + (L ? 0 : 1), py + 14, w - (L ? 0 : 1) - (R ? 0 : 1), 10, C.sofaL)
  r(ctx, px + a + (L ? 0 : 1), py + 24, w - (L ? 0 : 1) - (R ? 0 : 1), 5, C.sofaD)
  r(ctx, px + 16, py + 15, 1, 8, C.sofa) // cushion seam
  if (!L) { r(ctx, px + 1, py + 8, 6, 21, C.ol); r(ctx, px + 2, py + 9, 4, 19, C.sofa); r(ctx, px + 2, py + 9, 4, 2, C.sofaL) }
  if (!R) { r(ctx, px + T - 7, py + 8, 6, 21, C.ol); r(ctx, px + T - 6, py + 9, 4, 19, C.sofa); r(ctx, px + T - 6, py + 9, 4, 2, C.sofaL) }
  if (!L) { r(ctx, px + 8, py + 8, 9, 8, C.ol); r(ctx, px + 9, py + 9, 7, 6, '#e8b04b') }
}

// Counters: kitchen worktops and reception desks.
export function counter(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'K'
  const R = g[y][x + 1] === 'K'
  shadow(ctx, px + 16, py + T - 2, 16)
  r(ctx, px, py + 3, T, 27, C.ol)
  r(ctx, px + (L ? 0 : 1), py + 4, T - (L ? 0 : 1) - (R ? 0 : 1), 12, C.counterTop)
  r(ctx, px + (L ? 0 : 1), py + 4, T - (L ? 0 : 1) - (R ? 0 : 1), 1, '#ffffff')
  r(ctx, px + (L ? 0 : 1), py + 16, T - (L ? 0 : 1) - (R ? 0 : 1), 13, C.counterFront)
  r(ctx, px + (L ? 0 : 1), py + 16, T - (L ? 0 : 1) - (R ? 0 : 1), 1, C.counterLine)
  r(ctx, px + 15, py + 17, 1, 12, C.ol)
  r(ctx, px + 11, py + 21, 3, 1, C.metal)
  r(ctx, px + 18, py + 21, 3, 1, C.metal)
  const k = (x * 7 + y) % 5
  if (k === 0) { // coffee machine
    r(ctx, px + 8, py - 8, 14, 20, C.ol); r(ctx, px + 9, py - 7, 12, 18, '#3a3f4e'); r(ctx, px + 10, py - 6, 10, 4, '#5c6478')
    r(ctx, px + 17, py - 5, 2, 2, C.green); r(ctx, px + 12, py + 4, 6, 6, '#20242e'); r(ctx, px + 13, py + 6, 4, 4, C.paper)
  } else if (k === 2) { // sink
    r(ctx, px + 7, py + 6, 18, 8, C.metalD); r(ctx, px + 8, py + 7, 16, 6, C.metalL); r(ctx, px + 15, py + 2, 2, 6, C.metal)
  } else if (k === 3) { // fruit bowl
    r(ctx, px + 9, py + 8, 14, 5, C.ol); r(ctx, px + 10, py + 9, 12, 3, '#d9d4cb')
    r(ctx, px + 11, py + 6, 3, 3, C.red); r(ctx, px + 14, py + 5, 3, 3, C.yellow); r(ctx, px + 17, py + 6, 3, 3, C.green)
  } else if (k === 4) { // mugs
    r(ctx, px + 8, py + 7, 4, 5, C.ol); r(ctx, px + 9, py + 8, 2, 3, C.paper)
    r(ctx, px + 14, py + 7, 4, 5, C.ol); r(ctx, px + 15, py + 8, 2, 3, '#5b8def')
  }
}

// Potted plants (s = 1 normal, larger for tall plants).
function plantSprite(tall) {
  const H = tall ? 40 : 30
  return sprite('plant' + (tall ? 't' : ''), 24, H, c => {
    // pot
    r(c, 6, H - 10, 12, 10, C.pot)
    r(c, 5, H - 11, 14, 3, '#f2f0ea')
    r(c, 14, H - 8, 3, 8, C.potD)
    r(c, 7, H - 10, 10, 1, C.soil)
    // leaves: long blades fanning out
    const leaf = (x0, y0, dx, dy, n, col) => {
      for (let i = 0; i < n; i++) {
        const x = Math.round(x0 + dx * i)
        const y = Math.round(y0 + dy * i)
        r(c, x, y, 3, 3, col)
      }
    }
    const base = H - 11
    const s = tall ? 1.35 : 1
    leaf(11, base, -1.2, -1.3 * s, 8, C.leafD)
    leaf(10, base, 1.1, -1.4 * s, 8, C.leafD)
    leaf(11, base, -0.15, -1.9 * s, 9, C.leaf)
    leaf(10, base - 2, -1.6, -0.7 * s, 7, C.leaf)
    leaf(11, base - 2, 1.5, -0.8 * s, 7, C.leaf)
    leaf(11, base - 4, -0.8, -1.6 * s, 7, C.leafL)
    leaf(10, base - 4, 0.7, -1.7 * s, 7, C.leafL)
    leaf(9, base - 9 * s, -0.4, -1 * s, 3, C.leafHi)
    leaf(14, base - 11 * s, 0.3, -1 * s, 2, C.leafHi)
  })
}
export function plant(ctx, cx, by, tall = false) {
  shadow(ctx, cx, by - 1, 8)
  const s = plantSprite(tall)
  put(ctx, s, cx - 12, by - (tall ? 40 : 30))
}

// ---------------------------------------------------------------- outdoors
export function grass(ctx, x, y) {
  const px = x * T
  const py = y * T
  r(ctx, px, py, T, T, C.grass[(x * 3 + y) % 2 ? 0 : 1])
  r(ctx, px, py, T, T, C.grass[0])
  for (let i = 0; i < 7; i++) {
    const hx = Math.floor(hash(x * 7 + i, y) * 30)
    const hy = Math.floor(hash(y * 5 + i, x) * 28)
    r(ctx, px + hx, py + hy, 1, 2, i % 3 ? C.grassD : C.grassL)
    if (i % 2) r(ctx, px + hx + 2, py + hy + 1, 1, 2, C.grassD)
  }
  if (hash(x + 31, y + 17) < 0.08) { // a few flowers
    r(ctx, px + 12, py + 14, 2, 2, '#fff4d6'); r(ctx, px + 16, py + 18, 2, 2, '#f7a6c4')
  }
}

export function paving(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    r(ctx, px + i * 16, py + j * 16, 16, 16, C.pave[(i + j + x + y) % 2])
    r(ctx, px + i * 16, py + j * 16 + 15, 16, 1, C.paveLine)
    r(ctx, px + i * 16 + 15, py + j * 16, 1, 16, C.paveLine)
  }
  const g = map.grid
  const road = (i, j) => 'azZ'.includes(g[j]?.[i] || '')
  if (road(x, y + 1)) { r(ctx, px, py + T - 3, T, 3, C.kerb); r(ctx, px, py + T - 1, T, 1, '#7b828d') }
  if (road(x, y - 1)) r(ctx, px, py, T, 3, C.kerb)
  if (road(x + 1, y)) r(ctx, px + T - 3, py, 3, T, C.kerb)
  if (road(x - 1, y)) r(ctx, px, py, 3, T, C.kerb)
}

export function road(ctx, map, ch, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const isRoad = (i, j) => 'azZ'.includes(g[j]?.[i] || '')
  r(ctx, px, py, T, T, C.road)
  for (let i = 0; i < 6; i++) r(ctx, px + Math.floor(hash(x + i, y) * 31), py + Math.floor(hash(y + i, x) * 31), 1, 1, i % 2 ? C.roadL : C.roadD)
  if (ch === 'z') { for (let i = 2; i < T; i += 8) r(ctx, px + i, py + 3, 5, T - 6, C.lane); return }
  if (ch === 'Z') { for (let j = 2; j < T; j += 8) r(ctx, px + 3, py + j, T - 6, 5, C.lane); return }
  const ns = isRoad(x, y - 1) && isRoad(x, y + 1) && !isRoad(x - 1, y) !== !isRoad(x + 1, y)
  const ew = isRoad(x - 1, y) && isRoad(x + 1, y) && !isRoad(x, y - 1) !== !isRoad(x, y + 1)
  if (ew && x % 2) r(ctx, px + 6, isRoad(x, y + 1) ? py + T - 1 : py - 1, 20, 2, C.lane)
  if (ns && y % 2) r(ctx, isRoad(x + 1, y) ? px + T - 1 : px - 1, py + 6, 2, 20, C.lane)
}

function treeSprite(tone) {
  return sprite('tree' + tone, 34, 46, c => {
    const k = tone ? {d: '#2f7a37', m: '#46a046', l: '#6cc35a', h: '#9ee07a'} : {d: C.leafD, m: C.leaf, l: C.leafL, h: C.leafHi}
    r(c, 14, 30, 6, 16, C.trunk)
    r(c, 17, 30, 3, 16, '#5d3c25')
    blob(c, 17, 22, 15, 10, k.d)
    blob(c, 10, 19, 9, 8, k.m)
    blob(c, 24, 19, 9, 8, k.m)
    blob(c, 17, 13, 12, 10, k.m)
    blob(c, 14, 10, 8, 6, k.l)
    blob(c, 22, 16, 5, 4, k.l)
    r(c, 11, 7, 4, 2, k.h)
    r(c, 9, 10, 2, 2, k.h)
    r(c, 22, 13, 3, 2, k.h)
  })
}
export function tree(ctx, cx, by, tone = 0) {
  shadow(ctx, cx, by - 1, 13, 3)
  put(ctx, treeSprite(tone), cx - 17, by - 46)
}

export function hedge(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const L = map.grid[y][x - 1] === 'h'
  const R = map.grid[y][x + 1] === 'h'
  const a = L ? 0 : 2
  const w = T - a - (R ? 0 : 2)
  r(ctx, px + a, py + 4, w, 26, C.ol)
  r(ctx, px + a + (L ? 0 : 1), py + 5, w - (L ? 0 : 1) - (R ? 0 : 1), 24, C.leaf)
  r(ctx, px + a + (L ? 0 : 1), py + 5, w - (L ? 0 : 1) - (R ? 0 : 1), 12, C.leafL)
  r(ctx, px + a + (L ? 0 : 1), py + 22, w - (L ? 0 : 1) - (R ? 0 : 1), 7, C.leafD)
  for (let i = 0; i < 4; i++) r(ctx, px + 4 + Math.floor(hash(x, i) * 22), py + 7 + Math.floor(hash(i, x) * 8), 2, 2, C.leafHi)
}

export function bench(ctx, px, py) {
  shadow(ctx, px + 16, py + 27, 14)
  r(ctx, px + 1, py + 8, 30, 16, C.ol)
  r(ctx, px + 2, py + 9, 28, 4, '#a5703f')
  r(ctx, px + 2, py + 14, 28, 4, '#bd844c')
  r(ctx, px + 2, py + 19, 28, 4, '#bd844c')
  r(ctx, px + 2, py + 18, 28, 1, '#8a5a30')
  r(ctx, px + 4, py + 24, 3, 4, C.dark)
  r(ctx, px + 25, py + 24, 3, 4, C.dark)
}

export function fountain(ctx, map, x, y) {
  const g = map.grid
  if (g[y][x - 1] === 'f' || g[y - 1]?.[x] === 'f') return
  let w = 0
  while (g[y][x + w] === 'f') w++
  let h = 0
  while (g[y + h]?.[x] === 'f') h++
  const cx = (x + w / 2) * T
  const cy = (y + h / 2) * T
  const rx = (w / 2) * T + 8
  const ry = (h / 2) * T + 2
  shadow(ctx, cx, cy + ry - 2, rx, 6)
  blob(ctx, cx, cy, rx + 1, ry + 1, C.ol)
  blob(ctx, cx, cy, rx, ry, C.stone)
  blob(ctx, cx, cy + 3, rx - 6, ry - 6, C.stoneD)
  blob(ctx, cx, cy + 1, rx - 7, ry - 7, C.water)
  blob(ctx, cx - 6, cy - 4, rx * 0.4, ry * 0.3, C.waterL)
  blob(ctx, cx, cy - 1, 9, 6, C.ol)
  blob(ctx, cx, cy - 1, 8, 5, C.stone)
  r(ctx, cx - 2, cy - 18, 4, 16, C.waterL)
  r(ctx, cx - 1, cy - 20, 2, 3, '#ffffff')
}

// A company tower on the city map (its name sign is added by render.js).
// Drawn flat, but with a lit front, a shaded side and a roof seen from above,
// so it reads as a tall building. Each company gets one of a few shapes.
export function building(ctx, b) {
  const x = b.x * T
  const y = b.y * T
  const w = b.w * T
  const h = b.h * T
  const col = hexOk(b.color)
  const glow = mix(col, '#ffffff', 0.35)
  const shape = b.district ? 3 : strHash(b.id) % 3
  const side = 40 // depth of the shaded side
  const lift = 14 // how far the side rises to the right (perspective)
  // the parts of the tower: [left, width, top] in pixels inside the plot
  // the blocks of the tower: [left, width, top] in pixels from the plot's corner
  // (a top above 0 rises over the pavement behind, like a real tall building)
  const parts = shape === 0 ? [[30, 250, 40], [70, 170, -44]] // stepped tower
    : shape === 1 ? [[22, 150, -30], [196, 140, 20]] // twin towers
    : shape === 2 ? [[24, 290, 60], [90, 150, -56]] // wide base, slim tower
    : [[40, 290, 30]] // district hub
  const spire = shape === 3 ? null : shape === 1 ? [22 + 75, -30] : [parts[1][0] + parts[1][1] / 2, parts[1][2]]
  shadow(ctx, x + w / 2 + 10, y + h - 2, w / 2, 6)
  // a base podium with the lobby, the full width of the plot
  const podTop = y + h - 40
  for (const [l, pw, top] of [...parts].sort((p, q) => q[2] - p[2] || 0)) body(ctx, x + l, y + top, pw, podTop - (y + top), side, lift, col, glow, strHash(b.id + l))
  if (shape === 1) { // sky bridge between the twins
    r(ctx, x + 172, y + 60, 24, 14, C.ol); r(ctx, x + 172, y + 61, 24, 12, C.glassD); r(ctx, x + 172, y + 63, 24, 2, glow)
  }
  if (spire) { // antenna with a light on top
    const sx = x + spire[0]
    const sy = y + spire[1] - 16
    r(ctx, sx - 2, sy - 30, 4, 30, C.ol); r(ctx, sx - 1, sy - 30, 2, 30, '#c2c8d3')
    r(ctx, sx - 3, sy - 34, 6, 5, C.ol); r(ctx, sx - 2, sy - 33, 4, 3, '#ff6b6b')
  }
  r(ctx, x + 6, podTop, w - 12, 40, C.ol)
  r(ctx, x + 7, podTop + 1, w - 14, 38, '#2b3550')
  r(ctx, x + 7, podTop + 1, w - 14, 3, glow)
  r(ctx, x + 7, podTop + 4, w - 14, 1, col)
  // lobby glass
  for (let i = 0; i < Math.floor((w - 24) / 22); i++) {
    const gx = x + 12 + i * 22
    r(ctx, gx, podTop + 9, 18, 26, C.glassD)
    r(ctx, gx + 1, podTop + 10, 16, 24, mix(C.glass, '#2b3550', 0.25))
    r(ctx, gx + 3, podTop + 12, 2, 10, C.glassL)
  }
  // entrance: bright doors under a canopy in the company colour
  const dw = 48
  const dx = Math.round(x + w / 2 - dw / 2)
  r(ctx, dx - 2, podTop + 6, dw + 4, 34, C.ol)
  r(ctx, dx, podTop + 8, dw, 32, '#fff6dc')
  r(ctx, dx + 2, podTop + 10, dw / 2 - 3, 30, C.glass)
  r(ctx, dx + dw / 2 + 1, podTop + 10, dw / 2 - 3, 30, C.glass)
  r(ctx, dx + 4, podTop + 12, 3, 12, C.glassL)
  r(ctx, dx - 12, podTop + 2, dw + 24, 7, C.ol)
  r(ctx, dx - 11, podTop + 3, dw + 22, 5, col)
  r(ctx, dx - 11, podTop + 3, dw + 22, 1, glow)
  // light strips on the pavement either side of the door
  for (const px of [dx - 20, dx + dw + 14]) { r(ctx, px, podTop + 30, 6, 10, C.ol); r(ctx, px + 1, podTop + 31, 4, 8, glow) }
}

// One block of a tower: front face with floors of windows, a darker side
// face that rises to the right, and the roof on top.
function body(ctx, x, y, w, h, side, lift, col, glow, seed) {
  // side face (a parallelogram drawn in 2-pixel steps)
  for (let i = 0; i < side; i += 2) {
    const up = Math.round((i / side) * lift)
    r(ctx, x + w + i, y - up, 2, h + up, C.ol)
    r(ctx, x + w + i, y - up + 1, 2, h + up - 1, i < 2 ? '#1c2740' : '#24314d')
  }
  for (let fy = y + 5; fy < y + h - 8; fy += 10) {
    for (let i = 4; i < side - 4; i += 2) {
      const up = Math.round((i / side) * lift)
      r(ctx, x + w + i, fy - up, 2, 6, i % 8 < 4 ? '#3c6a8a' : '#335c79')
    }
  }
  // roof seen from above (also slanted)
  for (let i = 0; i <= w + side; i += 2) {
    const up = i > w ? Math.round(((i - w) / side) * lift) : 0
    r(ctx, x + i, y - 16 - up, 2, 16, C.ol)
  }
  for (let i = 1; i < w + side - 1; i += 1) {
    const up = i > w ? Math.round(((i - w) / side) * lift) : 0
    r(ctx, x + i, y - 15 - up, 1, 14, i < w ? '#9aa3b4' : '#7f889a')
  }
  r(ctx, x + 1, y - 15, w - 2, 2, '#c2c8d3')
  r(ctx, x + 1, y - 3, w + side - 2, 2, col) // glowing crown band
  r(ctx, x + 1, y - 2, w - 2, 1, glow)
  // roof kit: an air unit and a light
  r(ctx, x + 10, y - 13, 16, 8, C.ol); r(ctx, x + 11, y - 12, 14, 6, '#d6dae2')
  r(ctx, x + w - 16, y - 12, 6, 6, C.ol); r(ctx, x + w - 15, y - 11, 4, 4, '#ff6b6b')
  // front face: navy frame and a grid of glass panes, some lit warm
  r(ctx, x, y, w, h, C.ol)
  r(ctx, x + 1, y, w - 2, h, '#24324f')
  let n = seed
  for (let fy = y + 5; fy < y + h - 8; fy += 10) {
    for (let fx = x + 5; fx < x + w - 10; fx += 9) {
      n = Math.imul(n ^ (n >>> 15), 2246822507) >>> 0
      const lit = n % 11 === 0
      r(ctx, fx, fy, 7, 7, lit ? '#ffe7a3' : (n % 5 === 0 ? '#9fe6f6' : C.glass))
      r(ctx, fx, fy, 7, 1, lit ? '#fff6d6' : C.glassL)
    }
  }
  // a diagonal reflection across the glass
  for (let k = 0; k < h - 12; k += 2) {
    const rx = x + 10 + Math.round(k * 0.7)
    if (rx > x + w - 24) break
    r(ctx, rx, y + 6 + k, 10, 2, 'rgba(255,255,255,.18)')
  }
  // neon edges in the company colour
  r(ctx, x + 1, y, 2, h, col)
  r(ctx, x + w - 3, y, 2, h, glow)
}

// An empty plot, ready for the next company: a fenced pad with the outline
// of a future tower drawn in light.
export function plot(ctx, p) {
  const x = p.x * T
  const y = p.y * T
  const w = p.w * T
  const h = p.h * T
  const pad = 20
  r(ctx, x + pad, y + 24, w - pad * 2, h - 44, C.ol)
  r(ctx, x + pad + 1, y + 25, w - pad * 2 - 2, h - 46, '#c9cdd4')
  for (let j = y + 25; j < y + h - 21; j += 16) for (let i = x + pad + 1; i < x + w - pad - 1; i += 16) r(ctx, i, j, 15, 15, (i + j) % 32 ? '#d3d7dd' : '#c4c8cf')
  // the future tower, as a dashed blueprint
  const bx = x + 60
  const bw = w - 150
  const top = y + 40
  const dash = (x0, y0, len, horiz) => { for (let i = 0; i < len; i += 6) horiz ? r(ctx, x0 + i, y0, 3, 2, '#36c6e8') : r(ctx, x0, y0 + i, 2, 3, '#36c6e8') }
  dash(bx, top, bw, true); dash(bx, y + h - 40, bw, true)
  dash(bx, top, h - 80, false); dash(bx + bw, top, h - 80, false)
  for (let i = 0; i < 30; i += 4) { r(ctx, bx + bw + i, top - Math.round(i * 0.35), 2, 2, '#36c6e8'); r(ctx, bx + bw + i, y + h - 40 - Math.round(i * 0.35), 2, 2, '#36c6e8') }
  dash(bx + bw + 30, top - 10, h - 80, false)
  // fence posts round the pad
  for (let i = x + pad; i <= x + w - pad; i += 16) { r(ctx, i, y + h - 26, 3, 8, C.ol); r(ctx, i + 1, y + h - 25, 1, 6, '#f2c94c') }
  r(ctx, x + pad, y + h - 22, w - pad * 2, 2, '#f2c94c')
}

// ---------------------------------------------------------------- people
const SKIN = ['#f6d3b8', '#efc39f', '#e2ab84', '#c98e66', '#a8714d', '#7f5236', '#5f3c27']
const HAIR = ['#2b2118', '#1c1c22', '#4a3020', '#6b3b20', '#8b5a2b', '#c58b4b', '#e2bd70', '#a84a3a', '#6b6b78']
const STYLES = ['short', 'long', 'bun', 'curly', 'short', 'bob', 'spiky']
const PANTS = ['#2a3348', '#3a3f4e', '#243a5e', '#4a3b2f', '#2f3a33']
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
    l = {skin: SKIN[h % SKIN.length], hair: HAIR[(h >>> 5) % HAIR.length], style: STYLES[(h >>> 11) % STYLES.length], pants: PANTS[(h >>> 17) % PANTS.length], collar: (h >>> 21) % 3 === 0}
    if (looks.size > 500) looks.clear()
    looks.set(name, l)
  }
  return l
}

// A person, drawn once per look / direction / pose and reused.
// The body uses a 20 x 29 grid (feet at the bottom); hats may rise 7 above.
// dir: down | up | left | right. step: 0 stand, 1 / 2 walking, 'sit'.
// `L` is a look from lookOf() or avatars.js (outfit, hat, beard, …).
const PW = 20
const PH = 29
const HEAD = 7 // room above the head for hats
export function personSprite(L, shirt, dir, step) {
  const key = 'p|' + JSON.stringify(L) + '|' + shirt + '|' + dir + '|' + step
  return sprite(key, PW + 4, PH + HEAD, c => {
    c.translate(2, HEAD)
    drawPerson(c, L, hexOk(L.shirt || shirt), dir, step)
  })
}

function drawPerson(c, L, shirt, dir, step) {
  const o = L.outfit || 'casual'
  const shirtD = mix(shirt, '#000000', 0.25)
  const shirtL = mix(shirt, '#ffffff', 0.25)
  const skin = L.skin || '#efc39f'
  const skinD = mix(skin, '#000000', 0.15)
  const pants = L.pants || '#2a3348'
  const accent = L.accent || mix(shirt, '#ffffff', 0.4)
  const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0
  const sit = step === 'sit'
  const long = o === 'thobe' || o === 'abaya' || o === 'wizard' || o === 'coat'
  const shoe = o === 'robot' ? '#5f6b80' : o === 'spacesuit' ? '#cfd5df' : '#1d1e26'
  const lUp = step === 1 ? 1 : 0
  const rUp = step === 2 ? 1 : 0
  const dy = sit ? 3 : 0 // sitting: the body is lower
  // cape hangs behind the body
  if (o === 'cape') {
    if (dir === 'up') r(c, 2, 12, 16, 14, accent)
    else r(c, side ? (side > 0 ? 2 : 11) : 3, 12 + dy, side ? 7 : 14, sit ? 9 : 13, mix(accent, '#000000', 0.2))
  }
  // legs
  if (sit) {
    if (dir === 'down') { r(c, 5, 21, 10, 3, pants); r(c, 5, 24, 4, 2, shoe); r(c, 11, 24, 4, 2, shoe) }
    else if (side) { r(c, side > 0 ? 8 : 4, 21, 8, 3, pants); r(c, side > 0 ? 15 : 3, 21, 2, 5, pants); r(c, side > 0 ? 15 : 2, 25, 3, 2, shoe) }
  } else if (long) {
    r(c, 4, 27 - lUp, 5, 2, shoe)
    r(c, 11, 27 - rUp, 5, 2, shoe)
  } else if (side) {
    r(c, 7, 21, 7, 5 - lUp, pants)
    r(c, side > 0 ? 9 : 6, 25 - lUp, 6, 3, shoe)
    if (step) r(c, side > 0 ? 5 : 10, 21, 5, 5 - rUp, mix(pants, '#000000', 0.2))
  } else {
    r(c, 5, 21, 4, 6 - lUp, pants)
    r(c, 11, 21, 4, 6 - rUp, pants)
    r(c, 9, 21, 2, 2, pants)
    r(c, 4, 27 - lUp, 5, 2, shoe)
    r(c, 11, 27 - rUp, 5, 2, shoe)
  }
  // body
  const bx = side ? 5 : 4
  const bw = side ? 10 : 12
  const bodyH = long && !sit ? 15 : 10
  const bulky = o === 'spacesuit' || o === 'robot'
  r(c, bx - (bulky ? 1 : 0), 12 + dy, bw + (bulky ? 2 : 0), bodyH, shirt)
  r(c, bx + bw - 2, 12 + dy, 2, bodyH, shirtD)
  r(c, bx, 12 + dy, bw, 1, shirtL)
  if (dir !== 'up') {
    const front = side ? (side > 0 ? 11 : 6) : 9
    if (o === 'suit' || o === 'blazer' || o === 'fedora' || (L.collar && o === 'casual')) {
      if (!side) { r(c, 8, 12 + dy, 4, 4, '#f4f5f7'); r(c, 7, 13 + dy, 1, 4, shirtL); r(c, 12, 13 + dy, 1, 4, shirtL) }
      if (L.tie && !side) r(c, 9, 13 + dy, 2, 6, L.tie)
      if (L.extra === 'pearls' && !side) for (let i = 7; i < 13; i += 2) r(c, i, 12 + dy, 1, 1, '#ffffff')
      if (L.extra === 'pinstripe') for (let i = bx + 1; i < bx + bw - 2; i += 3) r(c, i, 14 + dy, 1, 7, mix(shirt, '#ffffff', 0.12))
    }
    if (o === 'gi') { r(c, front - 2, 12 + dy, 1, 5, mix(shirt, '#000', 0.3)); r(c, front + 2, 12 + dy, 1, 5, mix(shirt, '#000', 0.3)); r(c, bx, 19 + dy, bw, 2, accent) }
    if (o === 'chef' || o === 'coat') { r(c, front, 13 + dy, 1, bodyH - 2, mix(shirt, '#000', 0.15)); r(c, front - 2, 15 + dy, 1, 1, '#9aa0ad'); r(c, front - 2, 18 + dy, 1, 1, '#9aa0ad') }
    if (L.extra === 'stethoscope' && !side) { r(c, 7, 13 + dy, 1, 4, '#5e6778'); r(c, 12, 13 + dy, 1, 4, '#5e6778'); r(c, 9, 17 + dy, 2, 2, '#c5cbd6') }
    if (o === 'thobe' && !side) r(c, 9, 12 + dy, 2, 6, mix(shirt, '#000', 0.1))
    if (o === 'abaya') r(c, front, 13 + dy, 1, bodyH - 2, accent)
    if (o === 'wizard') { r(c, bx, 19 + dy, bw, 1, accent); r(c, front - 1, 14 + dy, 2, 2, accent) }
    if (o === 'robot') { r(c, bx + 2, 14 + dy, bw - 4, 4, '#5f6b80'); r(c, bx + 3, 15 + dy, 2, 2, accent); r(c, bx + 6, 15 + dy, 2, 2, '#f2c94c') }
    if (o === 'spacesuit') { r(c, bx + 2, 14 + dy, 4, 3, accent); r(c, bx + bw - 5, 15 + dy, 3, 2, '#5b8def') }
    if (L.extra === 'star' && !side) { r(c, 9, 14 + dy, 2, 3, '#f2c94c'); r(c, 8, 15 + dy, 4, 1, '#f2c94c') }
    if (o === 'sporty' && !side) r(c, 5, 16 + dy, 10, 1, mix(shirt, '#ffffff', 0.5))
  }
  // arms
  const swing = sit ? 0 : step === 1 ? 1 : step === 2 ? -1 : 0
  const sleeve = o === 'sporty' ? skin : shirtD
  const hand = o === 'robot' ? '#8a97ad' : o === 'spacesuit' ? '#e7eaf0' : skin
  if (side) {
    r(c, side > 0 ? 8 : 9, 13 + dy + swing, 3, 8, shirtD)
    r(c, side > 0 ? 8 : 9, 20 + dy + swing, 3, 2, hand)
  } else {
    r(c, 2 - (bulky ? 1 : 0), 13 + dy + swing, 2, 7, shirtD)
    r(c, 16 + (bulky ? 1 : 0), 13 + dy - swing, 2, 7, shirtD)
    if (o === 'sporty') { r(c, 2, 16 + dy + swing, 2, 4, sleeve); r(c, 16, 16 + dy - swing, 2, 4, sleeve) }
    r(c, 2 - (bulky ? 1 : 0), 20 + dy + swing, 2, 2, hand)
    r(c, 16 + (bulky ? 1 : 0), 20 + dy - swing, 2, 2, hand)
  }
  // head
  const hy = dy
  const H = L.hair || '#2b2118'
  const hl = mix(H, '#ffffff', 0.2)
  const style = L.style || 'short'
  if (o === 'robot') {
    r(c, 4 + side, hy + 1, 12, 11, '#9fb0c8')
    r(c, 4 + side, hy + 1, 12, 1, '#c5d0e0')
    if (dir !== 'up') { r(c, 5 + side + (side > 0 ? 2 : 0), hy + 5, side ? 7 : 10, 3, '#1b2131'); r(c, 6 + side + (side > 0 ? 2 : 0), hy + 6, side ? 5 : 8, 1, L.accent || '#46d0e8') }
    r(c, 9, hy - 3, 2, 4, '#5f6b80'); r(c, 8, hy - 5, 4, 2, L.accent || '#46d0e8')
    return
  }
  r(c, 5 + side, hy + 1, 10, 11, skin)
  r(c, 13 + side, hy + 2, 2, 9, skinD)
  r(c, 8, hy + 11, 4, 1, skinD)
  const covered = L.hat === 'ghutra' || L.hat === 'hijab' || L.hat === 'helmet'
  if (!covered && style !== 'bald') {
    if (dir === 'up') {
      r(c, 4, hy, 12, 10, H)
      if (style === 'long' || style === 'bob') r(c, 4, hy + 9, 12, style === 'long' ? 6 : 3, H)
    } else {
      r(c, 4 + side, hy, 12, 4, H)
      r(c, 4 + side, hy + 3, 2, side < 0 ? 6 : 4, H)
      r(c, 14 + side, hy + 3, 2, side > 0 ? 6 : 4, H)
      r(c, 6 + side, hy + 1, 5, 1, hl)
      if (style === 'long') { r(c, 3 + side, hy + 3, 2, 12, H); r(c, 15 + side, hy + 3, 2, 12, H) }
      if (style === 'bob') { r(c, 3 + side, hy + 3, 2, 7, H); r(c, 15 + side, hy + 3, 2, 7, H) }
      if (style === 'spiky') { r(c, 5 + side, hy - 1, 2, 2, H); r(c, 9 + side, hy - 2, 2, 3, H); r(c, 13 + side, hy - 1, 2, 2, H) }
      if (style === 'curly') { r(c, 3 + side, hy + 1, 2, 5, H); r(c, 15 + side, hy + 1, 2, 5, H); r(c, 6 + side, hy - 1, 8, 1, H) }
      // anime hair: big shapes, bright colours
      if (style === 'wild') {
        for (const [x0, h] of [[3, 3], [6, 5], [9, 6], [12, 5], [15, 3]]) r(c, x0 + side, hy - h + 1, 3, h, H)
        r(c, 2 + side, hy + 2, 2, 5, H); r(c, 16 + side, hy + 2, 2, 5, H)
        r(c, 7 + side, hy - 3, 2, 2, hl)
      }
      if (style === 'swept') {
        r(c, 4 + side, hy + 3, 7, 2, H); r(c, 5 + side, hy + 5, 3, 2, H)
        r(c, 3 + side, hy + 2, 2, 9, H); r(c, 15 + side, hy + 2, 2, 7, H)
        r(c, 12 + side, hy - 1, 4, 2, H)
      }
      if (style === 'twin') {
        r(c, 6 + side, hy + 3, 8, 1, H)
        r(c, 0 + side, hy + 2, 4, 3, H); r(c, 0 + side, hy + 5, 3, 9, H); r(c, 1 + side, hy + 13, 2, 2, hl)
        r(c, 16 + side, hy + 2, 4, 3, H); r(c, 17 + side, hy + 5, 3, 9, H); r(c, 17 + side, hy + 13, 2, 2, hl)
      }
    }
    if (style === 'bun') r(c, 8, hy - 3, 4, 3, H)
  } else if (style === 'bald' && !covered) {
    r(c, 5 + side, hy + 1, 10, 2, mix(skin, '#ffffff', 0.15))
    if (dir !== 'up') { r(c, 4 + side, hy + 4, 1, 3, H); r(c, 15 + side, hy + 4, 1, 3, H) }
  }
  // face
  if (dir !== 'up') {
    const ex = side ? [side > 0 ? 12 : 6] : [7, 11]
    if (L.glasses === 'shades') r(c, side ? ex[0] - 1 : 6, hy + 6, side ? 4 : 8, 2, '#111318')
    else if (L.anime) {
      // big anime eyes: dark lash line, coloured iris, a bright highlight
      for (const e of ex) {
        r(c, e - (side ? 0 : 1) + (side ? 0 : (e < 9 ? 0 : 1)), hy + 5, 3, 1, '#1b1b24')
        r(c, e - (side ? 0 : 1) + (side ? 0 : (e < 9 ? 0 : 1)), hy + 6, 3, 3, L.eyes || '#3a6ee8')
        r(c, e - (side ? 0 : 1) + (side ? 0 : (e < 9 ? 0 : 1)), hy + 8, 3, 1, mix(L.eyes || '#3a6ee8', '#000000', 0.35))
        r(c, e - (side ? 0 : 1) + (side ? 0 : (e < 9 ? 0 : 1)), hy + 6, 1, 1, '#ffffff')
      }
      if (L.blush) { r(c, 5 + side, hy + 9, 2, 1, '#ff9aa8'); r(c, 13 + side, hy + 9, 2, 1, '#ff9aa8') }
    } else for (const e of ex) { r(c, e, hy + 6, 2, 2, '#1b1b24'); r(c, e, hy + 6, 1, 1, '#ffffff') }
    if (L.beard) r(c, 6 + side, hy + 9, 8, 3, L.beard)
    if (L.moustache) r(c, side ? (side > 0 ? 10 : 6) : 8, hy + 9, 4, 1, L.moustache)
    if (!L.beard && !L.anime) r(c, side ? (side > 0 ? 11 : 7) : 9, hy + 9, 2, 1, mix(skin, '#8a3b3b', 0.45))
    if (L.anime) r(c, side ? (side > 0 ? 11 : 7) : 9, hy + 10, 2, 1, '#b5444f')
  }
  // hats
  const hc = L.hatColor || '#ffffff'
  const hc2 = L.hatColor2 || '#d0242f'
  switch (L.hat) {
    case 'ghutra':
      r(c, 3 + side, hy - 1, 14, 5, hc)
      r(c, 3, hy + 3, 3, 11, hc); r(c, 14, hy + 3, 3, 11, hc)
      if (dir === 'up') r(c, 3, hy + 3, 14, 11, hc)
      for (let i = 4; i < 16; i += 3) r(c, i, hy + (i % 2), 1, 1, hc2)
      r(c, 3 + side, hy + 1, 14, 2, '#1b1b22') // agal
      break
    case 'hijab':
      r(c, 3 + side, hy - 1, 14, 5, hc)
      r(c, 3, hy + 3, 3, 10, hc); r(c, 14, hy + 3, 3, 10, hc)
      r(c, 5, hy + 11, 10, 3, hc)
      if (dir === 'up') r(c, 3, hy + 3, 14, 11, hc)
      break
    case 'fedora':
      r(c, 2 + side, hy + 1, 16, 2, hc)
      r(c, 5 + side, hy - 4, 10, 5, hc)
      r(c, 5 + side, hy - 1, 10, 1, hc2)
      break
    case 'chef':
      r(c, 4 + side, hy - 1, 12, 3, '#f4f5f7')
      r(c, 5 + side, hy - 7, 10, 7, '#ffffff')
      r(c, 6 + side, hy - 7, 3, 2, '#f0f1f4')
      break
    case 'helmet':
      r(c, 3 + side, hy - 2, 14, 2, '#a8dff2')
      r(c, 2 + side, hy, 2, 12, '#a8dff2')
      r(c, 16 + side, hy, 2, 12, '#a8dff2')
      r(c, 4 + side, hy, 3, 3, '#ffffff')
      if (dir === 'up') r(c, 4, hy, 12, 11, '#dfe3ea')
      r(c, 2 + side, hy + 12, 16, 2, '#cfd5df')
      break
    case 'wizard':
      r(c, 2 + side, hy + 1, 16, 2, hc)
      r(c, 5 + side, hy - 2, 10, 3, hc)
      r(c, 7 + side, hy - 5, 6, 3, hc)
      r(c, 9 + side, hy - 7, 3, 2, hc)
      r(c, 8 + side, hy - 1, 2, 2, hc2)
      break
    case 'headband':
      r(c, 4 + side, hy + 3, 12, 2, hc)
      break
  }
  if (L.extra === 'antenna') { r(c, 9, hy - 3, 2, 4, '#5f6b80'); r(c, 8, hy - 5, 4, 2, L.accent || '#46d0e8') }
}

let resolve = null // set by setLookResolver (avatars.js picks the character)
export function setLookResolver(fn) { resolve = fn }
let snapK = 1
export function setSnap(k) { snapK = k }
const snap = v => Math.round(v * snapK) / snapK

export function person(ctx, a, cx, by, t) {
  const base = lookOf(a.name)
  const L = resolve ? resolve(a, base) : base
  const sit = !!a.sit
  const step = sit ? 'sit' : a.moving ? (Math.floor(t) % 2 ? 1 : 2) : 0
  const dir = (sit && a.sit.dir) || a.dir || 'down'
  const s = personSprite(L, a.color, dir, step)
  const fly = L.fly && !sit ? 7 + Math.round(Math.sin(t / 2) * 2) : 0
  const was = ctx.imageSmoothingEnabled
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(s, snap(cx) - 13, snap(by) - PH - HEAD - 1 - fly + (sit ? (a.sit.dy || 0) : 0))
  ctx.imageSmoothingEnabled = was
}

// ---------------------------------------------------------------- decorations
// Pixel versions of the decorations in decor-items.js (same names, same size).
const D = {}
export const box = (ctx, x, y, w, h, fill) => { r(ctx, x, y, w, h, C.ol); r(ctx, x + 1, y + 1, w - 2, h - 2, fill) }
D.plant = (ctx, x, y) => plant(ctx, x + 16, y + 30)
D.tallplant = (ctx, x, y) => plant(ctx, x + 16, y + 30, true)
D.bookshelf = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 29, 14)
  box(ctx, x + 2, y - 10, 28, 39, C.deskD)
  r(ctx, x + 4, y - 8, 24, 35, '#5a3a22')
  const books = ['#3f6fd8', '#d9534f', '#e8b04b', '#4cbf6b', '#7d5bd0', '#e7e3da', '#2c8fa8']
  for (let s = 0; s < 4; s++) {
    const sy = y - 8 + s * 9
    let bx = x + 4
    for (let i = 0; bx < x + 26; i++) {
      const w = 2 + ((i + s) % 3 ? 1 : 0)
      const h = 6 - ((i * 3 + s) % 3)
      if ((i + s * 2) % 7 !== 6) r(ctx, bx, sy + 8 - h, w, h, books[(i * 3 + s * 5) % books.length])
      bx += w + 1
    }
    r(ctx, x + 4, sy + 8, 24, 1, C.deskD)
  }
}
D.armchair = (ctx, x, y, o) => {
  const c = o.tint
  shadow(ctx, x + 16, y + 29, 13)
  box(ctx, x + 3, y + 4, 26, 25, mix(c, '#000000', 0.15))
  r(ctx, x + 4, y + 5, 24, 2, mix(c, '#ffffff', 0.25))
  r(ctx, x + 8, y + 13, 16, 12, mix(c, '#ffffff', 0.15))
  r(ctx, x + 4, y + 11, 4, 17, c)
  r(ctx, x + 24, y + 11, 4, 17, c)
}
D.couch = (ctx, x, y, o) => {
  const c = o.tint
  shadow(ctx, x + 32, y + 29, 29)
  box(ctx, x + 1, y + 3, 62, 26, mix(c, '#000000', 0.15))
  r(ctx, x + 2, y + 4, 60, 2, mix(c, '#ffffff', 0.25))
  r(ctx, x + 7, y + 14, 50, 11, mix(c, '#ffffff', 0.15))
  r(ctx, x + 32, y + 14, 1, 11, c)
  r(ctx, x + 2, y + 10, 5, 18, c)
  r(ctx, x + 57, y + 10, 5, 18, c)
}
D.coffeetable = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 27, 13)
  box(ctx, x + 3, y + 10, 26, 16, C.desk)
  r(ctx, x + 4, y + 21, 24, 4, C.deskFront)
  r(ctx, x + 4, y + 11, 24, 1, C.deskL)
  r(ctx, x + 8, y + 13, 7, 5, C.paper)
  plantMini(ctx, x + 20, y + 16)
}
function plantMini(ctx, cx, by) {
  r(ctx, cx - 3, by - 4, 6, 4, C.ol); r(ctx, cx - 2, by - 3, 4, 3, C.pot)
  r(ctx, cx - 4, by - 9, 8, 5, C.ol); r(ctx, cx - 3, by - 8, 6, 4, C.leaf); r(ctx, cx - 2, by - 8, 2, 2, C.leafHi)
}
D.roundtable = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 28, 12)
  blob(ctx, x + 16, y + 16, 13, 9, C.ol)
  blob(ctx, x + 16, y + 16, 12, 8, C.desk)
  blob(ctx, x + 16, y + 14, 10, 5, C.deskL)
  r(ctx, x + 14, y + 24, 4, 4, C.deskFront)
  r(ctx, x + 12, y + 12, 4, 4, C.paper)
}
D.stool = (ctx, x, y) => chair(ctx, x + 16, y + 28, 'up')
D.floorlamp = (ctx, x, y) => {
  blob(ctx, x + 16, y - 2, 14, 12, 'rgba(255,214,140,.16)')
  shadow(ctx, x + 16, y + 28, 6)
  r(ctx, x + 12, y + 26, 8, 3, C.dark)
  r(ctx, x + 15, y - 2, 2, 28, C.dark)
  box(ctx, x + 9, y - 10, 14, 9, '#f4e2b6')
  r(ctx, x + 10, y - 9, 12, 2, '#fff6dc')
}
D.sidetable = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 28, 11)
  box(ctx, x + 5, y + 12, 22, 16, C.desk)
  r(ctx, x + 6, y + 21, 20, 6, C.deskFront)
  r(ctx, x + 14, y + 23, 4, 1, C.deskL)
  r(ctx, x + 15, y + 5, 2, 8, C.dark)
  box(ctx, x + 10, y - 2, 12, 8, '#f4e2b6')
}
D.rug = (ctx, x, y, o) => {
  const c = mix(o.tint, '#6b6f7a', 0.5)
  r(ctx, x + 3, y + 4, 90, 56, mix(c, '#000000', 0.25))
  r(ctx, x + 5, y + 6, 86, 52, c)
  r(ctx, x + 10, y + 11, 76, 42, mix(c, '#ffffff', 0.15))
  r(ctx, x + 14, y + 15, 68, 34, c)
  for (let i = 0; i < 90; i += 4) { r(ctx, x + 3 + i, y + 2, 2, 2, '#d8d2c4'); r(ctx, x + 3 + i, y + 60, 2, 2, '#d8d2c4') }
}
D.roundrug = (ctx, x, y, o) => {
  const c = mix(o.tint, '#6b6f7a', 0.55)
  blob(ctx, x + 32, y + 32, 30, 26, mix(c, '#000000', 0.25))
  blob(ctx, x + 32, y + 32, 28, 24, c)
  blob(ctx, x + 32, y + 32, 20, 16, mix(c, '#ffffff', 0.18))
  blob(ctx, x + 32, y + 32, 14, 11, c)
}
D.doormat = (ctx, x, y) => {
  r(ctx, x + 6, y + 8, 52, 18, '#2f3442')
  r(ctx, x + 8, y + 10, 48, 14, '#434a5c')
  for (let i = 10; i < 56; i += 4) r(ctx, x + i, y + 11, 2, 12, '#4f576b')
}
D.wallart = (ctx, x, y, o) => {
  box(ctx, x + 3, y + 3, 26, 17, '#c49a5c')
  r(ctx, x + 5, y + 5, 22, 13, '#8fd0e8')
  r(ctx, x + 5, y + 12, 22, 6, mix(o.tint, '#2f6a8a', 0.4))
  r(ctx, x + 9, y + 10, 8, 3, mix(o.tint, '#e8c27a', 0.5))
  r(ctx, x + 21, y + 7, 3, 3, '#ffe08a')
}
D.window = (ctx, x, y) => {
  box(ctx, x + 2, y + 2, 28, 18, C.glassD)
  r(ctx, x + 3, y + 3, 26, 16, C.glass)
  r(ctx, x + 15, y + 3, 2, 16, C.glassD)
  r(ctx, x + 5, y + 5, 3, 7, C.glassL)
  r(ctx, x + 19, y + 5, 2, 4, C.glassL)
}
D.clock = (ctx, x, y) => {
  blob(ctx, x + 16, y + 11, 8, 8, C.ol)
  blob(ctx, x + 16, y + 11, 7, 7, '#ffffff')
  r(ctx, x + 15, y + 6, 2, 6, C.dark)
  r(ctx, x + 16, y + 11, 4, 2, C.dark)
}
D.whiteboard = (ctx, x, y) => {
  box(ctx, x + 1, y + 2, 30, 20, C.metal)
  r(ctx, x + 3, y + 4, 26, 16, '#fbfcfd')
  r(ctx, x + 6, y + 7, 10, 1, '#3f6fd8')
  r(ctx, x + 6, y + 10, 14, 1, C.metal)
  r(ctx, x + 6, y + 13, 8, 1, C.metal)
  r(ctx, x + 20, y + 15, 2, 2, C.red); r(ctx, x + 22, y + 12, 2, 3, C.red); r(ctx, x + 24, y + 9, 2, 4, C.red)
  r(ctx, x + 8, y + 22, 16, 2, C.metalD)
}
D.tv = (ctx, x, y) => {
  box(ctx, x + 1, y + 3, 30, 19, C.dark)
  r(ctx, x + 3, y + 5, 26, 15, C.screenOn)
  r(ctx, x + 3, y + 5, 26, 3, C.screenL)
  r(ctx, x + 6, y + 14, 3, 5, C.yellow); r(ctx, x + 11, y + 11, 3, 8, C.green); r(ctx, x + 16, y + 9, 3, 10, '#ffffff'); r(ctx, x + 21, y + 12, 3, 7, C.red)
}
D.wbstand = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 29, 12)
  r(ctx, x + 7, y + 14, 2, 15, C.metalD)
  r(ctx, x + 23, y + 14, 2, 15, C.metalD)
  box(ctx, x + 2, y - 6, 28, 22, C.metal)
  r(ctx, x + 4, y - 4, 24, 18, '#fbfcfd')
  r(ctx, x + 7, y - 1, 10, 1, '#3f6fd8'); r(ctx, x + 7, y + 3, 14, 1, C.metal); r(ctx, x + 7, y + 7, 7, 1, C.green)
}
D.cooler = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 29, 9)
  box(ctx, x + 9, y + 10, 14, 19, '#e8ebf1')
  r(ctx, x + 10, y + 24, 12, 4, '#c9ced8')
  box(ctx, x + 10, y - 5, 12, 16, C.glass)
  r(ctx, x + 12, y - 3, 2, 10, C.glassL)
  r(ctx, x + 12, y + 15, 3, 3, '#3f6fd8'); r(ctx, x + 17, y + 15, 3, 3, C.red)
}
D.coffee = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 29, 11)
  box(ctx, x + 6, y + 2, 20, 27, '#3a3f4e')
  r(ctx, x + 8, y + 4, 16, 6, '#5c6478')
  r(ctx, x + 20, y + 6, 2, 2, C.green)
  r(ctx, x + 9, y + 13, 14, 12, '#20242e')
  r(ctx, x + 13, y + 19, 6, 6, C.paper)
  r(ctx, x + 14, y + 13, 4, 3, C.metal)
}
D.printer = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 29, 14)
  box(ctx, x + 2, y + 8, 28, 21, '#e4e7ed')
  r(ctx, x + 3, y + 9, 26, 6, '#f5f6f9')
  r(ctx, x + 3, y + 22, 26, 6, '#c9ced8')
  r(ctx, x + 6, y + 18, 20, 2, C.metalD)
  box(ctx, x + 8, y + 1, 16, 9, C.paper)
  r(ctx, x + 24, y + 11, 3, 2, C.green)
  r(ctx, x + 20, y + 11, 3, 2, '#3f6fd8')
}
D.cabinet = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 29, 11)
  box(ctx, x + 6, y - 2, 20, 31, '#7d8698')
  for (let i = 0; i < 3; i++) {
    r(ctx, x + 8, y + i * 10, 16, 8, '#959eb0')
    r(ctx, x + 13, y + 3 + i * 10, 6, 2, C.dark)
  }
}
D.bin = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 28, 7)
  box(ctx, x + 10, y + 14, 12, 14, C.metal)
  r(ctx, x + 9, y + 13, 14, 3, C.metalD)
  r(ctx, x + 13, y + 18, 1, 7, C.metalL); r(ctx, x + 18, y + 18, 1, 7, C.metalL)
}
D.vending = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 29, 14)
  box(ctx, x + 3, y - 8, 26, 37, '#c63b5a')
  r(ctx, x + 5, y - 6, 17, 26, '#e7f4fb')
  const cc = [C.yellow, C.green, '#3f6fd8', '#f08a3c']
  for (let rr = 0; rr < 4; rr++) for (let i = 0; i < 3; i++) r(ctx, x + 6 + i * 5, y - 4 + rr * 6, 4, 4, cc[(rr + i) % 4])
  r(ctx, x + 23, y - 4, 4, 10, '#f5f5f5')
  r(ctx, x + 5, y + 22, 17, 4, '#8d2840')
}
D.lamppost = (ctx, x, y) => {
  blob(ctx, x + 16, y - 16, 12, 9, 'rgba(127,227,245,.16)')
  shadow(ctx, x + 16, y + 28, 6)
  r(ctx, x + 12, y + 24, 8, 5, C.ol); r(ctx, x + 13, y + 25, 6, 3, '#3a4152')
  r(ctx, x + 14, y - 14, 4, 39, C.ol); r(ctx, x + 15, y - 14, 2, 38, '#9aa3b4')
  r(ctx, x + 8, y - 20, 16, 7, C.ol); r(ctx, x + 9, y - 19, 14, 5, '#2b3550'); r(ctx, x + 10, y - 15, 12, 1, '#7fe3f5')
}
D.bench = (ctx, x, y) => bench(ctx, x, y)
D.tree = (ctx, x, y) => tree(ctx, x + 16, y + 30)
D.pine = (ctx, x, y) => tree(ctx, x + 16, y + 30, 1)
D.bush = (ctx, x, y) => {
  shadow(ctx, x + 16, y + 28, 13)
  blob(ctx, x + 16, y + 18, 14, 10, C.ol)
  blob(ctx, x + 16, y + 18, 13, 9, C.leaf)
  blob(ctx, x + 13, y + 15, 8, 5, C.leafL)
  r(ctx, x + 10, y + 12, 3, 2, C.leafHi)
}
D.planter = (ctx, x, y) => {
  shadow(ctx, x + 32, y + 29, 28)
  box(ctx, x + 3, y + 14, 58, 15, C.deskD)
  r(ctx, x + 4, y + 15, 56, 2, C.desk)
  for (let i = 0; i < 4; i++) {
    const cx = x + 10 + i * 15
    blob(ctx, cx, y + 10, 8, 7, C.ol); blob(ctx, cx, y + 10, 7, 6, i % 2 ? C.leaf : C.leafL); r(ctx, cx - 3, y + 6, 3, 2, C.leafHi)
  }
}
D.car = (ctx, x, y, o) => car(ctx, x + 32, y + 16, o.tint, false)
D.carv = (ctx, x, y, o) => car(ctx, x + 16, y + 32, o.tint, true)
function car(ctx, cx, cy, c, vertical) {
  const Lh = 26
  const Wh = 12
  const R = (dx, dy, w, h, col) => vertical ? r(ctx, cx + dy, cy + dx, h, w, col) : r(ctx, cx + dx, cy + dy, w, h, col)
  shadow(ctx, cx + 2, cy + (vertical ? 0 : 10), vertical ? 12 : 26, vertical ? 26 : 3)
  R(-Lh, -Wh, Lh * 2, Wh * 2, C.ol)
  R(-Lh + 1, -Wh + 1, Lh * 2 - 2, Wh * 2 - 2, c)
  R(-Lh + 1, Wh - 5, Lh * 2 - 2, 4, mix(c, '#000000', 0.25))
  R(-8, -Wh + 3, 20, Wh * 2 - 6, mix(c, '#ffffff', 0.2))
  R(6, -Wh + 3, 6, Wh * 2 - 6, '#2c3a52')
  R(-14, -Wh + 3, 5, Wh * 2 - 6, '#3c4c68')
  R(Lh - 3, -Wh + 2, 2, 4, '#fff3c0'); R(Lh - 3, Wh - 6, 2, 4, '#fff3c0')
  R(-Lh + 1, -Wh + 2, 2, 4, '#ff7a7a'); R(-Lh + 1, Wh - 6, 2, 4, '#ff7a7a')
}
// New: a fridge for kitchens.
export const NEW_ITEMS = {
  // a games table: press X next to it to play dominoes (dominoes.js)
  gametable: {name: 'Games table (dominoes)', cat: 'fun', w: 2, draw(ctx, x, y) {
    shadow(ctx, x + 32, y + 29, 28)
    r(ctx, x + 6, y + 22, 3, 7, C.deskFront); r(ctx, x + 55, y + 22, 3, 7, C.deskFront)
    box(ctx, x + 2, y + 4, 60, 20, C.deskD)
    r(ctx, x + 3, y + 5, 58, 1, C.deskL)
    r(ctx, x + 3, y + 20, 58, 3, C.deskFront)
    r(ctx, x + 5, y + 7, 54, 12, '#256a4c')
    r(ctx, x + 6, y + 8, 52, 10, '#2f7d5b')
    for (let i = 0; i < 6; i++) r(ctx, x + 9 + i * 8, y + 9 + (i % 2) * 5, 1, 1, '#3a8f69')
    // a short line of tiles and a stack of face-down ones
    const tile = (tx, ty, v) => {
      const w = v ? 4 : 7
      const h = v ? 7 : 4
      r(ctx, tx - 1, ty - 1, w + 2, h + 2, C.ol); r(ctx, tx, ty, w, h, '#f8f3e6')
      if (v) r(ctx, tx, ty + 3, w, 1, '#9a8f78'); else r(ctx, tx + 3, ty, 1, h, '#9a8f78')
      r(ctx, tx + 1, ty + 1, 1, 1, C.ol); r(ctx, tx + w - 2, ty + h - 2, 1, 1, C.ol)
    }
    tile(x + 14, y + 11, false); tile(x + 23, y + 11, false); tile(x + 32, y + 9, true); tile(x + 38, y + 11, false)
    r(ctx, x + 49, y + 9, 6, 9, C.ol); r(ctx, x + 50, y + 10, 4, 3, '#3e5680'); r(ctx, x + 50, y + 14, 4, 3, '#2c3f5f')
  }},
  fridge: {name: 'Fridge', cat: 'office', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 12)
    box(ctx, x + 5, y - 12, 22, 41, '#c9ced8')
    r(ctx, x + 6, y - 11, 20, 13, '#dfe3ea')
    r(ctx, x + 6, y + 2, 20, 1, C.metalD)
    r(ctx, x + 6, y + 4, 20, 24, '#d5dae2')
    r(ctx, x + 22, y - 6, 2, 6, C.metalD)
    r(ctx, x + 22, y + 8, 2, 10, C.metalD)
  }},
  divider: {name: 'Plant divider', cat: 'plants', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 13)
    box(ctx, x + 4, y + 14, 24, 15, '#8e97a8')
    r(ctx, x + 5, y + 15, 22, 2, '#c5cbd6')
    for (let i = 0; i < 3; i++) {
      const cx = x + 9 + i * 7
      blob(ctx, cx, y + 9, 5, 7, C.ol); blob(ctx, cx, y + 9, 4, 6, i % 2 ? C.leaf : C.leafL); r(ctx, cx - 2, y + 5, 2, 2, C.leafHi)
    }
  }},
  reception: {name: 'Reception desk', cat: 'office', w: 3, draw(ctx, x, y) {
    shadow(ctx, x + 48, y + 29, 46)
    box(ctx, x + 1, y + 4, 94, 25, '#f0eeea')
    r(ctx, x + 2, y + 5, 92, 8, '#ffffff')
    r(ctx, x + 2, y + 14, 92, 14, '#2f3a52')
    r(ctx, x + 2, y + 14, 92, 1, '#4b5a7a')
    r(ctx, x + 6, y + 18, 84, 2, '#c49a5c')
    r(ctx, x + 60, y - 6, 18, 13, C.ol); r(ctx, x + 61, y - 5, 16, 10, C.screenOn); r(ctx, x + 61, y - 5, 16, 2, C.screenL)
    r(ctx, x + 12, y + 6, 8, 5, C.paper)
    plantMini(ctx, x + 88, y + 11)
  }}
}

// Switch the decorations to their pixel versions (the illustrated ones are
// kept as `drawSoft`, in case you want them back).
let applied = false
export function registerNewItems() {
  for (const [k, it] of Object.entries(NEW_ITEMS)) {
    if (ITEMS[k]) continue
    const fn = it.draw
    ITEMS[k] = Object.assign(it, {id: k, w: it.w || 1, h: it.h || 1, layer: 'obj', solid: true,
      draw: (...a) => (STYLE?.decor?.[k] || fn)(...a)})
  }
}
export function usePixelDecor() {
  if (applied) return
  applied = true
  for (const [k, it] of Object.entries(ITEMS)) {
    const fn = D[k] || it.draw
    if (D[k]) it.drawSoft = it.draw
    // an office style (src/styles/) may redraw any decoration
    it.draw = (...a) => (STYLE?.decor?.[k] || fn)(...a)
  }
}
