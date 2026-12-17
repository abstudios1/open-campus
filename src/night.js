// Night time: every so often the whole campus slowly goes dark, and the lit
// places glow through it: ceiling lights in every room, desk screens, lamps,
// lamp posts, the fountain, building entrances and windows in the city, and a
// small pool of light around every person so nobody gets lost.
//
// It is one extra layer drawn over the map picture, so it works with any
// map art (code-drawn or painted) and costs little: the dark layer is drawn
// at half the screen's resolution and each light is one ready-made soft disc.
//
// No network traffic: everyone's browser works night out from the clock, so
// people see night fall at the same moment.
//
// Settings: `night` in config.js. Add ?night=now to the address to see it
// straight away, or ?night=off to never see it.
import config from './config.js'
import {ITEMS} from './decor-items.js'

const T = 32
const DEFAULTS = {everyMinutes: 30, lastsMinutes: 8, fadeSeconds: 60, darkness: 0.86}
const urlMode = new URLSearchParams(location.search).get('night') // now | on | off
// night: false in config.js turns it off; ?night=now or ?night=on still
// shows it (to preview it, and for the automated test)
const SET = config.night === false && urlMode !== 'now' && urlMode !== 'on' ? null : {...DEFAULTS, ...(config.night || {})}
const ON = !!SET && urlMode !== 'off'
const ALWAYS = urlMode === 'now'

// How dark it is right now: 0 = day, 1 = full night.
export function nightLevel(now = Date.now()) {
  if (!ON) return 0
  if (ALWAYS) return 1
  const cycle = SET.everyMinutes * 60e3
  const lasts = Math.min(SET.lastsMinutes * 60e3, cycle)
  const fade = Math.min(SET.fadeSeconds * 1e3, lasts / 2)
  // night sits at the end of each cycle, so it starts at :22 and :52 by default
  const t = (now % cycle) - (cycle - lasts)
  if (t < 0) return 0
  if (t < fade) return t / fade
  if (t > lasts - fade) return Math.max(0, (lasts - t) / fade)
  return 1
}

// ------------------------------------------------------------ light colours
const COLORS = {
  warm: [255, 190, 110],
  lamp: [255, 214, 150],
  screen: [110, 185, 255],
  cool: [140, 205, 255],
  cyan: [110, 235, 255],
  pink: [255, 130, 190],
  green: [140, 240, 170],
  person: [255, 236, 200]
}

// one soft disc per colour, drawn once
const SPR = 96
function disc(rgb) {
  const c = document.createElement('canvas')
  c.width = c.height = SPR
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2)
  const [r, gg, b] = rgb
  grad.addColorStop(0, `rgba(${r},${gg},${b},1)`)
  grad.addColorStop(0.35, `rgba(${r},${gg},${b},.75)`)
  grad.addColorStop(0.7, `rgba(${r},${gg},${b},.25)`)
  grad.addColorStop(1, `rgba(${r},${gg},${b},0)`)
  g.fillStyle = grad
  g.fillRect(0, 0, SPR, SPR)
  return c
}
let sprites = null
function getSprites() {
  if (sprites) return sprites
  sprites = {hole: disc([255, 255, 255])}
  for (const k in COLORS) sprites[k] = disc(COLORS[k])
  return sprites
}

// ------------------------------------------------------- where lights are
// Each light: {x, y} centre in map pixels, r radius in map pixels, c colour,
// a strength 0..1 (how much darkness it clears), g how much colour it adds.
const DECOR_LIGHTS = {
  floorlamp: [16, -2, 3, 'lamp', 1, 0.5],
  sidetable: [16, 4, 2.4, 'lamp', 0.9, 0.45],
  lamppost: [16, -15, 3.6, 'lamp', 1, 0.55],
  lights: [16, 8, 1.8, 'warm', 0.8, 0.6],
  tv: [16, 14, 1.8, 'screen', 0.7, 0.5],
  window: [16, 14, 1.4, 'cool', 0.5, 0.3],
  arcade: [16, 2, 1.6, 'pink', 0.75, 0.6],
  vending: [16, 8, 1.6, 'cool', 0.75, 0.5],
  festivetree: [16, 10, 1.8, 'warm', 0.8, 0.6],
  pumpkin: [16, 18, 1.2, 'warm', 0.6, 0.6],
  coffee: [16, 10, 1, 'warm', 0.5, 0.3],
  // painted art pieces (art.js), when present
  psconce: [16, 12, 2.4, 'warm', 0.9, 0.6],
  plantern: [16, 0, 3, 'lamp', 1, 0.55],
  pfountain: [96, 64, 4.5, 'cyan', 1, 0.5],
  pcase: [16, 16, 1.6, 'cool', 0.6, 0.4]
}

const cache = new WeakMap()
function lightsOf(map) {
  // redo the list when decorations are added, removed or moved
  const decor = map.decor || []
  let sum = decor.length
  for (const d of decor) sum = (sum * 31 + d.x * 7 + d.y * 13 + (d.k?.length || 0)) % 1e9
  const hit = cache.get(map)
  if (hit && hit.decor === decor && hit.sum === sum) return hit.list
  const list = []
  const add = (x, y, r, c, a = 1, g = 0.4) => list.push({x, y, r: r * T, c, a, g})
  const g = map.grid
  const plaza = map.kind === 'plaza'

  if (!plaza) {
    // ceiling lights spread over every room
    for (const z of map.zones || []) {
      const nx = Math.max(1, Math.round(z.w / 5))
      const ny = Math.max(1, Math.round(z.h / 5))
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        add((z.x + (z.w * (i + 0.5)) / nx) * T, (z.y + (z.h * (j + 0.5)) / ny) * T, 2.7, 'warm', 0.7, 0.3)
      }
    }
  }
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const ch = g[y][x]
    const cx = x * T + T / 2
    const cy = y * T + T / 2
    if (ch === 'D') add(cx, y * T + 2, 1.3, 'screen', 0.55, 0.55)
    else if (ch === 'W' && !plaza) add(cx, cy, 1.1, 'cool', 0.35, 0.25)
    else if (ch === 'K') add(cx, cy, 1, 'warm', 0.45, 0.3)
    else if (ch === 'O' || ch === '1') add(cx, cy, 1.8, 'warm', 0.8, 0.4)
    else if (ch === 'f' && g[y][x - 1] !== 'f' && g[y - 1]?.[x] !== 'f') add(x * T + T, y * T + T, 3.4, 'cyan', 1, 0.5)
  }
  // city buildings: a bright entrance and glowing windows
  for (const b of map.buildings || []) {
    const bx = b.x * T
    const by = b.y * T
    const bw = b.w * T
    const bh = b.h * T
    add(bx + bw / 2, by + bh - 12, 3.4, 'lamp', 1, 0.55)
    const cols = Math.max(2, Math.round(b.w / 2.5))
    const rows = Math.max(2, Math.round((b.h - 2) / 2.5))
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      // not every window is lit
      if (((i * 7 + j * 13 + b.x * 3 + b.y) % 5) === 0) continue
      add(bx + (bw * (i + 0.5)) / cols, by + ((bh - 48) * (j + 0.5)) / rows, 1.4, j % 2 ? 'cool' : 'warm', 0.5, 0.35)
    }
  }
  for (const p of map.plots || []) add((p.x + p.w / 2) * T, (p.y + p.h / 2) * T, 2.2, 'cyan', 0.3, 0.2)
  // decorations that give light
  for (const d of map.decor || []) {
    const L = DECOR_LIGHTS[d.k] || (d.k?.startsWith('pcase') ? DECOR_LIGHTS.pcase : null)
    if (!L) continue
    if (!ITEMS[d.k]) continue
    add(d.x * T + L[0], d.y * T + L[1], L[2], L[3], L[4], L[5])
  }
  cache.set(map, {decor, sum, list})
  return list
}

// ---------------------------------------------------------------- drawing
// The lights hardly ever change, so each map's night picture (darkness with
// lit pools and coloured glow) is made once at 8 pixels per tile. Every frame
// only copies the part on screen, adds a light around each person and lays it
// over the map: two picture copies a frame, whatever the number of lamps.
const PPT = 8 // pixels per tile in the night picture
const shades = new WeakMap()
function shadeOf(map) {
  const list = lightsOf(map)
  const hit = shades.get(map)
  if (hit && hit.list === list) return hit.c
  const sp = getSprites()
  const c = document.createElement('canvas')
  c.width = map.w * PPT
  c.height = map.h * PPT
  const g = c.getContext('2d')
  const s = PPT / T
  g.fillStyle = map.kind === 'plaza' ? 'rgb(10,16,44)' : 'rgb(8,11,32)'
  g.globalAlpha = SET.darkness
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'destination-out'
  for (const L of list) {
    g.globalAlpha = Math.min(1, L.a)
    g.drawImage(sp.hole, (L.x - L.r) * s, (L.y - L.r) * s, 2 * L.r * s, 2 * L.r * s)
  }
  g.globalCompositeOperation = 'lighter'
  for (const L of list) {
    if (!L.g) continue
    g.globalAlpha = Math.min(1, L.g * 0.65)
    const r = L.r * 0.85 * s
    g.drawImage(sp[L.c] || sp.warm, L.x * s - r, L.y * s - r, 2 * r, 2 * r)
  }
  shades.set(map, {list, c})
  return c
}

// Draw the night over what is on `ctx` so far. cam/zoom/dpr describe the
// view (map pixels -> screen pixels: (p - cam) * zoom * dpr); people is a list
// of {rx, ry} in tiles who carry a small light.
export function drawNight(ctx, map, {cam, zoom, dpr, people = [], now = Date.now()}) {
  const level = nightLevel(now)
  if (level <= 0) return 0
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const sp = getSprites()
  const k = zoom * dpr
  const pic = shadeOf(map)
  const mx = -cam.x * k
  const my = -cam.y * k
  const mw = map.w * T * k
  const mh = map.h * T * k
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'low' // soft light needs no more, and it is much quicker
  // beyond the map's edges: plain darkness
  ctx.fillStyle = map.kind === 'plaza' ? 'rgb(10,16,44)' : 'rgb(8,11,32)'
  ctx.globalAlpha = level * SET.darkness
  if (my > 0) ctx.fillRect(0, 0, W, my)
  if (my + mh < H) ctx.fillRect(0, my + mh, W, H - my - mh)
  if (mx > 0) ctx.fillRect(0, my, mx, mh)
  if (mx + mw < W) ctx.fillRect(mx + mw, my, W - mx - mw, mh)
  ctx.globalAlpha = level
  ctx.drawImage(pic, mx, my, mw, mh)
  // a soft light around every person
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = 0.28 * level
  const r = 2 * T * k
  for (const p of people) {
    const x = (p.rx * T + T / 2 - cam.x) * k
    const y = (p.ry * T + T / 2 - cam.y) * k
    if (x + r < 0 || y + r < 0 || x - r > W || y - r > H) continue
    ctx.drawImage(sp.person, x - r, y - r, 2 * r, 2 * r)
  }
  ctx.restore()
  return level
}

export const nightOn = () => ON
export const lightCount = map => lightsOf(map).length
