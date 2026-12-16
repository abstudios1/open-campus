// Builds every map of the campus from config.js: the shared plaza (generated
// from the list of companies) plus one office per company.
import {LAYOUTS} from './layouts.js'
import {BLOCKED, setDecor, expand} from './decor-items.js'

// Tiles you cannot walk through.
export {BLOCKED}

const BUILDING_W = 13
const BUILDING_H = 6
const COL_STEP = 16
const ROW_STEP = 9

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
  const cols = Math.max(3, Math.min(n, 4))
  const col = i % cols
  const row = Math.floor(i / cols)
  const x0 = 3 + col * COL_STEP
  const y0 = 2 + row * ROW_STEP
  const doorX = x0 + Math.floor(BUILDING_W / 2)
  const doorY = y0 + BUILDING_H - 1
  return {x0, y0, doorX, doorY, outside: {x: doorX, y: doorY + 1}}
}

// A plaza: a street of buildings at the top, shared commons at the bottom.
// `node.items` are the buildings: companies (door -> their office) or, on a
// big campus, whole districts (door -> that district's own plaza).
function buildPlaza(cfg, node) {
  const items = node.items
  const cols = Math.max(3, Math.min(items.length, 4))
  const rows = Math.max(1, Math.ceil(items.length / cols))
  const W = cols * COL_STEP + 4
  const commonsTop = 2 + rows * ROW_STEP
  const H = commonsTop + 17
  const g = blankGrid(W, H, 'g')
  const portals = []
  const buildings = []

  // tree border
  for (let x = 0; x < W; x++) g[0][x] = g[H - 1][x] = 't'
  for (let y = 0; y < H; y++) g[y][0] = g[y][W - 1] = 't'

  // street in front of every row of buildings
  for (let r = 0; r < rows; r++) {
    const y0 = 2 + r * ROW_STEP
    fill(g, 1, y0 + BUILDING_H, W - 2, 2, 'r')
  }
  // main avenue down the middle into the commons
  const midX = Math.floor(W / 2)
  fill(g, midX - 1, 2 + BUILDING_H, 2, commonsTop - 2 - BUILDING_H + 3, 'r')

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
  const cfX = 3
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
  const decor = []
  const put = (k, x, y, c, t) => decor.push({k, x, y, ...(c ? {c} : {}), ...(t ? {t} : {})})
  for (let r = 0; r < rows; r++) {
    const y0 = 2 + r * ROW_STEP
    // lamp posts along each street, flower beds and bushes between buildings
    for (let x = 4; x < W - 3; x += 7) if (Math.abs(x - midX) > 2) put('lamppost', x, y0 + BUILDING_H + 2)
    for (let c = 0; c <= cols; c++) {
      const gx = 3 + c * COL_STEP - 2
      if (gx < 1 || gx > W - 2) continue
      put('flowerbed', gx, y0 + 4, 1 + ((c + r) % 4))
      put('bush', gx, y0 + 1)
    }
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
        portals.push({x, y, to: back.to, tx: back.x, ty: back.y})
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
    if (nodes.has(id)) map = buildPlaza(cfg, nodes.get(id))
    else if (companies.has(id)) {
      const p = parentOf.get(id)
      const door = slot(p.siblings, p.index).outside
      map = buildOffice(companies.get(id), {to: p.parentId, x: door.x, y: door.y})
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
