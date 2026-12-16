// ---------------------------------------------------------------------------
//  Draws a person's chosen character (see avatars.js) in the current
//  "warm and lively" style. Called by drawAvatar() in render.js.
//
//  Kept apart from render.js on purpose: the coming pixel-art redesign draws
//  the same looks its own way, and this file can then simply be removed.
// ---------------------------------------------------------------------------
import {shade} from './render.js'

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill() }
function circ(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() }
function ell(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill() }
function poly(ctx, pts) {
  ctx.beginPath()
  ctx.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1])
  ctx.closePath()
  ctx.fill()
}
const hex = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#8a8fa8')
const LONG = new Set(['thobe', 'abaya', 'wizard'])
const JACKET = new Set(['suit', 'blazer', 'fedora'])

// L = resolved look (avatars.js resolveLook). Returns where the head is, so
// the caller can place the name tag above it.
export function drawCharacter(ctx, a, L, cx, by, now) {
  const s = 0.8
  const o = L.outfit || 'casual'
  const sit = a.sit || null // seated on a chair (seats.js)
  const fly = !!L.fly && !sit
  const walk = a.moving && !fly && !sit ? Math.sin(now / 75) : 0
  const lift = fly ? 9 + Math.sin(now / 320) * 2.5 : 0
  const bob = a.moving && !fly && !sit ? Math.abs(walk) * 1.5 : 0
  const feet = by - lift
  const top = feet - (sit ? 25 : 30) * s - bob
  const long = LONG.has(o) && !sit
  const back = a.dir === 'up'
  const side = a.dir === 'left' ? -1 : a.dir === 'right' ? 1 : 0
  const shirt = hex(L.shirt)
  const pants = hex(L.pants)
  const acc = hex(L.accent || '#d8343a')
  const skin = hex(L.skin)
  const robot = o === 'robot'

  // cape flows behind the body
  if (o === 'cape' && !sit) {
    ctx.fillStyle = shade(acc, back ? 0 : -0.2)
    const sway = Math.sin(now / 200) * (a.moving || fly ? 3 : 1)
    poly(ctx, [cx - 10 * s, top + 2 * s, cx + 10 * s, top + 2 * s, cx + 14 * s + sway, feet - 2, cx - 14 * s + sway, feet - 2])
  }

  // legs and shoes (long clothes cover the legs)
  const shoes = o === 'robot' ? '#5d6a82' : o === 'spacesuit' ? '#cfd5df' : o === 'cape' ? acc : '#2a2630'
  if (sit) {
    // seated: knees in front of the seat, or thighs to the side
    ctx.fillStyle = LONG.has(o) ? shirt : pants
    if (a.dir === 'down') {
      rr(ctx, cx - 7 * s, feet - 8 * s, 6 * s, 8 * s, 2.5)
      rr(ctx, cx + 1 * s, feet - 8 * s, 6 * s, 8 * s, 2.5)
      ctx.fillStyle = shoes
      rr(ctx, cx - 7.5 * s, feet - 2 * s, 7 * s, 3.5 * s, 1.5)
      rr(ctx, cx + 0.5 * s, feet - 2 * s, 7 * s, 3.5 * s, 1.5)
    } else if (a.dir === 'left' || a.dir === 'right') {
      const k = a.dir === 'left' ? -1 : 1
      rr(ctx, cx + (k < 0 ? -12 : 2) * s, feet - 10 * s, 10 * s, 5.5 * s, 2.5)
      rr(ctx, cx + (k < 0 ? -12 : 7) * s, feet - 10 * s, 5 * s, 10 * s, 2.5)
    } // facing away: legs hidden under the desk or table
  } else if (long) {
    ctx.fillStyle = shoes
    ell(ctx, cx - 4 * s, feet - 1, 3.5 * s, 2)
    ell(ctx, cx + 4 * s, feet - 1, 3.5 * s, 2)
  } else {
    const legY = fly ? 0 : walk * 1.5
    ctx.fillStyle = pants
    rr(ctx, cx - 6 * s, feet - 11 * s + legY, 5 * s, 11 * s - legY, 2.5)
    rr(ctx, cx + 1 * s, feet - 11 * s - legY, 5 * s, 11 * s + legY, 2.5)
    ctx.fillStyle = shoes
    ell(ctx, cx - 3.5 * s, feet - 1 + (walk > 0 ? 0 : 0), 3.6 * s, 2)
    ell(ctx, cx + 3.5 * s, feet - 1, 3.6 * s, 2)
  }

  // body
  if (long) {
    ctx.fillStyle = shirt
    poly(ctx, [cx - 10 * s, top + 4 * s, cx + 10 * s, top + 4 * s, cx + 12 * s, feet - 2.5, cx - 12 * s, feet - 2.5])
    rr(ctx, cx - 11 * s, top, 22 * s, 14 * s, 8 * s)
    ctx.fillStyle = shade(shirt, -0.1)
    rr(ctx, cx - 12 * s, feet - 5, 24 * s, 3, 1.5)
    if (o === 'wizard' || (o === 'abaya' && L.accent)) {
      ctx.fillStyle = acc
      rr(ctx, cx - 12 * s, feet - 4.5, 24 * s, 2, 1)
      if (!back) rr(ctx, cx - 1, top + 6 * s, 2, feet - top - 10, 1)
    }
    if (o === 'thobe' && !back) {
      ctx.fillStyle = 'rgba(0,0,0,.12)'
      rr(ctx, cx - 0.6, top + 3 * s, 1.2, 10 * s, 0.6)
      ctx.fillStyle = '#d9d9d2'
      for (let i = 0; i < 3; i++) circ(ctx, cx + 1.8, top + (5 + i * 3.5) * s, 0.8)
    }
    if (o === 'wizard' && !back) {
      ctx.fillStyle = acc
      for (const [dx, dy] of [[-5, 10], [5, 18], [-4, 24]]) star(ctx, cx + dx * s, top + dy * s, 2.2)
    }
  } else if (o === 'coat') {
    ctx.fillStyle = shirt
    rr(ctx, cx - 11 * s, top, 22 * s, 26 * s, 7 * s)
    if (!back) {
      ctx.fillStyle = acc
      poly(ctx, [cx - 4 * s, top + 1, cx + 4 * s, top + 1, cx, top + 10 * s])
      ctx.fillStyle = 'rgba(0,0,0,.1)'
      rr(ctx, cx - 0.6, top + 9 * s, 1.2, 16 * s, 0.6)
      rr(ctx, cx - 8 * s, top + 14 * s, 5 * s, 4 * s, 1)
    }
  } else {
    ctx.fillStyle = shirt
    rr(ctx, cx - 11 * s, top, 22 * s, 20 * s, (robot ? 4 : 8) * s)
    if (o === 'casual' || o === 'sporty' || o === 'cape') {
      ctx.fillStyle = shade(shirt, -0.15)
      rr(ctx, cx - 11 * s, top + 13 * s, 22 * s, 7 * s, [0, 0, 6 * s, 6 * s])
    }
  }
  if (!back) {
    if (JACKET.has(o)) {
      if (L.extra === 'pinstripe') {
        ctx.fillStyle = 'rgba(255,255,255,.13)'
        for (let i = -8; i <= 8; i += 4) rr(ctx, cx + i * s, top + 3, 0.8, 17 * s - 3, 0.4)
      }
      ctx.fillStyle = '#ffffff'
      poly(ctx, [cx - 4.5 * s, top + 0.5, cx + 4.5 * s, top + 0.5, cx, top + 11 * s])
      if (L.tie) { ctx.fillStyle = hex(L.tie); poly(ctx, [cx - 1.5 * s, top + 2, cx + 1.5 * s, top + 2, cx + 2 * s, top + 9 * s, cx, top + 11 * s, cx - 2 * s, top + 9 * s]) }
      if (L.extra === 'pearls') { ctx.fillStyle = '#f7f2e8'; for (let i = -3; i <= 3; i++) circ(ctx, cx + i * 1.4 * s, top + 3 * s + Math.abs(i) * -0.5 * s + 2, 0.9) }
      ctx.fillStyle = shade(shirt, -0.25)
      rr(ctx, cx - 0.5, top + 11 * s, 1, 8 * s, 0.5)
    }
    if (o === 'gi') {
      ctx.strokeStyle = shade(shirt, -0.3)
      ctx.lineWidth = 1.4
      ctx.beginPath(); ctx.moveTo(cx - 6 * s, top + 1); ctx.lineTo(cx + 4 * s, top + 13 * s); ctx.stroke()
      ctx.fillStyle = acc
      rr(ctx, cx - 11 * s, top + 12 * s, 22 * s, 3.5 * s, 1)
      rr(ctx, cx + 3 * s, top + 14 * s, 2.5 * s, 6 * s, 1)
    }
    if (o === 'chef') {
      ctx.fillStyle = '#c8323c'
      poly(ctx, [cx - 5 * s, top + 0.5, cx + 5 * s, top + 0.5, cx, top + 6 * s])
      ctx.fillStyle = '#c9ccd6'
      for (let i = 0; i < 3; i++) { circ(ctx, cx - 3.5 * s, top + (8 + i * 4) * s, 1); circ(ctx, cx + 3.5 * s, top + (8 + i * 4) * s, 1) }
    }
    if (o === 'cape' || L.extra === 'star') {
      ctx.fillStyle = '#ffd23f'
      star(ctx, cx, top + 7 * s, 4.2 * s)
      ctx.fillStyle = shade(acc, -0.1)
      rr(ctx, cx - 11 * s, top + 14 * s, 22 * s, 2.5 * s, 1)
    }
    if (o === 'spacesuit') {
      ctx.fillStyle = '#c9d0dc'
      rr(ctx, cx - 6 * s, top + 4 * s, 12 * s, 8 * s, 2)
      ctx.fillStyle = acc
      rr(ctx, cx - 4 * s, top + 6 * s, 3 * s, 2 * s, 1)
      ctx.fillStyle = '#46d0e8'
      rr(ctx, cx + 1 * s, top + 6 * s, 3 * s, 2 * s, 1)
      ctx.fillStyle = acc
      rr(ctx, cx - 11 * s, top + 15 * s, 22 * s, 2 * s, 1)
    }
    if (o === 'sporty') {
      ctx.fillStyle = 'rgba(255,255,255,.85)'
      rr(ctx, cx - 9 * s, top + 2, 2 * s, 12 * s, 1)
      rr(ctx, cx + 7 * s, top + 2, 2 * s, 12 * s, 1)
    }
    if (robot) {
      ctx.fillStyle = shade(shirt, -0.25)
      rr(ctx, cx - 6 * s, top + 4 * s, 12 * s, 9 * s, 2)
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#46d0e8', '#22c07a', '#f5b84a'][i]
        circ(ctx, cx + (i - 1) * 3.5 * s, top + 8.5 * s, 1.3)
      }
    }
    if (L.extra === 'stethoscope') {
      ctx.strokeStyle = '#5b6070'
      ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.arc(cx, top + 3 * s, 6 * s, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke()
      ctx.fillStyle = '#9aa0b0'
      circ(ctx, cx + 4 * s, top + 11 * s, 1.8)
    }
  }

  // arms
  const sleeve = o === 'coat' || o === 'chef' ? shade(shirt, -0.06) : shade(shirt, -0.08)
  const hand = robot ? '#7d8ca6' : o === 'spacesuit' ? '#ffffff' : skin
  const armUp = fly && a.moving
  ctx.fillStyle = sleeve
  if (armUp) {
    // flying with one fist forward
    rr(ctx, cx - 14 * s, top + 3 * s, 5 * s, 13 * s, 2.5)
    rr(ctx, cx + 9 * s, top - 9 * s, 5 * s, 13 * s, 2.5)
    ctx.fillStyle = hand
    circ(ctx, cx - 11.5 * s, top + 16 * s, 2.6 * s)
    circ(ctx, cx + 11.5 * s, top - 9 * s, 2.8 * s)
  } else {
    rr(ctx, cx - 14 * s, top + 3 * s - walk, 5 * s, 13 * s, 2.5)
    rr(ctx, cx + 9 * s, top + 3 * s + walk, 5 * s, 13 * s, 2.5)
    ctx.fillStyle = hand
    circ(ctx, cx - 11.5 * s, top + 16 * s - walk, 2.6 * s)
    circ(ctx, cx + 11.5 * s, top + 16 * s + walk, 2.6 * s)
  }

  // head
  const hy = top - 10 * s
  const hr = 13 * s
  const hat = L.hat
  const hair = hex(L.hair)
  const style = L.style || 'short'
  if (hat === 'hijab' || hat === 'ghutra') {
    clothHead(ctx, L, cx, hy, hr, top, s, back, side, skin)
  } else if (robot) {
    ctx.fillStyle = skin
    rr(ctx, cx - hr, hy - hr, hr * 2, hr * 2, 5 * s)
    ctx.fillStyle = shade(skin, -0.2)
    rr(ctx, cx - hr - 2, hy - 3, 3, 6, 1)
    rr(ctx, cx + hr - 1, hy - 3, 3, 6, 1)
    if (!back) {
      ctx.fillStyle = '#26304a'
      rr(ctx, cx - hr + 3, hy - hr + 5, hr * 2 - 6, hr * 2 - 11, 3 * s)
      ctx.fillStyle = acc
      const off = side * 2.5 * s
      rr(ctx, cx - 6 * s + off, hy - 2 * s, 3.5 * s, 3.5 * s, 1)
      rr(ctx, cx + 2.5 * s + off, hy - 2 * s, 3.5 * s, 3.5 * s, 1)
      rr(ctx, cx - 3 * s + off, hy + 4 * s, 6 * s, 1.4 * s, 0.7)
    }
    ctx.strokeStyle = shade(skin, -0.3)
    ctx.lineWidth = 1.4
    ctx.beginPath(); ctx.moveTo(cx, hy - hr); ctx.lineTo(cx, hy - hr - 6 * s); ctx.stroke()
    ctx.fillStyle = Math.sin(now / 250) > 0 ? '#ff5a5a' : '#ffb3b3'
    circ(ctx, cx, hy - hr - 7 * s, 2.2 * s)
  } else {
    ctx.fillStyle = hair
    if (style === 'long') rr(ctx, cx - hr - 1, hy - 3 * s, hr * 2 + 2, 22 * s, 7 * s)
    if (style === 'bob') rr(ctx, cx - hr - 1.5, hy - 4 * s, hr * 2 + 3, 15 * s, 7 * s)
    ctx.fillStyle = skin
    circ(ctx, cx, hy, hr)
    ctx.fillStyle = hair
    if (style !== 'bald') {
      if (back) circ(ctx, cx, hy, hr + 0.5)
      else {
        ctx.beginPath()
        ctx.arc(cx, hy - 1.5 * s, hr + 0.5, Math.PI * 1.03, Math.PI * 1.97)
        ctx.fill()
        ell(ctx, cx - side * 3 * s, hy - 6.5 * s, hr * 0.95, 6.5 * s)
      }
      if (style === 'bun') circ(ctx, cx, hy - hr - 2 * s, 5.5 * s)
      if (style === 'curly') for (let i = -2; i <= 2; i++) circ(ctx, cx + i * 5 * s, hy - hr + 2 * s - (2 - Math.abs(i)) * 1.5 * s, 4.5 * s)
      if (style === 'spiky') for (let i = -2; i <= 2; i++) poly(ctx, [cx + (i * 5 - 3.5) * s, hy - hr + 4 * s, cx + (i * 5 + 3.5) * s, hy - hr + 4 * s, cx + (i * 5 + 1) * s, hy - hr - 5 * s + Math.abs(i) * 1.5 * s])
    } else if (L.beard) {
      // a little hair at the sides
      ctx.fillStyle = hex(L.beard)
      ell(ctx, cx - hr + 1.5, hy + 1, 2.2, 4)
      ell(ctx, cx + hr - 1.5, hy + 1, 2.2, 4)
    }
    if (!back) face(ctx, L, cx, hy, hr, s, side)
  }

  // hats
  if (hat === 'fedora') {
    const hc = hex(L.hatColor)
    ctx.fillStyle = hc
    ell(ctx, cx, hy - hr + 4 * s, hr + 6 * s, 4 * s)
    rr(ctx, cx - hr + 3 * s, hy - hr - 7 * s, (hr - 3 * s) * 2, 12 * s, [6 * s, 6 * s, 1, 1])
    ctx.fillStyle = hex(L.hatColor2)
    rr(ctx, cx - hr + 3 * s, hy - hr + 0.5 * s, (hr - 3 * s) * 2, 2.6 * s, 0.5)
  } else if (hat === 'chef') {
    ctx.fillStyle = '#ffffff'
    rr(ctx, cx - 9 * s, hy - hr - 6 * s, 18 * s, 10 * s, 2)
    for (const dx of [-6, 0, 6]) circ(ctx, cx + dx * s, hy - hr - 8 * s, 6 * s)
    ctx.fillStyle = '#e4e6ee'
    rr(ctx, cx - 9.5 * s, hy - hr + 1 * s, 19 * s, 3 * s, 1)
  } else if (hat === 'wizard') {
    ctx.fillStyle = hex(L.hatColor)
    poly(ctx, [cx - hr + 1, hy - hr + 4 * s, cx + hr - 1, hy - hr + 4 * s, cx + 5 * s, hy - hr - 12 * s])
    ell(ctx, cx, hy - hr + 4 * s, hr + 5 * s, 3.5 * s)
    ctx.fillStyle = hex(L.hatColor2)
    star(ctx, cx + 1 * s, hy - hr - 2 * s, 2.6 * s)
  } else if (hat === 'headband') {
    ctx.fillStyle = hex(L.hatColor)
    rr(ctx, cx - hr, hy - 6 * s, hr * 2, 3 * s, 1)
  } else if (hat === 'helmet') {
    ctx.fillStyle = 'rgba(190,225,255,.28)'
    circ(ctx, cx, hy, hr + 4 * s)
    ctx.strokeStyle = 'rgba(255,255,255,.95)'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(cx, hy, hr + 4 * s, 0, Math.PI * 2); ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,.75)'
    ell(ctx, cx - 6 * s, hy - 8 * s, 3 * s, 1.6 * s)
    ctx.fillStyle = '#dfe3ea'
    rr(ctx, cx - 9 * s, hy + hr + 1 * s, 18 * s, 4 * s, 2)
  }
  return {hy, hr, lift}
}

function face(ctx, L, cx, hy, hr, s, side) {
  const off = side * 3.5 * s
  if (L.beard) {
    ctx.fillStyle = hex(L.beard)
    const big = L.outfit === 'gi' || L.outfit === 'wizard'
    ctx.beginPath()
    ctx.ellipse(cx + off * 0.4, hy + 6.5 * s, hr * (big ? 0.78 : 0.62), hr * (big ? 0.62 : 0.42), 0, 0, Math.PI)
    ctx.fill()
    if (big) ell(ctx, cx + off * 0.4, hy + 5 * s, hr * 0.6, 3 * s)
    if (L.outfit === 'gi' || L.outfit === 'wizard') poly(ctx, [cx - 5 * s + off * 0.4, hy + 9 * s, cx + 5 * s + off * 0.4, hy + 9 * s, cx + off * 0.4, hy + 22 * s])
  }
  if (L.glasses === 'shades') {
    ctx.fillStyle = '#16161c'
    rr(ctx, cx - 8.5 * s + off, hy - 0.5 * s, 7.5 * s, 4.5 * s, 2)
    rr(ctx, cx + 1 * s + off, hy - 0.5 * s, 7.5 * s, 4.5 * s, 2)
    rr(ctx, cx - 1.5 * s + off, hy + 0.3 * s, 3 * s, 1.2 * s, 0.5)
  } else {
    ctx.fillStyle = '#2c2a3a'
    ell(ctx, cx - 4.5 * s + off, hy + 2 * s, 1.8 * s, 2.4 * s)
    ell(ctx, cx + 4.5 * s + off, hy + 2 * s, 1.8 * s, 2.4 * s)
    if (L.beard && (L.outfit === 'gi' || L.outfit === 'wizard')) {
      ctx.fillStyle = hex(L.beard) // bushy eyebrows
      rr(ctx, cx - 7.5 * s + off, hy - 2.5 * s, 5 * s, 1.6 * s, 0.8)
      rr(ctx, cx + 2.5 * s + off, hy - 2.5 * s, 5 * s, 1.6 * s, 0.8)
    }
  }
  if (!L.beard) {
    ctx.fillStyle = 'rgba(255,120,120,.28)'
    circ(ctx, cx - 8.5 * s + off, hy + 6.5 * s, 2.6 * s)
    circ(ctx, cx + 8.5 * s + off, hy + 6.5 * s, 2.6 * s)
  }
  if (L.moustache || L.beard) {
    ctx.fillStyle = hex(L.moustache || L.beard)
    rr(ctx, cx - 4 * s + off, hy + 5.5 * s, 8 * s, 2 * s, 1)
  }
}

// Saudi ghutra / shemagh with agal, or a hijab: cloth over the head that
// frames the face and falls to the shoulders.
function clothHead(ctx, L, cx, hy, hr, top, s, back, side, skin) {
  const cloth = hex(L.hatColor)
  ctx.fillStyle = cloth
  // falling part down to the shoulders
  rr(ctx, cx - hr - 2.5 * s, hy - 2 * s, hr * 2 + 5 * s, top - hy + 8 * s, [4 * s, 4 * s, 6 * s, 6 * s])
  circ(ctx, cx, hy - 1 * s, hr + 2.5 * s)
  if (L.hat === 'ghutra' && L.hatColor2) {
    // red check pattern (shemagh)
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, hy - 1 * s, hr + 2.5 * s, 0, Math.PI * 2)
    ctx.rect(cx - hr - 2.5 * s, hy - 2 * s, hr * 2 + 5 * s, top - hy + 8 * s)
    ctx.clip()
    ctx.fillStyle = hex(L.hatColor2)
    const step = 3 * s
    ctx.globalAlpha *= 0.85
    for (let y = hy - hr - 4 * s; y < top + 8 * s; y += step) ctx.fillRect(cx - hr - 3 * s, y, hr * 2 + 6 * s, 0.9)
    for (let x = cx - hr - 3 * s; x < cx + hr + 3 * s; x += step) ctx.fillRect(x, hy - hr - 4 * s, 0.9, top - hy + hr + 12 * s)
    ctx.globalAlpha /= 0.85
    ctx.restore()
  }
  if (!back) {
    // face opening
    ctx.fillStyle = skin
    ell(ctx, cx + side * 2 * s, hy + 2 * s, hr * 0.72, hr * 0.84)
    face(ctx, L, cx + side * 0.5 * s, hy + 1 * s, hr * 0.85, s, side)
  }
  if (L.hat === 'ghutra') {
    // black agal: two cords around the crown
    ctx.strokeStyle = '#141416'
    ctx.lineWidth = 2.2 * s
    for (const dy of [-10, -7.3]) {
      ctx.beginPath()
      ctx.ellipse(cx, hy + dy * s, hr * 0.92, 3 * s, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
  } else if (L.accent && !back) {
    ctx.fillStyle = hex(L.accent)
    rr(ctx, cx - hr * 0.72, hy - hr * 0.62, hr * 1.44, 1.4, 0.7)
  }
}

function star(ctx, x, y, r) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const d = i % 2 ? r * 0.45 : r
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  ctx.closePath()
  ctx.fill()
}
