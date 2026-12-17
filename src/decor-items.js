// ---------------------------------------------------------------------------
//  Decorations: the catalogue of objects, how each one is drawn, and the
//  placement rules. All artwork is drawn with code (no image files), in the
//  same light style as the rest of the map, so it costs nothing to load.
//
//  Decorations are painted ONCE into the cached map picture (see render.js),
//  so they cost nothing per frame, however many there are. The picture is only
//  redrawn when someone changes the decorations.
//
//  To add an object: add an entry to ITEMS below with a `draw` function.
//    cat    which tab it appears under in the Decorate panel
//    w, h   size in tiles (default 1 x 1); the top-left tile is its position
//    layer  'obj' (default), 'floor' (rugs: drawn under everything, walkable),
//           'wall' (hangs on a wall tile), 'over' (hangs above, walkable)
//    solid  false = people can walk over it (default true for 'obj')
//    tint   true = can be recoloured (colour 0 is the company colour)
//    kind   'note' | 'sign' | 'link' for objects that hold text or a link
// ---------------------------------------------------------------------------

export const TILE = 32
const T = TILE

// Tiles of the base map that you cannot walk through (see layouts.js).
export const BLOCKED = new Set(['#', 'W', 'B', 'D', 'T', 'S', 'K', 'P', 't', 'b', 'f', 'h'])

export const MAX_ITEMS = 400

// Extra colours for objects that can be recoloured. 0 = the company colour.
export const TINTS = [null, '#f4a261', '#5cbf9a', '#5b8def', '#e98aa7', '#c9a27a', '#8b93ad', '#f2c94c']

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v =>
    Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)))
  )
  return `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`
}

// --- tiny drawing helpers -------------------------------------------------
function rr(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}
function circ(ctx, x, y, r, fill) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}
function ell(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}
function tri(ctx, ax, ay, bx, by, cx, cy, fill) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(ax, ay)
  ctx.lineTo(bx, by)
  ctx.lineTo(cx, cy)
  ctx.closePath()
  ctx.fill()
}
function line(ctx, pts, stroke, width = 1.5) {
  ctx.strokeStyle = stroke
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.stroke()
}
const shadow = (ctx, cx, cy, rx, ry = rx * 0.38) => ell(ctx, cx, cy, rx, ry, 'rgba(31,35,53,.10)')

const WOOD = '#e3c9a3'
const WOOD_TOP = '#ecd8b8'
const WOOD_DARK = '#c9a57a'
const WOOD_DEEP = '#b48a5e'
const LEAF = '#5cbf72'
const LEAF_DARK = '#46a85e'
const LEAF_LIGHT = '#86d896'
const POT = '#f0b48e'
const METAL = '#9aa0b5'
const INK = '#3b4060'
const GLASS = '#cdeaf8'

function pot(ctx, x, y, color = POT) {
  rr(ctx, x + 10, y + 19, 12, 10, 3, color)
  rr(ctx, x + 9, y + 18, 14, 3, 1.5, shade(color, -0.1))
}

function textFit(ctx, text, max) {
  let t = text
  while (t.length > 1 && ctx.measureText(t).width > max) t = t.slice(0, -1)
  return t === text ? t : t.slice(0, -1) + '…'
}

// --- the catalogue ----------------------------------------------------------
export const CATEGORIES = [
  ['plants', 'Plants'], ['furniture', 'Furniture'], ['decor', 'Decor'], ['office', 'Office'],
  ['outdoor', 'Outdoor'], ['fun', 'Fun & seasonal'], ['interactive', 'Notes & links']
]

export const ITEMS = {
  // ---------------------------------------------------------------- plants
  plant: {name: 'Leafy plant', cat: 'plants', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 28, 9)
    pot(ctx, x, y)
    circ(ctx, x + 11, y + 13, 6, LEAF_DARK)
    circ(ctx, x + 21, y + 12, 6, LEAF)
    circ(ctx, x + 16, y + 7, 6.5, '#6fcb82')
    circ(ctx, x + 14, y + 6, 2.5, '#a6e4b1')
  }},
  tallplant: {name: 'Tall plant', cat: 'plants', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 9)
    rr(ctx, x + 9, y + 19, 14, 11, 3, '#eef0f6')
    rr(ctx, x + 9, y + 24, 14, 2, 1, '#d9dde8')
    rr(ctx, x + 15, y - 6, 2, 25, 1, '#8a6a4a')
    ell(ctx, x + 10, y + 12, 6, 4, LEAF_DARK)
    ell(ctx, x + 22, y + 6, 6, 4, LEAF)
    ell(ctx, x + 10, y, 6, 4, LEAF)
    ell(ctx, x + 22, y - 6, 5.5, 3.5, '#6fcb82')
    ell(ctx, x + 14, y - 11, 5, 3.5, LEAF_LIGHT)
  }},
  cactus: {name: 'Cactus', cat: 'plants', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 28, 8)
    pot(ctx, x, y, '#e8b07c')
    rr(ctx, x + 12, y + 2, 8, 18, 4, '#5aa868')
    rr(ctx, x + 6, y + 8, 5, 8, 2.5, '#5aa868')
    rr(ctx, x + 21, y + 5, 5, 8, 2.5, '#5aa868')
    rr(ctx, x + 9, y + 13, 4, 3, 1.5, '#5aa868')
    rr(ctx, x + 19, y + 11, 4, 3, 1.5, '#5aa868')
    rr(ctx, x + 14, y + 4, 2, 13, 1, '#7cc489')
    circ(ctx, x + 16, y + 2, 2.6, '#f48fb1')
  }},
  flowers: {name: 'Flower pot', cat: 'plants', tint: true, draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 28, 9)
    pot(ctx, x, y, '#ffffff')
    circ(ctx, x + 12, y + 14, 5, LEAF_DARK)
    circ(ctx, x + 20, y + 14, 5, LEAF)
    circ(ctx, x + 16, y + 10, 5, LEAF)
    for (const [fx, fy] of [[11, 10], [21, 9], [16, 5], [15, 14]]) {
      circ(ctx, x + fx, y + fy, 3.4, o.tint)
      circ(ctx, x + fx, y + fy, 1.3, '#fff3b0')
    }
  }},
  planter: {name: 'Planter box', cat: 'plants', w: 2, tint: true, draw(ctx, x, y, o) {
    shadow(ctx, x + 32, y + 29, 28, 4)
    rr(ctx, x + 3, y + 15, 58, 14, 3, WOOD_DARK)
    rr(ctx, x + 3, y + 15, 58, 4, 2, WOOD_DEEP)
    for (let i = 0; i < 6; i++) circ(ctx, x + 9 + i * 9.2, y + 12 + (i % 2) * 2, 5.5, i % 2 ? LEAF : LEAF_DARK)
    for (let i = 0; i < 5; i++) {
      circ(ctx, x + 13 + i * 9.5, y + 8 + (i % 2) * 4, 3, i % 2 ? '#ffd166' : o.tint)
      circ(ctx, x + 13 + i * 9.5, y + 8 + (i % 2) * 4, 1.1, '#fffbe6')
    }
  }},

  // ------------------------------------------------------------- furniture
  armchair: {name: 'Armchair', cat: 'furniture', tint: true, draw(ctx, x, y, o) {
    const s = o.tint
    shadow(ctx, x + 16, y + 28, 12)
    rr(ctx, x + 5, y + 3, 22, 13, 6, shade(s, -0.12))
    rr(ctx, x + 4, y + 12, 24, 15, 6, s)
    rr(ctx, x + 2, y + 10, 7, 16, 3.5, shade(s, -0.18))
    rr(ctx, x + 23, y + 10, 7, 16, 3.5, shade(s, -0.18))
    rr(ctx, x + 10, y + 15, 12, 7, 3, shade(s, 0.25))
  }},
  couch: {name: 'Sofa', cat: 'furniture', w: 2, tint: true, draw(ctx, x, y, o) {
    const s = o.tint
    shadow(ctx, x + 32, y + 28, 28, 4)
    rr(ctx, x + 4, y + 3, 56, 13, 6, shade(s, -0.12))
    rr(ctx, x + 3, y + 12, 58, 15, 6, s)
    rr(ctx, x + 1, y + 10, 7, 17, 3.5, shade(s, -0.18))
    rr(ctx, x + 56, y + 10, 7, 17, 3.5, shade(s, -0.18))
    rr(ctx, x + 10, y + 15, 20, 7, 3, shade(s, 0.25))
    rr(ctx, x + 34, y + 15, 20, 7, 3, shade(s, 0.25))
  }},
  beanbag: {name: 'Bean bag', cat: 'furniture', tint: true, draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 27, 12)
    ell(ctx, x + 16, y + 19, 12, 9, o.tint)
    ell(ctx, x + 14, y + 15, 7, 4, shade(o.tint, 0.3))
  }},
  coffeetable: {name: 'Coffee table', cat: 'furniture', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 26, 12)
    rr(ctx, x + 4, y + 12, 24, 12, 5, WOOD_DARK)
    rr(ctx, x + 4, y + 9, 24, 12, 5, WOOD_TOP)
    circ(ctx, x + 21, y + 14, 3, '#ffffff')
    circ(ctx, x + 21, y + 14, 1.6, '#b07b52')
    rr(ctx, x + 8, y + 12, 8, 6, 1, '#cdeaf8')
  }},
  roundtable: {name: 'Round table', cat: 'furniture', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 28, 10)
    rr(ctx, x + 14, y + 16, 4, 11, 1, WOOD_DEEP)
    ell(ctx, x + 16, y + 16, 13, 9, WOOD_DARK)
    ell(ctx, x + 16, y + 14, 13, 9, WOOD_TOP)
    circ(ctx, x + 12, y + 13, 2.6, '#ffffff')
  }},
  stool: {name: 'Chair', cat: 'furniture', solid: false, tint: true, draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 26, 8)
    rr(ctx, x + 11, y + 18, 2, 8, 1, METAL)
    rr(ctx, x + 19, y + 18, 2, 8, 1, METAL)
    ell(ctx, x + 16, y + 17, 8, 6, shade(o.tint, -0.15))
    ell(ctx, x + 16, y + 15, 8, 6, o.tint)
    ell(ctx, x + 14, y + 13, 3, 2, shade(o.tint, 0.35))
  }},
  bookshelf: {name: 'Bookshelf', cat: 'furniture', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 13, 3)
    rr(ctx, x + 3, y - 6, 26, 35, 3, WOOD_DARK)
    rr(ctx, x + 5, y - 4, 22, 31, 2, WOOD_DEEP)
    const books = ['#5b8def', '#f4a261', '#5cbf9a', '#e98aa7', '#f2c94c', '#8b93ad', '#6c5ce7']
    for (let r = 0; r < 3; r++) {
      const sy = y - 3 + r * 10
      let bx = x + 6
      for (let i = 0; bx < x + 25; i++) {
        const w = 3 + ((i + r * 2) % 3)
        const h = 7 - ((i + r) % 3)
        rr(ctx, bx, sy + 8 - h, w, h, 0.8, books[(i * 3 + r * 2) % books.length])
        bx += w + 0.8
      }
      rr(ctx, x + 5, sy + 8, 22, 2, 0.5, WOOD_DARK)
    }
  }},
  floorlamp: {name: 'Floor lamp', cat: 'furniture', draw(ctx, x, y) {
    circ(ctx, x + 16, y - 2, 15, 'rgba(255,214,140,.18)')
    shadow(ctx, x + 16, y + 28, 7)
    ell(ctx, x + 16, y + 27, 6, 2.5, METAL)
    rr(ctx, x + 15, y - 2, 2, 29, 1, METAL)
    ctx.fillStyle = '#fff1d0'
    ctx.beginPath()
    ctx.moveTo(x + 10, y + 3)
    ctx.lineTo(x + 22, y + 3)
    ctx.lineTo(x + 19, y - 8)
    ctx.lineTo(x + 13, y - 8)
    ctx.closePath()
    ctx.fill()
    rr(ctx, x + 10, y + 2, 12, 2, 1, '#f2d7a2')
  }},
  sidetable: {name: 'Side table & lamp', cat: 'furniture', draw(ctx, x, y) {
    circ(ctx, x + 16, y + 6, 11, 'rgba(255,214,140,.18)')
    shadow(ctx, x + 16, y + 28, 10)
    rr(ctx, x + 6, y + 14, 20, 14, 3, WOOD_DARK)
    rr(ctx, x + 6, y + 13, 20, 5, 2, WOOD_TOP)
    rr(ctx, x + 14, y + 22, 4, 1.5, 0.7, WOOD_DEEP)
    rr(ctx, x + 14, y + 6, 4, 8, 1, '#ffffff')
    tri(ctx, x + 10, y + 7, x + 22, y + 7, x + 16, y - 2, '#fff1d0')
  }},

  // ------------------------------------------------------------------ decor
  rug: {name: 'Rug', cat: 'decor', w: 3, h: 2, layer: 'floor', tint: true, draw(ctx, x, y, o) {
    const s = o.tint
    rr(ctx, x + 3, y + 3, 90, 58, 10, shade(s, 0.6))
    rr(ctx, x + 9, y + 9, 78, 46, 7, shade(s, 0.42))
    rr(ctx, x + 15, y + 15, 66, 34, 5, shade(s, 0.62))
    rr(ctx, x + 21, y + 30, 54, 4, 2, shade(s, 0.42))
  }},
  roundrug: {name: 'Round rug', cat: 'decor', w: 2, h: 2, layer: 'floor', tint: true, draw(ctx, x, y, o) {
    const s = o.tint
    ell(ctx, x + 32, y + 32, 30, 27, shade(s, 0.6))
    ell(ctx, x + 32, y + 32, 22, 19, shade(s, 0.42))
    ell(ctx, x + 32, y + 32, 11, 9, shade(s, 0.65))
  }},
  doormat: {name: 'Welcome mat', cat: 'decor', w: 2, layer: 'floor', draw(ctx, x, y) {
    rr(ctx, x + 6, y + 8, 52, 18, 4, '#d9b98c')
    rr(ctx, x + 9, y + 11, 46, 12, 3, '#cba675')
    ctx.font = '700 8px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff8ea'
    ctx.fillText('WELCOME', x + 32, y + 17.5)
  }},
  wallart: {name: 'Wall picture', cat: 'decor', layer: 'wall', tint: true, draw(ctx, x, y, o) {
    rr(ctx, x + 4, y + 3, 24, 20, 2, '#ffffff')
    rr(ctx, x + 6, y + 5, 20, 16, 1, shade(o.tint, 0.7))
    circ(ctx, x + 21, y + 9, 2.5, '#ffd166')
    tri(ctx, x + 6, y + 21, x + 14, y + 10, x + 22, y + 21, shade(o.tint, 0.2))
    tri(ctx, x + 14, y + 21, x + 20, y + 13, x + 26, y + 21, o.tint)
  }},
  clock: {name: 'Wall clock', cat: 'decor', layer: 'wall', draw(ctx, x, y) {
    circ(ctx, x + 16, y + 13, 9, '#c6cada')
    circ(ctx, x + 16, y + 13, 7.5, '#ffffff')
    line(ctx, [[x + 16, y + 13], [x + 16, y + 8]], INK, 1.6)
    line(ctx, [[x + 16, y + 13], [x + 19.5, y + 14.5]], INK, 1.6)
    circ(ctx, x + 16, y + 13, 1.2, '#e5487a')
  }},
  wallshelf: {name: 'Wall shelf', cat: 'decor', layer: 'wall', draw(ctx, x, y) {
    rr(ctx, x + 3, y + 19, 26, 3, 1, WOOD_DARK)
    rr(ctx, x + 6, y + 12, 3, 7, 0.8, '#5b8def')
    rr(ctx, x + 9.5, y + 13, 3, 6, 0.8, '#f4a261')
    rr(ctx, x + 13, y + 11, 3, 8, 0.8, '#5cbf9a')
    rr(ctx, x + 20, y + 14, 7, 5, 2, POT)
    circ(ctx, x + 22, y + 11, 3, LEAF)
    circ(ctx, x + 25.5, y + 11.5, 3, LEAF_DARK)
  }},
  window: {name: 'Window', cat: 'decor', layer: 'wall', draw(ctx, x, y) {
    rr(ctx, x + 3, y + 2, 26, 21, 3, '#ffffff')
    rr(ctx, x + 5, y + 4, 22, 17, 2, GLASS)
    ell(ctx, x + 12, y + 9, 4, 2, '#ffffff')
    ell(ctx, x + 15, y + 8.5, 3, 2, '#ffffff')
    rr(ctx, x + 15, y + 4, 2, 17, 0, '#ffffff')
    rr(ctx, x + 5, y + 12, 22, 2, 0, '#ffffff')
  }},
  lights: {name: 'String lights', cat: 'decor', layer: 'over', solid: false, draw(ctx, x, y) {
    ctx.strokeStyle = '#7a8095'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y + 3)
    ctx.quadraticCurveTo(x + 16, y + 12, x + 32, y + 3)
    ctx.stroke()
    const cols = ['#ffd166', '#f48fb1', '#8fd3ff', '#9be0a8']
    const k = Math.floor(x / T)
    for (const [i, bx] of [[0, 7], [1, 16], [2, 25]]) {
      const by = y + 3 + 9 * (1 - ((bx - 16) / 16) ** 2) * 0.5 + 1.5
      circ(ctx, x + bx, by + 2, 4.5, 'rgba(255,220,150,.22)')
      circ(ctx, x + bx, by + 2, 2.2, cols[(k + i) % cols.length])
    }
  }},

  // ----------------------------------------------------------------- office
  whiteboard: {name: 'Whiteboard', cat: 'office', layer: 'wall', draw(ctx, x, y) {
    rr(ctx, x + 1, y + 3, 30, 21, 2, '#c6cada')
    rr(ctx, x + 2.5, y + 4.5, 27, 18, 1.5, '#ffffff')
    line(ctx, [[x + 6, y + 9], [x + 14, y + 9]], '#5b8def', 1.4)
    line(ctx, [[x + 6, y + 13], [x + 18, y + 13]], '#7a8095', 1.2)
    line(ctx, [[x + 6, y + 17], [x + 12, y + 17]], '#7a8095', 1.2)
    line(ctx, [[x + 19, y + 18], [x + 22, y + 12], [x + 25, y + 15], [x + 27, y + 8]], '#e5487a', 1.4)
  }},
  tv: {name: 'Wall screen', cat: 'office', layer: 'wall', draw(ctx, x, y) {
    rr(ctx, x + 2, y + 3, 28, 19, 2.5, INK)
    rr(ctx, x + 4, y + 5, 24, 15, 1.5, '#aee3ff')
    rr(ctx, x + 7, y + 13, 3, 5, 0.5, '#6c5ce7')
    rr(ctx, x + 12, y + 10, 3, 8, 0.5, '#5b8def')
    rr(ctx, x + 17, y + 8, 3, 10, 0.5, '#1fb877')
    rr(ctx, x + 22, y + 11, 3, 7, 0.5, '#f4a261')
  }},
  wbstand: {name: 'Standing whiteboard', cat: 'office', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 12, 3)
    line(ctx, [[x + 7, y + 29], [x + 9, y + 14]], METAL, 2)
    line(ctx, [[x + 25, y + 29], [x + 23, y + 14]], METAL, 2)
    rr(ctx, x + 2, y - 5, 28, 22, 2, '#c6cada')
    rr(ctx, x + 3.5, y - 3.5, 25, 19, 1.5, '#ffffff')
    line(ctx, [[x + 7, y + 1], [x + 16, y + 1]], '#5b8def', 1.4)
    line(ctx, [[x + 7, y + 5], [x + 20, y + 5]], '#7a8095', 1.2)
    line(ctx, [[x + 7, y + 9], [x + 14, y + 9]], '#1fb877', 1.2)
  }},
  cooler: {name: 'Water cooler', cat: 'office', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 9, 3)
    rr(ctx, x + 9, y + 10, 14, 19, 3, '#e7eaf2')
    rr(ctx, x + 9, y + 24, 14, 5, 2, '#d5d9e6')
    rr(ctx, x + 10, y - 4, 12, 15, 5, 'rgba(120,190,240,.75)')
    rr(ctx, x + 12, y - 2, 3, 10, 1.5, 'rgba(255,255,255,.55)')
    rr(ctx, x + 12, y + 15, 3, 3, 1, '#5b8def')
    rr(ctx, x + 17, y + 15, 3, 3, 1, '#e5487a')
  }},
  coffee: {name: 'Coffee machine', cat: 'office', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 11, 3)
    rr(ctx, x + 6, y + 2, 20, 26, 3, INK)
    rr(ctx, x + 8, y + 4, 16, 7, 2, '#5b6180')
    circ(ctx, x + 20, y + 7.5, 1.6, '#1fb877')
    rr(ctx, x + 9, y + 13, 14, 12, 2, '#2c3048')
    rr(ctx, x + 12, y + 19, 8, 6, 2, '#ffffff')
    rr(ctx, x + 14, y + 13, 4, 3, 1, METAL)
  }},
  printer: {name: 'Printer', cat: 'office', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 28, 13, 3)
    rr(ctx, x + 3, y + 11, 26, 16, 4, '#e7eaf2')
    rr(ctx, x + 3, y + 11, 26, 5, 3, '#f5f6fb')
    rr(ctx, x + 9, y + 5, 14, 8, 1, '#ffffff')
    rr(ctx, x + 8, y + 20, 16, 2, 1, '#c6cada')
    circ(ctx, x + 25, y + 14, 1.3, '#1fb877')
  }},
  cabinet: {name: 'Filing cabinet', cat: 'office', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 11, 3)
    rr(ctx, x + 6, y, 20, 29, 3, '#c6cada')
    for (let i = 0; i < 3; i++) {
      rr(ctx, x + 8, y + 2 + i * 9, 16, 8, 1.5, '#dfe3ea')
      rr(ctx, x + 13, y + 5 + i * 9, 6, 1.8, 0.9, '#8b93ad')
    }
  }},
  bin: {name: 'Bin', cat: 'office', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 28, 7, 2.5)
    rr(ctx, x + 10, y + 14, 12, 14, 3, METAL)
    rr(ctx, x + 9, y + 13, 14, 3, 1.5, '#7a8095')
    rr(ctx, x + 13, y + 18, 1.5, 7, 0.7, '#b6bccc')
    rr(ctx, x + 17.5, y + 18, 1.5, 7, 0.7, '#b6bccc')
  }},
  vending: {name: 'Snack machine', cat: 'office', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 13, 3)
    rr(ctx, x + 3, y - 6, 26, 35, 3, '#e5487a')
    rr(ctx, x + 5, y - 4, 17, 25, 2, '#e9f6ff')
    const c = ['#f2c94c', '#5cbf9a', '#5b8def', '#f4a261']
    for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) rr(ctx, x + 6.5 + i * 5, y - 2 + r * 6, 4, 4, 1, c[(r + i) % 4])
    rr(ctx, x + 23, y - 2, 4, 10, 1, '#ffffff')
    rr(ctx, x + 5, y + 23, 17, 4, 1, '#c03a66')
  }},

  // ---------------------------------------------------------------- outdoor
  tree: {name: 'Tree', cat: 'outdoor', draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 28, 13, 5)
    rr(ctx, x + 13, y + 12, 6, 16, 2, o.pal.trunk)
    circ(ctx, x + 16, y + 4, 14, o.pal.tree)
    circ(ctx, x + 9, y + 10, 8, o.pal.tree)
    circ(ctx, x + 23, y + 10, 8, o.pal.tree)
    circ(ctx, x + 11, y - 1, 6, o.pal.treeLight)
  }},
  pine: {name: 'Pine tree', cat: 'outdoor', draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 28, 11, 4)
    rr(ctx, x + 14, y + 20, 4, 8, 1, o.pal.trunk)
    tri(ctx, x + 4, y + 22, x + 28, y + 22, x + 16, y + 4, shade(o.pal.tree, -0.12))
    tri(ctx, x + 6, y + 13, x + 26, y + 13, x + 16, y - 4, o.pal.tree)
    tri(ctx, x + 9, y + 4, x + 23, y + 4, x + 16, y - 10, o.pal.treeLight)
  }},
  bush: {name: 'Bush', cat: 'outdoor', draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 27, 13, 4)
    circ(ctx, x + 9, y + 19, 8, o.pal.hedge)
    circ(ctx, x + 23, y + 19, 8, o.pal.hedge)
    circ(ctx, x + 16, y + 14, 10, o.pal.hedge)
    circ(ctx, x + 13, y + 11, 4, o.pal.hedgeLight)
  }},
  flowerbed: {name: 'Flower bed', cat: 'outdoor', tint: true, draw(ctx, x, y, o) {
    rr(ctx, x + 2, y + 8, 28, 21, 8, '#b9946b')
    rr(ctx, x + 4, y + 10, 24, 17, 7, '#a88259')
    for (const [fx, fy] of [[9, 14], [17, 13], [24, 15], [12, 21], [21, 22]]) circ(ctx, x + fx, y + fy, 4, LEAF)
    const cols = [o.tint, '#ffd166', '#ffffff', o.tint, '#f48fb1']
    ;[[8, 12], [18, 11], [25, 14], [12, 20], [22, 21]].forEach(([fx, fy], i) => {
      circ(ctx, x + fx, y + fy, 2.6, cols[i])
      circ(ctx, x + fx, y + fy, 1, '#fff3b0')
    })
  }},
  lamppost: {name: 'Lamp post', cat: 'outdoor', draw(ctx, x, y) {
    circ(ctx, x + 16, y - 15, 13, 'rgba(255,220,150,.22)')
    shadow(ctx, x + 16, y + 28, 6, 2.5)
    rr(ctx, x + 12, y + 24, 8, 5, 2, '#5b6180')
    rr(ctx, x + 14.5, y - 10, 3, 36, 1.5, '#5b6180')
    rr(ctx, x + 11, y - 21, 10, 11, 3, '#fff3d6')
    rr(ctx, x + 10, y - 23, 12, 3, 1.5, '#5b6180')
    rr(ctx, x + 11, y - 11, 10, 2, 1, '#5b6180')
  }},
  bench: {name: 'Bench', cat: 'outdoor', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 27, 14, 3)
    rr(ctx, x + 4, y + 21, 3, 7, 1, '#5b6180')
    rr(ctx, x + 25, y + 21, 3, 7, 1, '#5b6180')
    rr(ctx, x + 1, y + 8, 30, 5, 2, WOOD_DARK)
    rr(ctx, x + 1, y + 15, 30, 4, 2, WOOD)
    rr(ctx, x + 1, y + 19, 30, 4, 2, WOOD)
  }},
  picnic: {name: 'Picnic table', cat: 'outdoor', w: 2, draw(ctx, x, y) {
    shadow(ctx, x + 32, y + 28, 28, 4)
    rr(ctx, x + 6, y + 2, 52, 5, 2, WOOD_DARK)
    rr(ctx, x + 4, y + 9, 56, 13, 3, WOOD_TOP)
    rr(ctx, x + 4, y + 15, 56, 1, 0, WOOD)
    rr(ctx, x + 6, y + 24, 52, 5, 2, WOOD_DARK)
    rr(ctx, x + 14, y + 11, 10, 7, 2, '#e5487a')
    rr(ctx, x + 14, y + 13.5, 10, 1.5, 0, '#ffffff')
    circ(ctx, x + 44, y + 14, 3.5, '#ffffff')
  }},
  umbrella: {name: 'Parasol table', cat: 'outdoor', tint: true, draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 28, 12, 4)
    ell(ctx, x + 16, y + 22, 10, 6, WOOD_TOP)
    rr(ctx, x + 15, y + 2, 2, 20, 1, '#7a8095')
    ell(ctx, x + 16, y + 2, 15, 10, o.tint)
    ctx.fillStyle = shade(o.tint, 0.45)
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.moveTo(x + 16, y + 2)
      ctx.ellipse(x + 16, y + 2, 15, 10, 0, (i * Math.PI) / 2, (i * Math.PI) / 2 + Math.PI / 4)
      ctx.closePath()
      ctx.fill()
    }
    circ(ctx, x + 16, y + 2, 1.8, '#ffffff')
  }},
  rock: {name: 'Rocks', cat: 'outdoor', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 26, 12, 3.5)
    ell(ctx, x + 13, y + 20, 9, 7, '#b9bfcc')
    ell(ctx, x + 22, y + 22, 6, 5, '#c9ced9')
    ell(ctx, x + 11, y + 17, 4, 2.5, '#dfe3ea')
  }},
  car: {name: 'Parked car', cat: 'outdoor', w: 2, tint: true, draw(ctx, x, y, o) { drawCar(ctx, x + 32, y + 16, o.tint, false) }},
  carv: {name: 'Parked car (up)', cat: 'outdoor', h: 2, tint: true, draw(ctx, x, y, o) { drawCar(ctx, x + 16, y + 32, o.tint, true) }},
  bikerack: {name: 'Bike rack', cat: 'outdoor', draw(ctx, x, y) {
    rr(ctx, x + 2, y + 24, 28, 3, 1.5, '#9aa0b5')
    for (const bx of [6, 16, 26]) {
      ctx.strokeStyle = '#7a8095'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x + bx, y + 18, 4, Math.PI, 0)
      ctx.lineTo(x + bx + 4, y + 25)
      ctx.moveTo(x + bx - 4, y + 18)
      ctx.lineTo(x + bx - 4, y + 25)
      ctx.stroke()
    }
    ctx.strokeStyle = '#1fb877'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(x + 9, y + 18, 5, 0, Math.PI * 2)
    ctx.arc(x + 23, y + 18, 5, 0, Math.PI * 2)
    ctx.moveTo(x + 9, y + 18)
    ctx.lineTo(x + 15, y + 11)
    ctx.lineTo(x + 23, y + 18)
    ctx.stroke()
  }},

  // ------------------------------------------------------- fun & seasonal
  arcade: {name: 'Arcade machine', cat: 'fun', tint: true, draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 29, 12, 3)
    rr(ctx, x + 5, y - 7, 22, 36, 3, o.tint)
    rr(ctx, x + 7, y - 4, 18, 13, 2, '#1f2335')
    rr(ctx, x + 10, y, 3, 3, 0, '#9be0a8')
    rr(ctx, x + 16, y - 2, 3, 3, 0, '#ffd166')
    rr(ctx, x + 19, y + 3, 3, 3, 0, '#8fd3ff')
    rr(ctx, x + 6, y + 11, 20, 6, 2, shade(o.tint, -0.25))
    circ(ctx, x + 11, y + 14, 1.8, '#e5487a')
    circ(ctx, x + 19, y + 14, 1.6, '#ffd166')
    circ(ctx, x + 23, y + 14, 1.6, '#8fd3ff')
  }},
  pingpong: {name: 'Ping-pong table', cat: 'fun', w: 2, draw(ctx, x, y) {
    shadow(ctx, x + 32, y + 28, 29, 4)
    rr(ctx, x + 6, y + 22, 3, 6, 1, '#5b6180')
    rr(ctx, x + 55, y + 22, 3, 6, 1, '#5b6180')
    rr(ctx, x + 2, y + 5, 60, 19, 2, '#3fa38a')
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1
    ctx.strokeRect(x + 3.5, y + 6.5, 57, 16)
    rr(ctx, x + 31, y + 3, 2, 23, 0.5, '#ffffff')
    circ(ctx, x + 18, y + 12, 1.6, '#f4a261')
  }},
  balloons: {name: 'Balloons', cat: 'fun', tint: true, draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 28, 5, 2)
    line(ctx, [[x + 16, y + 27], [x + 10, y + 4]], '#9aa0b5', 1)
    line(ctx, [[x + 16, y + 27], [x + 22, y + 2]], '#9aa0b5', 1)
    line(ctx, [[x + 16, y + 27], [x + 16, y - 6]], '#9aa0b5', 1)
    ell(ctx, x + 10, y, 6, 7, '#ffd166')
    ell(ctx, x + 22, y - 2, 6, 7, '#5cbf9a')
    ell(ctx, x + 16, y - 10, 6, 7, o.tint)
    ell(ctx, x + 14, y - 13, 1.6, 2.4, 'rgba(255,255,255,.7)')
    rr(ctx, x + 13, y + 24, 6, 5, 1.5, '#8b93ad')
  }},
  snowman: {name: 'Snowman', cat: 'fun', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 28, 11, 3.5)
    circ(ctx, x + 16, y + 20, 9, '#eef2f8')
    circ(ctx, x + 16, y + 20, 8, '#ffffff')
    circ(ctx, x + 16, y + 7, 6.5, '#eef2f8')
    circ(ctx, x + 16, y + 7, 5.8, '#ffffff')
    rr(ctx, x + 10, y + 11, 12, 3, 1.5, '#e5487a')
    rr(ctx, x + 11, y - 5, 10, 7, 1, INK)
    rr(ctx, x + 9, y + 1, 14, 2, 1, INK)
    circ(ctx, x + 14, y + 6, 0.9, INK)
    circ(ctx, x + 18, y + 6, 0.9, INK)
    tri(ctx, x + 16, y + 7.5, x + 16, y + 9.5, x + 21, y + 8.6, '#f4a261')
    circ(ctx, x + 16, y + 18, 1, INK)
    circ(ctx, x + 16, y + 22, 1, INK)
  }},
  gifts: {name: 'Gift boxes', cat: 'fun', tint: true, draw(ctx, x, y, o) {
    shadow(ctx, x + 16, y + 28, 13, 3)
    rr(ctx, x + 4, y + 14, 14, 14, 2, o.tint)
    rr(ctx, x + 10, y + 14, 3, 14, 0, '#ffffff')
    rr(ctx, x + 17, y + 18, 11, 10, 2, '#5cbf9a')
    rr(ctx, x + 17, y + 22, 11, 2.5, 0, '#ffd166')
    rr(ctx, x + 8, y + 6, 12, 9, 2, '#ffd166')
    rr(ctx, x + 13, y + 6, 2.5, 9, 0, '#e5487a')
    ell(ctx, x + 11.5, y + 5, 3, 2, '#e5487a')
    ell(ctx, x + 17, y + 5, 3, 2, '#e5487a')
  }},
  festivetree: {name: 'Festive tree', cat: 'fun', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 28, 12, 4)
    rr(ctx, x + 12, y + 22, 8, 7, 1.5, '#e5487a')
    tri(ctx, x + 3, y + 23, x + 29, y + 23, x + 16, y + 3, '#3f9a5c')
    tri(ctx, x + 5, y + 13, x + 27, y + 13, x + 16, y - 6, '#4fae66')
    tri(ctx, x + 8, y + 3, x + 24, y + 3, x + 16, y - 13, '#5cbf72')
    for (const [bx, by, c] of [[11, 19, '#ffd166'], [21, 17, '#e98aa7'], [16, 10, '#8fd3ff'], [12, 6, '#e5487a'], [20, 1, '#ffd166'], [9, 13, '#ffffff']]) circ(ctx, x + bx, y + by, 1.9, c)
    tri(ctx, x + 13, y - 13, x + 19, y - 13, x + 16, y - 18, '#ffd166')
    tri(ctx, x + 13, y - 16, x + 19, y - 16, x + 16, y - 11, '#ffd166')
  }},
  pumpkin: {name: 'Pumpkin', cat: 'fun', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 28, 11, 3)
    ell(ctx, x + 10, y + 20, 6, 8, '#e88a3a')
    ell(ctx, x + 22, y + 20, 6, 8, '#e88a3a')
    ell(ctx, x + 16, y + 20, 7, 8.5, '#f4a261')
    rr(ctx, x + 15, y + 9, 3, 5, 1, '#6b8a4a')
    ell(ctx, x + 20, y + 11, 3, 1.5, LEAF)
  }},

  // ------------------------------------------------------- notes & links
  noteboard: {name: 'Notice board', cat: 'interactive', kind: 'note', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 12, 3)
    rr(ctx, x + 7, y + 16, 2.5, 13, 1, WOOD_DEEP)
    rr(ctx, x + 22.5, y + 16, 2.5, 13, 1, WOOD_DEEP)
    rr(ctx, x + 2, y - 4, 28, 22, 3, WOOD_DEEP)
    rr(ctx, x + 4, y - 2, 24, 18, 2, '#e3c59a')
    rr(ctx, x + 6, y, 8, 7, 1, '#fff3b0')
    rr(ctx, x + 17, y + 1, 8, 6, 1, '#cdeaf8')
    rr(ctx, x + 9, y + 8, 9, 6, 1, '#f9c6d3')
    circ(ctx, x + 10, y + 0.5, 1, '#e5487a')
    circ(ctx, x + 21, y + 1.5, 1, '#5b8def')
  }},
  sign: {name: 'Sign', cat: 'interactive', kind: 'sign', draw(ctx, x, y, o) {
    const text = o.item?.t || 'Sign'
    ctx.font = '700 9px system-ui, sans-serif'
    const label = textFit(ctx, text, 88)
    const w = Math.max(26, Math.min(96, ctx.measureText(label).width + 12))
    shadow(ctx, x + 16, y + 28, 6, 2.5)
    rr(ctx, x + 14.5, y + 5, 3, 23, 1, WOOD_DEEP)
    rr(ctx, x + 16 - w / 2, y - 6, w, 14, 3, WOOD_DEEP)
    rr(ctx, x + 16 - w / 2 + 1.5, y - 4.5, w - 3, 11, 2, WOOD_TOP)
    ctx.fillStyle = '#5b4a36'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, x + 16, y + 1.5)
  }},
  link: {name: 'Link kiosk', cat: 'interactive', kind: 'link', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 29, 9, 3)
    rr(ctx, x + 9, y + 4, 14, 25, 3, '#5b6180')
    rr(ctx, x + 6, y - 4, 20, 15, 3, INK)
    rr(ctx, x + 8, y - 2, 16, 11, 2, '#aee3ff')
    ctx.strokeStyle = '#5b8def'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.arc(x + 16, y + 3.5, 4, 0, Math.PI * 2)
    ctx.ellipse(x + 16, y + 3.5, 1.8, 4, 0, 0, Math.PI * 2)
    ctx.moveTo(x + 12, y + 3.5)
    ctx.lineTo(x + 20, y + 3.5)
    ctx.stroke()
  }}
}

for (const [k, it] of Object.entries(ITEMS)) {
  it.id = k
  it.w ||= 1
  it.h ||= 1
  it.layer ||= 'obj'
  if (it.solid == null) it.solid = it.layer === 'obj'
}

// Looks of the floor (offices) and of the season (plazas). They change
// colours in render.js' PALETTE.
export const THEMES = {
  office: {
    oak: {name: 'Light oak', pal: {}},
    walnut: {name: 'Warm walnut', px: {wood: ['#6f4529', '#67401f', '#7a4d2e'], woodSeam: '#4a2c17', woodGrain: '#5e3a22'}, pal: {floorA: '#eadac6', floorB: '#e4d2bb', floorSeam: 'rgba(110,80,45,.10)'}},
    stone: {name: 'Stone tiles', px: {carpet: ['#9aa1ad', '#959ca8'], carpetDot: '#a8afba', carpetDark: '#8a919d', wood: ['#b9b4aa', '#b1aca2', '#c1bcb2'], woodSeam: '#8f8a80', woodGrain: '#a7a297'}, pal: {floorA: '#eff1f4', floorB: '#e8ebf0', floorSeam: 'rgba(60,70,100,.08)'}},
    sage: {name: 'Sage', px: {carpet: ['#5d7464', '#58705f'], carpetDot: '#6b8472', carpetDark: '#4f6556'}, pal: {floorA: '#e8f1e5', floorB: '#e1ebdd', floorSeam: 'rgba(60,100,60,.08)'}},
    tuscan: {name: 'Tuscan villa (Italy)', style: 'tuscan', px: {navy: '#d8c8a6', navyL: '#e9dcc0', navyD: '#b5a27c', glass: '#a8cfe0', glassL: '#e2f2f9', glassD: '#7aa8bd', tile: ['#c8693f', '#bf6139'], grout: '#e3c8a2', pot: '#c8693f', potD: '#93452a', leaf: '#4f7a3a', leafL: '#6b9a4a', leafD: '#36562a', desk: '#6b4226', deskL: '#8a5a35', deskD: '#4a2b16', deskFront: '#38200f'}, pal: {floorA: '#f1dfc0', floorB: '#ead6b3'}},
    glass: {name: 'Glass campus (bright, minimal)', style: 'glass', px: {navy: '#f3f3f1', navyL: '#ffffff', navyD: '#d9d9d6', glass: '#cfe8f1', glassL: '#f2fbfe', glassD: '#a9d2e2', tile: ['#eceae5', '#e8e6e1'], grout: '#dcd9d2'}, pal: {floorA: '#f2f1ee', floorB: '#eceae5'}},
    guild: {name: 'Adventure guild (anime)', style: 'guild', px: {ol: '#1a1420', navy: '#3fb6c9', navyL: '#8fe3ef', navyD: '#2a8a9a', tile: ['#9fd3c7', '#93c9bd'], grout: '#1a1420'}, pal: {floorA: '#e8a15a', floorB: '#df964f'}},
    hall: {name: 'Grand hall (dark stone, crystal)', style: 'hall', px: {navy: '#262c3f', navyL: '#323a52', navyD: '#1a1f2e', navyHi: '#47506c', face: '#2f3650', glass: '#8fd0ea', glassL: '#d9f4ff', glassD: '#4f95b5', tile: ['#ece6da', '#e6dfd1'], grout: '#cfc6b4', tileHi: '#f7f3ec', wood: ['#8a5634', '#80502f', '#94603b'], woodSeam: '#5a3420', woodGrain: '#764629', carpet: ['#3b4256', '#383f52'], carpetDot: '#465068', carpetDark: '#323849', sofa: '#6b3a2a', sofaL: '#8a4e38', sofaD: '#4e2a1e', chair: '#2a2f42', chairL: '#3c4360', chairD: '#1c2030', pot: '#9aa1b2', potD: '#6c7386'}, pal: {floorA: '#ece6da', floorB: '#e6dfd1'}},
    blush: {name: 'Blush', px: {carpet: ['#7a6170', '#745b6a'], carpetDot: '#8a7080', carpetDark: '#6a5260'}, pal: {floorA: '#f8ebe8', floorB: '#f3e3df', floorSeam: 'rgba(120,70,60,.08)'}}
  },
  plaza: {
    summer: {name: 'Summer', pal: {}},
    spring: {name: 'Spring blossom', px: {grass: ['#86cc62', '#80c75c'], leaf: '#d0709a', leafL: '#e895b8', leafD: '#a8527a', leafHi: '#fbd3df'}, pal: {grassA: '#c9efb5', grassB: '#c1eba9', grassTuft: '#f6b8cc', tree: '#f2a7bf', treeLight: '#fbd3df', hedge: '#86cf85'}},
    autumn: {name: 'Autumn', px: {grass: ['#a9b25a', '#a2ab53'], grassD: '#8c9445', leaf: '#cc6f2c', leafL: '#e8964a', leafD: '#9a4f1f', leafHi: '#f6c26e'}, pal: {grassA: '#dfdc9f', grassB: '#d8d493', grassTuft: '#e2a95a', tree: '#e8964a', treeLight: '#f4c06e', hedge: '#c9a95a', hedgeLight: '#dcbf73', trunk: '#9c6c4c'}},
    winter: {name: 'Winter snow', px: {grass: ['#eef3f8', '#e7eef5'], grassD: '#cfdbe6', grassL: '#ffffff', leafHi: '#ffffff'}, pal: {grassA: '#f1f5f9', grassB: '#e9eff5', grassTuft: '#d7e0ea', pathA: '#e6e9ef', pathB: '#dfe3ea', tree: '#5d9b78', treeLight: '#ffffff', hedge: '#8fb9a0', hedgeLight: '#ffffff', water: '#c8e6f6'}}
  }
}
export const themeGroup = map => (map.kind === 'plaza' && !map.indoor ? 'plaza' : 'office')
export const defaultTheme = map => (map.kind === 'plaza' && !map.indoor ? 'summer' : (THEMES.office[map.baseTheme] ? map.baseTheme : 'oak'))

export function tintOf(map, c) {
  return (c && TINTS[c]) || map.color || '#6c5ce7'
}

// ---------------------------------------------------------------------------
//  Placement rules
// ---------------------------------------------------------------------------
const key = (map, x, y) => y * map.w + x
const baseBlocked = (map, x, y) => x < 0 || y < 0 || x >= map.w || y >= map.h || BLOCKED.has(map.grid[y][x])
const isPortal = (map, x, y) => map.portals.some(p => p.x === x && p.y === y)
const nearPortal = (map, x, y) => map.portals.some(p => Math.abs(p.x - x) + Math.abs(p.y - y) <= 1)

// Which occupancy group an item belongs to: only one item per group per tile.
const group = it => (it.layer === 'obj' ? 'obj' : it.layer)

function cells(it, x, y) {
  const out = []
  for (let j = 0; j < it.h; j++) for (let i = 0; i < it.w; i++) out.push([x + i, y + j])
  return out
}

// How many tiles can be walked to from the spawn point, given a set of
// tiles that decorations block.
function reachable(map, solid) {
  const s = map.spawn
  if (baseBlocked(map, s.x, s.y) || solid.has(key(map, s.x, s.y))) return 0
  const seen = new Uint8Array(map.w * map.h)
  const q = [s.x, s.y]
  seen[key(map, s.x, s.y)] = 1
  let n = 0
  for (let h = 0; h < q.length; h += 2) {
    const x = q[h]
    const y = q[h + 1]
    n++
    if (isPortal(map, x, y)) continue
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx
      const ny = y + dy
      if (baseBlocked(map, nx, ny)) continue
      const k = key(map, nx, ny)
      if (seen[k] || solid.has(k)) continue
      seen[k] = 1
      q.push(nx, ny)
    }
  }
  return n
}

// Rebuilds the lookup tables after the list of decorations changed.
export function indexDecor(map) {
  map.solid = new Set()
  map.occ = {floor: new Map(), obj: new Map(), wall: new Map(), over: new Map()}
  map.interactive = []
  for (const d of map.decor) {
    const it = ITEMS[d.k]
    for (const [cx, cy] of cells(it, d.x, d.y)) {
      map.occ[group(it)].set(key(map, cx, cy), d)
      if (it.solid) map.solid.add(key(map, cx, cy))
    }
    if (it.kind) map.interactive.push(d)
  }
  map.reach = reachable(map, map.solid)
}

/**
 * Can item `k` go at tile x, y of `map`? Returns null if yes, otherwise a short
 * reason to show the person.
 */
export function placeProblem(map, k, x, y) {
  const it = ITEMS[k]
  if (!it) return 'Unknown object'
  if (!Number.isInteger(x) || !Number.isInteger(y)) return 'Outside the map'
  if (map.decor.length >= MAX_ITEMS) return `This place already has ${MAX_ITEMS} objects`
  const cs = cells(it, x, y)
  if (it.layer === 'wall') {
    const ok = map.grid[y]?.[x] === '#' && y + 1 < map.h && !BLOCKED.has(map.grid[y + 1][x])
    if (!ok) return 'Wall objects go on a wall, above the floor'
    return map.occ.wall.has(key(map, x, y)) ? 'Something already hangs there' : null
  }
  for (const [cx, cy] of cs) {
    if (baseBlocked(map, cx, cy)) return 'There is no room there'
    if (isPortal(map, cx, cy)) return 'Keep doors free'
    if (it.solid && nearPortal(map, cx, cy)) return 'Keep the space in front of doors free'
    if (it.solid && cx === map.spawn.x && cy === map.spawn.y) return 'Keep the entrance free'
    if (map.occ[group(it)].has(key(map, cx, cy))) return 'Something is already there'
    if (it.solid && map.occ.obj.has(key(map, cx, cy))) return 'Something is already there'
  }
  if (it.solid) {
    const solid = new Set(map.solid)
    for (const [cx, cy] of cs) solid.add(key(map, cx, cy))
    if (reachable(map, solid) < map.reach - cs.length) return 'That would block the way'
  }
  return null
}

// The object at a tile (top-most first), or null.
export function itemAt(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return null
  const k = key(map, x, y)
  return map.occ.obj.get(k) || map.occ.over.get(k) || map.occ.wall.get(k) || map.occ.floor.get(k) || null
}

// Text and links are limited and checked, because they come from other people.
const cleanText = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '')
export function cleanUrl(v) {
  if (typeof v !== 'string' || v.length > 300) return ''
  try {
    const u = new URL(v.trim())
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
  } catch { return '' }
}

export function cleanItem(raw) {
  if (!raw || typeof raw !== 'object' || !ITEMS[raw.k]) return null
  const it = ITEMS[raw.k]
  const d = {k: raw.k, x: raw.x, y: raw.y}
  if (it.tint && Number.isInteger(raw.c) && raw.c > 0 && raw.c < TINTS.length) d.c = raw.c
  if (it.kind === 'note') d.t = cleanText(raw.t, 280)
  if (it.kind === 'sign') d.t = cleanText(raw.t, 32)
  if (it.kind === 'link') {
    d.u = cleanUrl(raw.u)
    d.t = cleanText(raw.t, 40)
    if (!d.u) return null
  }
  return d
}

/**
 * Replaces all decorations of a map with `list`, checking every object.
 * Objects that break a rule are left out. Returns the map's new list.
 */
export function setDecor(map, list, theme, rooms) {
  map.decor = []
  indexDecor(map)
  for (const raw of (Array.isArray(list) ? list : []).slice(0, MAX_ITEMS)) {
    const d = cleanItem(raw)
    if (!d || placeProblem(map, d.k, d.x, d.y)) continue
    map.decor.push(d)
    indexDecor(map)
  }
  map.theme = THEMES[themeGroup(map)][theme] ? theme : defaultTheme(map)
  setRooms(map, rooms)
  return map.decor
}

// ---------------------------------------------------------------------------
//  Customisable rooms: zones marked `custom: true` in layouts.js (the private
//  employee offices). Anyone may rename them, recolour their walls and floor
//  and decorate inside them (config.decorating.rooms).
//  map.rooms = {<original zone name>: {n: new name, f: floor, c: carpet colour, w: wall colour}}
// ---------------------------------------------------------------------------
export const ROOM_FLOORS = {
  w: 'Wood', lw: 'Light oak', dw: 'Walnut', ',': 'Light tiles', '.': 'Grey carpet', '=': 'Coloured carpet'
}
export const CARPET_COLORS = ['#4f6bff', '#e07a3f', '#3fa77a', '#d9668f', '#8b5cf6', '#b08a5a', '#2f8f9d', '#c9a227']
export const WALL_COLORS = [null, '#4f6f5a', '#9a5a45', '#5e4a78', '#8a7656', '#3a3d45', '#2f6f78', '#9a5f72', '#b9ae98']
export const WALL_NAMES = ['Navy (default)', 'Sage', 'Terracotta', 'Plum', 'Sand', 'Charcoal', 'Teal', 'Rose', 'Stone']

export const customRooms = map => (map.zones || []).filter(z => z.custom)

// Is tile x, y part of room z (inside, or the wall right above it)?
export function inRoom(z, x, y, wallToo) {
  if (x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) return true
  return !!wallToo && y === z.y - 1 && x >= z.x && x < z.x + z.w
}
export function itemInRoom(z, d) {
  const it = ITEMS[d.k]
  if (!it) return false
  if (it.layer === 'wall') return inRoom(z, d.x, d.y, true)
  for (let j = 0; j < it.h; j++) for (let i = 0; i < it.w; i++) if (!inRoom(z, d.x + i, d.y + j)) return false
  return true
}
export const roomOfItem = (map, d) => customRooms(map).find(z => itemInRoom(z, d)) || null

export function cleanRooms(map, raw) {
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const z of customRooms(map)) {
    const r = raw[z.name]
    if (!r || typeof r !== 'object') continue
    const v = {}
    const n = cleanText(r.n, 24)
    if (n && n !== z.name) v.n = n
    if (typeof r.f === 'string' && ROOM_FLOORS[r.f]) v.f = r.f
    if (Number.isInteger(r.c) && r.c >= 0 && r.c < CARPET_COLORS.length) v.c = r.c
    if (Number.isInteger(r.w) && r.w > 0 && r.w < WALL_COLORS.length) v.w = r.w
    if (Object.keys(v).length) out[z.name] = v
  }
  return out
}

export function setRooms(map, raw) {
  map.rooms = cleanRooms(map, raw)
  for (const z of customRooms(map)) z.title = map.rooms[z.name]?.n || ''
}

// The name people see for a zone (zone.name itself stays fixed, so links to
// a room, such as its whiteboard, keep working after a rename).
export const zoneTitle = z => z.title || z.name

function mixHex(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const A = p(a)
  const B = p(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

const WOODS = {
  lw: {wood: ['#c99a64', '#c39260', '#cfa36d'], woodSeam: '#94693f', woodGrain: '#b58552'},
  dw: {wood: ['#6f4529', '#67401f', '#7a4d2e'], woodSeam: '#4a2c17', woodGrain: '#5e3a22'}
}

/**
 * How to paint a floor or wall tile that belongs to a customised room:
 * null for the normal look, otherwise {kind, px, color} (pixel.js palette
 * changes, floor kind to draw, colour for a coloured carpet).
 */
export function roomLook(map, x, y, isWall) {
  if (!map.rooms) return null
  for (const z of customRooms(map)) {
    const r = map.rooms[z.name]
    if (!r) continue
    if (isWall) {
      if (!r.w) continue
      if (x < z.x - 1 || x > z.x + z.w || y < z.y - 1 || y > z.y + z.h) continue
      const b = WALL_COLORS[r.w]
      return {px: {navy: b, navyL: mixHex(b, '#ffffff', 0.16), navyD: mixHex(b, '#000000', 0.32), navyHi: mixHex(b, '#ffffff', 0.36), face: mixHex(b, '#000000', 0.16)}}
    }
    if (!inRoom(z, x, y) || (!r.f && r.c == null)) continue
    const f = r.f || (r.c != null ? '=' : null)
    return {kind: f === 'lw' || f === 'dw' ? 'w' : f, px: WOODS[f] || {}, color: CARPET_COLORS[r.c ?? 0]}
  }
  return null
}

// Short form [k, x, y, c?] for writing default decorations by hand.
export const expand = list => list.map(([k, x, y, c, t]) => ({k, x, y, ...(c ? {c} : {}), ...(t ? {t} : {})}))

// A small car seen from above (cars are 2 tiles long).
function drawCar(ctx, cx, cy, c, vertical) {
  ctx.save()
  ctx.translate(cx, cy)
  if (vertical) ctx.rotate(Math.PI / 2)
  const L = 52
  const W = 24
  rr(ctx, -L / 2 + 2, -W / 2 + 4, L, W, 9, 'rgba(30,30,60,.2)')
  rr(ctx, -L / 2, -W / 2, L, W, 9, c)
  rr(ctx, 3, -W / 2 + 3.5, 10, W - 7, 3, '#3d4a66')
  rr(ctx, -19, -W / 2 + 4, 7, W - 8, 3, '#56648a')
  rr(ctx, -11, -W / 2 + 3, 13, W - 6, 4, shade(c, 0.22))
  rr(ctx, L / 2 - 3, -W / 2 + 3, 2, 5, 1, '#fff6c8')
  rr(ctx, L / 2 - 3, W / 2 - 8, 2, 5, 1, '#fff6c8')
  rr(ctx, -L / 2 + 1, -W / 2 + 3, 2, 5, 1, '#ff8a8a')
  rr(ctx, -L / 2 + 1, W / 2 - 8, 2, 5, 1, '#ff8a8a')
  ctx.restore()
}

export function drawItem(ctx, map, d, pal, dx = 0, dy = 0) {
  const it = ITEMS[d.k]
  it.draw(ctx, d.x * T + dx, d.y * T + dy, {tint: tintOf(map, d.c), pal, item: d})
}

// Draws all of a map's decorations in the right order.
export function drawDecor(ctx, map, pal) {
  const order = {floor: 0, wall: 1, obj: 2, over: 3}
  const list = [...map.decor].sort((a, b) => {
    const A = ITEMS[a.k]
    const B = ITEMS[b.k]
    if ((order[A.layer] < 2 || order[B.layer] < 2) && A.layer !== B.layer) return order[A.layer] - order[B.layer]
    return a.y + A.h - (b.y + B.h) || order[A.layer] - order[B.layer] || a.x - b.x
  })
  for (const d of list) drawItem(ctx, map, d, pal)
}
