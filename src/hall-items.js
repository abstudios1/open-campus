// Decorations for the "Grand hall" office (layout 'hall'): a crystal
// fountain, banners, statues, a red carpet, a pool table, a dartboard,
// bar shelves and a big wall screen. Original pixel art drawn in code.
import {ITEMS} from './decor-items.js'
import {r, blob, shadow, mix} from './pixel.js'

const OL = '#151a26'
const ob = (ctx, x, y, w, h, fill) => { r(ctx, x, y, w, h, OL); r(ctx, x + 1, y + 1, w - 2, h - 2, fill) }

// a four-point star, the hall's own emblem
function star(ctx, cx, cy, s, c) {
  for (let i = 0; i <= s; i++) {
    r(ctx, cx - (s - i), cy - i, (s - i) * 2 + 1, 1, c)
    r(ctx, cx - (s - i), cy + i, (s - i) * 2 + 1, 1, c)
  }
  r(ctx, cx, cy - s - 3, 1, 3, c); r(ctx, cx, cy + s + 1, 1, 3, c)
  r(ctx, cx - s - 3, cy, 3, 1, c); r(ctx, cx + s + 1, cy, 3, 1, c)
}

export const HALL_ITEMS = {
  crystal: {name: 'Crystal fountain', cat: 'decor', w: 4, h: 3, draw(ctx, x, y) {
    const cx = x + 64
    shadow(ctx, cx, y + 90, 50, 6)
    // round stepped platform
    blob(ctx, cx, y + 70, 60, 22, '#2a3142')
    blob(ctx, cx, y + 68, 58, 20, '#6b7488')
    blob(ctx, cx, y + 64, 50, 17, '#8f98ab')
    blob(ctx, cx, y + 60, 40, 13, '#b7bfce')
    // water basin
    blob(ctx, cx, y + 58, 32, 10, '#3d6f9a')
    blob(ctx, cx, y + 57, 30, 9, '#5fb6e6')
    for (let i = -24; i < 24; i += 9) r(ctx, cx + i, y + 56 + (i % 3), 5, 1, '#c8efff')
    // the crystal
    const top = y - 14
    for (let j = 0; j < 62; j++) {
      const t = j / 62
      const w = Math.round(t < 0.25 ? 4 + t * 40 : 14 - (t - 0.25) * 6)
      r(ctx, cx - w, top + j, w * 2, 1, j % 9 < 2 ? '#e6fbff' : '#8fdcff')
      r(ctx, cx - w, top + j, Math.max(1, w - 3), 1, '#c2f0ff')
      r(ctx, cx + w - 2, top + j, 2, 1, '#4fa7d8')
    }
    r(ctx, cx - 1, top - 6, 2, 6, '#e6fbff')
    // sparkles
    for (const [dx, dy] of [[-22, 0], [20, 8], [-16, 26], [24, 30], [0, -18]]) { r(ctx, cx + dx, top + dy, 1, 3, '#ffffff'); r(ctx, cx + dx - 1, top + dy + 1, 3, 1, '#ffffff') }
  }},
  emblemrug: {name: 'Emblem rug', cat: 'decor', w: 4, h: 2, layer: 'floor', tint: true, draw(ctx, x, y, o) {
    const c = o?.tint || '#c8323c'
    r(ctx, x + 2, y + 4, 124, 56, '#e9dcc0')
    r(ctx, x + 4, y + 6, 120, 52, '#2b3247')
    r(ctx, x + 8, y + 10, 112, 44, '#e9dcc0')
    // a round medallion with a ring of small diamonds
    blob(ctx, x + 64, y + 32, 26, 20, '#2b3247')
    blob(ctx, x + 64, y + 32, 24, 18, '#d9c79c')
    blob(ctx, x + 64, y + 32, 20, 15, '#2b3247')
    blob(ctx, x + 64, y + 32, 18, 13, '#efe4c8')
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; r(ctx, x + 63 + Math.cos(a) * 22, y + 31 + Math.sin(a) * 16, 3, 3, '#b99a5b') }
    r(ctx, x + 12, y + 31, 24, 2, '#2b3247'); r(ctx, x + 92, y + 31, 24, 2, '#2b3247')
    star(ctx, x + 64, y + 32, 13, mix(c, '#000000', 0.25))
    star(ctx, x + 64, y + 32, 10, c)
  }},
  redcarpet: {name: 'Red carpet', cat: 'decor', w: 2, h: 4, layer: 'floor', draw(ctx, x, y) {
    r(ctx, x + 4, y, 56, 128, '#8e1b26')
    r(ctx, x + 7, y, 50, 128, '#c8323c')
    r(ctx, x + 10, y, 2, 128, '#e8b04b'); r(ctx, x + 52, y, 2, 128, '#e8b04b')
    for (let j = 8; j < 128; j += 24) star(ctx, x + 32, y + j + 6, 3, '#e8b04b')
  }},
  statue: {name: 'Statue', cat: 'decor', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 30, 10)
    ob(ctx, x + 6, y + 18, 20, 12, '#9aa3b5')
    r(ctx, x + 7, y + 19, 18, 2, '#c9d0dc')
    // a figure in a long coat, arms folded
    ob(ctx, x + 10, y - 2, 12, 21, '#c4cad6')
    r(ctx, x + 11, y + 8, 10, 3, '#a7afbf')
    blob(ctx, x + 16, y - 8, 5, 6, OL)
    blob(ctx, x + 16, y - 8, 4, 5, '#d5dae4')
    r(ctx, x + 13, y - 13, 7, 3, '#b3bac8')
    r(ctx, x + 18, y + 1, 3, 16, '#aeb6c5')
  }},
  banner: {name: 'Banner', cat: 'decor', layer: 'wall', tint: true, draw(ctx, x, y, o) {
    const c = o?.tint || '#c8323c'
    r(ctx, x + 5, y + 1, 22, 2, '#3a2a1e')
    r(ctx, x + 4, y, 2, 4, '#e8b04b'); r(ctx, x + 26, y, 2, 4, '#e8b04b')
    r(ctx, x + 7, y + 3, 18, 36, OL)
    r(ctx, x + 8, y + 3, 16, 34, c)
    r(ctx, x + 8, y + 3, 2, 34, mix(c, '#ffffff', 0.2))
    for (let i = 0; i < 6; i++) r(ctx, x + 8 + i, y + 37 + i, 16 - i * 2, 1, c)
    r(ctx, x + 8, y + 6, 16, 1, '#e8b04b')
    star(ctx, x + 16, y + 20, 4, '#e8b04b')
  }},
  bigscreen: {name: 'Big screen', cat: 'office', layer: 'wall', w: 3, draw(ctx, x, y) {
    ob(ctx, x + 2, y + 2, 92, 28, '#20242e')
    r(ctx, x + 4, y + 4, 88, 24, '#5d64c9')
    r(ctx, x + 4, y + 4, 88, 8, '#8d93e6')
    // a team-photo of silhouettes
    for (let i = 0; i < 7; i++) { const sx = x + 12 + i * 11; blob(ctx, sx, y + 15, 3, 3, '#2b2f5a'); r(ctx, sx - 4, y + 19, 9, 9, '#2b2f5a') }
  }},
  pooltable: {name: 'Pool table', cat: 'fun', w: 2, draw(ctx, x, y) {
    shadow(ctx, x + 32, y + 30, 30)
    ob(ctx, x + 2, y + 2, 60, 26, '#6b3a22')
    r(ctx, x + 6, y + 6, 52, 18, '#1f8a56')
    r(ctx, x + 6, y + 6, 52, 2, '#2fae6d')
    for (const [px, py] of [[5, 5], [31, 4], [57, 5], [5, 22], [31, 23], [57, 22]]) r(ctx, x + px, y + py, 3, 3, OL)
    for (const [px, py, c] of [[20, 14, '#ffffff'], [40, 12, '#e8453c'], [43, 15, '#ffd23f'], [40, 17, '#3a6ee8'], [46, 12, '#2b2b2b']]) r(ctx, x + px, y + py, 3, 3, c)
    r(ctx, x + 6, y + 15, 14, 1, '#c8a06a')
    r(ctx, x + 6, y + 28, 4, 3, OL); r(ctx, x + 54, y + 28, 4, 3, OL)
  }},
  dartboard: {name: 'Dartboard', cat: 'fun', layer: 'wall', draw(ctx, x, y) {
    blob(ctx, x + 16, y + 14, 11, 11, OL)
    blob(ctx, x + 16, y + 14, 10, 10, '#2b2b2b')
    blob(ctx, x + 16, y + 14, 8, 8, '#e8d9b0')
    blob(ctx, x + 16, y + 14, 6, 6, '#c8323c')
    blob(ctx, x + 16, y + 14, 4, 4, '#e8d9b0')
    blob(ctx, x + 16, y + 14, 2, 2, '#1f8a56')
    r(ctx, x + 19, y + 10, 4, 1, '#ffd23f')
  }},
  barshelf: {name: 'Bar shelf', cat: 'office', w: 2, draw(ctx, x, y) {
    shadow(ctx, x + 32, y + 29, 28)
    ob(ctx, x + 2, y - 14, 60, 43, '#4a2c1c')
    r(ctx, x + 4, y - 12, 56, 39, '#2c1c14')
    const cols = ['#3fae6a', '#c8a03a', '#8e1b26', '#3a6ee8', '#e8e0c8', '#7a4fd0']
    for (let s = 0; s < 3; s++) {
      const sy = y - 12 + s * 13
      for (let i = 0; i < 9; i++) {
        const c = cols[(i * 2 + s) % cols.length]
        const h = 7 + (i + s) % 3
        r(ctx, x + 6 + i * 6, sy + 12 - h, 3, h, c)
        r(ctx, x + 7 + i * 6, sy + 12 - h - 2, 1, 2, c)
      }
      r(ctx, x + 4, sy + 12, 56, 1, '#e8b04b')
    }
  }}
}

// scanline octagon
function oct(ctx, cx, cy, hw, hh, cut, c) {
  for (let j = -hh; j <= hh; j++) {
    const d = Math.max(0, Math.abs(j) - (hh - cut))
    const w = hw - d
    r(ctx, cx - w, cy + j, w * 2, 1, c)
  }
}
function crystalShape(ctx, cx, top, H) {
  for (let j = 0; j < H; j++) {
    const t = j / H
    const w = Math.round(t < 0.22 ? 3 + t * 55 : 15 - (t - 0.22) * 10)
    r(ctx, cx - w - 1, top + j, w * 2 + 2, 1, '#2f5f8a')
    r(ctx, cx - w, top + j, w * 2, 1, j % 11 < 2 ? '#e8fbff' : '#8fdcff')
    r(ctx, cx - w, top + j, Math.max(1, w - 4), 1, '#c8f2ff')
    r(ctx, cx + Math.max(1, w - 5), top + j, 3, 1, '#5aaed8')
  }
  r(ctx, cx - 1, top - 6, 2, 6, '#e8fbff')
}
Object.assign(HALL_ITEMS, {
  dais: {name: 'Crystal platform', cat: 'decor', w: 6, h: 4, draw(ctx, x, y) {
    const cx = x + 96
    const cy = y + 70
    // soft glow on the floor
    const g = ctx.createRadialGradient(cx, cy - 10, 10, cx, cy - 10, 110)
    g.addColorStop(0, 'rgba(140,220,255,.35)'); g.addColorStop(1, 'rgba(140,220,255,0)')
    ctx.fillStyle = g; ctx.fillRect(x - 20, y - 50, 232, 190)
    shadow(ctx, cx, cy + 50, 92, 8)
    // two stone tiers, each with a lit rim and a step face
    oct(ctx, cx, cy + 6, 94, 48, 22, '#1d2230')
    oct(ctx, cx, cy + 2, 93, 46, 22, '#3b4157')
    oct(ctx, cx, cy, 92, 45, 22, '#5d647d')
    oct(ctx, cx, cy - 1, 90, 43, 21, '#474d65')
    for (let i = -80; i < 80; i += 20) r(ctx, cx + i, cy + 36, 1, 8, '#2a2f42')
    oct(ctx, cx, cy - 2, 62, 30, 15, '#1d2230')
    oct(ctx, cx, cy - 6, 61, 28, 15, '#8a91a8')
    oct(ctx, cx, cy - 8, 60, 27, 15, '#a8afc4')
    oct(ctx, cx, cy - 9, 58, 25, 14, '#7c839b')
    // front steps
    for (let k = 0; k < 3; k++) { r(ctx, cx - 30 + k * 4, cy + 22 + k * 6, 60 - k * 8, 5, '#9aa1b8'); r(ctx, cx - 30 + k * 4, cy + 22 + k * 6, 60 - k * 8, 1, '#c9cfdd'); r(ctx, cx - 30 + k * 4, cy + 26 + k * 6, 60 - k * 8, 1, '#3b4157') }
    // basin
    blob(ctx, cx, cy - 8, 40, 17, '#1d2230')
    blob(ctx, cx, cy - 9, 39, 16, '#c3c9d8')
    blob(ctx, cx, cy - 8, 34, 13, '#2f6f9e')
    blob(ctx, cx, cy - 9, 33, 12, '#5fb6e6')
    for (let i = -26; i < 26; i += 7) r(ctx, cx + i, cy - 9 + ((i * 7) % 5), 4, 1, '#d4f3ff')
    // middle tier and spray
    blob(ctx, cx, cy - 16, 16, 7, '#1d2230'); blob(ctx, cx, cy - 17, 15, 6, '#d6dbe6'); blob(ctx, cx, cy - 17, 12, 4, '#7fcff0')
    for (let i = -10; i <= 10; i += 5) r(ctx, cx + i, cy - 22 + Math.abs(i) / 2, 1, 6, '#e8fbff')
    crystalShape(ctx, cx, y - 46, 74)
    for (const [dx, dy] of [[-30, -30], [26, -20], [-22, 4], [30, 10], [4, -58], [-40, -8]]) { r(ctx, cx + dx, y + dy, 1, 5, '#ffffff'); r(ctx, cx + dx - 2, y + dy + 2, 5, 1, '#ffffff') }
  }},
  stairsl: {name: 'Stone stairs', cat: 'decor', w: 3, h: 3, layer: 'floor', draw(ctx, x, y) { stairs(ctx, x, y, true) }},
  stairsr: {name: 'Stone stairs', cat: 'decor', w: 3, h: 3, layer: 'floor', draw(ctx, x, y) { stairs(ctx, x, y, false) }},
  bigstatue: {name: 'Tall statue', cat: 'decor', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 31, 14, 3)
    ob(ctx, x + 2, y + 14, 28, 18, '#8a91a6'); r(ctx, x + 3, y + 15, 26, 3, '#c5cbd9'); r(ctx, x + 3, y + 27, 26, 4, '#6b7288')
    ob(ctx, x + 5, y + 8, 22, 8, '#a9b0c3'); r(ctx, x + 6, y + 9, 20, 2, '#d5dae5')
    // a standing figure in a long coat, one hand raised
    const S = '#dfe3ec'
    const Sd = '#a9b0c3'
    const Sm = '#c4cad8'
    ob(ctx, x + 10, y - 22, 13, 31, Sm)
    r(ctx, x + 11, y - 21, 4, 29, S)
    r(ctx, x + 19, y - 21, 3, 29, Sd)
    r(ctx, x + 15, y - 12, 2, 20, Sd)
    ob(ctx, x + 7, y - 20, 5, 16, Sm); r(ctx, x + 8, y - 19, 2, 14, S)
    ob(ctx, x + 21, y - 33, 5, 15, Sm); r(ctx, x + 22, y - 32, 2, 13, S)
    blob(ctx, x + 16, y - 29, 6, 7, OL); blob(ctx, x + 16, y - 29, 5, 6, S); r(ctx, x + 18, y - 31, 2, 6, Sd)
    r(ctx, x + 12, y - 36, 9, 4, Sm); r(ctx, x + 13, y - 36, 5, 2, S)
  }}
})
// ---------------------------------------------------------------- room furniture
const WOOD = {top: '#b07a4a', topL: '#c99262', front: '#7a4e2c', dark: '#4e301b', hi: '#ddb07f'}
function rugDraw(w, h, c, c2, edge) {
  return (ctx, x, y) => {
    const W = w * 32
    const H = h * 32
    r(ctx, x + 4, y + 4, W - 8, H - 8, edge)
    r(ctx, x + 6, y + 6, W - 12, H - 12, c2)
    r(ctx, x + 9, y + 9, W - 18, H - 18, c)
    for (let i = x + 14; i < x + W - 14; i += 8) { r(ctx, i, y + 11, 3, 1, c2); r(ctx, i + 4, y + H - 12, 3, 1, c2) }
    for (let j = y + 14; j < y + H - 14; j += 8) { r(ctx, x + 11, j, 1, 3, c2); r(ctx, x + W - 12, j + 4, 1, 3, c2) }
    for (let i = x + 6; i < x + W - 6; i += 4) { r(ctx, i, y + 2, 1, 2, c2); r(ctx, i, y + H - 4, 1, 2, c2) }
  }
}
function bottles(ctx, x0, y0, W, rows, step, seed) {
  const cols = ['#3fae6a', '#c8a03a', '#8e1b26', '#3a6ee8', '#e8e0c8', '#7a4fd0', '#d87a3a', '#9fd6ee']
  for (let s = 0; s < rows; s++) {
    const sy = y0 + s * step
    let bx = x0 + 2
    let i = 0
    while (bx < x0 + W - 5) {
      const kind = (i * 7 + s * 3 + seed) % 5
      const c = cols[(i * 3 + s + seed) % cols.length]
      if (kind === 0) { r(ctx, bx, sy + step - 9, 5, 6, '#f4f1ea'); r(ctx, bx + 5, sy + step - 8, 1, 3, '#f4f1ea') } // cup
      else if (kind === 1) { r(ctx, bx, sy + step - 8, 6, 5, '#d8e8f0'); r(ctx, bx + 1, sy + step - 7, 4, 2, c) } // jar
      else { const h = step - 5; r(ctx, bx + 1, sy + 3, 2, 3, c); r(ctx, bx, sy + 6, 4, h - 6, c); r(ctx, bx, sy + 6, 1, h - 6, 'rgba(255,255,255,.35)') }
      bx += kind < 2 ? 8 : 6; i++
    }
    r(ctx, x0, sy + step - 3, W, 3, WOOD.top); r(ctx, x0, sy + step - 3, W, 1, WOOD.hi)
  }
}
Object.assign(HALL_ITEMS, {
  rugg: {name: 'Green rug', cat: 'decor', w: 5, h: 3, layer: 'floor', draw: rugDraw(5, 3, '#3f8f3f', '#2f6f30', '#24552a')},
  rugb8: {name: 'Long brown rug', cat: 'decor', w: 8, h: 3, layer: 'floor', draw: rugDraw(8, 3, '#8a5a3a', '#6b4029', '#4a2b1a')},
  rugp: {name: 'Plum rug', cat: 'decor', w: 5, h: 3, layer: 'floor', draw: rugDraw(5, 3, '#7a3a5a', '#5a2742', '#3e1a2e')},
  mediadesk: {name: 'Media desk', cat: 'office', w: 2, draw(ctx, x, y) {
    shadow(ctx, x + 32, y + 30, 28, 3)
    ob(ctx, x + 3, y + 12, 58, 18, WOOD.front); r(ctx, x + 4, y + 13, 56, 5, WOOD.top); r(ctx, x + 4, y + 13, 56, 1, WOOD.hi)
    r(ctx, x + 8, y + 20, 20, 8, WOOD.dark); r(ctx, x + 36, y + 20, 20, 8, WOOD.dark)
    for (const mx of [10, 34]) { ob(ctx, x + mx, y - 6, 20, 15, '#1d2230'); r(ctx, x + mx + 2, y - 4, 16, 11, '#4fa9e6'); r(ctx, x + mx + 3, y - 3, 6, 3, '#a6dcff'); r(ctx, x + mx + 9, y + 9, 2, 4, '#3a3f52') }
    r(ctx, x + 26, y + 6, 12, 6, '#2b2f3c'); r(ctx, x + 28, y + 7, 3, 2, '#7fe3a0')
  }},
  tallshelf: {name: 'Tall bookshelf', cat: 'furniture', draw(ctx, x, y) {
    shadow(ctx, x + 16, y + 30, 15, 3)
    ob(ctx, x + 1, y - 30, 30, 60, '#5a3520')
    r(ctx, x + 3, y - 28, 26, 56, '#2a1a10')
    const cols = ['#c8323c', '#3a6ee8', '#e8b04b', '#3fae6a', '#e8e0c8', '#7a4fd0', '#d87a3a', '#2b6b6b']
    for (let s = 0; s < 4; s++) {
      const sy = y - 28 + s * 14
      let bx = x + 4
      let i = 0
      while (bx < x + 27) {
        const bw = 2 + ((i + s + x) % 3)
        const bh = 8 + ((i * 5 + s) % 4)
        r(ctx, bx, sy + 12 - bh, bw, bh, cols[(i * 3 + s + (x >> 5)) % cols.length])
        r(ctx, bx, sy + 12 - bh, 1, bh, 'rgba(255,255,255,.18)')
        bx += bw + 1; i++
      }
      r(ctx, x + 3, sy + 12, 26, 2, '#8a5a35'); r(ctx, x + 3, sy + 12, 26, 1, '#b07a4a')
    }
    r(ctx, x + 1, y - 30, 30, 2, '#8a5a35')
  }},
  displaycase: {name: 'Display cabinet', cat: 'furniture', w: 2, draw(ctx, x, y) {
    shadow(ctx, x + 32, y + 30, 30, 3)
    ob(ctx, x + 1, y - 30, 62, 60, '#5a3520')
    r(ctx, x + 3, y - 28, 58, 34, '#2a1a10')
    bottles(ctx, x + 3, y - 28, 58, 3, 11, x >> 5)
    r(ctx, x + 32, y - 28, 1, 34, '#5a3520')
    r(ctx, x + 3, y - 28, 58, 34, 'rgba(170,220,255,.10)')
    r(ctx, x + 2, y + 7, 60, 22, WOOD.front); r(ctx, x + 2, y + 6, 60, 2, WOOD.hi)
    r(ctx, x + 31, y + 8, 1, 20, WOOD.dark); r(ctx, x + 26, y + 16, 3, 2, '#e3b54f'); r(ctx, x + 35, y + 16, 3, 2, '#e3b54f')
  }},
  coffeebar: {name: 'Coffee bar', cat: 'office', w: 2, draw(ctx, x, y) {
    shadow(ctx, x + 32, y + 30, 30, 3)
    ob(ctx, x + 1, y + 4, 62, 26, WOOD.front); r(ctx, x + 2, y + 5, 60, 7, '#e9e4d8'); r(ctx, x + 2, y + 5, 60, 1, '#ffffff')
    for (let i = 8; i < 60; i += 13) r(ctx, x + i, y + 14, 9, 13, WOOD.dark)
    ob(ctx, x + 6, y - 14, 18, 22, '#2b2f3c'); r(ctx, x + 8, y - 12, 14, 5, '#4a5066'); r(ctx, x + 12, y - 4, 6, 3, '#1b1f2a'); r(ctx, x + 13, y - 1, 4, 4, '#f4f1ea')
    r(ctx, x + 10, y - 10, 2, 2, '#e8453c')
    for (const i of [30, 38, 46]) { r(ctx, x + i, y + 1, 6, 6, '#f4f1ea'); r(ctx, x + i + 6, y + 2, 1, 3, '#f4f1ea') }
    ob(ctx, x + 52, y - 4, 8, 11, '#3a6ee8')
  }},
  credenza: {name: 'Credenza', cat: 'furniture', w: 2, draw(ctx, x, y) {
    shadow(ctx, x + 32, y + 30, 28, 3)
    ob(ctx, x + 2, y + 8, 60, 22, WOOD.front); r(ctx, x + 3, y + 9, 58, 4, WOOD.top); r(ctx, x + 3, y + 9, 58, 1, WOOD.hi)
    for (const i of [6, 26, 46]) { r(ctx, x + i, y + 15, 14, 12, WOOD.dark); r(ctx, x + i + 6, y + 20, 2, 2, '#e3b54f') }
    blob(ctx, x + 14, y + 2, 7, 6, '#2f7d46'); blob(ctx, x + 13, y, 4, 3, '#46a35b'); r(ctx, x + 10, y + 5, 8, 5, '#c9ced8')
    r(ctx, x + 38, y + 1, 4, 8, '#c8323c'); r(ctx, x + 42, y + 2, 3, 7, '#3a6ee8'); r(ctx, x + 45, y + 3, 3, 6, '#e8b04b')
  }}
})

function stairs(ctx, x, y, left) {
  // wide stone steps climbing towards the back wall, with a low balustrade
  for (let k = 0; k < 6; k++) {
    const sy = y + k * 16
    const c = mix('#d9cfbd', '#9d927f', k / 7)
    r(ctx, x, sy, 96, 16, c)
    r(ctx, x, sy, 96, 2, mix(c, '#ffffff', 0.35))
    r(ctx, x, sy + 12, 96, 4, mix(c, '#000000', 0.22))
  }
  const bx = left ? x + 86 : x
  r(ctx, bx, y - 6, 10, 102, OL)
  r(ctx, bx + 1, y - 5, 8, 100, '#8a91a6')
  r(ctx, bx + 1, y - 5, 8, 3, '#c5cbd9')
  for (let j = 10; j < 96; j += 14) r(ctx, bx + 2, y + j, 6, 2, '#5d647d')
  r(ctx, bx - 2, y + 86, 14, 10, '#5d647d'); r(ctx, bx - 1, y + 87, 12, 3, '#a9b0c3')
}

export function registerHallItems() {
  for (const [k, it] of Object.entries(HALL_ITEMS)) {
    if (ITEMS[k]) continue
    ITEMS[k] = Object.assign(it, {id: k, w: it.w || 1, h: it.h || 1, layer: it.layer || 'obj', solid: it.solid ?? (!it.layer || it.layer === 'obj')})
  }
}
