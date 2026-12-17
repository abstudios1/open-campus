// Wandering zombies: every few minutes a small group of zombie construction
// workers (hard hat with a lamp, hi-vis vest, torn trousers) shambles around
// the map for a while, arms stretched out, then sinks back into the ground.
//
// Just for fun. They never block anyone, never enter private rooms (meeting
// room, private offices) and cost almost nothing: 16 small pictures drawn
// once, and a few rectangles per frame.
//
// No network traffic either: everyone's browser works out the same walks from
// the clock and the map name, so people in the same place see the same zombies
// in the same spots (give or take a second if a computer clock is off).
//
// Settings: `zombies` in config.js. Add ?zombies=now to the address to see
// them straight away, or ?zombies=off to hide them.
import config from './config.js'
import {isBlocked, zoneAt, portalAt} from './world.js'
import {r, sprite} from './pixel.js'

const DEFAULTS = {count: 5, everyMinutes: 4, staySeconds: 90}
const urlMode = new URLSearchParams(location.search).get('zombies') // now | off
// switched off in config.js, but ?zombies=now still shows them (the tests use it)
const SET = config.zombies === false ? (urlMode === 'now' ? DEFAULTS : null) : {...DEFAULTS, ...(config.zombies || {})}
const ON = !!SET && SET.count > 0 && urlMode !== 'off'
const ALWAYS = urlMode === 'now'

const FADE = 1600 // ms to climb out of / sink into the ground
// one shambling step: four frames of uneven length (lurch, drag, lurch, drag)
const FRAME_MS = [240, 330, 240, 330]
const STEP = FRAME_MS.reduce((a, b) => a + b) // ms per tile: slow, about a third of walking speed

// ---------------------------------------------------------------- timing
function hash(...xs) {
  let h = 2166136261
  for (const ch of xs.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}
function rng(seed) { // mulberry32: same seed, same numbers, in every browser
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// When is the current visit? Returns {start, end, key} or null.
function visit(mapId, now) {
  const period = Math.max(1, SET.everyMinutes) * 60000
  const stay = Math.min(period, Math.max(10, SET.staySeconds) * 1000)
  if (ALWAYS) {
    const w = Math.floor(now / stay)
    return {start: w * stay - FADE, end: (w + 1) * stay + FADE * 3, key: 'a' + w}
  }
  const w = Math.floor(now / period)
  const start = w * period + Math.floor(rng(hash(mapId, w))() * (period - stay))
  if (now < start || now > start + stay) return null
  return {start, end: start + stay, key: 'p' + w}
}

// ---------------------------------------------------------------- walks
const okTile = (map, x, y) => !isBlocked(map, x, y) && !portalAt(map, x, y) && !zoneAt(map, x, y)?.private
const DIRS = {down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0]}

// A walk is a list of moves {x, y, nx, ny, t0, t1, dir}: wander with some
// momentum, stop now and then to sway on the spot.
function makeWalk(map, seed, start, end) {
  const rand = rng(seed)
  let x
  let y
  for (let i = 0; i < 400; i++) {
    x = Math.floor(rand() * map.w)
    y = Math.floor(rand() * map.h)
    if (okTile(map, x, y)) break
    x = null
  }
  if (x == null) return null
  const moves = []
  let t = start + FADE + rand() * 1500
  let dir = Object.keys(DIRS)[Math.floor(rand() * 4)]
  moves.push({x, y, nx: x, ny: y, t0: start, t1: t, dir}) // climbing out
  while (t < end) {
    if (rand() < 0.12) { // pause and sway
      const d = 900 + rand() * 1800
      moves.push({x, y, nx: x, ny: y, t0: t, t1: t + d, dir})
      t += d
      continue
    }
    const open = Object.keys(DIRS).filter(k => okTile(map, x + DIRS[k][0], y + DIRS[k][1]))
    if (!open.length) { moves.push({x, y, nx: x, ny: y, t0: t, t1: end, dir}); break }
    if (!open.includes(dir) || rand() < 0.25) dir = open[Math.floor(rand() * open.length)]
    const nx = x + DIRS[dir][0]
    const ny = y + DIRS[dir][1]
    const d = STEP * (0.9 + rand() * 0.3)
    moves.push({x, y, nx, ny, t0: t, t1: t + d, dir})
    x = nx
    y = ny
    t += d
  }
  return moves
}

let cache = {key: '', walks: []}
// The zombies on this map right now: [{rx, ry, dir, frame, alpha, rise}].
export function zombiesOn(map, now = Date.now()) {
  if (!ON || !map) return []
  const v = visit(map.id, now)
  if (!v) return []
  const key = map.id + '|' + v.key
  if (cache.key !== key) {
    const walks = []
    for (let i = 0; i < Math.min(12, SET.count); i++) {
      const w = makeWalk(map, hash(map.id, v.key, i), v.start + i * 700, v.end - FADE)
      if (w) walks.push({moves: w, i, end: v.end + i * 400})
    }
    cache = {key, walks}
  }
  const out = []
  for (const w of cache.walks) {
    if (now > w.end) continue
    const m = w.moves.find(m => now < m.t1) || w.moves[w.moves.length - 1]
    if (now < m.t0) continue
    const k = Math.max(0, Math.min(1, (now - m.t0) / (m.t1 - m.t0)))
    const walking = m.nx !== m.x || m.ny !== m.y
    // frame inside the step: uneven lengths give the lurching rhythm
    let f = 0
    let into = walking ? k * STEP : (now + w.i * 517) % (STEP * 2) / 2
    while (f < 3 && into > FRAME_MS[f]) into -= FRAME_MS[f++]
    // the lurch: move fast during frames 0 and 2, almost stop while dragging
    const ease = walking ? Math.min(1, k + Math.sin(k * Math.PI * 2) * 0.12) : 0
    const first = w.moves[0].t0
    const rise = Math.min(1, (now - first) / FADE, (w.end - now) / FADE)
    out.push({rx: m.x + (m.nx - m.x) * ease, ry: m.y + (m.ny - m.y) * ease, dir: m.dir, frame: f, walking, rise: Math.max(0, rise), id: w.i})
  }
  return out
}

// ---------------------------------------------------------------- drawing
const Z = {
  skin: '#86a85c', skinD: '#62823f', skinL: '#a7c878', socket: '#2e3822', eye: '#e04a3a',
  mouth: '#3a1f22', tooth: '#efe8d2', gore: '#8a2a26',
  hat: '#f2b322', hatL: '#ffd45c', hatD: '#c4850f', lamp: '#2a2f3c', light: '#fff7c9',
  vest: '#c5e33b', vestD: '#98b322', trim: '#f08a2c', stripe: '#e9eef2',
  shirt: '#e6dfcd', shirtD: '#c4bba4', pants: '#3d63a6', pantsD: '#2c4a80', shoe: '#1d1e26'
}
const W = 24 // sprite size, like people in pixel.js (20 x 29 body, 7 above for the hat)
const H = 36
const TOP = 7

function zombieSprite(dir, frame) {
  const flip = dir === 'left'
  return sprite('zombie|' + dir + '|' + frame, W, H, c => {
    if (flip) { c.translate(W, 0); c.scale(-1, 1) }
    c.translate(2, TOP)
    paintZombie(c, flip ? 'right' : dir, frame)
  })
}

// One pose. frame 0: left foot forward, 1: right foot drags, 2: right foot
// forward, 3: left foot drags. The body sways and dips with the steps.
function paintZombie(c, dir, f) {
  const side = dir === 'right'
  const sway = [0, 1, 0, -1][f] // sideways wobble (front/back views)
  const dip = [0, 1, 0, 1][f] // body sinks on the dragging frames
  const lean = side ? 1 : 0 // hunched forward
  // ---- legs (torn blue trousers, bare green ankles, black shoes)
  if (side) {
    const fw = [3, 0, -2, 0][f] // front leg offset
    const bk = -fw
    leg(c, 8 + bk, 21 + dip, Z.pantsD, true)
    leg(c, 8 + fw, 21 + dip, Z.pants, true)
  } else {
    const l = [1, 0, 0, 0][f] // which foot is lifted
    const rr = [0, 0, 1, 0][f]
    const drag = f === 1 ? 1 : f === 3 ? -1 : 0 // dragging foot turns inwards
    leg(c, 5 + sway + (drag < 0 ? 1 : 0), 21 + dip - l, Z.pants)
    leg(c, 11 + sway - (drag > 0 ? 1 : 0), 21 + dip - rr, Z.pants)
  }
  const bx = (side ? 5 : 4) + (side ? lean : sway)
  const bw = side ? 10 : 12
  const by = 12 + dip
  // ---- arm behind the body (side view)
  if (side) arm(c, bx + 3, by + 2 - (f % 2), Z.skinD)
  // ---- body: torn white shirt under a hi-vis vest
  r(c, bx, by, bw, 10, Z.shirt)
  r(c, bx + 1, by + 9, 2, 1, Z.shirtD) // torn hem
  r(c, bx + bw - 4, by + 9, 3, 1, Z.skin)
  if (dir === 'up') {
    r(c, bx, by, bw, 9, Z.vest)
    r(c, bx, by + 4, bw, 2, Z.stripe)
    r(c, bx, by + 6, bw, 1, Z.trim)
    r(c, bx + bw - 2, by, 2, 9, Z.vestD)
    r(c, bx + 3, by + 1, 2, 2, Z.gore)
  } else if (side) {
    r(c, bx, by, bw - 1, 9, Z.vest)
    r(c, bx, by + 5, bw - 1, 2, Z.stripe)
    r(c, bx + bw - 3, by, 1, 9, Z.trim)
    r(c, bx, by, 2, 9, Z.vestD)
    r(c, bx + 4, by + 2, 2, 1, Z.gore)
  } else {
    r(c, bx, by, 4, 9, Z.vest)
    r(c, bx + bw - 4, by, 4, 9, Z.vestD)
    r(c, bx + bw - 4, by, 3, 9, Z.vest)
    r(c, bx + 3, by, 1, 9, Z.trim)
    r(c, bx + bw - 4, by, 1, 9, Z.trim)
    r(c, bx, by + 5, 4, 2, Z.stripe)
    r(c, bx + bw - 4, by + 5, 4, 2, Z.stripe)
    r(c, bx + 5, by + 3, 2, 2, Z.gore) // stain on the shirt
    r(c, bx + 7, by + 6, 1, 2, Z.gore)
    r(c, bx + 1, by + 7, 2, 1, Z.vestD) // pocket
  }
  // ---- head (a little forward and tilted: hunched)
  const hx = (side ? 5 + lean * 2 : 5 + sway)
  const hy = dip + (side ? 2 : 0)
  r(c, hx, hy + 1, 10, 11, Z.skin)
  r(c, hx + 8, hy + 2, 2, 9, Z.skinD)
  r(c, hx + 1, hy + 4, 2, 1, Z.skinL)
  if (dir === 'up') {
    r(c, hx + 2, hy + 8, 3, 2, Z.skinD) // patchy neck
  } else if (side) {
    r(c, hx + 6, hy + 5, 3, 3, Z.socket)
    r(c, hx + 7, hy + 6, 1, 1, Z.eye)
    r(c, hx + 6, hy + 9, 4, 3, Z.mouth) // jaw hangs open
    r(c, hx + 7, hy + 9, 1, 1, Z.tooth)
    r(c, hx + 2, hy + 8, 2, 2, Z.gore)
  } else {
    r(c, hx + 1, hy + 5, 3, 3, Z.socket)
    r(c, hx + 6, hy + 5, 3, 3, Z.socket)
    r(c, hx + 2, hy + 6, 1, 1, Z.eye)
    r(c, hx + 7, hy + 6, 1, 1, Z.eye)
    r(c, hx + 3, hy + 9, 4, 3, Z.mouth)
    r(c, hx + 3, hy + 9, 1, 1, Z.tooth)
    r(c, hx + 5, hy + 9, 1, 1, Z.tooth)
    r(c, hx + 7, hy + 3, 2, 1, Z.gore) // scratch
  }
  // ---- yellow hard hat with a head lamp
  const tx = hx - 1
  if (dir === 'up') {
    r(c, tx, hy - 3, 12, 6, Z.hat)
    r(c, tx + 2, hy - 3, 6, 1, Z.hatL)
    r(c, tx - 1, hy + 2, 14, 2, Z.hatD)
    r(c, tx, hy + 1, 12, 1, Z.lamp) // lamp strap
  } else {
    r(c, tx + (side ? 0 : 0), hy - 3, 12, 6, Z.hat)
    r(c, tx + 2, hy - 3, 6, 1, Z.hatL)
    r(c, tx + 5, hy - 4, 2, 6, Z.hatD) // ridge
    r(c, side ? tx : tx - 1, hy + 2, side ? 15 : 14, 2, Z.hatD) // brim
    if (side) {
      r(c, tx + 11, hy - 1, 3, 3, Z.lamp)
      r(c, tx + 12, hy, 2, 1, Z.light)
    } else {
      r(c, tx + 4, hy - 1, 4, 3, Z.lamp)
      r(c, tx + 5, hy, 2, 1, Z.light)
      r(c, tx + 1, hy, 2, 2, Z.light) // two small side lamps
      r(c, tx + 9, hy, 2, 2, Z.light)
    }
  }
  // ---- arms stretched out in front (green, torn sleeves, clawed hands)
  if (side) {
    arm(c, bx + 4, by + 1 + (f % 2), Z.skin)
  } else if (dir === 'down') {
    // reaching towards you: arms held out, hands up front with claws spread
    const a = [0, 1, 0, 0][f]
    const b = [0, 0, 0, 1][f]
    r(c, bx - 2, by, 3, 3, Z.shirtD) // shoulders / sleeve rags
    r(c, bx + bw - 1, by, 3, 3, Z.shirtD)
    r(c, bx - 3, by + 2 + a, 3, 4, Z.skin) // forearms coming at you
    r(c, bx + bw, by + 2 + b, 3, 4, Z.skin)
    r(c, bx - 3, by + 2 + a, 1, 4, Z.skinD)
    r(c, bx + bw + 2, by + 2 + b, 1, 4, Z.skinD)
    r(c, bx - 1, by + 4 + a, 1, 1, Z.gore)
    claw(c, bx - 4, by + 5 + a)
    claw(c, bx + bw, by + 5 + b)
  } else {
    // walking away: the arms reach forward, so only raised elbows show
    r(c, bx - 2, by + 1 + (f === 1 ? 1 : 0), 2, 4, Z.skinD)
    r(c, bx + bw, by + 1 + (f === 3 ? 1 : 0), 2, 4, Z.skinD)
    r(c, bx - 2, by, 3, 2, Z.shirtD)
    r(c, bx + bw - 1, by, 3, 2, Z.shirtD)
  }
}
function leg(c, x, y, col, side) {
  const w = side ? 5 : 4
  r(c, x, y, w, 4, col)
  r(c, x + (side ? 1 : 0), y + 4, 1, 1, col) // ragged hem
  r(c, x + w - 2, y + 4, 1, 1, col)
  r(c, x + 1, y + 4, w - 2, 1, Z.skinD) // bare ankle
  r(c, x, y + 5, w + (side ? 1 : 1), 2, Z.shoe)
}
// side view: an arm sticking straight out with a torn sleeve and a claw
function arm(c, x, y, col) {
  r(c, x - 1, y, 4, 3, Z.shirtD)
  r(c, x + 3, y, 9, 2, col)
  r(c, x + 3, y + 2, 9, 1, Z.skinD)
  r(c, x + 12, y - 1, 2, 1, col)
  r(c, x + 12, y + 1, 2, 1, col)
  r(c, x + 12, y + 3, 1, 1, col)
}
function claw(c, x, y) {
  r(c, x, y, 4, 3, Z.skin)
  r(c, x, y, 4, 1, Z.skinL)
  r(c, x, y + 3, 1, 2, Z.skinD) // three bony fingers
  r(c, x + 2, y + 3, 1, 2, Z.skinD)
  r(c, x + 3, y + 3, 1, 1, Z.skinD)
}

// Draw one zombie (z from zombiesOn) with its feet on its tile, like a person.
// It climbs out of the ground when it arrives and sinks back when it leaves.
export function drawZombie(ctx, z, tile) {
  const cx = Math.round(z.rx * tile + tile / 2)
  const by = Math.round(z.ry * tile + tile - 2)
  const s = zombieSprite(z.dir, z.frame)
  const sink = Math.round((1 - z.rise) * (H - 6))
  // shadow and a little patch of dug-up earth while climbing out
  ctx.fillStyle = 'rgba(20,25,40,.25)'
  ctx.beginPath()
  ctx.ellipse(cx, by - 1, 10, 3.5, 0, 0, Math.PI * 2)
  ctx.fill()
  if (z.rise < 1) {
    ctx.fillStyle = `rgba(74,52,34,${0.75 * (1 - z.rise * 0.6)})`
    ctx.beginPath()
    ctx.ellipse(cx, by - 1, 12, 4.5, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  // head-lamp glow on the floor ahead
  if (z.rise > 0.5 && z.dir !== 'up') {
    const [dx, dy] = DIRS[z.dir]
    ctx.fillStyle = 'rgba(255,228,110,.2)'
    ctx.beginPath()
    ctx.ellipse(cx + dx * 20, by - 2 + dy * 10, 9, 4, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const was = ctx.imageSmoothingEnabled
  ctx.imageSmoothingEnabled = false
  const sx = cx - 13
  const sy = by - 29 - TOP - 1
  // the part below ground is cut off, so it looks like it rises from the floor
  const hh = s.height - sink
  if (hh > 0) ctx.drawImage(s, 0, 0, s.width, hh, sx, sy + sink, s.width, hh)
  ctx.imageSmoothingEnabled = was
}

export const zombiesEnabled = ON
