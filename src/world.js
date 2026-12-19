// Builds every map of the campus from config.js: the shared plaza (generated
// from the list of companies) plus one office per company.
import {LAYOUTS} from './layouts.js'
import {BLOCKED, setDecor, expand} from './decor-items.js'

// Tiles you cannot walk through.
export {BLOCKED}

const BUILDING_W = 13
const BUILDING_H = 8 // tall towers: the front shows many floors
const COL_STEP = 17 // building + sidewalk + 2-lane road + sidewalk
const ROW_STEP = 12
const COLS = 4 // towers per street
const MIN_PLOTS = 8 // a plaza always shows at least this many plots (empty ones are "available")
const TOP = 4 // rows above the first street of towers (room for their tops)

// Small deterministic random generator, so every visitor sees the same trees.
function rng(seed) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function blankGrid(w, h, ch) {
  return Array.from({length: h}, () => Array(w).fill(ch))
}

function fill(grid, x, y, w, h, ch) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) grid[j][i] = ch
}

// Where building number `i` (of `n` on one plaza) stands, and its door.
function slot(n, i) {
  const col = i % COLS
  const row = Math.floor(i / COLS)
  const x0 = 4 + col * COL_STEP
  const y0 = TOP + row * ROW_STEP
  const doorX = x0 + Math.floor(BUILDING_W / 2)
  const doorY = y0 + BUILDING_H - 1
  return {x0, y0, doorX, doorY, outside: {x: doorX, y: doorY + 1}}
}

// ---------------------------------------------------------------------------
// "Grand hall" plaza (config.plazaStyle 'hall'): the shared area is indoors.
// A big lobby at the top (city window, crystal fountain, lounges, café corner
// and a private meeting lounge), then galleries of shop-front entrances, four
// to a row: each company's glass doors lead into its office.
const HALL_W = 42
const HALL_LOBBY = 16 // rows: 3 of wall + 13 of floor
const HALL_BAND = 9 // rows: 3 of shop-front wall + 6 of gallery floor
const HALL_X = [3, 11, 23, 31] // left edge of each 8-wide shop front
function hallSlot(n, i) {
  const x0 = HALL_X[i % 4]
  const y0 = HALL_LOBBY + Math.floor(i / 4) * HALL_BAND
  const doorX = x0 + 3
  const doorY = y0 + 2
  return {x0, y0, doorX, doorY, outside: {x: doorX, y: doorY + 1}}
}
function buildHallPlaza(cfg, node) {
  const items = node.items
  const bands = Math.max(2, Math.ceil(items.length / 4))
  const W = HALL_W
  const H = HALL_LOBBY + bands * HALL_BAND + 1
  const g = blankGrid(W, H, ',')
  const portals = []
  const buildings = []
  const plots = []
  const midX = W / 2 // the centre line runs between columns 20 and 21
  // outer walls; the top wall is three rows tall with a wide city window
  fill(g, 0, 0, W, 3, '#')
  fill(g, 13, 0, 16, 3, 'W')
  for (let y = 0; y < H; y++) g[y][0] = g[y][W - 1] = '#'
  fill(g, 0, H - 1, W, 1, '#')
  // the café corner (top left) and the meeting lounge (top right, private)
  fill(g, 2, 3, 6, 1, 'K')
  for (const [tx, ty] of [[2, 6], [6, 6], [2, 9], [6, 9]]) g[ty][tx] = 'T'
  for (let y = 3; y < 10; y++) g[y][33] = 'W'
  fill(g, 34, 10, 7, 1, '#')
  g[10][36] = g[10][37] = 'd'
  fill(g, 35, 5, 4, 2, 'T')
  // shop fronts: three rows of wall, glass doors in the bottom row
  for (let b = 0; b < bands; b++) {
    const y0 = HALL_LOBBY + b * HALL_BAND
    fill(g, 3, y0, 16, 3, '#')
    fill(g, 23, y0, 16, 3, '#')
  }
  items.forEach((it, i) => {
    const s = hallSlot(items.length, i)
    g[s.doorY][s.doorX] = g[s.doorY][s.doorX + 1] = 'O'
    buildings.push({id: it.id, name: it.name, color: it.color, logo: it.logo || '', district: !!it.district, x: s.x0, y: s.y0, w: 8, h: 3, front: true})
    portals.push({x: s.doorX, y: s.doorY, to: it.id})
    portals.push({x: s.doorX + 1, y: s.doorY, to: it.id})
  })
  for (let i = items.length; i < bands * 4; i++) {
    const s = hallSlot(0, i)
    plots.push({x: s.x0, y: s.y0, w: 8, h: 3, n: i + 1, front: true})
  }
  // a district has glass doors in the bottom wall that lead back up a level
  if (node.parentId) {
    g[H - 1][20] = g[H - 1][21] = 'O'
    const back = (cfg.plazaStyle === 'hall' ? hallSlot : slot)(node.siblings, node.index)
    portals.push({x: 20, y: H - 1, to: node.parentId, tx: back.outside.x, ty: back.outside.y})
    portals.push({x: 21, y: H - 1, to: node.parentId, tx: back.outside.x, ty: back.outside.y})
  }

  const decor = []
  const put = (k, x, y, c, t) => decor.push({k, x, y, ...(c ? {c} : {}), ...(t ? {t} : {})})
  // lobby: the crystal fountain under the window, stairs at its sides
  put('pfountain', 18, 3); put('pstairs', 14, 3); put('pstairsr', 25, 3)
  put('psconce', 12, 2); put('psconce', 29, 2)
  put('plantern', 17, 7); put('plantern', 24, 7)
  put('pcaseblue', 13, 7); put('pcasepurple', 28, 7)
  // two lounges on red rugs
  put('prugred', 9, 8); put('psofa2', 10, 8); put('parmchair', 9, 9); put('parmchair', 13, 9); put('pcoffeetable', 10, 9)
  put('prugred', 28, 8); put('psofa2', 29, 8); put('parmchair', 28, 9); put('parmchair', 32, 9); put('pcoffeetable', 29, 9)
  put('ppillar', 15, 12); put('ppillar', 26, 12)
  put('pcrystallamp', 9, 12); put('pcrystallamp', 32, 12); put('panimehero', 12, 4); put('panimemage', 29, 4)
  put('pstandee', 8, 4); put('pposter', 1, 2); put('pposter', 36, 2)
  put('sign', 18, 11, 0, node.parentId ? node.name.split(' (')[0] : 'Welcome')
  put('noteboard', 23, 11, 0, 'Welcome! Walk up to someone to talk. Each glass door leads into a company office.')
  // café corner: stools round the tables
  for (const [tx, ty] of [[2, 6], [6, 6], [2, 9], [6, 9]]) { put('stool', tx - 1, ty, 1); put('stool', tx + 1, ty, 1) }

  // meeting lounge
  put('wbstand', 39, 3)
  // galleries: red carpets to every door, trees and lanterns between them
  for (let b = 0; b < bands; b++) {
    const y0 = HALL_LOBBY + b * HALL_BAND
    for (let i = 0; i < 4; i++) {
      const x0 = HALL_X[i]
      if (b * 4 + i < items.length) put('predcarpet', x0 + 3, y0 + 3)
      put('ppillar', x0, y0 + 3)
      put('ppillar', x0 + 7, y0 + 3)
    }
    put('panimecase', 19, y0 + 3); put('panimecase', 22, y0 + 3)
    put('psofa2', 20, y0 + 5); put('plantern', 19, y0 + 7); put('plantern', 22, y0 + 7)

  }

  return {
    defaultDecor: decor,
    id: node.id,
    name: node.name,
    kind: 'plaza',
    indoor: true,
    baseTheme: 'hall',
    art: [[9, 2], [10, 2], [11, 2], [30, 2], [31, 2], [32, 2]].map(([x, y], i) => ['anime', x, y, i]),
    color: node.color,
    grid: g,
    w: W,
    h: H,
    portals,
    buildings,
    plots,
    zones: [
      {name: 'Meeting Lounge', x: 34, y: 3, w: 7, h: 7, private: true},
      {name: 'Café Corner', x: 1, y: 3, w: 8, h: 8},
      {name: 'Grand Hall', x: 9, y: 3, w: 24, h: 13}
    ],
    spawn: {x: 20, y: 13}
  }
}

// A plaza: a street of buildings at the top, shared commons at the bottom.
// `node.items` are the buildings: companies (door -> their office) or, on a
// big campus, whole districts (door -> that district's own plaza).
function buildPlaza(cfg, node) {
  const items = node.items
  const cols = COLS
  const rows = Math.max(Math.ceil(MIN_PLOTS / cols), Math.ceil(items.length / cols))
  const W = cols * COL_STEP + 4
  const commonsTop = TOP + rows * ROW_STEP
  const H = commonsTop + 21 // commons park + the ring road round it
  const g = blankGrid(W, H, 'g')
  const portals = []
  const buildings = []

  // tree border
  for (let x = 0; x < W; x++) g[0][x] = g[H - 1][x] = 't'
  for (let y = 0; y < H; y++) g[y][0] = g[y][W - 1] = 't'

  // --- city streets ------------------------------------------------------
  //   a = road (asphalt)   r = sidewalk / paving   z, Z = zebra crossings
  // Every building stands on its own block, with a sidewalk all round it,
  // roads between the blocks and zebra crossings at the junctions.
  const roadsX = [] // left column of each 2-lane north-south road
  for (let c = 0; c <= cols; c++) roadsX.push(1 + c * COL_STEP)
  const roadsY = [] // top row of each 2-lane east-west road
  for (let r = 0; r < rows; r++) roadsY.push(TOP + r * ROW_STEP + BUILDING_H + 1)
  const cityBottom = commonsTop - 1 // last sidewalk row above the commons
  // sidewalks: everything between the border and the commons starts as paving
  fill(g, 1, 1, W - 2, cityBottom, 'r')
  for (const y of roadsY) fill(g, 1, y, W - 2, 2, 'a')
  for (const x of roadsX) fill(g, x, 1, 2, cityBottom - 1, 'a')
  // zebra crossings next to every junction
  for (const x of roadsX) for (const y of roadsY) {
    for (const yy of [y - 1, y + 2]) if (yy >= 1 && yy < cityBottom) { g[yy][x] = 'z'; g[yy][x + 1] = 'z' }
    for (const xx of [x - 1, x + 2]) if (xx >= 1 && xx < W - 1) { g[y][xx] = 'Z'; g[y + 1][xx] = 'Z' }
  }
  const midX = Math.floor(W / 2)

  // empty blocks are plots ready for the next company to move in
  const emptyBlocks = []
  const plots = []
  for (let i = items.length; i < cols * rows; i++) {
    const s = slot(cols * rows, i)
    fill(g, s.x0, s.y0, BUILDING_W, BUILDING_H, 'g')
    emptyBlocks.push(s)
    plots.push({x: s.x0, y: s.y0, w: BUILDING_W, h: BUILDING_H, n: i + 1})
  }

  items.forEach((it, i) => {
    const s = slot(items.length, i)
    fill(g, s.x0, s.y0, BUILDING_W, BUILDING_H, 'B')
    g[s.doorY][s.doorX] = 'O'
    buildings.push({id: it.id, name: it.name, color: it.color, logo: it.logo || '', district: !!it.district, x: s.x0, y: s.y0, w: BUILDING_W, h: BUILDING_H})
    portals.push({x: s.doorX, y: s.doorY, to: it.id}) // lands on the target's spawn
  })

  // --- commons ---------------------------------------------------------
  const cy = commonsTop + 1
  // paved square with a fountain
  fill(g, midX - 7, cy + 2, 14, 9, 'r')
  fill(g, midX - 1, cy + 5, 2, 2, 'f')
  for (const [bx, by] of [
    [midX - 5, cy + 3], [midX + 4, cy + 3], [midX - 5, cy + 8], [midX + 4, cy + 8]
  ]) g[by][bx] = 'b'

  // meeting pavilion (private) on the right
  const pvX = W - 15
  fill(g, pvX - 1, cy + 1, 12, 9, 'h')
  fill(g, pvX, cy + 2, 10, 7, 'p')
  g[cy + 9][pvX + 4] = 'p'
  g[cy + 9][pvX + 5] = 'p'
  fill(g, pvX + 3, cy + 4, 4, 3, 'T')

  // cafe terrace on the left
  const cfX = 5
  fill(g, cfX, cy + 2, 11, 8, 'r')
  for (const [tx, ty] of [[cfX + 2, cy + 3], [cfX + 6, cy + 3], [cfX + 2, cy + 7], [cfX + 6, cy + 7]]) {
    g[ty][tx] = 'T'
  }
  g[cy + 2][cfX + 10] = 'K'
  g[cy + 3][cfX + 10] = 'K'

  // a district has a gate in its bottom hedge that leads back up a level
  if (node.parentId) {
    fill(g, midX - 1, cy + 11, 2, H - 1 - (cy + 11), 'r')
    g[H - 1][midX] = 'O'
    const back = slot(node.siblings, node.index)
    portals.push({x: midX, y: H - 1, to: node.parentId, tx: back.outside.x, ty: back.outside.y})
  }

  // --- default decorations (see decor-items.js); people can change them ----
  // ring road round the commons park, so the whole plaza reads as a city
  {
    const top = cityBottom
    const by = H - 5 // bottom road rows: by, by + 1
    const edge = (x, y, ch) => { if (g[y][x] === 'g' || g[y][x] === 't' || g[y][x] === 'r') g[y][x] = ch }
    for (let y = top; y < by + 2; y++) {
      edge(1, y, 'a'); edge(2, y, 'a'); edge(3, y, 'r')
      edge(W - 3, y, 'a'); edge(W - 2, y, 'a'); edge(W - 4, y, 'r')
    }
    for (let x = 1; x < W - 1; x++) {
      if (x > 2 && x < W - 3) { edge(x, by - 1, 'r'); edge(x, by + 2, 'r') } edge(x, by, 'a'); edge(x, by + 1, 'a')
    }
    for (const x of [1, 2, W - 3, W - 2]) for (let y = top; y < by; y++) if (g[y][x] !== 'O') g[y][x] = 'a'
    // crossings at the bottom corners and in front of the park gate
    for (const x of [1, W - 3]) { g[by - 1][x] = g[by - 1][x + 1] = 'z' }
    for (const x of [3, W - 4]) { g[by][x] = g[by + 1][x] = 'Z' }
    for (const x of [midX - 1, midX]) if (g[by][x] === 'a') { g[by][x] = g[by + 1][x] = 'z' }
  }
  const decor = []
  const put = (k, x, y, c, t) => decor.push({k, x, y, ...(c ? {c} : {}), ...(t ? {t} : {})})
  // street lamps on the sidewalks, parked cars, pocket parks
  for (let r = 0; r < rows; r++) {
    const y0 = TOP + r * ROW_STEP
    for (let c = 0; c < cols; c++) {
      const x0 = 4 + c * COL_STEP
      put('lamppost', x0 + 1, y0 + BUILDING_H)
      put('lamppost', x0 + BUILDING_W - 2, y0 + BUILDING_H)
    }
    const ry = roadsY[r]
    put('car', 6 + (r * 5) % 9, ry, 1 + (r % 7))
    put('car', W - 14 - (r * 3) % 7, ry + 1, 3 + (r % 5))
  }
  roadsX.slice(1, -1).forEach((x, i) => put('carv', x + (i % 2), 3 + (i * 4) % 3, 2 + (i % 6)))
  for (const s of emptyBlocks) {
    put('tree', s.x0, s.y0 + BUILDING_H - 1)
    put('tree', s.x0 + BUILDING_W - 1, s.y0 + BUILDING_H - 1)
  }
  // fountain square: flower pots in the corners, a notice board and a sign
  put('flowers', midX - 7, cy + 2, 4)
  put('flowers', midX + 6, cy + 2, 1)
  put('flowers', midX - 7, cy + 10, 2)
  put('flowers', midX + 6, cy + 10, 7)
  put('noteboard', midX + 2, cy + 3, 0, 'Welcome! Walk up to someone to talk. Press the brush button in the toolbar to decorate.')
  put('sign', midX - 3, cy + 3, 0, node.parentId ? node.name.split(' (')[0] : 'Welcome')
  // café terrace: chairs around the tables, string lights, a coffee cart
  for (const [tx, ty] of [[cfX + 2, cy + 3], [cfX + 6, cy + 3], [cfX + 2, cy + 7], [cfX + 6, cy + 7]]) {
    put('stool', tx - 1, ty, 1)
    put('stool', tx + 1, ty, 1)
  }
  for (let x = cfX; x < cfX + 10; x++) put('lights', x, cy + 2)
  put('umbrella', cfX + 9, cy + 6, 2)
  put('umbrella', cfX + 9, cy + 9, 4)
  // meeting pavilion: a whiteboard and plants
  put('wbstand', pvX + 4, cy + 2)
  put('plant', pvX, cy + 2)
  put('plant', pvX + 9, cy + 2)
  put('roundrug', pvX + 1, cy + 5, 3)
  // picnic lawn and a bike rack by the avenue
  put('picnic', midX - 6, cy + 13)
  put('picnic', midX + 3, cy + 13)
  put('bikerack', midX + 2, cy + 11)
  put('bin', midX - 3, cy + 11)

  // scatter some trees on grass, away from paths and doors
  const rand = rng(W * 31 + H)
  for (let n = 0; n < W * 0.8; n++) {
    const x = 1 + Math.floor(rand() * (W - 2))
    const y = commonsTop + Math.floor(rand() * (H - commonsTop - 1))
    if (g[y][x] !== 'g') continue
    let near = false
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const t = g[y + j]?.[x + i]
      if (t && t !== 'g' && t !== 't') near = true
    }
    if (!near) g[y][x] = 't'
  }
  // a few rocks and flower beds on the lawns
  for (let n = 0; n < W * 0.25; n++) {
    const x = 1 + Math.floor(rand() * (W - 2))
    const y = commonsTop + Math.floor(rand() * (H - commonsTop - 1))
    if (g[y][x] === 'g' && g[y][x + 1] === 'g' && g[y][x - 1] === 'g') put(n % 3 ? 'rock' : 'flowerbed', x, y, 1 + (n % 4))
  }

  return {
    defaultDecor: decor,
    id: node.id,
    name: node.name,
    kind: 'plaza',
    color: node.color,
    grid: g,
    w: W,
    h: H,
    portals,
    buildings,
    plots,
    zones: [
      {name: 'Meeting Pavilion', x: pvX, y: cy + 2, w: 10, h: 7, private: true},
      {name: 'Café Terrace', x: cfX, y: cy + 2, w: 11, h: 8},
      {name: 'Fountain Square', x: midX - 7, y: cy + 2, w: 14, h: 9}
    ],
    spawn: {x: midX, y: cy + 12}
  }
}

function buildOffice(c, back) {
  const layout = typeof c.layout === 'object' ? c.layout : LAYOUTS[c.layout || 'small']
  if (!layout) throw new Error(`Company "${c.id}": unknown layout "${c.layout}"`)
  const width = layout.grid[0].length
  layout.grid.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(`Company "${c.id}": layout row ${y} is ${row.length} tiles wide, expected ${width}`)
    }
  })
  const g = layout.grid.map(row => row.split(''))
  const portals = []
  let spawn = null
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (ch === '1') {
        row[x] = 'O'
        if (back.to) portals.push({x, y, to: back.to, tx: back.x, ty: back.y})
        if (!spawn) spawn = {x, y: y - 1}
      }
    })
  )
  return {
    id: c.id,
    name: c.name,
    kind: 'office',
    color: c.color,
    grid: g,
    w: width,
    h: g.length,
    portals,
    zones: (layout.zones || []).map(z => ({...z})),
    spawn: spawn || {x: 1, y: 1},
    baseTheme: c.theme || layout.theme,
    art: layout.art || [],
    defaultDecor: expand(layout.decor || [])
  }
}

// ---------------------------------------------------------------------------
// The world is a tree, so it can grow to any number of companies while every
// single map stays small (fast to draw, and few people per network room):
//
//   plaza (campus square)
//     ├─ up to `districtSize` buildings: a company office, or a district
//     │    └─ a district is another plaza with up to `districtSize` buildings…
//
// With 12 buildings per plaza that is 12 companies on one plaza, 144 with one
// level of districts, 1,728 with two, 20,736 with three, and so on.
// Maps are only built when someone first walks into them.
// ---------------------------------------------------------------------------
export function buildWorld(cfg, hooks = {}) {
  // only one office for now: drop the outside area and the other companies
  if (cfg.onlyOffice) cfg = {...cfg, companies: cfg.companies.filter(c => c.id === cfg.onlyOffice)}
  const ids = new Set()
  for (const c of cfg.companies) {
    if (!/^[a-zA-Z0-9_-]+$/.test(c.id)) throw new Error(`Company id "${c.id}" must be letters/numbers`)
    if (ids.has(c.id) || c.id === 'plaza' || c.id.startsWith('district-')) throw new Error(`Duplicate or reserved company id "${c.id}"`)
    ids.add(c.id)
  }
  const D = Math.max(2, Math.min(12, cfg.districtSize || 12))
  const nodes = new Map() // plaza/district id -> {id, name, items, parentId, index, siblings}
  const parentOf = new Map() // company id -> {parentId, index, siblings}

  function addNode(id, name, color, list, parentId, index, siblings) {
    const node = {id, name, color, parentId, index, siblings, items: []}
    nodes.set(id, node)
    if (list.length <= D) {
      list.forEach((c, i) => {
        node.items.push(c)
        parentOf.set(c.id, {parentId: id, index: i, siblings: list.length})
      })
      return node
    }
    // split into at most D groups of D^k companies each
    let size = 1
    while (size * D < list.length) size *= D
    const groups = []
    for (let i = 0; i < list.length; i += size) groups.push(list.slice(i, i + size))
    groups.forEach((grp, i) => {
      const cid = id === 'plaza' ? `district-${i + 1}` : `${id}.${i + 1}`
      const label = cid.slice('district-'.length)
      const span = grp.length === 1 ? grp[0].name : `${grp[0].name} … ${grp[grp.length - 1].name}`
      const child = addNode(cid, `District ${label} (${span})`, '#5b8def', grp, id, i, groups.length)
      node.items.push({id: cid, name: `District ${label}`, color: child.color, district: true})
    })
    return node
  }
  addNode('plaza', `${cfg.campusName} Plaza`, '#7a8cff', cfg.companies, null, 0, 1)
  const companies = new Map(cfg.companies.map(c => [c.id, c]))

  const cache = new Map()
  function getMap(id) {
    if (typeof id !== 'string') return undefined
    if (cache.has(id)) return cache.get(id)
    let map
    if (nodes.has(id)) map = (cfg.plazaStyle === 'hall' ? buildHallPlaza : buildPlaza)(cfg, nodes.get(id))
    else if (companies.has(id)) {
      const p = parentOf.get(id)
      const door = (cfg.plazaStyle === 'hall' ? hallSlot : slot)(p.siblings, p.index).outside
      // with only one office there is no outside: its front door leads nowhere
      map = buildOffice(companies.get(id), cfg.onlyOffice ? {} : {to: p.parentId, x: door.x, y: door.y})
    } else return undefined
    // doors that lead into another map land on that map's spawn point
    for (const portal of map.portals) {
      if (portal.tx == null) {
        Object.defineProperties(portal, {
          tx: {get: () => getMap(portal.to).spawn.x, enumerable: true},
          ty: {get: () => getMap(portal.to).spawn.y, enumerable: true}
        })
      }
    }
    map.parentId = nodes.get(id)?.parentId ?? parentOf.get(id)?.parentId ?? null
    cache.set(id, map)
    // decorations: the built-in ones, unless someone saved their own (decor.js)
    setDecor(map, map.defaultDecor)
    hooks.onBuild?.(map)
    return map
  }

  // `maps.someId` works like a plain object, but builds maps on demand.
  return new Proxy({}, {
    get: (_, id) => getMap(id),
    has: (_, id) => nodes.has(id) || companies.has(id)
  })
}

export function isBlocked(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return true
  return BLOCKED.has(map.grid[y][x]) || !!map.solid?.has(y * map.w + x)
}

// Where a room's name tag goes (top-left corner of the tag, in map pixels),
// for a tag `tw` pixels wide. tag: 'door' centres it just inside the door
// (the door tiles 'd' in the wall row above the room), clear of the desk and
// shelves along the back wall and of the toolbar at the bottom of the screen.
export function zoneTagPos(map, z, tw, TILE) {
  if (z.tag === 'door') {
    const row = map.grid[z.y - 1] || []
    let a = -1, b = -1
    for (let x = z.x; x < z.x + z.w; x++) if (row[x] === 'd') { if (a < 0) a = x; b = x }
    if (a >= 0) return {x: Math.round((a + b + 1) / 2 * TILE - tw / 2), y: z.y * TILE + 7}
  }
  if (z.tag === 'bottom') return {x: Math.round((z.x + z.w / 2) * TILE - tw / 2), y: (z.y + z.h) * TILE - 27}
  return {x: z.x * TILE + 7, y: z.y * TILE + 7}
}

export function zoneAt(map, x, y) {
  return map.zones.find(z => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) || null
}

export function portalAt(map, x, y) {
  return map.portals.find(p => p.x === x && p.y === y) || null
}

// Breadth-first search for click-to-walk.
export function findPath(map, sx, sy, tx, ty) {
  if (isBlocked(map, tx, ty) && !portalAt(map, tx, ty)) return null
  const key = (x, y) => y * map.w + x
  const prev = new Map([[key(sx, sy), null]])
  const q = [[sx, sy]]
  while (q.length) {
    const [x, y] = q.shift()
    if (x === tx && y === ty) {
      const path = []
      let k = key(x, y)
      while (k !== key(sx, sy)) {
        path.unshift([k % map.w, Math.floor(k / map.w)])
        k = prev.get(k)
      }
      return path
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx
      const ny = y + dy
      const k = key(nx, ny)
      if (prev.has(k) || isBlocked(map, nx, ny)) continue
      // only step onto a portal if it is the destination
      if (portalAt(map, nx, ny) && !(nx === tx && ny === ty)) continue
      prev.set(k, key(x, y))
      q.push([nx, ny])
    }
  }
  return null
}
