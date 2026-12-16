// ---------------------------------------------------------------------------
//  Dominoes for two, played live with someone in the same place.
//
//  How people use it:
//  - Walk up to a games table (in the office lounge, or any table placed with
//    Decorate) and press X, or open More → Play dominoes.
//  - Pick someone in the same place and press Invite. They get a card with
//    Accept / No thanks. When they accept, the game opens for both.
//  - Anyone else in the place can Watch a game that is going on.
//  The rules are in dominoes-game.js (classic "draw" dominoes, double-six,
//  first to 100 points).
//
//  How it works with no server: the person who sends the invite "hosts" the
//  game. Their browser shuffles the tiles, checks every move and sends the
//  table (the line, scores, how many tiles each player holds) to everyone in
//  the place, peer to peer, like chat. Each player's own tiles go only to
//  that player. If one of the two players leaves, the game ends.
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

// --- laying out the line of tiles as a snake -------------------------------------
// Units: one tile is 2 x 1. The first tile sits in the middle; the right arm
// grows right and turns down at the edge, the left arm grows left and turns up.
const HALF_W = 9
export function layout(line, left) {
  const out = []
  if (!line.length) return {tiles: out, endL: {x: -1, y: -0.5, dir: -1}, endR: {x: 1, y: -0.5, dir: 1}}
  const o = line[left]
  const dbl = t => t[0] === t[1]
  if (dbl(o)) out.push({i: left, x: -0.5, y: -1, v: true, a: o[0], b: o[1]})
  else out.push({i: left, x: -1, y: -0.5, v: false, a: o[0], b: o[1]})
  const startX = dbl(o) ? 0.5 : 1
  function arm(list, side) {
    // side 1 = right arm (turns down), -1 = left arm (turns up)
    let dir = side
    let cx = startX * side // edge where the next tile starts
    let cy = 0 // centre of the current row
    let end = null
    for (const {t, i} of list) {
      // the number touching the line comes first
      const [near, far] = side === 1 ? [t[0], t[1]] : [t[1], t[0]]
      // doubles lie in line here (crossways only for the first tile), so
      // rows never bump into each other
      const len = 2
      const next = cx + dir * len
      if (Math.abs(next) > HALF_W) {
        // turn: a standing tile under (or over) the end of the row
        const x = dir === 1 ? cx - 1 : cx
        const y = side === 1 ? cy + 0.5 : cy - 2.5
        out.push({i, x, y, v: true, a: side === 1 ? near : far, b: side === 1 ? far : near})
        cy += side * 2
        cx = dir === 1 ? cx - 1 : cx + 1
        dir = -dir
        continue
      }
      const x = dir === 1 ? cx : cx - 2
      out.push({i, x, y: cy - 0.5, v: false, a: dir === 1 ? near : far, b: dir === 1 ? far : near})
      cx = next
    }
    end = {x: cx, y: cy - 0.5, dir}
    return end
  }
  const right = []
  for (let i = left + 1; i < line.length; i++) right.push({t: line[i], i})
  const lefts = []
  for (let i = left - 1; i >= 0; i--) lefts.push({t: line[i], i})
  const endR = arm(right, 1)
  const endL = arm(lefts, -1)
  return {tiles: out, endL, endR}
}

// --- the feature -------------------------------------------------------------------
export function createDominoes({me, others, maps, toast}) {
  let room = null
  let action = null
  const games = new Map() // gameId -> public table (from its host, or ours)
  let mine = null // {g, host: bool, idx, state (host only), hand (guest), map}
  let watching = null // gameId we look at without playing
  let outInvite = null // {g, to, at, timer}
  const inInvites = new Map() // gameId -> {from, name, at, timer}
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
    action.send(data, target ? {target} : undefined).catch(() => {})
  }
  const nameOf = id => (id === me.id ? me.name : others.get(id)?.name) || 'Someone'
  const colorOf = id => (id === me.id ? me.color : others.get(id)?.color) || '#5b6cff'

  // --- host side ---------------------------------------------------------------
  function publicOf(m) {
    const s = m.state
    return {
      t: 'pub', g: m.g, map: m.map, players: m.players,
      line: s.line, left: s.left, counts: s.hands.map(h => h.length), pile: s.pile.length,
      turn: s.turn, scores: s.scores, status: s.status, result: s.result, round: s.round,
      last: s.last, must: s.mustPlay, reveal: s.status === 'play' ? null : s.hands, at: Date.now()
    }
  }
  function publish() {
    if (!mine?.host) return
    const pub = publicOf(mine)
    games.set(mine.g, pub)
    send(pub)
    send({t: 'hand', g: mine.g, h: mine.state.hands[1]}, mine.players[1].id)
    if (!open_ && pub.status === 'play' && pub.turn === 0 && pub.last?.p === 1) toast('Dominoes: your turn')
    render()
  }
  function hostMove(p, m) {
    const err = G.move(mine.state, p, m)
    if (err) return err
    publish()
    return null
  }

  // --- messages ----------------------------------------------------------------
  function cleanPub(m, from) {
    if (!okId(m.g) || !Array.isArray(m.players) || m.players.length !== 2) return null
    const players = m.players.map(p => ({id: String(p?.id || '').slice(0, 64), name: short(p?.name), color: okColor(p?.color)}))
    if (players[0].id !== from) return null // only the host speaks for a game
    const line = Array.isArray(m.line) ? m.line.slice(0, 28).filter(G.isTile) : []
    const two = v => (Array.isArray(v) && v.length === 2 ? v.map(n => Math.max(0, Math.min(999, Number(n) | 0))) : [0, 0])
    const hands = Array.isArray(m.reveal) && m.reveal.length === 2 ? m.reveal.map(h => (Array.isArray(h) ? h.slice(0, 28).filter(G.isTile) : [])) : null
    return {
      t: 'pub', g: m.g, map: String(m.map || ''), players, line,
      left: Math.max(0, Math.min(line.length - 1, Number(m.left) | 0)),
      counts: two(m.counts), pile: Math.max(0, Math.min(28, Number(m.pile) | 0)),
      turn: m.turn === 1 ? 1 : 0, scores: two(m.scores),
      status: ['play', 'round', 'match'].includes(m.status) ? m.status : 'play',
      result: m.result && typeof m.result === 'object'
        ? {winner: m.result.winner === 0 || m.result.winner === 1 ? m.result.winner : null, how: m.result.how === 'blocked' ? 'blocked' : 'domino', points: Math.max(0, Number(m.result.points) | 0)}
        : null,
      round: Math.max(1, Number(m.round) | 0),
      last: m.last && typeof m.last === 'object' ? {p: m.last.p === 1 ? 1 : 0, k: String(m.last.k || ''), side: m.last.side === 'L' ? 'L' : 'R', tile: G.isTile(m.last.tile) ? m.last.tile : null} : null,
      must: G.isTile(m.must) ? m.must : null, reveal: hands, at: Date.now()
    }
  }

  function receive(m, from) {
    const t = m.t
    if (t === 'pub') {
      if (!allow(from, 'pub', 40)) return
      const pub = cleanPub(m, from)
      if (!pub || pub.map !== me.map) return
      const isNewForMe = mine && !mine.host && mine.g === pub.g && !games.has(pub.g)
      games.set(pub.g, pub)
      if (mine && !mine.host && mine.g === pub.g) {
        if (isNewForMe) openPanel()
        if (pub.turn === mine.idx && pub.status === 'play' && document.hidden === false && !open_) toast('Dominoes: your turn')
      }
      render()
    } else if (t === 'hand') {
      if (!mine || mine.host || mine.g !== m.g || mine.players[0].id !== from) return
      mine.hand = Array.isArray(m.h) ? m.h.slice(0, 28).filter(G.isTile) : []
      if (selected && !mine.hand.some(t => G.sameTile(t, selected))) selected = null
      render()
    } else if (t === 'inv') {
      if (!okId(m.g) || !allow(from, 'inv', 4)) return
      if (mine) { send({t: 'busy', g: m.g}, from); return }
      showInvite(m.g, from)
    } else if (t === 'cancel') {
      dropInvite(m.g)
    } else if (t === 'acc') {
      if (!outInvite || outInvite.g !== m.g || outInvite.to !== from) return
      clearTimeout(outInvite.timer)
      outInvite = null
      if (mine) { send({t: 'end', g: m.g, why: 'busy'}, from); return }
      startHosting(m.g, from)
    } else if (t === 'dec' || t === 'busy') {
      if (!outInvite || outInvite.g !== m.g || outInvite.to !== from) return
      clearTimeout(outInvite.timer)
      outInvite = null
      toast(t === 'busy' ? `${nameOf(from)} is already in a game` : `${nameOf(from)} said no thanks`)
      render()
    } else if (t === 'mv') {
      if (!mine?.host || mine.g !== m.g || mine.players[1].id !== from || !allow(from, 'mv', 30)) return
      const mv = m.m && typeof m.m === 'object' ? m.m : {}
      if (mv.k === 'again') { if (mine.state.status !== 'play') { mine.state = G.nextRound(mine.state); selected = null; publish() } return }
      if (mv.k === 'quit') { endGame(`${nameOf(from)} left the game`); return }
      const err = hostMove(1, {k: mv.k, tile: mv.tile, side: mv.side})
      if (err) send({t: 'hand', g: mine.g, h: mine.state.hands[1]}, from) // resync
    } else if (t === 'end') {
      if (!okId(m.g)) return
      const pub = games.get(m.g)
      if (pub && pub.players[0].id !== from && !(mine?.g === m.g)) return
      if (mine && mine.g === m.g && (mine.host ? mine.players[1].id === from : mine.players[0].id === from)) {
        const why = m.why === 'busy' ? `${nameOf(from)} is already in a game` : `${nameOf(from)} ended the game`
        mine = null
        selected = null
        toast(why)
      }
      games.delete(m.g)
      if (watching === m.g) watching = null
      render()
    } else if (t === 'ask') {
      if (!allow(from, 'ask', 6)) return
      if (mine?.host) send(publicOf(mine), from)
    }
  }

  function startHosting(g, guest) {
    mine = {
      g, host: true, idx: 0, map: me.map,
      players: [{id: me.id, name: short(me.name), color: me.color}, {id: guest, name: short(nameOf(guest)), color: colorOf(guest)}],
      state: G.newRound()
    }
    watching = null
    selected = null
    publish()
    openPanel()
  }

  function endGame(why, {tell = true} = {}) {
    if (!mine) return
    const g = mine.g
    if (tell) {
      if (mine.host) send({t: 'end', g})
      else send({t: 'mv', g, m: {k: 'quit'}}, mine.players[0].id)
    }
    if (mine.host) games.delete(g)
    mine = null
    selected = null
    if (why) toast(why)
    render()
  }

  // --- invites -------------------------------------------------------------------
  function invite(userId) {
    if (mine || !others.has(userId)) return
    if (outInvite) { clearTimeout(outInvite.timer); send({t: 'cancel', g: outInvite.g}, outInvite.to) }
    const g = uid()
    outInvite = {g, to: userId, at: Date.now(), timer: setTimeout(() => {
      if (outInvite?.g !== g) return
      send({t: 'cancel', g}, userId)
      outInvite = null
      toast(`${nameOf(userId)} did not answer`)
      render()
    }, INVITE_MS)}
    send({t: 'inv', g}, userId)
    render()
  }
  function cancelInvite() {
    if (!outInvite) return
    clearTimeout(outInvite.timer)
    send({t: 'cancel', g: outInvite.g}, outInvite.to)
    outInvite = null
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
      mine = {g, host: false, idx: 1, map: me.map, hand: [], players: [{id: from, name: short(nameOf(from)), color: colorOf(from)}, {id: me.id, name: short(me.name), color: me.color}]}
      watching = null
      cancelInvite()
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
    // games of other people belong to the old place
    for (const g of [...games.keys()]) if (mine?.g !== g) games.delete(g)
    if (mine && mine.map !== me.map) endGame('The dominoes game ended because you left the place', {tell: false})
    if (mine?.host) setTimeout(publish, 1500)
    setTimeout(() => room === rm && send({t: 'ask'}), 1500)
    render()
  }
  function peerLeft(userId) {
    if (mine && mine.players.some(p => p.id === userId)) endGame(`${nameOf(userId)} left, so the game ended`, {tell: mine.host}) // the host tells the watchers
    for (const [g, pub] of games) if (pub.players[0].id === userId) games.delete(g)
    if (watching && !games.has(watching)) watching = null
    if (outInvite?.to === userId) { clearTimeout(outInvite.timer); outInvite = null }
    for (const [g, v] of inInvites) if (v.from === userId) dropInvite(g)
    render()
  }
  function placeChanged() {
    if (mine) endGame('You left the place, so the dominoes game ended')
    cancelInvite()
    for (const g of [...inInvites.keys()]) dropInvite(g)
    watching = null
    games.clear()
    close()
  }

  // --- moves from this screen ---------------------------------------------------
  const view = () => (mine ? games.get(mine.g) : watching ? games.get(watching) : null)
  const myHand = () => (mine ? (mine.host ? mine.state.hands[0] : mine.hand) : [])
  // a pretend state to ask the rules what fits, from what we can see
  const ruleView = pub => ({status: pub.status, line: pub.line, mustPlay: pub.must, turn: pub.turn})
  function myMove(m) {
    if (!mine) return
    const pub = games.get(mine.g)
    if (!pub || pub.turn !== mine.idx || pub.status !== 'play') return
    if (mine.host) {
      const err = hostMove(0, m)
      if (err) toast(err)
    } else {
      send({t: 'mv', g: mine.g, m}, mine.players[0].id)
      // show it at once; the host's answer confirms it
      if (m.k === 'play') {
        mine.hand = mine.hand.filter(t => !G.sameTile(t, m.tile))
      }
    }
    selected = null
    render()
  }
  function pickTile(t) {
    const pub = view()
    if (!pub || !mine || pub.turn !== mine.idx || pub.status !== 'play') return
    const sides = G.sidesFor(ruleView(pub), t)
    if (!sides.length) { toast(`That tile doesn't fit. Ends: ${(G.ends(pub) || []).join(' and ')}`); return }
    if (sides.length === 1) myMove({k: 'play', tile: t, side: sides[0]})
    else { selected = selected && G.sameTile(selected, t) ? null : t; render() }
  }
  function again() {
    if (!mine) return
    if (mine.host) { mine.state = G.nextRound(mine.state); selected = null; publish() } else send({t: 'mv', g: mine.g, m: {k: 'again'}}, mine.players[0].id)
  }

  // --- the panel -------------------------------------------------------------------
  const btn = el('button', 'pill')
  btn.id = 'btn-dominoes'
  btn.title = 'Play dominoes with someone here'
  btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M7 12h10"/><circle cx="12" cy="7.2" r=".6"/><circle cx="10" cy="15.2" r=".6"/><circle cx="14" cy="18" r=".6"/></svg><span>Dominoes</span>'
  btn.onclick = () => (open_ ? close() : openPanel())
  document.querySelector('#toolbar')?.append(btn)

  const panel = el('div', 'dom-panel')
  panel.id = 'dom-panel'
  panel.hidden = true
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', 'Dominoes')
  const app = document.querySelector('#app') || document.body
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
      const quit = el('button', 'dom-btn', 'Leave game')
      quit.onclick = () => { if (confirm('Leave this dominoes game? It ends for both of you.')) endGame('You left the game') }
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

  function renderLobby() {
    panel.append(head('Dominoes', `Classic draw dominoes for two. First to ${G.TARGET} points wins.`))
    const body = el('div', 'dom-lobby')
    // people here
    const ppl = [...others.values()].filter(o => o.name && o.peerId && o.map === me.map)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))
    const busy = new Set()
    for (const pub of games.values()) for (const p of pub.players) busy.add(p.id)
    const sec1 = el('section', 'dom-sec')
    sec1.append(el('h3', '', 'Challenge someone here'))
    if (!ppl.length) sec1.append(el('p', 'dom-empty', 'Nobody else is in this place right now. When someone comes in, they will show here.'))
    const list = el('div', 'dom-list')
    for (const o of ppl.slice(0, 30)) {
      const row = el('div', 'dom-row')
      const nm = el('div', 'dom-row-name')
      nm.append(face(o), el('span', '', o.name))
      const near = Math.hypot(o.x - me.x, o.y - me.y) <= 4
      if (near) nm.append(el('em', 'dom-tag', 'near you'))
      let b
      if (busy.has(o.id)) { b = el('button', 'dom-btn', 'In a game'); b.disabled = true }
      else if (outInvite?.to === o.id) { b = el('button', 'dom-btn', 'Waiting… Cancel'); b.onclick = cancelInvite }
      else { b = el('button', 'dom-btn go', 'Invite'); b.onclick = () => invite(o.id) }
      row.append(nm, b)
      list.append(row)
    }
    sec1.append(list)
    body.append(sec1)
    // games to watch
    const sec2 = el('section', 'dom-sec')
    sec2.append(el('h3', '', 'Games going on here'))
    if (!games.size) sec2.append(el('p', 'dom-empty', 'No games right now.'))
    for (const pub of games.values()) {
      const row = el('div', 'dom-row')
      const nm = el('div', 'dom-row-name')
      nm.append(face(pub.players[0]), face(pub.players[1]), el('span', '', `${pub.players[0].name} vs ${pub.players[1].name}`), el('em', 'dom-tag', `${pub.scores[0]} : ${pub.scores[1]}`))
      const b = el('button', 'dom-btn', 'Watch')
      b.onclick = () => { watching = pub.g; render() }
      row.append(nm, b)
      sec2.append(row)
    }
    body.append(sec2)
    // rules
    const rules = el('details', 'dom-rules')
    rules.append(el('summary', '', 'How to play'))
    const ul = el('ul')
    for (const li of [
      'Each player gets 7 tiles. The other 14 stay face down in the pile.',
      'The highest double starts the first round. After that, the round winner starts.',
      'On your turn, put down a tile that matches a number at either end of the line. Click a tile to play it.',
      'No tile fits? Press Draw until one does. If the pile is empty, press Pass.',
      'Play all your tiles to win the round. If nobody can move, the player with fewer points in hand wins.',
      `The winner scores the points left in the other player's hand. First to ${G.TARGET} wins the match.`
    ]) ul.append(el('li', '', li))
    rules.append(ul)
    body.append(rules)
    panel.append(body)
  }

  let hits = [] // clickable ends on the board
  function renderGame(pub) {
    const meIdx = mine ? mine.idx : -1
    const [p0, p1] = pub.players
    const sub = mine ? `Round ${pub.round} · first to ${G.TARGET}` : `Watching · round ${pub.round} · first to ${G.TARGET}`
    panel.append(head(`${p0.name} vs ${p1.name}`, sub))

    // scores
    const bar = el('div', 'dom-scores')
    pub.players.forEach((p, i) => {
      const chip = el('div', 'dom-player' + (pub.turn === i && pub.status === 'play' ? ' turn' : ''))
      chip.append(face(p))
      const t = el('div', 'dom-player-txt')
      t.append(el('b', '', i === meIdx ? `${p.name} (you)` : p.name), el('small', '', `${pub.counts[i]} tile${pub.counts[i] === 1 ? '' : 's'} in hand`))
      chip.append(t, el('div', 'dom-score', String(pub.scores[i])))
      bar.append(chip)
      if (i === 0) {
        const mid = el('div', 'dom-pile')
        mid.append(el('b', '', String(pub.pile)), el('small', '', 'in the pile'))
        bar.append(mid)
      }
    })
    panel.append(bar)

    // status line
    const e = G.ends(pub)
    const hand = myHand()
    const myTurn = mine && pub.turn === meIdx && pub.status === 'play'
    const rv = ruleView(pub)
    const fits = myTurn ? hand.filter(t => G.sidesFor(rv, t).length) : []
    let msg
    const who = i => (i === meIdx ? 'You' : pub.players[i].name)
    if (pub.status !== 'play') msg = ''
    else if (myTurn) {
      if (pub.must) msg = `You start: play your ${pub.must[0]}|${pub.must[1]}.`
      else if (!e) msg = 'You start: play any tile.'
      else if (fits.length) msg = selected ? 'This tile fits both ends. Click the end where it should go.' : `Your turn: play a tile with a ${e[0]}${e[0] !== e[1] ? ' or a ' + e[1] : ''}.`
      else if (pub.pile) msg = `No tile fits ${e[0]} or ${e[1]}. Draw from the pile.`
      else msg = 'No tile fits and the pile is empty. Press Pass.'
    } else {
      msg = `${who(pub.turn)}'s turn…`
      if (pub.last && pub.last.p !== pub.turn) {
        const by = who(pub.last.p)
        if (pub.last.k === 'pass') msg = `${by} passed. ` + msg
      }
    }
    const status = el('div', 'dom-status' + (myTurn ? ' mine' : ''), msg)
    if (pub.status === 'play') panel.append(status)

    // board
    const wrap = el('div', 'dom-board')
    const cv = el('canvas')
    wrap.append(cv)
    panel.append(wrap)
    requestAnimationFrame(() => drawBoard(cv, pub, {selected, myTurn}))
    cv.addEventListener('click', ev => {
      const r = cv.getBoundingClientRect()
      const x = ev.clientX - r.left
      const y = ev.clientY - r.top
      const h = hits.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)
      if (h && selected) myMove({k: 'play', tile: selected, side: h.side})
    })

    // result
    if (pub.status !== 'play' && pub.result) {
      const res = el('div', 'dom-result')
      const w = pub.result.winner
      let title
      if (w == null) title = 'Blocked, and a tie: no points this round'
      else if (pub.status === 'match') title = w === meIdx ? `You win the match! 🎉` : `${pub.players[w].name} wins the match`
      else title = w === meIdx ? `You win the round! +${pub.result.points}` : `${pub.players[w].name} wins the round +${pub.result.points}`
      res.append(el('h3', '', title))
      const how = w == null ? 'Nobody could move and both hands were worth the same.' : pub.result.how === 'blocked' ? 'Nobody could move, so the lower hand won.' : `${w === meIdx ? 'You' : pub.players[w ?? 0].name} played the last tile.`
      res.append(el('p', '', `${how} Score ${pub.scores[0]} : ${pub.scores[1]}.`))
      if (pub.reveal) {
        const hs = el('div', 'dom-reveal')
        pub.reveal.forEach((h, i) => {
          const row = el('div', 'dom-reveal-row')
          row.append(el('span', '', `${pub.players[i].name}: ${G.pips(h)} points left`))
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

    const lay = layout(pub.line, pub.left)
    hits = []
    if (!pub.line.length) {
      ctx.fillStyle = 'rgba(255,255,255,.85)'
      ctx.font = `600 15px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(myTurn ? 'Play the first tile from your hand below' : 'Waiting for the first tile…', W / 2, H / 2)
      return
    }
    // bounds in tile units (+ room for the end markers)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    const grow = (x, y, w, h) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h) }
    for (const t of lay.tiles) grow(t.x, t.y, t.v ? 1 : 2, t.v ? 2 : 1)
    const ends = [['L', lay.endL], ['R', lay.endR]]
    for (const [, en] of ends) grow(en.dir === 1 ? en.x : en.x - 1, en.y, 1, 1)
    const u = Math.max(10, Math.min(46, Math.floor(Math.min((W - 40) / (x1 - x0), (H - 40) / (y1 - y0)))))
    const ox = Math.round(W / 2 - ((x0 + x1) / 2) * u)
    const oy = Math.round(H / 2 - ((y0 + y1) / 2) * u)
    const lastI = pub.last?.k === 'play' ? (pub.last.side === 'L' ? 0 : pub.line.length - 1) : -1
    for (const t of lay.tiles) drawTile(ctx, ox + t.x * u, oy + t.y * u, u, t.a, t.b, t.v, {last: t.i === lastI})

    // where the selected tile can go
    if (myTurn && selected) {
      const sides = G.sidesFor(ruleView(pub), selected)
      for (const [side, en] of ends) {
        if (!sides.includes(side)) continue
        const x = ox + (en.dir === 1 ? en.x : en.x - 1) * u
        const y = oy + en.y * u
        const w = u
        const h = u
        ctx.fillStyle = 'rgba(255,209,102,.35)'
        ctx.fillRect(x - 4, y - 4, w + 8, h + 8)
        ctx.strokeStyle = LOOK.hot
        ctx.lineWidth = 2
        ctx.setLineDash([4, 3])
        ctx.strokeRect(x - 3, y - 3, w + 6, h + 6)
        ctx.setLineDash([])
        ctx.fillStyle = '#fff'
        ctx.font = `700 ${Math.max(10, Math.round(u * 0.42))}px ${FONT}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('here', x + w / 2, y + h / 2)
        hits.push({side, x: x - 8, y: y - 8, w: w + 16, h: h + 16})
      }
    }
  }

  function renderBack() {
    const pub = mine ? games.get(mine.g) : null
    if (!mine || open_) { back.hidden = true; return }
    back.hidden = false
    const myTurn = pub && pub.status === 'play' && pub.turn === mine.idx
    back.classList.toggle('mine', !!myTurn)
    back.textContent = !pub ? 'Dominoes: starting…' : myTurn ? 'Dominoes: your turn' : pub.status !== 'play' ? 'Dominoes: round over' : `Dominoes: ${pub.players[pub.turn].name}'s turn`
  }

  let renders = 0
  function render() {
    renders++
    renderBack()
    btn.classList.toggle('active', open_)
    if (!open_) return
    panel.textContent = ''
    const pub = view()
    if (mine && !pub) {
      panel.append(head('Dominoes', 'Starting the game…'))
      panel.append(el('div', 'dom-wait', 'Shuffling the tiles…'))
      return
    }
    if (pub) renderGame(pub)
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
    const textA = here ? `Dominoes: ${here.players[0].name} vs ${here.players[1].name}` : 'Dominoes table'
    const textB = mine ? 'Press X to open your game' : here ? 'Press X to watch or play' : 'Press X or click to play'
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
    open: openPanel, close, isOpen: () => open_, invite,
    // for the automated test
    _debug: () => ({mine: mine ? {g: mine.g, host: mine.host, idx: mine.idx, hand: myHand().map(t => t.slice())} : null, games: [...games.values()], watching, invites: [...inInvites.keys()], hits: hits.map(h => ({...h})), renders})
  }
}
