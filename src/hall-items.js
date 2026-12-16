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

export function registerHallItems() {
  for (const [k, it] of Object.entries(HALL_ITEMS)) {
    if (ITEMS[k]) continue
    ITEMS[k] = Object.assign(it, {id: k, w: it.w || 1, h: it.h || 1, layer: it.layer || 'obj', solid: it.solid ?? (!it.layer || it.layer === 'obj')})
  }
}
