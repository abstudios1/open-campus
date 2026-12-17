// ---------------------------------------------------------------------------
//  People, drawn in a slim anime style (taller body, big shiny eyes, layered
//  hair with a light streak). Original art, not based on any show.
//
//  Drawn on a half-pixel grid (2 units = 1 map pixel), so faces get the same
//  fine detail as the painted furniture. The sprite is then drawn at half
//  size by pixel.js person(). Grid: 40 wide, feet at y = 68 (34 map pixels
//  tall); hats and spiky hair may rise to y = -14.
// ---------------------------------------------------------------------------
import {r as rect, mix} from './pixel.js'

// The design below is on a 40 x 68 grid; it is stretched a little sideways
// (KX) and in height (KY) onto whole grid units, so the edges stay crisp.
const KX = 1.3
const KY = 1.06
const X = v => Math.round(v * KX)
const Y = v => Math.round(v * KY)
function r(c, x, y, w, h, col) {
  if (w <= 0 || h <= 0) return
  rect(c, X(x), Y(y), Math.max(1, X(x + w) - X(x)), Math.max(1, Y(y + h) - Y(y)), col)
}

export const GW = Math.round(40 * KX) // sprite grid width
export const GH = Math.round(68 * KY) // sprite grid height (feet)
export const GTOP = Math.round(16 * KY) // room above the head

const DARK = '#1b1b24'
const LONG = new Set(['thobe', 'abaya', 'wizard'])
const JACKET = new Set(['suit', 'blazer', 'fedora'])

export function drawPerson(c, L, shirt, dir, step) {
  const o = L.outfit || 'casual'
  const shirtD = mix(shirt, '#000000', 0.25)
  const shirtL = mix(shirt, '#ffffff', 0.22)
  const skin = L.skin || '#efc39f'
  const skinD = mix(skin, '#000000', 0.14)
  const skinL = mix(skin, '#ffffff', 0.18)
  const pants = L.pants || '#2a3348'
  const pantsD = mix(pants, '#000000', 0.25)
  const accent = L.accent || mix(shirt, '#ffffff', 0.4)
  const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0
  const sx = side * 2 // head turns a little toward where they walk
  const back = dir === 'up'
  const sit = step === 'sit'
  const long = LONG.has(o)
  const coat = o === 'coat'
  const bulky = o === 'spacesuit' || o === 'robot'
  const shoe = o === 'robot' ? '#5f6b80' : o === 'spacesuit' ? '#cfd5df' : o === 'cape' ? mix(accent, '#000000', 0.15) : '#1d1e26'
  const shoeL = mix(shoe, '#ffffff', 0.25)
  const lUp = step === 1 ? 2 : 0
  const rUp = step === 2 ? 2 : 0
  const dy = sit ? 10 : 0 // sitting: everything above the hips is lower
  const H = L.hair || '#2b2118'
  const style = L.style || 'short'
  const covered = L.hat === 'ghutra' || L.hat === 'hijab' || L.hat === 'helmet' || o === 'robot'

  // ---- behind the body: cape, long hair, twin tails
  if (o === 'cape') {
    const cc = back ? accent : mix(accent, '#000000', 0.2)
    if (back) r(c, 9, 22 + dy, 22, sit ? 24 : 38, cc)
    else if (side) r(c, side > 0 ? 9 : 19, 22 + dy, 12, sit ? 22 : 36, cc)
    else { r(c, 9, 22 + dy, 22, sit ? 22 : 38, cc); r(c, 8, 50 + dy, 24, sit ? 0 : 10, cc) }
  }
  if (!covered && !back && (style === 'long')) r(c, 10 + sx, 8 + dy, 20, 28, mix(H, '#000000', 0.2))

  // ---- legs
  if (sit) {
    if (dir === 'down') {
      r(c, 12, 50, 16, 8, pants) // thighs toward us
      r(c, 12, 56, 16, 2, pantsD)
      r(c, 13, 58, 6, 5, pants); r(c, 21, 58, 6, 5, pants)
      r(c, 12, 62, 8, 4, shoe); r(c, 20, 62, 8, 4, shoe)
    } else if (side) {
      const k = side
      r(c, k > 0 ? 16 : 10, 50, 14, 7, pants)
      r(c, k > 0 ? 26 : 9, 52, 6, 10, pantsD)
      r(c, k > 0 ? 26 : 6, 61, 8, 4, shoe)
    } // facing away: legs hidden by the chair back / desk
  } else if (long) {
    r(c, 12, 64 - lUp, 7, 4, shoe)
    r(c, 21, 64 - rUp, 7, 4, shoe)
  } else if (side) {
    // far leg (darker) then near leg
    if (step) {
      r(c, side > 0 ? 13 : 21, 40, 6, 23 - rUp, pantsD)
      r(c, side > 0 ? 12 : 20, 63 - rUp, 8, 5, mix(shoe, '#000000', 0.2))
    }
    r(c, 17, 40, 7, 23 - lUp, pants)
    r(c, side > 0 ? 18 : 14, 63 - lUp, 9, 5, shoe)
    r(c, side > 0 ? 18 : 14, 63 - lUp, 9, 1, shoeL)
  } else {
    r(c, 13, 40, 6, 23 - lUp, pants)
    r(c, 21, 40, 6, 23 - rUp, pants)
    r(c, 18, 40, 1, 23 - lUp, pantsD)
    r(c, 21, 40, 1, 23 - rUp, pantsD)
    r(c, 19, 40, 2, 4, pants)
    r(c, 12, 63 - lUp, 8, 5, shoe); r(c, 12, 63 - lUp, 8, 1, shoeL)
    r(c, 20, 63 - rUp, 8, 5, shoe); r(c, 20, 63 - rUp, 8, 1, shoeL)
  }

  // ---- body
  const bx = side ? 13 : 11
  const bw = side ? 14 : 18
  const robeH = long && !sit ? 42 : coat && !sit ? 32 : 19
  const top = 21 + dy
  r(c, bx - (bulky ? 2 : 0), top, bw + (bulky ? 4 : 0), robeH, shirt)
  if (long && !sit) r(c, bx - 2, top + 22, bw + 4, robeH - 22, shirt) // robe widens toward the hem
  r(c, bx + bw - 3 + (bulky ? 2 : 0), top, 3, robeH, shirtD)
  r(c, bx, top, bw, 2, shirtL) // shoulders catch the light
  if (!long && !coat && o !== 'gi') r(c, bx, 38 + dy, bw, 2, mix(pants, '#000000', 0.35)) // belt
  if (!back) {
    const f = side ? (side > 0 ? 23 : 16) : 19 // front centre line
    if (!side && !JACKET.has(o) && !covered && o !== 'gi' && o !== 'chef') { r(c, 18, top, 4, 2, skin); r(c, 19, top + 2, 2, 1, skin) } // open neck
    if (JACKET.has(o) || (L.collar && o === 'casual')) {
      if (!side) {
        r(c, 17, top, 6, 7, '#f4f5f7')
        r(c, 16, top + 1, 2, 9, shirtL); r(c, 22, top + 1, 2, 9, shirtL)
        if (L.tie) { r(c, 19, top + 1, 2, 2, mix(L.tie, '#000000', 0.2)); r(c, 19, top + 3, 2, 11, L.tie) }
        if (L.extra === 'pearls') for (let i = 15; i < 25; i += 2) r(c, i, top + 1 + (i === 15 || i === 23 ? 0 : 1), 1, 1, '#ffffff')
      }
      if (L.extra === 'pinstripe') for (let i = bx + 2; i < bx + bw - 3; i += 4) r(c, i, top + 4, 1, 14, mix(shirt, '#ffffff', 0.12))
    }
    if (o === 'gi') {
      r(c, 16, top, 2, 10, mix(shirt, '#000000', 0.3)); r(c, 22, top, 2, 10, mix(shirt, '#000000', 0.3))
      r(c, 18, top, 4, 6, skin)
      r(c, bx, 36 + dy, bw, 3, accent); r(c, f, 39 + dy, 2, 5, accent)
    }
    if (o === 'chef' || coat) {
      r(c, f, top + 2, 1, robeH - 4, mix(shirt, '#000000', 0.15))
      for (let y = top + 4; y < top + 16; y += 5) { r(c, f - 3, y, 2, 2, '#9aa0ad'); if (o === 'chef') r(c, f + 2, y, 2, 2, '#9aa0ad') }
      if (coat && !side) r(c, 17, top, 6, 5, L.accent && L.anime ? accent : '#f4f5f7')
    }
    if (L.extra === 'stethoscope' && !side) { r(c, 15, top + 1, 1, 9, '#5e6778'); r(c, 24, top + 1, 1, 9, '#5e6778'); r(c, 18, top + 9, 4, 3, '#c5cbd6') }
    if (o === 'thobe' && !side) { r(c, 19, top, 2, 12, mix(shirt, '#000000', 0.08)); r(c, 18, top, 4, 1, mix(shirt, '#000000', 0.12)) }
    if (o === 'abaya') { r(c, f, top + 2, 2, robeH - 4, accent); r(c, bx, top + robeH - 3, bw, 1, accent) }
    if (o === 'wizard') { r(c, bx - 2, top + 16, bw + 4, 2, accent); r(c, f - 1, top + 6, 4, 4, accent); r(c, bx - 2, top + robeH - 3, bw + 4, 2, accent) }
    if (o === 'robot') { r(c, bx + 3, top + 4, bw - 6, 8, '#5f6b80'); r(c, bx + 5, top + 6, 3, 3, accent); r(c, bx + 10, top + 6, 3, 3, '#f2c94c') }
    if (o === 'spacesuit') { r(c, bx + 2, top + 4, 6, 5, accent); r(c, bx + bw - 7, top + 5, 5, 3, '#5b8def'); r(c, bx - 2, 36 + dy, bw + 4, 2, '#b8c0cc') }
    if (L.extra === 'star' && !side) { r(c, 19, top + 4, 2, 7, '#f2c94c'); r(c, 16, top + 6, 8, 2, '#f2c94c'); r(c, 17, top + 9, 2, 2, '#f2c94c'); r(c, 21, top + 9, 2, 2, '#f2c94c') }
    if (o === 'sporty' && !side) { r(c, bx, top + 8, bw, 2, mix(shirt, '#ffffff', 0.55)); r(c, 18, top, 4, 2, mix(shirt, '#ffffff', 0.55)) }
    if (o === 'cape' && !side) { r(c, 12, top, 3, 3, accent); r(c, 25, top, 3, 3, accent) } // cape clasps
  }

  // ---- arms
  const swing = sit ? 0 : step === 1 ? 2 : step === 2 ? -2 : 0
  const hand = o === 'robot' ? '#8a97ad' : o === 'spacesuit' ? '#e7eaf0' : skin
  const sleeve = shirtD
  if (side) {
    const ax = side > 0 ? 17 : 19
    r(c, ax, top + 2 + swing, 5, 15, sleeve)
    r(c, ax, top + 2 + swing, 5, 1, shirt)
    if (o === 'sporty') r(c, ax, top + 8 + swing, 5, 9, skin)
    r(c, ax, top + 17 + swing, 5, 3, hand)
  } else {
    const lx = 7 - (bulky ? 2 : 0)
    const rx = 29 + (bulky ? 2 : 0)
    r(c, lx, top + 1 + swing, 4, 16, sleeve); r(c, rx, top + 1 - swing, 4, 16, sleeve)
    r(c, lx + 1, top + 1 + swing, 3, 2, shirt); r(c, rx, top + 1 - swing, 3, 2, shirt)
    if (o === 'sporty') { r(c, lx, top + 7 + swing, 4, 10, skin); r(c, rx, top + 7 - swing, 4, 10, skin) }
    if (o === 'gi') { r(c, lx, top + 12 + swing, 4, 5, skin); r(c, rx, top + 12 - swing, 4, 5, skin) }
    r(c, lx, top + 17 + swing, 4, 3, hand); r(c, rx, top + 17 - swing, 4, 3, hand)
  }

  // ---- weapon, held upright in the hand (hidden while seated)
  if (!sit && L.weapon !== 'none') weapon(c, L.weapon || 'sword', side ? (side > 0 ? 21 : 17) : back ? 7 : 31, top + 17 + (side ? swing : back ? swing : -swing), !side, L.accent && L.accent !== shirt ? L.accent : '#46d0e8')

  // ---- head
  const hy = dy
  if (o === 'robot') {
    r(c, 11 + sx, hy + 1, 18, 18, '#9fb0c8')
    r(c, 11 + sx, hy + 1, 18, 2, '#c5d0e0')
    r(c, 26 + sx, hy + 3, 3, 16, '#8496b0')
    if (!back) {
      r(c, 13 + sx + (side > 0 ? 3 : 0), hy + 8, side ? 11 : 14, 6, '#1b2131')
      r(c, 14 + sx + (side > 0 ? 3 : 0), hy + 10, side ? 9 : 12, 2, L.accent || '#46d0e8')
    }
    r(c, 19, hy - 5, 2, 6, '#5f6b80'); r(c, 17, hy - 8, 6, 3, L.accent || '#46d0e8')
    return
  }
  if (L.hat === 'helmet') r(c, 8 + sx, hy - 4, 24, 26, 'rgba(168,223,242,0.35)') // glass bubble
  // neck
  r(c, 18, hy + 18, 4, 4, skinD)
  // face: round top, slim pointed chin
  const fx = 12 + sx
  r(c, fx + 2, hy, 12, 1, skin)
  r(c, fx, hy + 1, 16, 12, skin)
  r(c, fx + 1, hy + 13, 14, 3, skin)
  const chin = side > 0 ? 2 : side < 0 ? -2 : 0
  r(c, fx + 3 + chin, hy + 16, 10, 2, skin)
  r(c, fx + 5 + chin, hy + 18, 6, 1, skin)
  if (!side) { r(c, fx + 14, hy + 2, 2, 11, skinD); r(c, fx + 13, hy + 13, 2, 3, skinD) }
  else r(c, side > 0 ? fx : fx + 14, hy + 2, 2, 11, skinD)
  r(c, fx + 2, hy + 2, 3, 1, skinL)

  // ---- hair
  if (!covered) drawHair(c, H, style, dir, side, sx, hy, skinL)

  // ---- face
  if (!back) {
    const eyes = L.eyes || (L.anime ? '#3a6ee8' : '#9a6a3a')
    const irisD = mix(eyes, '#000000', 0.5)
    const irisL = mix(eyes, '#ffffff', 0.35)
    const ex = side ? [side > 0 ? fx + 9 : fx + 2] : [fx + 2, fx + 9]
    if (L.glasses === 'shades') {
      r(c, side ? ex[0] - 1 : fx + 1, hy + 9, side ? 7 : 14, 4, '#111318')
      r(c, side ? ex[0] : fx + 2, hy + 9, 2, 1, '#5a6070')
    } else for (const e of ex) {
      const out = side ? 0 : e < fx + 8 ? -1 : 1 // lashes flick outward
      r(c, e + (out < 0 ? -1 : 0), hy + 9, 6, 2, DARK) // upper lash line
      if (out) r(c, out < 0 ? e - 1 : e + 5, hy + 8, 1, 1, DARK)
      r(c, e, hy + 11, 5, 5, '#ffffff') // white of the eye
      r(c, e + 1, hy + 11, 3, 5, irisD)
      r(c, e + 1, hy + 13, 3, 3, eyes)
      r(c, e + 1, hy + 15, 3, 1, irisL)
      r(c, e + 1, hy + 11, 2, 2, '#ffffff') // shine
      r(c, e + 3, hy + 14, 1, 1, '#ffffff')
    }
    // brows peek under the fringe
    if (!L.glasses) for (const e of ex) r(c, e + 1, hy + 7, 3, 1, mix(H, '#000000', 0.2))
    if (L.blush || L.anime) { const bc = 'rgba(255,120,140,0.55)'; if (!side || side < 0) r(c, fx + 1, hy + 16, 3, 1, bc); if (!side || side > 0) r(c, fx + 12, hy + 16, 3, 1, bc) }
    const mx = side ? (side > 0 ? fx + 11 : fx + 3) : fx + 7
    r(c, mx + (side > 0 ? 2 : side < 0 ? -1 : 0), hy + 16, 1, 1, skinD) // nose
    if (L.beard) { r(c, fx + 1, hy + 16, 14, 2, L.beard); r(c, fx + 3 + chin, hy + 16, 10, 3, L.beard); r(c, mx - 1, hy + 17, 4, 1, mix(skin, '#8a3b3b', 0.4)) }
    else r(c, mx, hy + 18, 2, 1, '#b5444f')
    if (L.moustache) r(c, mx - 2, hy + 17, 6, 1, L.moustache)
  }

  // ---- hats
  const hc = L.hatColor || '#ffffff'
  const hc2 = L.hatColor2 || '#d0242f'
  const hd = mix(hc, '#000000', 0.12)
  switch (L.hat) {
    case 'ghutra':
      if (back) r(c, 9, hy + 2, 22, 26, hd)
      r(c, 10 + sx, hy - 3, 20, 10, hc)
      if (!back) { r(c, 9 + sx, hy + 5, 4, 22, hc); r(c, 27 + sx, hy + 5, 4, 22, hd) }
      for (let i = 11; i < 29; i += 4) r(c, i + sx, hy - 1 + (i % 3), 2, 1, hc2)
      r(c, 10 + sx, hy + 1, 20, 3, DARK) // agal
      break
    case 'hijab':
      if (back) r(c, 9, hy + 2, 22, 24, hd)
      r(c, 10 + sx, hy - 3, 20, 10, hc)
      r(c, 10 + sx, hy - 3, 20, 1, mix(hc, '#ffffff', 0.15))
      if (!back) { r(c, 9 + sx, hy + 5, 4, 16, hc); r(c, 27 + sx, hy + 5, 4, 16, hc); r(c, 12, hy + 18, 16, 6, hc) }
      break
    case 'fedora':
      r(c, 6 + sx, hy + 1, 28, 3, hc)
      r(c, 11 + sx, hy - 9, 18, 10, hc)
      r(c, 11 + sx, hy - 9, 18, 1, mix(hc, '#ffffff', 0.15))
      r(c, 11 + sx, hy - 2, 18, 2, hc2)
      break
    case 'chef':
      r(c, 11 + sx, hy - 3, 18, 5, '#f4f5f7')
      r(c, 11 + sx, hy - 15, 18, 12, '#ffffff')
      r(c, 10 + sx, hy - 13, 2, 8, '#ffffff'); r(c, 28 + sx, hy - 13, 2, 8, '#e8eaef')
      r(c, 14 + sx, hy - 15, 4, 2, '#e8eaef')
      break
    case 'helmet':
      r(c, 9 + sx, hy - 5, 22, 2, '#a8dff2')
      r(c, 7 + sx, hy - 3, 2, 22, '#a8dff2'); r(c, 31 + sx, hy - 3, 2, 22, '#a8dff2')
      r(c, 11 + sx, hy - 2, 4, 4, '#ffffff')
      if (back) r(c, 10, hy - 2, 20, 21, '#dfe3ea')
      r(c, 8, hy + 19, 24, 3, '#cfd5df')
      break
    case 'wizard':
      r(c, 6 + sx, hy + 1, 28, 3, hc)
      r(c, 11 + sx, hy - 4, 18, 5, hc)
      r(c, 14 + sx, hy - 8, 12, 4, hc)
      r(c, 17 + sx, hy - 12, 7, 4, hc)
      r(c, 20 + sx, hy - 14, 4, 2, hc)
      r(c, 22 + sx, hy - 4, 7, 5, mix(hc, '#000000', 0.2))
      r(c, 16 + sx, hy - 3, 3, 3, hc2)
      break
    case 'headband':
      r(c, 11 + sx, hy + 4, 18, 3, hc)
      r(c, side < 0 ? 28 : 28 + sx, hy + 5, 4, 2, hc); r(c, side < 0 ? 30 : 30 + sx, hy + 7, 3, 4, hc)
      break
  }
  if (L.extra === 'antenna') { r(c, 19, hy - 5, 2, 6, '#5f6b80'); r(c, 17, hy - 8, 6, 3, L.accent || '#46d0e8') }
}

// Weapons, held by the grip at (hx, hy) with the business end up. Original
// simple designs. `out` leans it a little away from the body (front view).
const GOLD = '#d9a43a'
const STEEL = '#e8edf5'
const STEELD = '#9aa6b8'
const WOOD = '#7a4d2a'
function weapon(c, kind, hx, hy, out, accent) {
  const x = hx + 1 + (out ? 3 : 0)
  switch (kind) {
    case 'katana': // slim blade, round guard, wrapped grip
      r(c, x, hy - 27, 2, 25, STEEL); r(c, x + 1, hy - 27, 1, 25, STEELD)
      r(c, x + 1, hy - 29, 1, 2, STEEL)
      r(c, x - 2, hy - 3, 6, 2, '#2a2a30')
      r(c, x, hy - 1, 2, 7, '#3a2a4a'); r(c, x, hy + 1, 2, 1, '#e8e2d0'); r(c, x, hy + 4, 2, 1, '#e8e2d0')
      break
    case 'staff': // tall wooden staff with a glowing crystal
      r(c, x, hy - 24, 2, 34, WOOD); r(c, x + 1, hy - 24, 1, 34, mix(WOOD, '#000000', 0.25))
      r(c, x - 2, hy - 27, 6, 3, GOLD)
      r(c, x - 1, hy - 33, 4, 6, accent); r(c, x, hy - 35, 2, 2, accent); r(c, x - 1, hy - 32, 1, 2, '#ffffff')
      break
    case 'spear': // long shaft, steel leaf head, a ribbon
      r(c, x, hy - 22, 2, 34, WOOD)
      r(c, x - 1, hy - 23, 4, 2, GOLD)
      r(c, x - 1, hy - 31, 4, 8, STEEL); r(c, x, hy - 34, 2, 3, STEEL); r(c, x + 2, hy - 31, 1, 8, STEELD)
      r(c, x + 2, hy - 21, 3, 2, accent); r(c, x + 3, hy - 19, 2, 4, accent)
      break
    case 'greatsword': // wide blade with a coloured gem
      r(c, x - 1, hy - 30, 4, 27, STEEL); r(c, x + 2, hy - 30, 1, 27, STEELD); r(c, x, hy - 32, 2, 2, STEEL)
      r(c, x, hy - 26, 1, 20, '#ffffff')
      r(c, x - 4, hy - 4, 10, 3, GOLD); r(c, x, hy - 4, 2, 2, accent)
      r(c, x, hy - 1, 2, 6, '#5a3a22'); r(c, x - 1, hy + 5, 4, 2, GOLD)
      break
    default: // sword
      r(c, x, hy - 25, 2, 23, STEEL); r(c, x + 1, hy - 25, 1, 23, STEELD)
      r(c, x, hy - 27, 1, 2, STEEL)
      r(c, x - 3, hy - 3, 8, 2, GOLD); r(c, x - 3, hy - 3, 8, 1, '#f2cf6a')
      r(c, x, hy - 1, 2, 5, '#5a3a22'); r(c, x, hy + 4, 2, 2, GOLD)
  }
}

// Layered anime hair: a cap with a light streak, a fringe of pointed locks,
// side locks framing the face, and the style's own shape.
function drawHair(c, H, style, dir, side, sx, hy, skinL) {
  const Hd = mix(H, '#000000', 0.25)
  const Hl = mix(H, '#ffffff', 0.35)
  const x0 = 11 + sx
  if (style === 'bald') {
    r(c, x0 + 3, hy + 1, 8, 2, skinL)
    if (dir !== 'up') { r(c, x0, hy + 6, 2, 6, H); r(c, x0 + 16, hy + 6, 2, 6, H) }
    else r(c, 12, hy + 7, 16, 4, H)
    return
  }
  if (dir === 'up') {
    r(c, x0, hy - 2, 18, 18, H)
    r(c, x0 + 1, hy + 16, 16, 2, H)
    r(c, x0 + 3, hy, 6, 2, Hl)
    if (style === 'long') r(c, x0 - 1, hy + 12, 20, 24, H)
    if (style === 'bob') r(c, x0 - 1, hy + 12, 20, 7, H)
    if (style === 'bun') r(c, 17, hy - 5, 6, 5, H)
    if (style === 'twin') { r(c, 4, hy + 3, 6, 6, H); r(c, 3, hy + 9, 6, 20, H); r(c, 30, hy + 3, 6, 6, H); r(c, 31, hy + 9, 6, 20, H) }
    if (style === 'spiky' || style === 'wild') for (const [x, h] of [[12, 3], [16, 6], [20, 7], [24, 5]]) r(c, x, hy - 1 - h, 3, h + 1, H)
    return
  }
  // cap
  r(c, x0 + 2, hy - 2, 14, 2, H)
  r(c, x0, hy, 18, 6, H)
  r(c, x0 + 2, hy - 1, 8, 1, Hl) // shine streak
  r(c, x0 + 3, hy + 1, 5, 1, Hl)
  // fringe: pointed locks of different lengths
  const locks = style === 'swept' ? [] : [[1, 2], [4, 3], [7, 1], [10, 3], [13, 2]]
  for (const [lx, h] of locks) { r(c, x0 + lx, hy + 6, 3, h, H); r(c, x0 + lx + 1, hy + 6 + h, 1, 1, H) }
  // side locks frame the face (longer on the far side when turned)
  const ll = side < 0 ? 7 : 11
  const rl = side > 0 ? 7 : 11
  r(c, x0 - 1, hy + 4, 3, ll, H); r(c, x0, hy + 4 + ll, 2, 2, Hd)
  r(c, x0 + 16, hy + 4, 3, rl, Hd); r(c, x0 + 16, hy + 4 + rl, 2, 2, Hd)
  switch (style) {
    case 'long':
      r(c, x0 - 2, hy + 4, 4, 28, H); r(c, x0 + 16, hy + 4, 4, 28, Hd)
      r(c, x0 - 1, hy + 32, 2, 2, H); r(c, x0 + 17, hy + 32, 2, 2, Hd)
      r(c, x0 - 1, hy + 8, 1, 14, Hl)
      break
    case 'bob':
      r(c, x0 - 2, hy + 4, 4, 15, H); r(c, x0 + 16, hy + 4, 4, 15, Hd)
      r(c, x0 - 3, hy + 17, 3, 2, H); r(c, x0 + 18, hy + 17, 3, 2, Hd)
      break
    case 'spiky':
      for (const [x, h] of [[1, 3], [5, 6], [9, 7], [13, 5], [16, 2]]) r(c, x0 + x, hy - 1 - h, 3, h + 1, H)
      r(c, x0 + 9, hy - 6, 1, 4, Hl)
      break
    case 'curly':
      for (let x = -1; x < 19; x += 4) r(c, x0 + x, hy - 2 + (x % 8 ? 1 : 0), 4, 3, H)
      r(c, x0 - 2, hy + 3, 3, 8, H); r(c, x0 + 17, hy + 3, 3, 8, Hd)
      break
    case 'bun':
      r(c, 17 + sx, hy - 6, 6, 5, H); r(c, 18 + sx, hy - 6, 2, 1, Hl)
      break
    case 'wild':
      for (const [x, y, w, h] of [[-1, -3, 3, 4], [2, -6, 3, 7], [6, -8, 3, 9], [10, -7, 3, 8], [14, -5, 3, 6], [17, -2, 3, 3]]) r(c, x0 + x, hy + y, w, h, H)
      r(c, x0 - 4, hy + 3, 4, 3, H); r(c, x0 - 3, hy + 6, 3, 4, H)
      r(c, x0 + 18, hy + 3, 4, 3, Hd); r(c, x0 + 18, hy + 6, 3, 4, Hd)
      r(c, x0 + 7, hy - 7, 1, 5, Hl)
      break
    case 'swept':
      r(c, x0 + 1, hy + 6, 12, 3, H); r(c, x0 + 2, hy + 9, 5, 1, H)
      r(c, x0 + 12, hy - 3, 6, 3, H)
      r(c, x0 - 2, hy + 4, 4, 14, H)
      r(c, x0 + 2, hy + 6, 8, 1, Hl)
      break
    case 'twin':
      r(c, 3 + sx, hy + 2, 7, 6, H); r(c, 2 + sx, hy + 8, 6, 20, H); r(c, 3 + sx, hy + 28, 4, 3, H); r(c, 3 + sx, hy + 10, 1, 12, Hl)
      r(c, 30 + sx, hy + 2, 7, 6, Hd); r(c, 32 + sx, hy + 8, 6, 20, Hd); r(c, 33 + sx, hy + 28, 4, 3, Hd)
      r(c, 9 + sx, hy + 3, 2, 3, '#ff5f8a'); r(c, 29 + sx, hy + 3, 2, 3, '#ff5f8a') // hair ties
      break
  }
}
