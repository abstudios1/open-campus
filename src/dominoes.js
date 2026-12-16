// ---------------------------------------------------------------------------
//  Dominoes for 2 to 4 players ("Americano" rules), played live in the same place.
//
//  How people use it:
//  - Walk up to a games table (in the office lounge, or any table placed with
//    Decorate) and press X, or open More → Play dominoes.
//  - Invite up to three people in the same place. They get a card with
//    Accept / No thanks. Others can also take a free seat with Join. When at
//    least two are seated, the host presses Start.
//  - Anyone else in the place can Watch a game that is going on.
//  The rules are in dominoes-game.js ("Americano": score when the open ends
//  add up to a multiple of 5, first to 151 points).
//
//  How it works with no server: the person who opens the table "hosts" the
//  game. Their browser shuffles the tiles, checks every move and sends the
//  table (the tiles down, scores, how many tiles each player holds) to
//  everyone in the place, peer to peer, like chat. Each player's own tiles go
//  only to that player. If a player leaves during a game, the game ends.
//
//  Everything for this feature is in this file, dominoes-game.js and
//  dominoes.css; main.js only calls the small API returned at the bottom.
// ---------------------------------------------------------------------------
import './dominoes.css'
import {ITEMS} from './decor-items.js'
import * as G from './dominoes-game.js'

export const TABLE_ITEMS = ['gametable']
const INVITE_MS = 30000
const FONT = '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif'

// Colours of the table and tiles (pixel-art style, like the rest of the world).
const LOOK = {
  felt: '#2f7d5b', feltL: '#3a8f69', feltD: '#256a4c', rim: '#7a4e2a', rimL: '#a06a3c', rimD: '#5a3820',
  face: '#f8f3e6', faceL: '#ffffff', faceD: '#d9d0bb', outline: '#1b2131', pip: '#1f2335', line: '#9a8f78',
  back: '#2c3f5f', backL: '#3e5680', hot: '#ffd166', hotD: '#e0a92e', last: '#7fd3ea'
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const okId = g => typeof g === 'string' && /^[a-z0-9]{6,20}$/.test(g)
const short = s => String(s || 'Someone').slice(0, 24)
const okColor = c => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#5b6cff')

// --- drawing a tile -------------------------------------------------------------
// Pip spots on a 3x3 grid for 0..6.
const SPOTS = {
  0: [], 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]]
}
function half(ctx, x, y, s, n, vertical) {
  const pad = s * 0.24
  const step = (s - pad * 2) / 2
  const d = Math.max(2, Math.round(s * 0.16))
  ctx.fillStyle = LOOK.pip
  for (const [i, j] of SPOTS[n]) {
    // on a horizontal tile the 6 shows as two rows, so turn the grid
    const [a, b] = vertical ? [i, j] : [j, i]
    const cx = Math.round(x + pad + a * step)
    const cy = Math.round(y + pad + b * step)
    ctx.fillRect(cx - d / 2, cy - d / 2, d, d)
    ctx.fillRect(cx - d / 2 + 1, cy - d / 2 - 1, d - 2, d + 2)
    ctx.fillRect(cx - d / 2 - 1, cy - d / 2 + 1, d + 2, d - 2)
  }
}
/** One tile, a (first) at the top or left. s = size of one square half. */
export function drawTile(ctx, x, y, s, a, b, vertical, {hot = false, last = false, back = false} = {}) {
  x = Math.round(x); y = Math.round(y)
  const w = vertical ? s : s * 2
  const h = vertical ? s * 2 : s
  const o = Math.max(1, Math.round(s / 14))
  ctx.fillStyle = 'rgba(0,0,0,.22)'
  ctx.fillRect(x + o * 2, y + o * 3, w, h)
  ctx.fillStyle = hot ? LOOK.hotD : last ? LOOK.last : LOOK.outline
  ctx.fillRect(x - o, y - o, w + o * 2, h + o * 2)
  if (back) {
    ctx.fillStyle = LOOK.back
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = LOOK.backL
    ctx.fillRect(x + o, y + o, w - o * 2, o * 2)
    ctx.fillRect(x + w / 2 - o * 2, y + h / 2 - o * 2, o * 4, o * 4)
    return
  }
  ctx.fillStyle = LOOK.faceD
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = hot ? '#fff6d8' : LOOK.face
  ctx.fillRect(x, y, w - o, h - o * 2)
  ctx.fillStyle = LOOK.faceL
  ctx.fillRect(x + o, y + o, w - o * 3, o)
  ctx.fillStyle = LOOK.line
  if (vertical) ctx.fillRect(x + o * 2, y + s - o / 2, w - o * 4, o)
  else ctx.fillRect(x + s - o / 2, y + o * 2, o, h - o * 4)
  half(ctx, x, y, s, a, vertical)
  half(ctx, vertical ? x : x + s, vertical ? y + s : y, s, b, vertical)
}

// --- laying out the tiles on the table --------------------------------------------
// Units: one tile is 2 x 1. The first tile sits in the middle.
// Without a spinner the line snakes: the right side grows right and turns down
// at the edge, the left side grows left and turns up.
// With a spinner (a double first) the four sides go straight out: left,
// right, up and down; the table scales down to fit.
const HALF_W = 9
const flip = t => [t[1], t[0]]

function snake(line, left) {
  const out = []
  const o = line[left]
  out.push({i: left, x: -1, y: -0.5, v: false, a: o[0], b: o[1], t: o})
  const ends = {}
  function arm(list, side) {
    // side 1 = right arm (turns down), -1 = left arm (turns up)
    let dir = side
    let cx = side // edge where the next tile starts
    let cy = 0 // centre of the current row
    for (const {t, i} of list) {
      // the number touching the line comes first
      const [near, far] = side === 1 ? [t[0], t[1]] : [t[1], t[0]]
      const next = cx + dir * 2
      if (Math.abs(next) > HALF_W) {
        // turn: a standing tile under (or over) the end of the row
        const x = dir === 1 ? cx - 1 : cx
        const y = side === 1 ? cy + 0.5 : cy - 2.5
        out.push({i, x, y, v: true, a: side === 1 ? near : far, b: side === 1 ? far : near, t})
        cy += side * 2
        cx = dir === 1 ? cx - 1 : cx + 1
        dir = -dir
        continue
      }
      const x = dir === 1 ? cx : cx - 2
      out.push({i, x, y: cy - 0.5, v: false, a: dir === 1 ? near : far, b: dir === 1 ? far : near, t})
      cx = next
    }
    return {x: dir === 1 ? cx : cx - 1, y: cy - 0.5}
  }
  const right = []
  for (let i = left + 1; i < line.length; i++) right.push({t: line[i], i})
  const lefts = []
  for (let i = left - 1; i >= 0; i--) lefts.push({t: line[i], i})
  ends.R = arm(right, 1)
  ends.L = arm(lefts, -1)
  return {tiles: out, ends}
}

/** Where every tile goes. `ends` = where a new tile would go, per side. */
export function layout(pub) {
  if (!pub.root) return {tiles: [], ends: {R: {x: -0.5, y: -0.5}}}
  const {root, arms} = pub
  if (root[0] !== root[1]) {
    // one line: left arm (turned round), the first tile, right arm
    const line = [...arms.L.slice().reverse().map(flip), root, ...arms.R]
    return snake(line, arms.L.length)
  }
  // a spinner: the four sides go out like a pinwheel. Each goes straight,
  // then bends a quarter turn (right side bends down, bottom bends left, left
  // bends up, top bends right), so the sides never run into each other.
  const tiles = [{x: -0.5, y: -1, v: true, a: root[0], b: root[1], t: root}]
  const ends = {}
  for (const [k, rot, start, limit] of [['R', 0, 0.5, 13], ['D', 1, 1, 5], ['L', 2, 0.5, 13], ['U', 3, 1, 5]]) {
    const list = arms[k]
    const spots = pinwheelSpots(list.length + 1, start, limit)
    list.forEach((t, i) => tiles.push(spin(spots[i], rot, t)))
    const nx = spin(spots[list.length], rot, [0, 0])
    ends[k] = {x: nx.nearX, y: nx.nearY}
  }
  return {tiles, ends}
}

// Spots for n tiles of one side, in a frame where the side goes right and
// bends down. Each spot: a rectangle and the centre of the half that touches
// the line.
function pinwheelSpots(n, start, limit) {
  const out = []
  let c = start
  let col = null // x of the column after the bend
  let y = 0
  for (let i = 0; i < n; i++) {
    if (col == null && c + 2 > limit && i > 0) { col = c - 1; y = 0.5 }
    if (col == null) { out.push({x: c, y: -0.5, w: 2, h: 1, nx: c + 0.5, ny: 0}); c += 2 }
    else { out.push({x: col, y, w: 1, h: 2, nx: col + 0.5, ny: y + 0.5}); y += 2 }
  }
  return out
}
// Turns a spot by rot quarter turns (clockwise on screen) round the centre.
function spin(sp, rot, t) {
  const turn = (x, y) => [[x, y], [-y, x], [-x, -y], [y, -x]][rot]
  const [ax, ay] = turn(sp.x, sp.y)
  const [bx, by] = turn(sp.x + sp.w, sp.y + sp.h)
  const x = Math.min(ax, bx)
  const y = Math.min(ay, by)
  const w = Math.abs(bx - ax)
  const h = Math.abs(by - ay)
  const [nx, ny] = turn(sp.nx, sp.ny)
  const v = h > w
  const nearFirst = v ? ny < y + 1 : nx < x + 1
  return {x, y, v, a: nearFirst ? t[0] : t[1], b: nearFirst ? t[1] : t[0], t, nearX: nx - 0.5, nearY: ny - 0.5}
}

// --- the feature -------------------------------------------------------------------
export function createDominoes({me, others, maps, toast}) {
  let room = null
  let action = null
  const games = new Map() // tableId -> public table (from its host, or ours)
  let mine = null // {g, host, idx, map, hand (guest), state + players (host)}
  let watching = null // tableId we look at without playing
  let joining = null // tableId we asked to join
  const outInvites = new Map() // userId -> {g, timer}
  const inInvites = new Map() // tableId -> {from, card, timer}
  let selected = null // tile picked in hand, waiting for a side
  let open_ = false

  const limits = new Map()
  function allow(userId, kind, max) {
    const k = userId + kind
    const now = Date.now()
    const list = (limits.get(k) || []).filter(t => now - t < 5000)
    list.push(now)
    limits.set(k, list)
    return list.length <= max
  }
  function send(data, target) {
    if (!action) return
    if (Array.isArray(target) && !target.length) return
    action.send(data, target ? {target} : undefined).catch(() => {})
  }
  const nameOf = id => (id === me.id ? me.name : others.get(id)?.name) || 'Someone'
  const colorOf = id => (id === me.id ? me.color : others.get(id)?.color) || '#5b6cff'
  const seat = id => ({id, name: short(nameOf(id)), color: colorOf(id)})

  // --- host side ---------------------------------------------------------------
  function publicOf(m) {
    const s = m.state
    const base = {t: 'pub', g: m.g, map: m.map, players: m.players, at: Date.now()}
    if (!s) return {...base, status: 'wait'}
    return {
      ...base, root: s.root, arms: s.arms, counts: s.hands.map(h => h.length), pile: s.pile.length,
      turn: s.turn, scores: s.scores, status: s.status, result: s.result, round: s.round,
      last: s.last, must: s.mustPlay, total: G.count(s), reveal: s.status === 'play' ? null : s.hands
    }
  }
  function publish() {
    if (!mine?.host) return
    const pub = publicOf(mine)
    games.set(mine.g, pub)
    send(pub)
    if (mine.state) mine.players.forEach((p, i) => i && send({t: 'hand', g: mine.g, h: mine.state.hands[i]}, p.id))
    const s = mine.state
    if (s && !open_ && s.status === 'play' && s.turn === 0 && s.last?.p !== 0) toast('Dominoes: your turn')
    render()
  }
  function hostMove(p, m) {
    const err = G.move(mine.state, p, m)
    if (err) return err
    publish()
    return null
  }
  function addPlayer(id) {
    if (!mine?.host || mine.state || mine.players.length >= G.MAX_PLAYERS) return false
    if (mine.players.some(p => p.id === id) || !others.has(id)) return false
    mine.players.push(seat(id))
    publish()
    return true
  }
  function startGame() {
    if (!mine?.host || mine.state || mine.players.length < G.MIN_PLAYERS) return
    for (const [id, v] of outInvites) { clearTimeout(v.timer); send({t: 'cancel', g: v.g}, id) }
    outInvites.clear()
    mine.state = G.newRound({players: mine.players.length})
    selected = null
    publish()
  }

  // --- messages ----------------------------------------------------------------
  function cleanPub(m, from) {
    if (!okId(m.g) || !Array.isArray(m.players) || m.players.length < 1 || m.players.length > G.MAX_PLAYERS) return null
    const players = m.players.map(p => ({id: String(p?.id || '').slice(0, 64), name: short(p?.name), color: okColor(p?.color)}))
    if (players[0].id !== from) return null // only the host speaks for a table
    const n = players.length
    const status = ['wait', 'play', 'round', 'match'].includes(m.status) ? m.status : 'wait'
    const base = {t: 'pub', g: m.g, map: String(m.map || ''), players, status, at: Date.now()}
    if (status === 'wait') return base
    if (n < 2) return null
    const nums = (v, max) => (Array.isArray(v) && v.length === n ? v.map(x => Math.max(0, Math.min(max, Number(x) | 0))) : new Array(n).fill(0))
    const armOf = a => (Array.isArray(a) ? a.slice(0, 27).filter(G.isTile) : [])
    const arms = {}
    for (const k of G.SIDES) arms[k] = armOf(m.arms?.[k])
    const seatOk = v => (Number.isInteger(v) && v >= 0 && v < n ? v : null)
    return {
      ...base, root: G.isTile(m.root) ? m.root : null, arms,
      counts: nums(m.counts, 28), pile: Math.max(0, Math.min(28, Number(m.pile) | 0)),
      turn: seatOk(m.turn) ?? 0, scores: nums(m.scores, 9999),
      result: m.result && typeof m.result === 'object'
        ? {winner: seatOk(m.result.winner), how: ['blocked', 'target'].includes(m.result.how) ? m.result.how : 'domino', points: Math.max(0, Number(m.result.points) | 0)}
        : null,
      round: Math.max(1, Number(m.round) | 0), total: Math.max(0, Number(m.total) | 0),
      last: m.last && typeof m.last === 'object'
        ? {p: seatOk(m.last.p) ?? 0, k: String(m.last.k || '').slice(0, 8), side: G.SIDES.includes(m.last.side) ? m.last.side : null, tile: G.isTile(m.last.tile) ? m.last.tile : null, points: Math.max(0, Number(m.last.points) | 0)}
        : null,
      must: G.isTile(m.must) ? m.must : null,
      reveal: Array.isArray(m.reveal) && m.reveal.length === n ? m.reveal.map(armOf) : null
    }
  }

  function receive(m, from) {
    const t = m.t
    if (t === 'pub') {
      if (!allow(from, 'pub', 40)) return
      const pub = cleanPub(m, from)
      if (!pub || pub.map !== me.map) return
      games.set(pub.g, pub)
      const idx = pub.players.findIndex(p => p.id === me.id)
      if (idx > 0 && (!mine || mine.g !== pub.g) && (joining === pub.g || (mine == null && inJoin.has(pub.g)))) {
        // we were let in
        mine = {g: pub.g, host: false, idx, map: me.map, hand: []}
        joining = null
        inJoin.delete(pub.g)
        watching = null
        openPanel()
      }
      if (mine && !mine.host && mine.g === pub.g) {
        if (idx < 0) { mine = null; toast('You are no longer at that table') }
        else {
          mine.idx = idx
          if (pub.status === 'play' && pub.turn === idx && pub.last?.p !== idx && !open_) toast('Dominoes: your turn')
        }
      }
      render()
    } else if (t === 'hand') {
      if (!mine || mine.host || mine.g !== m.g) return
      const pub = games.get(m.g)
      if (!pub || pub.players[0].id !== from) return
      mine.hand = Array.isArray(m.h) ? m.h.slice(0, 28).filter(G.isTile) : []
      if (selected && !mine.hand.some(t => G.sameTile(t, selected))) selected = null
      render()
    } else if (t === 'inv') {
      if (!okId(m.g) || !allow(from, 'inv', 4)) return
      if (mine) { send({t: 'busy', g: m.g}, from); return }
      showInvite(m.g, from)
    } else if (t === 'cancel') {
      dropInvite(m.g)
    } else if (t === 'acc' || t === 'join') {
      if (!mine?.host || mine.g !== m.g || !allow(from, 'join', 6)) return
      const inv = outInvites.get(from)
      if (t === 'acc' && (!inv || inv.g !== m.g)) return
      if (inv) { clearTimeout(inv.timer); outInvites.delete(from) }
      if (!addPlayer(from)) send({t: 'full', g: m.g}, from)
    } else if (t === 'full') {
      if (joining === m.g || inJoin.has(m.g)) {
        joining = null
        inJoin.delete(m.g)
        toast('That table is full or has started')
        render()
      }
    } else if (t === 'dec' || t === 'busy') {
      const inv = outInvites.get(from)
      if (!inv || inv.g !== m.g) return
      clearTimeout(inv.timer)
      outInvites.delete(from)
      toast(t === 'busy' ? `${nameOf(from)} is already at a table` : `${nameOf(from)} said no thanks`)
      render()
    } else if (t === 'mv') {
      if (!mine?.host || mine.g !== m.g || !allow(from, 'mv', 30)) return
      const p = mine.players.findIndex(x => x.id === from)
      if (p <= 0) return
      const mv = m.m && typeof m.m === 'object' ? m.m : {}
      if (mv.k === 'quit') { playerLeft(from, `${nameOf(from)} left the table`); return }
      if (!mine.state) return
      if (mv.k === 'again') { if (mine.state.status !== 'play') again(); return }
      const err = hostMove(p, {k: mv.k, tile: mv.tile, side: mv.side})
      if (err) send({t: 'hand', g: mine.g, h: mine.state.hands[p]}, from) // resync
    } else if (t === 'end') {
      if (!okId(m.g)) return
      const pub = games.get(m.g)
      if (!pub || pub.players[0].id !== from) return
      if (mine && mine.g === m.g) {
        mine = null
        selected = null
        toast(m.why === 'left' ? 'A player left, so the game ended' : `${nameOf(from)} closed the table`)
      }
      games.delete(m.g)
      if (watching === m.g) watching = null
      render()
    } else if (t === 'ask') {
      if (!allow(from, 'ask', 6)) return
      if (mine?.host) send(publicOf(mine), from)
    }
  }
  const inJoin = new Set() // tables whose invite we accepted, waiting to be seated

  // a player left: before the start they just lose their seat; during a game it ends
  function playerLeft(id, why) {
    if (!mine?.host) return
    const i = mine.players.findIndex(p => p.id === id)
    if (i <= 0) return
    if (!mine.state) {
      mine.players.splice(i, 1)
      toast(why)
      publish()
      return
    }
    send({t: 'end', g: mine.g, why: 'left'})
    games.delete(mine.g)
    mine = null
    selected = null
    toast(`${why}, so the game ended`)
    render()
  }

  function openTable() {
    if (mine) return mine
    mine = {g: uid(), host: true, idx: 0, map: me.map, players: [seat(me.id)], state: null}
    watching = null
    publish()
    return mine
  }

  function leave(why) {
    if (!mine) return
    const g = mine.g
    if (mine.host) {
      send({t: 'end', g})
      for (const [id, v] of outInvites) { clearTimeout(v.timer); send({t: 'cancel', g: v.g}, id) }
      outInvites.clear()
      games.delete(g)
    } else {
      const host = games.get(g)?.players[0]?.id
      if (host) send({t: 'mv', g, m: {k: 'quit'}}, host)
      games.delete(g)
      setTimeout(() => send({t: 'ask'}), 400)
    }
    mine = null
    selected = null
    if (why) toast(why)
    render()
  }

  // --- invites -------------------------------------------------------------------
  function invite(userId) {
    if (mine && (!mine.host || mine.state)) return
    if (!others.has(userId) || outInvites.has(userId)) return
    const m = openTable()
    if (m.players.length + outInvites.size >= G.MAX_PLAYERS) { toast('The table has 4 seats'); return }
    const g = m.g
    outInvites.set(userId, {g, timer: setTimeout(() => {
      if (outInvites.get(userId)?.g !== g) return
      send({t: 'cancel', g}, userId)
      outInvites.delete(userId)
      toast(`${nameOf(userId)} did not answer`)
      render()
    }, INVITE_MS)})
    send({t: 'inv', g}, userId)
    render()
  }
  function cancelInvite(userId) {
    const v = outInvites.get(userId)
    if (!v) return
    clearTimeout(v.timer)
    send({t: 'cancel', g: v.g}, userId)
    outInvites.delete(userId)
    render()
  }
  function join(g) {
    const pub = games.get(g)
    if (!pub || mine || pub.status !== 'wait' || pub.players.length >= G.MAX_PLAYERS) return
    joining = g
    send({t: 'join', g}, pub.players[0].id)
    render()
  }

  function showInvite(g, from) {
    if (inInvites.has(g)) return
    const card = el('div', 'dom-card')
    card.setAttribute('role', 'alertdialog')
    const icon = el('div', 'dom-card-ic')
    icon.append(tileCanvas([6, 6], 14, true))
    const txt = el('div', 'dom-card-txt')
    txt.append(el('b', '', nameOf(from)), document.createTextNode(' invites you to play dominoes'))
    const yes = el('button', 'dom-btn go', 'Accept')
    const no = el('button', 'dom-btn', 'No thanks')
    yes.onclick = () => {
      dropInvite(g)
      if (mine) return
      for (const [k, v] of inInvites) { send({t: 'dec', g: k}, v.from); dropInvite(k) }
      inJoin.add(g)
      joining = g
      watching = null
      send({t: 'acc', g}, from)
      openPanel()
    }
    no.onclick = () => { send({t: 'dec', g}, from); dropInvite(g) }
    const btns = el('div', 'dom-card-btns')
    btns.append(no, yes)
    card.append(icon, txt, btns)
    cards.append(card)
    inInvites.set(g, {from, card, timer: setTimeout(() => dropInvite(g), INVITE_MS)})
  }
  function dropInvite(g) {
    const v = inInvites.get(g)
    if (!v) return
    clearTimeout(v.timer)
    v.card.remove()
    inInvites.delete(g)
  }

  // --- network hookup ------------------------------------------------------------
  function attach(rm) {
    room = rm
    action = rm.makeAction('dom')
    action.onMessage((m, {userId}) => {
      if (room !== rm || !m || typeof m !== 'object') return
      try { receive(m, userId) } catch (e) { console.warn('[dominoes]', e) }
    })
    // other tables are asked for again in the new room
    for (const g of [...games.keys()]) if (mine?.g !== g) games.delete(g)
    if (mine && mine.map !== me.map) { mine = null; selected = null }
    if (mine?.host) setTimeout(() => room === rm && publish(), 1500)
    setTimeout(() => room === rm && send({t: 'ask'}), 1500)
    render()
  }
  function peerLeft(userId) {
    if (mine?.host) playerLeft(userId, `${nameOf(userId)} left`)
    else if (mine && games.get(mine.g)?.players[0]?.id === userId) {
      mine = null
      selected = null
      toast(`${nameOf(userId)} left, so the game ended`)
    }
    for (const [g, pub] of games) if (pub.players[0].id === userId) games.delete(g)
    if (watching && !games.has(watching)) watching = null
    if (outInvites.has(userId)) { clearTimeout(outInvites.get(userId).timer); outInvites.delete(userId) }
    for (const [g, v] of inInvites) if (v.from === userId) dropInvite(g)
    render()
  }
  function placeChanged() {
    if (mine) leave('You left the place, so you left the dominoes table')
    for (const g of [...inInvites.keys()]) dropInvite(g)
    watching = null
    joining = null
    inJoin.clear()
    games.clear()
    close()
  }

  // --- moves from this screen ---------------------------------------------------
  const view = () => (mine ? games.get(mine.g) : watching ? games.get(watching) : null)
  const myHand = () => (mine ? (mine.host ? mine.state?.hands[0] || [] : mine.hand) : [])
  // a stand-in for the game state, to ask the rules what fits, from what we can see
  const ruleView = pub => ({status: pub.status, root: pub.root, arms: pub.arms, mustPlay: pub.must, turn: pub.turn})
  function myMove(m) {
    if (!mine) return
    const pub = games.get(mine.g)
    if (!pub || pub.status !== 'play' || pub.turn !== mine.idx) return
    if (mine.host) {
      const err = hostMove(0, m)
      if (err) toast(err)
    } else {
      send({t: 'mv', g: mine.g, m}, pub.players[0].id)
      // show it at once; the host's answer confirms it
      if (m.k === 'play') mine.hand = mine.hand.filter(t => !G.sameTile(t, m.tile))
    }
    selected = null
    render()
  }
  function pickTile(t) {
    const pub = view()
    if (!pub || !mine || pub.turn !== mine.idx || pub.status !== 'play') return
    const sides = G.sidesFor(ruleView(pub), t)
    if (!sides.length) {
      const ends = Object.values(G.openEnds(ruleView(pub)))
      toast(`That tile doesn't fit. Open ends: ${[...new Set(ends)].join(', ')}`)
      return
    }
    if (sides.length === 1) myMove({k: 'play', tile: t, side: sides[0]})
    else { selected = selected && G.sameTile(selected, t) ? null : t; render() }
  }
  function again() {
    if (!mine) return
    if (mine.host) { if (mine.state) { mine.state = G.nextRound(mine.state); selected = null; publish() } }
    else send({t: 'mv', g: mine.g, m: {k: 'again'}}, games.get(mine.g)?.players[0]?.id)
  }

  // --- the panel -------------------------------------------------------------------
  const btn = el('button', 'pill')
  btn.id = 'btn-dominoes'
  btn.title = 'Play dominoes with people here'
  btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M7 12h10"/><circle cx="12" cy="7.2" r=".6"/><circle cx="10" cy="15.2" r=".6"/><circle cx="14" cy="18" r=".6"/></svg><span>Dominoes</span>'
  btn.onclick = () => (open_ ? close() : openPanel())
  document.querySelector('#toolbar')?.append(btn)

  const app = document.querySelector('#app') || document.body
  const panel = el('div', 'dom-panel')
  panel.id = 'dom-panel'
  panel.hidden = true
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', 'Dominoes')
  app.append(panel)
  const cards = el('div', 'dom-cards')
  app.append(cards)
  // a pill to come back to a game after closing the panel
  const back = el('button', 'dom-back')
  back.id = 'dom-back'
  back.hidden = true
  back.onclick = () => openPanel()
  app.append(back)

  function openPanel() {
    open_ = true
    panel.hidden = false
    render()
  }
  function close() {
    open_ = false
    panel.hidden = true
    selected = null
    render()
  }

  function tileCanvas(t, s, vertical, opts) {
    const c = document.createElement('canvas')
    const w = vertical ? s : s * 2
    const h = vertical ? s * 2 : s
    const k = Math.max(1, Math.round(devicePixelRatio || 1))
    c.width = (w + 6) * k
    c.height = (h + 6) * k
    c.style.width = w + 6 + 'px'
    c.style.height = h + 6 + 'px'
    const ctx = c.getContext('2d')
    ctx.scale(k, k)
    drawTile(ctx, 2, 2, s, t[0], t[1], vertical, opts)
    return c
  }

  function face(p) {
    const f = el('span', 'dom-face')
    f.style.background = p.color
    f.textContent = (p.name || '?').trim().charAt(0).toUpperCase()
    return f
  }

  function head(titleText, subText) {
    const h = el('div', 'dom-head')
    const ic = el('div', 'dom-head-ic')
    ic.append(tileCanvas([5, 3], 11, true))
    const titles = el('div', 'dom-titles')
    titles.append(el('div', 'dom-title', titleText), el('div', 'dom-sub', subText))
    const actions = el('div', 'dom-actions')
    if (mine) {
      const pub = games.get(mine.g)
      const playing = pub && pub.status !== 'wait'
      const quit = el('button', 'dom-btn', mine.host && !playing ? 'Close table' : 'Leave game')
      quit.onclick = () => {
        if (!playing || confirm('Leave this dominoes game? It ends for everyone at the table.')) leave(playing ? 'You left the game' : null)
      }
      actions.append(quit)
    } else if (watching) {
      const stop = el('button', 'dom-btn', 'Stop watching')
      stop.onclick = () => { watching = null; render() }
      actions.append(stop)
    }
    const x = el('button', 'dom-icon dom-close')
    x.title = 'Close (Esc). The game keeps going.'
    x.setAttribute('aria-label', 'Close')
    x.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
    x.onclick = close
    actions.append(x)
    h.append(ic, titles, actions)
    return h
  }

  // people in this place, nearest first
  function peopleHere() {
    return [...others.values()].filter(o => o.name && o.peerId && o.map === me.map)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))
  }
  function seatedIds() {
    const ids = new Set()
    for (const pub of games.values()) for (const p of pub.players) ids.add(p.id)
    return ids
  }

  function inviteList(sec) {
    const ppl = peopleHere()
    const busy = seatedIds()
    if (!ppl.length) sec.append(el('p', 'dom-empty', 'Nobody else is in this place right now. When someone comes in, they will show here.'))
    const list = el('div', 'dom-list')
    const seats = mine ? (games.get(mine.g)?.players.length || 1) : 1
    for (const o of ppl.slice(0, 30)) {
      if (mine && games.get(mine.g)?.players.some(p => p.id === o.id)) continue
      const row = el('div', 'dom-row')
      const nm = el('div', 'dom-row-name')
      nm.append(face(o), el('span', '', o.name))
      if (Math.hypot(o.x - me.x, o.y - me.y) <= 4) nm.append(el('em', 'dom-tag', 'near you'))
      let b
      if (busy.has(o.id)) { b = el('button', 'dom-btn', 'At a table'); b.disabled = true }
      else if (outInvites.has(o.id)) { b = el('button', 'dom-btn', 'Waiting… Cancel'); b.onclick = () => cancelInvite(o.id) }
      else if (seats + outInvites.size >= G.MAX_PLAYERS) { b = el('button', 'dom-btn', 'Table full'); b.disabled = true }
      else { b = el('button', 'dom-btn go', 'Invite'); b.onclick = () => invite(o.id) }
      row.append(nm, b)
      list.append(row)
    }
    sec.append(list)
  }

  function rulesBox() {
    const rules = el('details', 'dom-rules')
    rules.append(el('summary', '', 'How to play (Americano)'))
    const ul = el('ul')
    for (const li of [
      '2 to 4 players. Each player gets 7 tiles; the rest stay face down in the pile (none with 4 players).',
      'The highest double starts the first round. After that, the round winner starts with any tile. Turns go round the table.',
      'Put down a tile that matches an open end. Click a tile to play it. No tile fits? Draw until one does; if the pile is empty, pass.',
      'Spinner: if the first tile is a double, once both its sides have a tile you can also play on its top and bottom.',
      'Score while you play: after your tile, add up all open ends. A multiple of 5 (5, 10, 15, 20…) is yours. A double at an end counts both halves.',
      'Play your last tile to win the round: you get the points left in the other hands, rounded to the nearest 5. If nobody can move, the lowest hand wins them.',
      `First to ${G.TARGET} points wins the match.`
    ]) ul.append(el('li', '', li))
    rules.append(ul)
    return rules
  }

  function renderLobby() {
    panel.append(head('Dominoes', `Americano for 2 to 4 players. Score in fives, first to ${G.TARGET} wins.`))
    const body = el('div', 'dom-lobby')
    const sec1 = el('section', 'dom-sec')
    sec1.append(el('h3', '', 'Invite people to play'))
    inviteList(sec1)
    body.append(sec1)
    const sec2 = el('section', 'dom-sec')
    sec2.append(el('h3', '', 'Tables here'))
    if (!games.size) sec2.append(el('p', 'dom-empty', 'No tables right now.'))
    for (const pub of games.values()) {
      const row = el('div', 'dom-row')
      const nm = el('div', 'dom-row-name')
      for (const p of pub.players) nm.append(face(p))
      nm.append(el('span', '', pub.players.map(p => p.name).join(', ')))
      if (pub.status === 'wait') nm.append(el('em', 'dom-tag', `waiting · ${pub.players.length}/${G.MAX_PLAYERS}`))
      else nm.append(el('em', 'dom-tag', pub.scores.join(' : ')))
      row.append(nm)
      if (pub.status === 'wait' && pub.players.length < G.MAX_PLAYERS) {
        const b = el('button', 'dom-btn go', joining === pub.g ? 'Asking…' : 'Join')
        b.disabled = joining === pub.g
        b.onclick = () => join(pub.g)
        row.append(b)
      }
      if (pub.status !== 'wait') {
        const b = el('button', 'dom-btn', 'Watch')
        b.onclick = () => { watching = pub.g; render() }
        row.append(b)
      }
      sec2.append(row)
    }
    body.append(sec2, rulesBox())
    panel.append(body)
  }

  function renderWaiting(pub) {
    const host = pub.players[0]
    panel.append(head(`${host.name}'s table`, `Americano · ${pub.players.length} of ${G.MAX_PLAYERS} seats taken`))
    const body = el('div', 'dom-lobby')
    const seats = el('div', 'dom-seats')
    for (let i = 0; i < G.MAX_PLAYERS; i++) {
      const p = pub.players[i]
      const box = el('div', 'dom-seat' + (p ? ' taken' : ''))
      if (p) box.append(face(p), el('b', '', p.id === me.id ? `${p.name} (you)` : p.name), el('small', '', i === 0 ? 'Host' : `Seat ${i + 1}`))
      else box.append(el('span', 'dom-seat-empty', '+'), el('b', '', 'Free seat'), el('small', '', mine?.host ? 'Invite someone below' : 'Waiting for players'))
      seats.append(box)
    }
    body.append(seats)
    const go = el('div', 'dom-start')
    if (mine?.host) {
      const b = el('button', 'dom-btn go big', pub.players.length < 2 ? 'Invite at least one person to start' : `Start the game (${pub.players.length} players)`)
      b.disabled = pub.players.length < 2
      b.onclick = startGame
      go.append(b)
    } else go.append(el('p', 'dom-empty', `Waiting for ${host.name} to start the game…`))
    body.append(go)
    if (mine?.host && pub.players.length < G.MAX_PLAYERS) {
      const sec = el('section', 'dom-sec')
      sec.append(el('h3', '', 'Invite people to this table'))
      inviteList(sec)
      body.append(sec)
    }
    body.append(rulesBox())
    panel.append(body)
  }

  let hits = [] // clickable ends on the board
  const boardCv = el('canvas')
  boardCv.addEventListener('click', ev => {
    const r = boardCv.getBoundingClientRect()
    const x = ev.clientX - r.left
    const y = ev.clientY - r.top
    const h = hits.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)
    if (h && selected) myMove({k: 'play', tile: selected, side: h.side})
  })
  function renderGame(pub) {
    const meIdx = mine ? mine.idx : -1
    const names = pub.players.map(p => p.name)
    const sub = `${mine ? '' : 'Watching · '}Round ${pub.round} · Americano · first to ${G.TARGET}`
    panel.append(head(names.join(' vs '), sub))

    // scores
    const bar = el('div', 'dom-scores')
    pub.players.forEach((p, i) => {
      const chip = el('div', 'dom-player' + (pub.turn === i && pub.status === 'play' ? ' turn' : ''))
      chip.append(face(p))
      const t = el('div', 'dom-player-txt')
      t.append(el('b', '', i === meIdx ? `${p.name} (you)` : p.name), el('small', '', `${pub.counts[i]} tile${pub.counts[i] === 1 ? '' : 's'} in hand`))
      chip.append(t, el('div', 'dom-score', String(pub.scores[i])))
      if (pub.last?.p === i && pub.last.points) chip.append(el('span', 'dom-plus', `+${pub.last.points}`))
      bar.append(chip)
    })
    const mid = el('div', 'dom-pile')
    mid.append(el('b', '', String(pub.pile)), el('small', '', 'in the pile'))
    bar.append(mid)
    panel.append(bar)

    // status line
    const rv = ruleView(pub)
    const hand = myHand()
    const myTurn = mine && pub.turn === meIdx && pub.status === 'play'
    const fits = myTurn ? hand.filter(t => G.sidesFor(rv, t).length) : []
    const who = i => (i === meIdx ? 'You' : pub.players[i].name)
    const ends = [...new Set(Object.values(G.openEnds(rv)))]
    const endsText = ends.length > 1 ? ends.slice(0, -1).join(', ') + ' or ' + ends[ends.length - 1] : String(ends[0])
    let msg = ''
    if (pub.last?.k === 'play' && pub.last.points) msg = `${who(pub.last.p)} scored ${pub.last.points}! `
    else if (pub.last?.k === 'pass' && pub.status === 'play') msg = `${who(pub.last.p)} passed. `
    if (myTurn) {
      if (pub.must) msg += `You start: play your ${pub.must[0]}|${pub.must[1]}.`
      else if (!pub.root) msg += 'You start: play any tile.'
      else if (fits.length) msg += selected ? 'This tile fits more than one end. Click where it should go.' : `Your turn: play a tile with a ${endsText}.`
      else if (pub.pile) msg += `No tile fits. Draw from the pile.`
      else msg += 'No tile fits and the pile is empty. Press Pass.'
    } else if (pub.status === 'play') msg += `${who(pub.turn)}'s turn…`
    if (pub.status === 'play') {
      const status = el('div', 'dom-status' + (myTurn ? ' mine' : ''))
      status.append(el('span', '', msg))
      if (pub.root) status.append(el('span', 'dom-total', `Open ends add up to ${pub.total}`))
      panel.append(status)
    }

    // board (one canvas kept for good, so a click is never lost to a redraw)
    const wrap = el('div', 'dom-board')
    wrap.append(boardCv)
    panel.append(wrap)
    drawBoard(boardCv, pub, {selected, myTurn})
    requestAnimationFrame(() => boardCv.isConnected && drawBoard(boardCv, pub, {selected, myTurn}))

    // result
    if (pub.status !== 'play' && pub.result) {
      const res = el('div', 'dom-result')
      const w = pub.result.winner
      const winner = w == null ? '' : w === meIdx ? 'You' : pub.players[w].name
      let title
      if (w == null) title = 'Blocked, and a tie: no points this round'
      else if (pub.status === 'match') title = w === meIdx ? 'You win the match! 🎉' : `${winner} wins the match`
      else title = `${winner} win${w === meIdx ? '' : 's'} the round +${pub.result.points}`
      res.append(el('h3', '', title))
      const how = pub.result.how === 'target' ? `${winner} reached ${G.TARGET} points.`
        : w == null ? 'Nobody could move and the lowest hands were worth the same.'
        : pub.result.how === 'blocked' ? 'Nobody could move, so the lowest hand won.'
        : `${winner} played the last tile.`
      res.append(el('p', '', `${how} Score ${pub.scores.join(' : ')}.`))
      if (pub.reveal) {
        const hs = el('div', 'dom-reveal')
        pub.reveal.forEach((h, i) => {
          const row = el('div', 'dom-reveal-row')
          row.append(el('span', '', `${pub.players[i].name}: ${G.pips(h)} left`))
          for (const t of h) row.append(tileCanvas(t, 9, true))
          hs.append(row)
        })
        res.append(hs)
      }
      if (mine) {
        const b = el('button', 'dom-btn go', pub.status === 'match' ? 'Play a new match' : 'Next round')
        b.onclick = again
        res.append(b)
      }
      panel.append(res)
    }

    // my hand
    if (mine) {
      const tray = el('div', 'dom-hand')
      const tiles = el('div', 'dom-tiles')
      for (const t of hand) {
        const ok = myTurn && G.sidesFor(rv, t).length > 0
        const b = el('button', 'dom-tile' + (ok ? ' ok' : myTurn ? ' no' : '') + (selected && G.sameTile(selected, t) ? ' sel' : ''))
        b.title = `${t[0]}|${t[1]}`
        b.setAttribute('aria-label', `Tile ${t[0]} and ${t[1]}`)
        b.append(tileCanvas(t, 34, true, {hot: !!(selected && G.sameTile(selected, t))}))
        b.onclick = () => pickTile(t)
        tiles.append(b)
      }
      tray.append(tiles)
      const acts = el('div', 'dom-hand-acts')
      if (myTurn && !fits.length) {
        const b = pub.pile ? el('button', 'dom-btn go', `Draw (${pub.pile} left)`) : el('button', 'dom-btn go', 'Pass')
        b.onclick = () => myMove({k: pub.pile ? 'draw' : 'pass'})
        acts.append(b)
      }
      tray.append(acts)
      panel.append(tray)
    }
  }

  function drawBoard(cv, pub, {selected, myTurn}) {
    const box = cv.parentNode.getBoundingClientRect()
    const W = Math.max(200, Math.floor(box.width))
    const H = Math.max(120, Math.floor(box.height))
    const k = Math.max(1, Math.round(devicePixelRatio || 1))
    cv.width = W * k
    cv.height = H * k
    cv.style.width = W + 'px'
    cv.style.height = H + 'px'
    const ctx = cv.getContext('2d')
    ctx.scale(k, k)
    ctx.imageSmoothingEnabled = false
    // felt with a wooden rim, pixel style
    ctx.fillStyle = LOOK.rimD; ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = LOOK.rim; ctx.fillRect(3, 3, W - 6, H - 6)
    ctx.fillStyle = LOOK.rimL; ctx.fillRect(3, 3, W - 6, 2)
    ctx.fillStyle = LOOK.feltD; ctx.fillRect(10, 10, W - 20, H - 20)
    ctx.fillStyle = LOOK.felt; ctx.fillRect(12, 12, W - 24, H - 24)
    ctx.fillStyle = LOOK.feltL
    for (let y = 16; y < H - 16; y += 8) for (let x = 16 + ((y / 8) % 2) * 4; x < W - 16; x += 8) ctx.fillRect(x, y, 1, 1)

    hits = []
    if (!pub.root) {
      ctx.fillStyle = 'rgba(255,255,255,.85)'
      ctx.font = `600 15px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(myTurn ? 'Play the first tile from your hand below' : 'Waiting for the first tile…', W / 2, H / 2)
      return
    }
    const lay = layout(pub)
    const rv = ruleView(pub)
    const sides = myTurn && selected ? G.sidesFor(rv, selected) : []
    // bounds in tile units (+ room for the end markers)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    const grow = (x, y, w, h) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h) }
    for (const t of lay.tiles) grow(t.x, t.y, t.v ? 1 : 2, t.v ? 2 : 1)
    for (const s of sides) if (lay.ends[s]) grow(lay.ends[s].x, lay.ends[s].y, 1, 1)
    const u = Math.max(10, Math.min(46, Math.floor(Math.min((W - 40) / (x1 - x0), (H - 40) / (y1 - y0)))))
    const ox = Math.round(W / 2 - ((x0 + x1) / 2) * u)
    const oy = Math.round(H / 2 - ((y0 + y1) / 2) * u)
    const last = pub.last?.k === 'play' ? pub.last.tile : null
    let lastDone = false
    for (const t of lay.tiles) {
      const isLast = !lastDone && last && G.sameTile(t.t, last)
      if (isLast) lastDone = true
      drawTile(ctx, ox + t.x * u, oy + t.y * u, u, t.a, t.b, t.v, {last: isLast})
    }

    // where the selected tile can go, with the points it would score
    for (const side of sides) {
      const en = lay.ends[side]
      if (!en) continue
      const x = ox + en.x * u
      const y = oy + en.y * u
      const c = G.countAfter(rv, selected, side)
      const label = c > 0 && c % 5 === 0 ? `+${c}` : 'here'
      ctx.fillStyle = c % 5 === 0 && c > 0 ? 'rgba(255,209,102,.65)' : 'rgba(255,209,102,.35)'
      ctx.fillRect(x - 4, y - 4, u + 8, u + 8)
      ctx.strokeStyle = LOOK.hot
      ctx.lineWidth = 2
      ctx.setLineDash([4, 3])
      ctx.strokeRect(x - 3, y - 3, u + 6, u + 6)
      ctx.setLineDash([])
      ctx.fillStyle = '#fff'
      ctx.font = `700 ${Math.max(10, Math.round(u * 0.4))}px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, x + u / 2, y + u / 2)
      hits.push({side, x: x - 8, y: y - 8, w: u + 16, h: u + 16})
    }
  }

  function renderBack() {
    const pub = mine ? games.get(mine.g) : null
    if (!mine || open_) { back.hidden = true; return }
    back.hidden = false
    const myTurn = pub && pub.status === 'play' && pub.turn === mine.idx
    back.classList.toggle('mine', !!myTurn)
    back.textContent = !pub ? 'Dominoes: joining…'
      : pub.status === 'wait' ? `Dominoes: waiting for players (${pub.players.length}/${G.MAX_PLAYERS})`
      : myTurn ? 'Dominoes: your turn'
      : pub.status !== 'play' ? 'Dominoes: round over'
      : `Dominoes: ${pub.players[pub.turn].name}'s turn`
  }

  let renders = 0
  function render() {
    renders++
    renderBack()
    btn.classList.toggle('active', open_)
    if (!open_) return
    panel.textContent = ''
    const pub = view()
    if (!pub && (mine || joining)) {
      panel.append(head('Dominoes', 'Joining the table…'))
      panel.append(el('div', 'dom-wait', 'Taking a seat…'))
      return
    }
    if (pub?.status === 'wait') renderWaiting(pub)
    else if (pub) renderGame(pub)
    else renderLobby()
  }
  addEventListener('resize', () => open_ && render())

  // --- the games table on the map --------------------------------------------------
  function nearTable() {
    const map = maps[me.map]
    for (const d of map?.decor || []) {
      if (!TABLE_ITEMS.includes(d.k)) continue
      const it = ITEMS[d.k]
      if (!it) continue
      const dx = Math.max(d.x - me.x, 0, me.x - (d.x + it.w - 1))
      const dy = Math.max(d.y - me.y, 0, me.y - (d.y + it.h - 1))
      if (dx <= 1 && dy <= 1) return d
    }
    return null
  }
  function click(tx, ty) {
    const map = maps[me.map]
    const d = map?.decor?.find(d => TABLE_ITEMS.includes(d.k) && ITEMS[d.k] && tx >= d.x && tx < d.x + ITEMS[d.k].w && ty >= d.y && ty < d.y + ITEMS[d.k].h)
    if (!d || nearTable() !== d) return false
    openPanel()
    return true
  }
  function keydown(e) {
    if (open_) {
      if (e.key === 'Escape') { close(); return true }
      const k = e.key.toLowerCase()
      if (!e.ctrlKey && !e.metaKey && (k === 'm' || k === 'v')) return false // mic / camera still work
      if (e.key.startsWith('Arrow') || 'wasd'.includes(k)) return true // don't walk away while playing
      return false
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return false
    if ((e.key === 'x' || e.key === 'X') && nearTable()) { openPanel(); return true }
    return false
  }
  function drawOverlay(ctx, map, tile) {
    if (open_) return
    const d = nearTable()
    if (!d) return
    const it = ITEMS[d.k]
    const cx = (d.x + it.w / 2) * tile
    const y = d.y * tile - 6
    const here = [...games.values()][0]
    const textA = here ? `Dominoes: ${here.players.map(p => p.name).join(', ')}`.slice(0, 48) : 'Dominoes table'
    const textB = mine ? 'Press X to open your game' : here ? 'Press X to join, watch or play' : 'Press X or click to play'
    ctx.save()
    ctx.font = `600 11px ${FONT}`
    const w = Math.max(ctx.measureText(textA).width, ctx.measureText(textB).width) + 22
    const h = 36
    const x = cx - w / 2
    ctx.fillStyle = 'rgba(31,35,53,.12)'
    ctx.beginPath(); ctx.roundRect(x, y - h + 2, w, h, 10); ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath(); ctx.roundRect(x, y - h, w, h, 10); ctx.fill()
    ctx.fillStyle = '#2f7d5b'
    ctx.fillRect(x + 8, y - h + 6, 3, h - 12)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#1f2335'
    ctx.fillText(textA, x + 16, y - h + 6)
    ctx.font = `500 11px ${FONT}`
    ctx.fillStyle = '#6f7590'
    ctx.fillText(textB, x + 16, y - h + 20)
    ctx.restore()
  }

  return {
    attach, peerLeft, placeChanged, keydown, click, drawOverlay,
    open: openPanel, close, isOpen: () => open_, invite, start: startGame,
    // for the automated test
    _debug: () => ({
      mine: mine ? {g: mine.g, host: mine.host, idx: mine.idx, hand: myHand().map(t => t.slice())} : null,
      games: [...games.values()], watching, invites: [...inInvites.keys()], hits: hits.map(h => ({...h})), renders
    })
  }
}
