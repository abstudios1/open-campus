// "Tuscan villa" office style: an Italian country house.
// Warm plaster walls on stone, arched windows with green shutters,
// terracotta and herringbone floors, carved walnut desks with brass lamps,
// a farmhouse table, a marble kitchen, olive and lemon trees in urns.
// Everything is drawn in code, original pixel art.
import {r, blob, hash, mix, shadow, put, sprite, box, pal, hexOk} from '../pixel.js'

const T = 32
const isWall = ch => ch === '#' || ch === 'W'
const wallAt = (map, x, y) => isWall(map.grid[y]?.[x])
const FLOORS = new Set(['.', 'w', ',', '=', 'd', 'O', '1'])

// colours that belong to the style (the theme's px palette adds the rest)
const K = {
  plaster: '#ead2a4', plasterL: '#f5e3bf', plasterD: '#cfb07c', plasterShade: '#c29e68',
  stone: '#d8c8a6', stoneL: '#e9dcc0', stoneD: '#b5a27c', stoneJoint: '#a08c66',
  cotto: ['#c8693f', '#bf6139', '#cf7446', '#b95b35'], cottoGrout: '#e3c8a2', cottoHi: '#dc8558',
  oak: ['#b98652', '#ae7b49', '#c4925d'], oakSeam: '#7e5430',
  walnut: '#6b4226', walnutL: '#8a5a35', walnutD: '#4a2b16', walnutDD: '#38200f',
  leather: '#2f5a3e', leatherL: '#3f7452',
  velvet: '#8c2f2f', velvetL: '#ad4642', velvetD: '#6a2222',
  olive: '#6b7a3a', oliveL: '#8a9a4f', oliveD: '#4e5a2a', oliveHi: '#a9b86a',
  shutter: '#4f7a4a', shutterL: '#679a5f', shutterD: '#3a5c36',
  glass: '#a8cfe0', glassL: '#e2f2f9',
  iron: '#2b2724', ironL: '#4a433d',
  brass: '#c9a24a', brassL: '#ecd087', brassD: '#94742e',
  marble: '#f1ede6', marbleVein: '#d3cbc0', marbleD: '#c9c0b3',
  urn: '#c8693f', urnL: '#dc8558', urnD: '#93452a',
  lemon: '#f2d23c', lemonD: '#c9a81f', leaf: '#4f7a3a', leafL: '#6b9a4a', leafD: '#36562a', cypress: '#2f4f2f', cypressL: '#456b3f',
  water: '#6fb3d6', waterL: '#bfe5f5', paper: '#f7f1e3', wine: '#6b1f2e', bread: '#d9a35a'
}

// ---------------------------------------------------------------- floors
function floor(ctx, map, kind, x, y) {
  const px = x * T
  const py = y * T
  if (kind === 'w') {
    // herringbone oak parquet: 16 x 4 blocks in zig-zag rows
    r(ctx, px, py, T, T, K.oak[0])
    for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) {
      const gx = x * 4 + i
      const gy = y * 8 + j
      const k = hash(gx, gy)
      const c = K.oak[Math.floor(k * 3)]
      if ((gx + gy) % 2) { r(ctx, px + i * 8, py + j * 4, 8, 4, c); r(ctx, px + i * 8, py + j * 4 + 3, 8, 1, K.oakSeam) }
      else { r(ctx, px + i * 8, py + j * 4, 8, 4, mix(c, '#ffffff', 0.06)); r(ctx, px + i * 8 + 7, py + j * 4, 1, 4, K.oakSeam) }
    }
  } else if (kind === '=') {
    // a large rug in the company colour with a cream border and medallions
    const base = mix(hexOk(map.color), '#7a2a22', 0.88)
    r(ctx, px, py, T, T, base)
    const g = map.grid
    const edge = (dx, dy) => g[y + dy]?.[x + dx] !== '='
    const border = mix(base, '#f3e2bd', 0.7)
    if (edge(0, -1)) { r(ctx, px, py + 2, T, 3, border); r(ctx, px, py + 6, T, 1, K.brass) }
    if (edge(0, 1)) { r(ctx, px, py + T - 5, T, 3, border); r(ctx, px, py + T - 7, T, 1, K.brass) }
    if (edge(-1, 0)) { r(ctx, px + 2, py, 3, T, border); r(ctx, px + 6, py, 1, T, K.brass) }
    if (edge(1, 0)) { r(ctx, px + T - 5, py, 3, T, border); r(ctx, px + T - 7, py, 1, T, K.brass) }
    const m = mix(base, '#f3e2bd', 0.35)
    if ((x + y) % 2 === 0) { r(ctx, px + 14, py + 10, 4, 12, m); r(ctx, px + 10, py + 14, 12, 4, m); r(ctx, px + 15, py + 15, 2, 2, K.brass) }
    else { r(ctx, px + 15, py + 15, 2, 2, m) }
  } else {
    // cotto: hand-made terracotta tiles, every one a slightly different tone
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const k = hash(x * 2 + i, y * 2 + j)
      const c = K.cotto[Math.floor(k * 4)]
      r(ctx, px + i * 16, py + j * 16, 16, 16, c)
      r(ctx, px + i * 16, py + j * 16, 16, 1, K.cottoGrout)
      r(ctx, px + i * 16, py + j * 16, 1, 16, K.cottoGrout)
      r(ctx, px + i * 16 + 2, py + j * 16 + 2, 5, 1, K.cottoHi)
      if (k > 0.8) r(ctx, px + i * 16 + 6 + Math.floor(k * 6), py + j * 16 + 9, 2, 1, mix(c, '#000000', 0.15))
    }
    // small glazed inset at the tile corners, like a Tuscan cotto pattern
    if (kind === ',' && (x + y) % 2 === 0) { r(ctx, px + 14, py + 14, 4, 4, K.cottoGrout); r(ctx, px + 15, py + 15, 2, 2, '#3f7a8c') }
  }
  if (wallAt(map, x, y - 1)) { r(ctx, px, py, T, 4, 'rgba(70,40,10,.25)'); r(ctx, px, py + 4, T, 2, 'rgba(70,40,10,.1)') }
  if (wallAt(map, x - 1, y)) r(ctx, px, py, 3, T, 'rgba(70,40,10,.15)')
}

// ---------------------------------------------------------------- walls
// Thick walls: a stone top, warm plaster front; windows are arched with
// green shutters.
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
  const topH = face ? 14 : T
  // stone top in courses of blocks
  r(ctx, px, py, T, topH, K.stone)
  for (let j = 0; j < topH; j += 7) {
    r(ctx, px, py + j, T, 1, K.stoneJoint)
    const off = ((y * 5 + j) % 2) ? 0 : 8
    for (let i = off; i < T; i += 16) r(ctx, px + i, py + j, 1, Math.min(7, topH - j), K.stoneJoint)
    r(ctx, px + 2 + (hash(x, y + j) * 20 | 0), py + j + 2, 5, 1, K.stoneL)
  }
  if (!L) r(ctx, px, py, 2, topH, K.stoneD)
  if (!R) r(ctx, px + T - 2, py, 2, topH, K.stoneD)
  if (!U) r(ctx, px, py, T, 2, K.stoneL)
  if (glass && !face) {
    // window seen from above: a sill with a wrought-iron grille
    if (vertical) {
      r(ctx, px + 8, py, 16, T, K.glass)
      r(ctx, px + 10, py + 3 + ((y * 7) % 10), 2, 8, K.glassL)
      for (let j = 2; j < T; j += 6) r(ctx, px + 8, py + j, 16, 1, K.iron)
      r(ctx, px + 15, py, 2, T, K.iron)
    } else {
      r(ctx, px, py + 5, T, 9, K.glass)
      r(ctx, px + ((x * 11) % 20), py + 7, 6, 2, K.glassL)
      for (let i = 3; i < T; i += 6) r(ctx, px + i, py + 5, 1, 9, K.iron)
    }
  }
  if ((L || R) && (U || D)) { r(ctx, px + 6, py + 3, T - 12, Math.min(topH, T) - 6, K.stoneL); r(ctx, px + 8, py + 5, T - 16, 2, '#f4ecd9') }
  if (face) {
    // plaster front with a stone base
    r(ctx, px, py + 14, T, 18, K.plaster)
    r(ctx, px, py + 14, T, 1, K.plasterL)
    for (let i = 0; i < 4; i++) r(ctx, px + (hash(x, i) * 28 | 0), py + 16 + (hash(i, x) * 10 | 0), 3, 1, K.plasterD)
    r(ctx, px, py + 28, T, 4, K.stoneD)
    r(ctx, px, py + 28, T, 1, K.stone)
    if (glass) {
      // an arched window with open green shutters
      r(ctx, px + 9, py + 15, 14, 12, K.plasterShade)
      r(ctx, px + 10, py + 17, 12, 10, K.glass)
      r(ctx, px + 11, py + 16, 10, 1, K.glass)
      r(ctx, px + 12, py + 15, 8, 1, K.glass)
      r(ctx, px + 15, py + 16, 2, 11, K.iron)
      r(ctx, px + 10, py + 21, 12, 1, K.iron)
      r(ctx, px + 12, py + 18, 2, 3, K.glassL)
      r(ctx, px + 4, py + 16, 5, 11, K.shutterD)
      r(ctx, px + 5, py + 17, 3, 9, K.shutter)
      r(ctx, px + 23, py + 16, 5, 11, K.shutterD)
      r(ctx, px + 24, py + 17, 3, 9, K.shutter)
      for (let j = 18; j < 26; j += 2) { r(ctx, px + 5, py + j, 3, 1, K.shutterL); r(ctx, px + 24, py + j, 3, 1, K.shutterL) }
      r(ctx, px + 8, py + 27, 16, 2, K.stoneL) // sill
    } else if ((x * 3 + y) % 5 === 0) {
      // a small wall lantern
      r(ctx, px + 15, py + 17, 2, 3, K.iron)
      r(ctx, px + 13, py + 19, 6, 6, K.iron)
      r(ctx, px + 14, py + 20, 4, 4, '#ffd77a')
    }
  }
}

// Doorways: a stone arch and threshold.
function doorway(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const horiz = wallAt(map, x - 1, y) || wallAt(map, x + 1, y)
  if (horiz) {
    r(ctx, px, py + 24, T, 8, K.stone)
    r(ctx, px, py + 24, T, 1, K.stoneL)
    r(ctx, px, py + 31, T, 1, K.stoneD)
    if (wallAt(map, x - 1, y)) { r(ctx, px, py, 4, T, K.stoneD); r(ctx, px + 1, py, 2, T, K.stone) }
    if (wallAt(map, x + 1, y)) { r(ctx, px + T - 4, py, 4, T, K.stoneD); r(ctx, px + T - 3, py, 2, T, K.stone) }
  } else {
    r(ctx, px, py, 6, T, K.stone)
    r(ctx, px + 5, py, 1, T, K.stoneD)
    r(ctx, px, py, T, 4, K.stoneD)
    r(ctx, px, py + T - 4, T, 4, K.stoneD)
  }
}

// The main door: heavy walnut double doors under a stone arch.
function exitDoor(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const left = map.grid[y][x - 1] !== 'O' && map.grid[y][x - 1] !== '1'
  r(ctx, px, py, T, T, K.cotto[0])
  r(ctx, px, py, T, 22, K.stoneD)
  r(ctx, px + (left ? 3 : 0), py + 2, T - 3, 20, K.walnutD)
  r(ctx, px + (left ? 5 : 1), py + 4, T - 6, 17, K.walnut)
  for (let j = 7; j < 21; j += 5) r(ctx, px + (left ? 5 : 1), py + j, T - 6, 1, K.walnutD)
  for (let i = 8; i < T - 4; i += 6) for (let j = 6; j < 20; j += 5) r(ctx, px + i, py + j, 1, 1, K.brass)
  r(ctx, left ? px + T - 5 : px + 2, py + 11, 3, 3, K.brass)
  r(ctx, px, py + 23, T, 9, '#8a5a35')
  for (let i = 2; i < T; i += 3) r(ctx, px + i, py + 25, 1, 5, '#a47045')
}

// ---------------------------------------------------------------- furniture
function chairSprite(dir) {
  return sprite('tchair' + dir, 18, 22, c => {
    if (dir === 'up') { // front: curved wooden back, red velvet seat
      r(c, 3, 0, 12, 2, K.walnutL)
      r(c, 2, 1, 14, 9, K.walnut)
      r(c, 4, 3, 10, 5, K.velvet)
      r(c, 5, 3, 8, 1, K.velvetL)
      r(c, 1, 10, 16, 6, K.velvet)
      r(c, 2, 10, 14, 2, K.velvetL)
      r(c, 1, 16, 16, 2, K.walnut)
      r(c, 2, 18, 2, 4, K.walnutD)
      r(c, 14, 18, 2, 4, K.walnutD)
    } else { // from behind: the carved back
      r(c, 2, 1, 14, 12, K.walnut)
      r(c, 3, 1, 12, 2, K.walnutL)
      r(c, 5, 5, 2, 7, K.walnutD)
      r(c, 8, 5, 2, 7, K.walnutD)
      r(c, 11, 5, 2, 7, K.walnutD)
      r(c, 1, 13, 16, 4, K.velvetD)
      r(c, 2, 17, 2, 5, K.walnutD)
      r(c, 14, 17, 2, 5, K.walnutD)
    }
  })
}
function chair(ctx, cx, by, dir = 'down') {
  shadow(ctx, cx, by - 1, 8)
  put(ctx, chairSprite(dir), cx - 9, by - 22)
}

// Writing desks: carved walnut with a green leather top, a brass lamp,
// a laptop, an inkwell or a stack of letters.
function desk(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'D'
  const R = g[y][x + 1] === 'D'
  const x0 = px + (L ? 0 : 1)
  const w = T - (L ? 0 : 1) - (R ? 0 : 1)
  shadow(ctx, px + 16, py + 30, 15)
  r(ctx, x0, py + 5, w, 24, K.walnutDD)
  r(ctx, x0 + (L ? 0 : 1), py + 6, w - (L ? 0 : 1) - (R ? 0 : 1), 14, K.walnut)
  r(ctx, x0 + (L ? 0 : 1), py + 6, w - (L ? 0 : 1) - (R ? 0 : 1), 1, K.walnutL)
  // leather writing surface
  r(ctx, x0 + (L ? 0 : 4), py + 9, w - (L ? 0 : 4) - (R ? 0 : 4), 9, K.leather)
  r(ctx, x0 + (L ? 0 : 4), py + 9, w - (L ? 0 : 4) - (R ? 0 : 4), 1, K.leatherL)
  // front with carved drawer panels and brass pulls
  r(ctx, x0 + (L ? 0 : 1), py + 20, w - (L ? 0 : 1) - (R ? 0 : 1), 8, K.walnutD)
  r(ctx, px + 4, py + 21, 10, 6, K.walnut); r(ctx, px + 18, py + 21, 10, 6, K.walnut)
  r(ctx, px + 8, py + 23, 2, 2, K.brass); r(ctx, px + 22, py + 23, 2, 2, K.brass)
  if (!L) { r(ctx, x0, py + 28, 3, 3, K.walnutDD) }
  if (!R) { r(ctx, x0 + w - 3, py + 28, 3, 3, K.walnutDD) }
  // brass banker's lamp with a green shade
  const lx = L ? px + 24 : px + 4
  r(ctx, lx + 2, py + 6, 2, 6, K.brassD)
  r(ctx, lx, py + 11, 6, 2, K.brass)
  r(ctx, lx - 2, py + 2, 10, 5, K.iron)
  r(ctx, lx - 1, py + 3, 8, 3, '#2f6b45')
  r(ctx, lx, py + 3, 6, 1, '#4f9a68')
  // an open laptop
  r(ctx, px + 11, py + 1, 12, 9, K.iron)
  r(ctx, px + 12, py + 2, 10, 7, '#4f8fb8')
  r(ctx, px + 12, py + 2, 10, 2, '#9fd0ea')
  r(ctx, px + 10, py + 10, 14, 4, '#a7a29a')
  r(ctx, px + 11, py + 11, 12, 2, '#cfcac1')
  const k = hash(x, y)
  if (k < 0.5) { r(ctx, px + (L ? 3 : 25), py + 12, 4, 4, K.iron); r(ctx, px + (L ? 4 : 26), py + 10, 1, 3, K.paper) } // inkwell and quill
  else { r(ctx, px + (L ? 2 : 24), py + 12, 6, 5, K.paper); r(ctx, px + (L ? 3 : 25), py + 14, 4, 1, K.wine) } // letters with a wax seal
  const below = g[y + 1]?.[x]
  if (below && FLOORS.has(below) && below !== 'O') chair(ctx, px + 16, py + T + 19, 'down')
}

// Meeting tables: a long rustic farmhouse table with olive oil, bread and wine.
function table(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'T'
  const R = g[y][x + 1] === 'T'
  const U = g[y - 1]?.[x] === 'T'
  const D = g[y + 1]?.[x] === 'T'
  const a = L ? 0 : 3
  const b = R ? 0 : 3
  const top = U ? 0 : 5
  const bot = D ? 0 : 6
  if (!D) shadow(ctx, px + 16, py + T - 2, 15)
  r(ctx, px + a, py + top, T - a - b, T - top - bot + (D ? 0 : 1), K.walnutDD)
  const ix = px + a + (L ? 0 : 1)
  const iw = T - a - b - (L ? 0 : 1) - (R ? 0 : 1)
  r(ctx, ix, py + top + (U ? 0 : 1), iw, T - top - bot - (U ? 0 : 1) - (D ? 0 : 5), K.oak[1])
  // planks run the length of the table
  for (let j = py + top + 4; j < py + T - bot - 5; j += 7) r(ctx, ix, j, iw, 1, K.oakSeam)
  if (!U) r(ctx, ix, py + top + 1, iw, 1, K.oak[2])
  if (!D) { r(ctx, ix, py + T - bot - 4, iw, 4, K.walnut); if (!L) r(ctx, px + 4, py + T - 3, 3, 3, K.walnutDD); if (!R) r(ctx, px + T - 7, py + T - 3, 3, 3, K.walnutDD) }
  const k = hash(x, y)
  if (k < 0.25) { r(ctx, px + 13, py + 6, 4, 12, '#3f5a2a'); r(ctx, px + 14, py + 4, 2, 3, K.brass); r(ctx, px + 14, py + 8, 2, 4, '#6b8a3f') } // olive oil bottle
  else if (k < 0.45) { r(ctx, px + 9, py + 11, 14, 6, K.bread); r(ctx, px + 10, py + 12, 12, 1, '#efc77f'); r(ctx, px + 13, py + 14, 1, 2, '#9a6a2f'); r(ctx, px + 18, py + 14, 1, 2, '#9a6a2f') } // bread
  else if (k < 0.6) { r(ctx, px + 14, py + 7, 3, 10, K.wine); r(ctx, px + 15, py + 5, 1, 3, K.wine); r(ctx, px + 20, py + 12, 3, 4, K.glassL) } // wine and a glass
  else if (k < 0.75) { r(ctx, px + 9, py + 10, 10, 8, K.paper); r(ctx, px + 10, py + 12, 6, 1, '#a39a88'); r(ctx, px + 10, py + 14, 7, 1, '#a39a88') } // notes
  const free = ch => ch === '.' || ch === '=' || ch === 'w' || ch === ','
  if (!U && free(g[y - 1]?.[x])) chair(ctx, px + 16, py + 6, 'up')
  if (!D && free(g[y + 1]?.[x])) chair(ctx, px + 16, py + T + 19, 'down')
}

// Sofas: olive velvet with rolled arms and buttoned back.
function sofa(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'S'
  const R = g[y][x + 1] === 'S'
  shadow(ctx, px + 16, py + T - 1, 15)
  const a = L ? 0 : 1
  const w = T - a - (R ? 0 : 1)
  const ix = px + a + (L ? 0 : 1)
  const iw = w - (L ? 0 : 1) - (R ? 0 : 1)
  r(ctx, px + a, py + 2, w, 27, K.oliveD)
  r(ctx, ix, py + 3, iw, 11, K.olive)
  r(ctx, ix, py + 3, iw, 2, K.oliveL)
  for (let i = px + 5; i < px + T - 3; i += 7) r(ctx, i, py + 8, 1, 1, K.oliveD) // buttons
  r(ctx, ix, py + 14, iw, 10, K.oliveL)
  r(ctx, ix, py + 14, iw, 1, K.oliveHi)
  r(ctx, ix, py + 24, iw, 4, K.oliveD)
  r(ctx, px + 16, py + 15, 1, 8, K.olive)
  r(ctx, px + 4, py + 28, 2, 3, K.walnutD); r(ctx, px + T - 6, py + 28, 2, 3, K.walnutD)
  // rolled arms
  if (!L) { blob(ctx, px + 5, py + 13, 4, 4, K.oliveD); blob(ctx, px + 5, py + 13, 3, 3, K.olive); r(ctx, px + 1, py + 14, 8, 14, K.oliveD); r(ctx, px + 2, py + 15, 6, 12, K.olive) }
  if (!R) { blob(ctx, px + T - 5, py + 13, 4, 4, K.oliveD); blob(ctx, px + T - 5, py + 13, 3, 3, K.olive); r(ctx, px + T - 9, py + 14, 8, 14, K.oliveD); r(ctx, px + T - 8, py + 15, 6, 12, K.olive) }
  if (!L) { r(ctx, px + 9, py + 8, 9, 8, K.velvetD); r(ctx, px + 10, py + 9, 7, 6, K.velvet); r(ctx, px + 11, py + 10, 3, 1, K.velvetL) } // cushion
}

// Counters: marble tops on terracotta-tiled fronts, with an espresso pot,
// lemons and jars of pasta.
function counter(ctx, map, x, y) {
  const px = x * T
  const py = y * T
  const g = map.grid
  const L = g[y][x - 1] === 'K'
  const R = g[y][x + 1] === 'K'
  shadow(ctx, px + 16, py + T - 1, 16)
  const ix = px + (L ? 0 : 1)
  const iw = T - (L ? 0 : 1) - (R ? 0 : 1)
  r(ctx, px, py + 3, T, 27, K.walnutDD)
  r(ctx, ix, py + 4, iw, 12, K.marble)
  r(ctx, ix, py + 4, iw, 1, '#ffffff')
  r(ctx, px + 4 + (x * 7 % 14), py + 7, 9, 1, K.marbleVein)
  r(ctx, px + 2 + (x * 5 % 18), py + 11, 6, 1, K.marbleVein)
  r(ctx, ix, py + 16, iw, 13, K.cotto[0])
  for (let i = 0; i < T; i += 8) r(ctx, px + i, py + 16, 1, 13, K.cottoGrout)
  r(ctx, ix, py + 22, iw, 1, K.cottoGrout)
  r(ctx, ix, py + 16, iw, 1, K.marbleD)
  const k = (x * 7 + y) % 5
  if (k === 0) { // moka pot on a hob
    r(ctx, px + 10, py + 6, 12, 8, '#3a3a3a'); r(ctx, px + 11, py + 7, 10, 6, '#555'); r(ctx, px + 13, py - 2, 6, 9, '#8f949c'); r(ctx, px + 14, py - 3, 4, 2, '#2b2b2b'); r(ctx, px + 19, py + 1, 3, 2, '#2b2b2b')
  } else if (k === 2) { // copper sink
    r(ctx, px + 7, py + 6, 18, 8, '#9a5a32'); r(ctx, px + 8, py + 7, 16, 6, '#c47a45'); r(ctx, px + 15, py + 1, 2, 6, K.brass)
  } else if (k === 3) { // bowl of lemons
    r(ctx, px + 8, py + 9, 16, 5, '#2f5f8c'); r(ctx, px + 9, py + 9, 14, 1, '#f3efe6')
    r(ctx, px + 10, py + 6, 4, 4, K.lemon); r(ctx, px + 14, py + 5, 4, 4, K.lemon); r(ctx, px + 18, py + 6, 4, 4, K.lemonD); r(ctx, px + 15, py + 4, 2, 1, K.leaf)
  } else if (k === 4) { // jars of pasta
    for (const [i, c] of [[7, '#e8c46a'], [15, '#d9a44a'], [23, '#efd790']]) { r(ctx, px + i, py + 3, 6, 10, K.glassL); r(ctx, px + i + 1, py + 6, 4, 6, c); r(ctx, px + i, py + 2, 6, 2, K.walnut) }
  }
}

// Plants: a lemon tree in a terracotta urn (tall) or a small olive bush.
function plantSprite(tall) {
  const H = tall ? 44 : 30
  return sprite('tplant' + (tall ? 't' : ''), 26, H, c => {
    // terracotta urn with a rolled rim
    r(c, 7, H - 11, 12, 11, K.urn)
    r(c, 5, H - 13, 16, 3, K.urnL)
    r(c, 6, H - 10, 2, 8, K.urnL)
    r(c, 15, H - 10, 3, 10, K.urnD)
    r(c, 8, H - 7, 10, 1, K.urnD)
    if (tall) {
      r(c, 12, H - 22, 2, 10, '#6b4a2a') // trunk
      blob(c, 13, 13, 11, 11, K.leafD)
      blob(c, 12, 12, 9, 9, K.leaf)
      blob(c, 10, 9, 5, 4, K.leafL)
      for (const [x, y] of [[6, 14], [16, 8], [18, 17], [9, 20], [13, 4]]) { r(c, x, y, 3, 3, K.lemon); r(c, x + 2, y + 2, 1, 1, K.lemonD) }
    } else {
      // olive bush: silvery leaves
      blob(c, 13, H - 20, 10, 7, '#5a6b3a')
      blob(c, 12, H - 21, 8, 5, '#7d8f55')
      for (let i = 0; i < 9; i++) r(c, 4 + (i * 7) % 18, H - 26 + (i * 5) % 10, 2, 1, '#b9c78f')
      for (const [x, y] of [[8, H - 19], [16, H - 22], [12, H - 17]]) r(c, x, y, 2, 2, '#2f2a3a')
    }
  })
}
function plant(ctx, cx, by, tall = false) {
  shadow(ctx, cx, by - 1, 9)
  put(ctx, plantSprite(tall), cx - 13, by - (tall ? 44 : 30))
}
// A cypress: tall and narrow.
function cypress(ctx, x, y) {
  shadow(ctx, x + 16, y + 29, 7)
  const s = sprite('tcypress', 16, 54, c => {
    r(c, 3, 44, 10, 10, K.urn); r(c, 2, 43, 12, 2, K.urnL); r(c, 10, 45, 2, 9, K.urnD)
    for (let j = 0; j < 42; j++) {
      const w = Math.round(6 * Math.sin(Math.PI * Math.min(1, (j + 2) / 46)) + 1)
      r(c, 8 - w, j + 2, w * 2, 1, K.cypress)
      if (j % 4 === 0) r(c, 8 - w + 1, j + 2, Math.max(1, w - 1), 1, K.cypressL)
    }
  })
  put(ctx, s, x + 8, y + 30 - 54)
}

// ---------------------------------------------------------------- decorations
const decor = {
  plant: (ctx, x, y) => plant(ctx, x + 16, y + 30),
  tallplant: (ctx, x, y) => cypress(ctx, x, y),
  // gilded frame with a Tuscan landscape: hills, cypresses, sky
  wallart: (ctx, x, y) => {
    box(ctx, x + 3, y + 5, 26, 18, K.brassD)
    r(ctx, x + 4, y + 6, 24, 16, K.brass)
    r(ctx, x + 6, y + 8, 20, 12, '#9fcbe6')
    r(ctx, x + 6, y + 14, 20, 6, '#a3b25f')
    r(ctx, x + 6, y + 16, 9, 4, '#7d8f45')
    r(ctx, x + 15, y + 15, 11, 5, '#c9b46a')
    r(ctx, x + 18, y + 10, 2, 6, K.cypress)
    r(ctx, x + 21, y + 11, 2, 5, K.cypress)
    r(ctx, x + 8, y + 9, 3, 2, '#fff3c4')
  },
  bookshelf: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 14)
    box(ctx, x + 2, y - 12, 28, 41, K.walnutD)
    r(ctx, x + 4, y - 10, 24, 37, K.walnutDD)
    r(ctx, x + 3, y - 12, 26, 2, K.walnutL)
    const books = ['#7a2a2a', '#2f5a3e', '#8a6a2a', '#3a3f6b', '#a5552f', '#e6d6b0']
    for (let s = 0; s < 4; s++) {
      const sy = y - 10 + s * 9
      let bx = x + 4
      for (let i = 0; bx < x + 26; i++) {
        const w = 2 + ((i + s) % 3 ? 1 : 0)
        const h = 7 - ((i * 3 + s) % 3)
        r(ctx, bx, sy + 8 - h, w, h, books[(i * 5 + s * 3) % books.length])
        if (h > 5) r(ctx, bx, sy + 8 - h + 2, w, 1, K.brass)
        bx += w + 1
      }
      r(ctx, x + 4, sy + 8, 24, 1, K.walnut)
    }
  },
  // wingback armchair in red velvet
  armchair: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 13)
    box(ctx, x + 4, y + 1, 24, 28, K.velvetD)
    r(ctx, x + 6, y + 2, 20, 10, K.velvet)
    r(ctx, x + 7, y + 3, 18, 2, K.velvetL)
    r(ctx, x + 9, y + 13, 14, 12, K.velvetL)
    r(ctx, x + 4, y + 8, 5, 19, K.velvet)
    r(ctx, x + 23, y + 8, 5, 19, K.velvet)
    r(ctx, x + 6, y + 29, 2, 2, K.walnutDD); r(ctx, x + 24, y + 29, 2, 2, K.walnutDD)
  },
  coffeetable: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 27, 13)
    box(ctx, x + 3, y + 9, 26, 17, K.walnutD)
    r(ctx, x + 4, y + 10, 24, 10, K.marble)
    r(ctx, x + 8, y + 13, 10, 1, K.marbleVein)
    r(ctx, x + 4, y + 20, 24, 5, K.walnut)
    r(ctx, x + 19, y + 11, 6, 5, '#2f5f8c'); r(ctx, x + 20, y + 10, 4, 2, K.lemon)
    r(ctx, x + 7, y + 14, 6, 4, K.paper)
  },
  roundrug: (ctx, x, y, o) => {
    const c = '#8a3426'
    blob(ctx, x + 16, y + 16, 30, 22, '#e9d3a3')
    blob(ctx, x + 16, y + 16, 27, 19, c)
    blob(ctx, x + 16, y + 16, 15, 10, '#e9d3a3')
    blob(ctx, x + 16, y + 16, 12, 8, mix(c, '#000000', 0.2))
    r(ctx, x + 14, y + 14, 4, 4, K.brass)
  },
  rug: (ctx, x, y, o) => {
    const c = '#8a3426'
    r(ctx, x - 16, y - 8, 96, 48, '#e9d3a3')
    r(ctx, x - 13, y - 5, 90, 42, c)
    r(ctx, x - 8, y, 80, 32, mix(c, '#000000', 0.18))
    for (let i = 0; i < 80; i += 8) { r(ctx, x - 8 + i, y + 2, 4, 2, '#e9d3a3'); r(ctx, x - 8 + i, y + 28, 4, 2, '#e9d3a3') }
    r(ctx, x + 22, y + 10, 20, 12, mix(c, '#e9d3a3', 0.4))
    r(ctx, x + 28, y + 13, 8, 6, K.brass)
  },
  floorlamp: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 6)
    r(ctx, x + 12, y + 27, 8, 2, K.iron)
    r(ctx, x + 15, y - 4, 2, 31, K.iron)
    r(ctx, x + 13, y + 6, 1, 3, K.iron); r(ctx, x + 18, y + 6, 1, 3, K.iron)
    r(ctx, x + 9, y - 12, 14, 9, '#efd9a6')
    r(ctx, x + 10, y - 11, 12, 1, '#fff4d6')
    r(ctx, x + 9, y - 4, 14, 1, K.brassD)
  },
  cabinet: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 13)
    box(ctx, x + 3, y - 4, 26, 33, K.walnutD)
    r(ctx, x + 4, y - 3, 24, 2, K.walnutL)
    r(ctx, x + 5, y, 10, 26, K.walnut); r(ctx, x + 17, y, 10, 26, K.walnut)
    r(ctx, x + 7, y + 3, 6, 9, K.walnutL); r(ctx, x + 19, y + 3, 6, 9, K.walnutL)
    r(ctx, x + 7, y + 15, 6, 9, K.walnutL); r(ctx, x + 19, y + 15, 6, 9, K.walnutL)
    r(ctx, x + 14, y + 12, 1, 3, K.brass); r(ctx, x + 17, y + 12, 1, 3, K.brass)
  },
  // a wall fountain with a lion's head: stands in for the clock on the wall
  clock: (ctx, x, y) => {
    r(ctx, x + 6, y + 2, 20, 22, K.stoneD)
    r(ctx, x + 7, y + 3, 18, 20, K.stone)
    blob(ctx, x + 16, y + 10, 5, 5, '#c9a24a')
    r(ctx, x + 14, y + 9, 1, 1, K.iron); r(ctx, x + 17, y + 9, 1, 1, K.iron)
    r(ctx, x + 15, y + 14, 2, 8, K.waterL)
    r(ctx, x + 5, y + 22, 22, 7, K.stoneD)
    r(ctx, x + 6, y + 23, 20, 4, K.water)
    r(ctx, x + 10, y + 24, 6, 1, K.waterL)
  },
  stool: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 28, 7)
    r(ctx, x + 10, y + 12, 12, 4, K.walnutD); r(ctx, x + 11, y + 12, 10, 2, K.velvet)
    r(ctx, x + 11, y + 16, 2, 12, K.walnutD); r(ctx, x + 19, y + 16, 2, 12, K.walnutD); r(ctx, x + 12, y + 22, 8, 1, K.walnut)
  },
  roundtable: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 28, 12)
    blob(ctx, x + 16, y + 14, 12, 8, K.walnutD)
    blob(ctx, x + 16, y + 13, 11, 7, K.marble)
    r(ctx, x + 10, y + 11, 8, 1, K.marbleVein)
    r(ctx, x + 15, y + 21, 3, 7, K.iron); r(ctx, x + 11, y + 27, 11, 2, K.iron)
    r(ctx, x + 18, y + 9, 3, 4, K.paper); r(ctx, x + 19, y + 10, 1, 2, '#6b3a1e')
  },
  // terracotta amphora of water instead of a water cooler
  cooler: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 8)
    blob(ctx, x + 16, y + 14, 8, 11, K.urnD)
    blob(ctx, x + 15, y + 13, 7, 10, K.urn)
    r(ctx, x + 12, y + 6, 3, 10, K.urnL)
    r(ctx, x + 13, y, 6, 4, K.urnD); r(ctx, x + 12, y - 1, 8, 2, K.urnL)
    r(ctx, x + 14, y + 25, 4, 4, K.urnD)
    r(ctx, x + 9, y + 12, 14, 1, K.cottoGrout)
  },
  // wine rack instead of a vending machine
  vending: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 14)
    box(ctx, x + 2, y - 12, 28, 41, K.walnutD)
    r(ctx, x + 3, y - 12, 26, 2, K.walnutL)
    for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
      const bx = x + 5 + i * 6
      const by = y - 8 + j * 7
      r(ctx, bx, by, 5, 5, K.walnutDD)
      blob(ctx, bx + 2, by + 2, 2, 2, (i + j) % 3 ? K.wine : '#3f5a2a')
    }
  },
  // a tall walnut pantry instead of a fridge
  fridge: (ctx, x, y) => {
    shadow(ctx, x + 16, y + 29, 13)
    box(ctx, x + 4, y - 12, 24, 41, K.walnutD)
    r(ctx, x + 5, y - 11, 22, 2, K.walnutL)
    r(ctx, x + 6, y - 8, 9, 34, K.walnut); r(ctx, x + 17, y - 8, 9, 34, K.walnut)
    r(ctx, x + 8, y - 5, 5, 12, K.walnutL); r(ctx, x + 19, y - 5, 5, 12, K.walnutL)
    r(ctx, x + 8, y + 11, 5, 12, K.walnutL); r(ctx, x + 19, y + 11, 5, 12, K.walnutL)
    r(ctx, x + 15, y + 6, 1, 4, K.brass); r(ctx, x + 17, y + 6, 1, 4, K.brass)
  },
  // carved walnut reception desk with a marble top
  reception: (ctx, x, y) => {
    shadow(ctx, x + 48, y + 30, 46)
    r(ctx, x + 1, y + 6, 94, 24, K.walnutDD)
    r(ctx, x + 2, y + 7, 92, 9, K.marble)
    r(ctx, x + 2, y + 7, 92, 1, '#ffffff')
    r(ctx, x + 12, y + 10, 20, 1, K.marbleVein); r(ctx, x + 50, y + 12, 16, 1, K.marbleVein)
    r(ctx, x + 2, y + 16, 92, 13, K.walnut)
    for (let i = 6; i < 90; i += 15) { r(ctx, x + i, y + 18, 11, 9, K.walnutD); r(ctx, x + i + 1, y + 19, 9, 7, K.walnutL) }
    r(ctx, x + 2, y + 16, 92, 1, K.brass)
    r(ctx, x + 40, y - 2, 14, 10, K.iron); r(ctx, x + 41, y - 1, 12, 7, '#4f8fb8')
    r(ctx, x + 70, y + 2, 6, 6, K.brass); r(ctx, x + 71, y + 3, 4, 2, K.brassL) // service bell
    r(ctx, x + 14, y + 1, 4, 7, '#3f5a2a'); blob(ctx, x + 16, y - 1, 4, 3, K.leaf); r(ctx, x + 15, y - 2, 2, 2, K.lemon)
  },
  divider: (ctx, x, y) => {
    // low planter of lavender between desks
    r(ctx, x + 2, y + 18, 28, 10, K.urnD)
    r(ctx, x + 3, y + 18, 26, 8, K.urn)
    r(ctx, x + 3, y + 18, 26, 1, K.urnL)
    for (let i = 4; i < 28; i += 3) { r(ctx, x + i, y + 9 + (i % 4), 2, 9 - (i % 4), '#6b7a4a'); r(ctx, x + i, y + 8 + (i % 4), 2, 3, '#8d74c4') }
  }
}

export default {
  id: 'tuscan',
  floor, wall, doorway, exitDoor, desk, table, sofa, counter, plant, chair, decor
}
