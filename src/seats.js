// ---------------------------------------------------------------------------
//  Seats: which places you can sit on, which way you face when you sit there,
//  and who is sitting where. This file knows nothing about how things are
//  drawn, so the map art can change without touching it.
//
//  Where seats come from:
//    1. The map grid (layouts.js / world.js), by GRID_SEATS below:
//         a floor tile just below a desk 'D'      -> desk chair, face up
//         a floor tile just above / below a 'T'   -> meeting chair (offices only)
//         a sofa tile 'S', a bench tile 'b'        -> sit on it, face down
//    2. Decorations (decor-items.js), by SEAT_ITEMS below: armchair, sofa,
//       bean bag, chair, bench. Add an item name there to make it a seat.
//
//  How it works for people:
//    - Walk onto a chair and stop, or walk into a sofa / armchair / bench:
//      you sit down. Clicking a seat walks you there and sits you down.
//    - Move in any direction to stand up again.
//    - Only one person per seat. If two people sit at the same moment, one
//      of them is moved off it (the same one in every browser).
//
//  Shared with others through the existing 'pos' state: a seated person sends
//  their seat tile as x, y plus s: 1. Older versions ignore s and simply see
//  someone standing on that tile.
//
//  For artists: drawAvatar() receives a.sit, which is null when standing and
//  the seat when seated: {x, y, dir, kind, dy, solid}. dir is the way the
//  person faces (a.dir is the same), kind is 'desk', 'meeting', 'sofa',
//  'bench' or the decoration's name, dy is a pixel nudge onto the cushion.
// ---------------------------------------------------------------------------

import {ITEMS} from './decor-items.js'

// Decorations people can sit on. dir: 'down' or 'auto' (turn to the
// nearest table), dy: pixels to move the person down onto the cushion.
export const SEAT_ITEMS = {
  armchair: {dir: 'down', dy: -2},
  couch: {dir: 'down', dy: -2},
  beanbag: {dir: 'down', dy: -1},
  stool: {dir: 'auto', dy: -3},
  bench: {dir: 'down', dy: -4},
  // the painted lobby furniture: the sofas face the coffee table below them,
  // the armchairs turn to the table beside them
  psofa3: {dir: 'down', dy: -6},
  psofa2: {dir: 'down', dy: -6},
  parmchair: {dir: 'auto', dy: -4},
  pthrone: {dir: 'down', dy: -6},
  pthrone2: {dir: 'down', dy: -6},
  pstudychair: {dir: 'up', dy: -4},
  po2chair: {dir: 'up', dy: -4},
  po2armchair: {dir: 'down', dy: -4},
  pgallerybench: {dir: 'up', dy: -4}
}

const FLOOR = new Set(['.', '=', 'w', ',']) // carpet, company carpet, wood, tiles
const TABLES = new Set(['T'])
const TABLE_ITEMS = new Set(['roundtable', 'umbrella', 'picnic', 'coffeetable', 'pingpong', 'gametable', 'pcoffeetable', 'pseancetable'])

// Every seat of a map, as a Map from tile key (y * w + x) to
// {x, y, dir, kind, dy, solid}. Rebuilt only when the decorations change.
export function seatsOf(map) {
  if (map._seats && map._seatsFor === map.solid) return map._seats
  const seats = new Map()
  const g = map.grid
  const add = (x, y, s) => {
    if (x < 0 || y < 0 || x >= map.w || y >= map.h) return
    seats.set(y * map.w + x, {x, y, ...s})
  }
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const ch = g[y][x]
      if (ch === 'D' && FLOOR.has(g[y + 1]?.[x])) add(x, y + 1, {dir: 'up', kind: 'desk', dy: -6, solid: false})
      if (ch === 'T' && map.kind !== 'plaza') {
        if (FLOOR.has(g[y - 1]?.[x])) add(x, y - 1, {dir: 'down', kind: 'meeting', dy: 0, solid: false})
        if (FLOOR.has(g[y + 1]?.[x])) add(x, y + 1, {dir: 'up', kind: 'meeting', dy: -4, solid: false})
      }
      if (ch === 'S') add(x, y, {dir: 'down', kind: 'sofa', dy: -4, solid: true})
      if (ch === 'b') add(x, y, {dir: 'down', kind: 'bench', dy: -4, solid: true})
    }
  }
  for (const d of map.decor || []) {
    const s = SEAT_ITEMS[d.k]
    const it = ITEMS[d.k]
    if (!s || !it) continue
    for (let i = 0; i < (it.w || 1); i++) {
      const x = d.x + i
      const y = d.y
      const dir = s.dir === 'auto' ? faceTable(map, x, y) : s.dir
      add(x, y, {dir, kind: d.k, dy: s.dy, solid: !!it.solid})
    }
  }
  // a chair that something solid now stands on is not a seat any more
  for (const [k, s] of seats) if (!s.solid && map.solid?.has(k) && !SEAT_ITEMS[itemKind(map, k)]) seats.delete(k)
  map._seats = seats
  map._seatsFor = map.solid
  return seats
}

function itemKind(map, k) {
  return map.occ?.obj.get(k)?.k
}

// Which way a loose chair faces: towards a table next to it, else down.
function faceTable(map, x, y) {
  const isTable = (tx, ty) => TABLES.has(map.grid[ty]?.[tx]) || TABLE_ITEMS.has(map.occ?.obj.get(ty * map.w + tx)?.k)
  if (isTable(x + 1, y)) return 'right'
  if (isTable(x - 1, y)) return 'left'
  if (isTable(x, y - 1)) return 'up'
  if (isTable(x, y + 1)) return 'down'
  // a table one step further away, across a small gap (lobby armchairs)
  if (isTable(x + 2, y)) return 'right'
  if (isTable(x - 2, y)) return 'left'
  return 'down'
}

export function seatAt(map, x, y) {
  if (!map || x < 0 || y < 0 || x >= map.w || y >= map.h) return null
  return seatsOf(map).get(y * map.w + x) || null
}

// Is someone other than me sitting at x, y? `others` is the list of avatars.
export function seatTaken(others, mapId, x, y) {
  for (const o of others) if (o.sit && o.map === mapId && o.x === x && o.y === y) return o
  return null
}

// When two people claim one seat, the one with the smaller id keeps it, so
// every browser agrees without asking anyone.
export function keepsSeat(myId, otherId) {
  if (!myId) return false
  return String(myId) < String(otherId)
}
