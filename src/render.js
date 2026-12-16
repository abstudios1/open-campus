// Canvas drawing: each map is painted once to an off-screen canvas, then
// avatars and labels are drawn on top every frame.
export const TILE = 32

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v =>
    Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)))
  )
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

function drawTile(ctx, map, ch, x, y) {
  const px = x * TILE
  const py = y * TILE
  const T = TILE
  const outdoor = map.kind === 'plaza'
  const floor = (x + y) % 2 ? '#efe4d0' : '#eadfca'
  const base = outdoor ? ((x * 7 + y * 13) % 5 ? '#93cf7c' : '#8bc874') : floor

  // ground under objects
  const ground = {
    r: (x + y) % 2 ? '#dcd4c4' : '#d6cdbc',
    p: shade(map.color, 0.72),
    '=': shade(map.color, (x + y) % 2 ? 0.62 : 0.58),
    O: outdoor ? '#d6cdbc' : floor
  }
  ctx.fillStyle = ground[ch] || base
  ctx.fillRect(px, py, T, T)

  switch (ch) {
    case 'g':
      if ((x * 3 + y * 5) % 7 === 0) {
        ctx.fillStyle = '#7dbb66'
        ctx.fillRect(px + 8, py + 12, 2, 5)
        ctx.fillRect(px + 12, py + 10, 2, 7)
        ctx.fillRect(px + 22, py + 20, 2, 5)
      }
      break
    case '#': {
      ctx.fillStyle = '#4a4f63'
      ctx.fillRect(px, py, T, T)
      ctx.fillStyle = '#5d6379'
      ctx.fillRect(px, py, T, 8)
      break
    }
    case 'B':
      ctx.fillStyle = '#c9c2b5'
      ctx.fillRect(px, py, T, T)
      break
    case 'D':
      ctx.fillStyle = '#b07d4f'
      rr(ctx, px + 2, py + 6, T - 4, T - 10, 3)
      ctx.fillStyle = '#2b2f3a'
      rr(ctx, px + 9, py + 8, 14, 10, 2)
      ctx.fillStyle = '#7fd1ff'
      ctx.fillRect(px + 11, py + 10, 10, 6)
      break
    case 'T':
      ctx.fillStyle = '#9a6b42'
      ctx.fillRect(px, py + 4, T, T - 8)
      ctx.fillStyle = '#b4825a'
      ctx.fillRect(px, py + 4, T, 4)
      break
    case 'S':
      ctx.fillStyle = shade(map.color, -0.15)
      rr(ctx, px + 1, py + 6, T - 2, T - 10, 6)
      ctx.fillStyle = shade(map.color, 0.15)
      rr(ctx, px + 4, py + 10, T - 8, T - 18, 4)
      break
    case 'K':
      ctx.fillStyle = '#9aa1ad'
      ctx.fillRect(px, py + 2, T, T - 6)
      ctx.fillStyle = '#c3c8d0'
      ctx.fillRect(px, py + 2, T, 6)
      break
    case 'P':
      ctx.fillStyle = '#b0623b'
      rr(ctx, px + 10, py + 18, 12, 11, 3)
      ctx.fillStyle = '#3f9a4b'
      ctx.beginPath()
      ctx.arc(px + 16, py + 13, 10, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#56b862'
      ctx.beginPath()
      ctx.arc(px + 13, py + 10, 5, 0, Math.PI * 2)
      ctx.fill()
      break
    case 't':
      ctx.fillStyle = 'rgba(0,0,0,.15)'
      ctx.beginPath()
      ctx.ellipse(px + 16, py + 26, 12, 5, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#7a5434'
      ctx.fillRect(px + 13, py + 16, 6, 11)
      ctx.fillStyle = '#2f8a46'
      ctx.beginPath()
      ctx.arc(px + 16, py + 12, 12, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#3ea457'
      ctx.beginPath()
      ctx.arc(px + 12, py + 8, 6, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'h':
      ctx.fillStyle = '#4f9e4f'
      rr(ctx, px + 1, py + 1, T - 2, T - 2, 8)
      ctx.fillStyle = '#62b562'
      rr(ctx, px + 4, py + 3, T - 10, 10, 5)
      break
    case 'b':
      ctx.fillStyle = '#8a5a35'
      ctx.fillRect(px + 2, py + 10, T - 4, 6)
      ctx.fillRect(px + 2, py + 18, T - 4, 6)
      break
    case 'f':
      ctx.fillStyle = '#7d8799'
      ctx.fillRect(px, py, T, T)
      ctx.fillStyle = '#58b6f0'
      ctx.fillRect(px + 3, py + 3, T - 6, T - 6)
      ctx.fillStyle = 'rgba(255,255,255,.55)'
      ctx.fillRect(px + 8, py + 9, 6, 2)
      break
    case 'd':
      ctx.fillStyle = '#c9b08a'
      ctx.fillRect(px + 2, py, T - 4, T)
      break
    case 'O':
      ctx.fillStyle = outdoor ? '#7a4f2e' : '#5b6b8a'
      rr(ctx, px + 3, py + 3, T - 6, T - 6, 4)
      ctx.fillStyle = 'rgba(255,255,255,.35)'
      ctx.fillRect(px + 8, py + 14, T - 16, 3)
      break
  }
}

function drawBuilding(ctx, b) {
  const x = b.x * TILE
  const y = b.y * TILE
  const w = b.w * TILE
  const h = b.h * TILE
  // facade
  ctx.fillStyle = '#efe9dd'
  ctx.fillRect(x, y + h * 0.45, w, h * 0.55)
  // windows
  ctx.fillStyle = '#9fd3f0'
  for (let i = 0; i < b.w; i += 2) {
    if (i === Math.floor(b.w / 2) || i + 1 === Math.floor(b.w / 2)) continue
    ctx.fillRect(x + i * TILE + 8, y + h * 0.55, TILE + 16 > w ? 10 : 18, 22)
  }
  // roof
  ctx.fillStyle = shade(b.color, -0.1)
  ctx.fillRect(x - 4, y, w + 8, h * 0.45)
  ctx.fillStyle = b.color
  ctx.fillRect(x - 4, y, w + 8, h * 0.1)
  // entrance door (walk onto it to go inside)
  const dx = (b.x + Math.floor(b.w / 2)) * TILE
  const dy = (b.y + b.h - 1) * TILE
  ctx.fillStyle = '#6b4428'
  ctx.fillRect(dx + 2, dy - 10, TILE - 4, TILE + 10)
  ctx.fillStyle = '#8a5a35'
  ctx.fillRect(dx + 5, dy - 7, TILE - 10, TILE + 7)
  ctx.fillStyle = '#f2c94c'
  ctx.fillRect(dx + TILE - 11, dy + 8, 3, 3)
  ctx.fillStyle = b.color
  ctx.fillRect(dx - 6, dy - 16, TILE + 12, 6)
  // sign
  ctx.font = '600 18px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  ctx.fillText(b.name, x + w / 2, y + h * 0.27, w - 16)
}

export function paintMap(map) {
  const c = document.createElement('canvas')
  c.width = map.w * TILE
  c.height = map.h * TILE
  const ctx = c.getContext('2d')
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) drawTile(ctx, map, map.grid[y][x], x, y)
  for (const b of map.buildings || []) drawBuilding(ctx, b)
  // zone labels
  ctx.font = '600 12px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  for (const z of map.zones) {
    if (z.private) {
      ctx.strokeStyle = 'rgba(80,60,160,.45)'
      ctx.setLineDash([6, 4])
      ctx.lineWidth = 2
      ctx.strokeRect(z.x * TILE + 1, z.y * TILE + 1, z.w * TILE - 2, z.h * TILE - 2)
      ctx.setLineDash([])
    }
    const label = z.private ? `🔒 ${z.name}` : z.name
    ctx.fillStyle = 'rgba(30,30,50,.55)'
    ctx.fillText(label, z.x * TILE + 6, z.y * TILE + 4)
  }
  return c
}

const EMOTE_MS = 3500

export function drawAvatar(ctx, a, now, opts = {}) {
  const x = a.rx * TILE + TILE / 2
  const y = a.ry * TILE + TILE / 2
  // ring for "in conversation"
  if (opts.near) {
    ctx.strokeStyle = 'rgba(46,200,120,.9)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(x, y + 2, 16, 0, Math.PI * 2)
    ctx.stroke()
  }
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.2)'
  ctx.beginPath()
  ctx.ellipse(x, y + 13, 10, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  // body
  const bob = a.moving ? Math.sin(now / 70) * 1.5 : 0
  ctx.fillStyle = a.color
  rr(ctx, x - 9, y - 2 + bob, 18, 15, 6)
  // head
  ctx.fillStyle = '#f3d2b3'
  ctx.beginPath()
  ctx.arc(x, y - 7 + bob, 8, 0, Math.PI * 2)
  ctx.fill()
  // hair
  ctx.fillStyle = shade(a.color, -0.55)
  ctx.beginPath()
  ctx.arc(x, y - 9 + bob, 8, Math.PI, Math.PI * 2)
  ctx.fill()
  // eyes, facing direction
  if (a.dir !== 'up') {
    const off = a.dir === 'left' ? -3 : a.dir === 'right' ? 3 : 0
    ctx.fillStyle = '#2a2a2a'
    ctx.fillRect(x - 4 + off, y - 7 + bob, 2, 2)
    ctx.fillRect(x + 2 + off, y - 7 + bob, 2, 2)
  }
  // name tag
  ctx.font = '600 11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const label = (a.micOff ? '🔇 ' : '') + a.name + (a.away ? ' (away)' : '')
  const tw = ctx.measureText(label).width + 10
  ctx.fillStyle = opts.self ? 'rgba(40,50,120,.85)' : 'rgba(20,20,30,.7)'
  rr(ctx, x - tw / 2, y - 31, tw, 15, 7)
  ctx.fillStyle = '#fff'
  ctx.fillText(label, x, y - 23.5)
  // emote bubble
  if (a.emote && now - a.emoteAt < EMOTE_MS) {
    const t = (now - a.emoteAt) / EMOTE_MS
    ctx.globalAlpha = t > 0.8 ? (1 - t) * 5 : 1
    ctx.font = '22px system-ui, sans-serif'
    ctx.fillText(a.emote, x, y - 46 - t * 8)
    ctx.globalAlpha = 1
  }
}
