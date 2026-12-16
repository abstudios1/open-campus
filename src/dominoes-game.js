// ---------------------------------------------------------------------------
//  Dominoes rules: "Americano" (as it is called in Egypt; known elsewhere as
//  All Fives), for 2, 3 or 4 players with a double-six set (28 tiles).
//  Pure functions, no screen and no network, so the rules can be read,
//  changed and tested on their own. dominoes.js does the rest.
//
//  The rules, in plain words:
//  - Each player takes 7 tiles; the rest stay face down in the pile
//    (14 with two players, 7 with three, none with four).
//  - First round: whoever holds the highest double (6|6, then 5|5 ...) puts it
//    down first. Later rounds: the winner of the last round starts with any
//    tile. Turns go round in seat order.
//  - Put down a tile whose number matches an open end. If none fits, draw from
//    the pile until one does; if the pile is empty, pass.
//  - The spinner: when the first tile is a double, it opens four ways. Once
//    both of its long sides have a tile, tiles can also go on its top and
//    bottom.
//  - Scoring while playing: after you put a tile down, add up all the open
//    ends. If the total is a multiple of 5 (5, 10, 15, 20 ...), you score it.
//    A double at an open end counts both halves (5|5 at an end counts 10).
//  - End of the round: whoever plays their last tile ("Domino!") scores the
//    points left in everybody else's hands, rounded to the nearest 5. If
//    nobody can move (blocked), the player with the fewest points left wins
//    them the same way (a tie: nobody scores).
//  - The first player to reach TARGET points wins the match, even in the
//    middle of a round.
// ---------------------------------------------------------------------------

export const TARGET = 151
export const HAND = 7
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 4
export const SIDES = ['L', 'R', 'U', 'D']

/** All 28 tiles of a double-six set, as [a, b] with a <= b. */
export function fullSet() {
  const set = []
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) set.push([a, b])
  return set
}

export const pips = hand => hand.reduce((s, t) => s + t[0] + t[1], 0)
export const round5 = n => Math.round(n / 5) * 5
export const sameTile = (t, u) => (t[0] === u[0] && t[1] === u[1]) || (t[0] === u[1] && t[1] === u[0])
export const isTile = t => Array.isArray(t) && t.length === 2 && t.every(v => Number.isInteger(v) && v >= 0 && v <= 6)
const dbl = t => t[0] === t[1]

function shuffle(list, rand = Math.random) {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Who starts the first round, and with which tile. */
function opener(hands) {
  let best = null
  for (let p = 0; p < hands.length; p++) {
    for (const t of hands[p]) {
      const score = (dbl(t) ? 100 : 0) + t[0] + t[1] + Math.max(t[0], t[1]) / 10
      if (!best || score > best.score) best = {p, t, score}
    }
  }
  return best
}

/**
 * A new round. `scores` carries over from earlier rounds; `starter` is the
 * seat of last round's winner, or null for the first round.
 *
 * The table: `root` is the first tile; `arms` hold the tiles going out from
 * it, each stored as [number touching the line, number on the open end].
 * L and R are the two long sides; U and D only open on a spinner.
 */
export function newRound({players = 2, scores = null, starter = null, round = 1, rand} = {}) {
  const n = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, players | 0))
  const tiles = shuffle(fullSet(), rand)
  const hands = []
  for (let p = 0; p < n; p++) hands.push(tiles.slice(p * HAND, (p + 1) * HAND))
  const s = {
    round, scores: scores && scores.length === n ? scores.slice() : new Array(n).fill(0),
    hands, pile: tiles.slice(n * HAND), root: null, arms: {L: [], R: [], U: [], D: []},
    turn: 0, mustPlay: null, passes: 0, status: 'play', last: null, result: null
  }
  if (starter == null) {
    const o = opener(hands)
    s.turn = o.p
    s.mustPlay = o.t.slice()
  } else s.turn = starter
  return s
}

export const isSpinner = s => !!s.root && dbl(s.root)
export const tilesDown = s => (s.root ? 1 : 0) + SIDES.reduce((n, k) => n + s.arms[k].length, 0)

/** The open ends: {side: number} for every side a tile can go on now. */
export function openEnds(s) {
  if (!s.root) return {}
  const out = {}
  const r = s.root
  for (const k of ['L', 'R']) {
    const arm = s.arms[k]
    out[k] = arm.length ? arm[arm.length - 1][1] : k === 'L' ? r[0] : r[1]
  }
  if (isSpinner(s) && s.arms.L.length && s.arms.R.length) {
    for (const k of ['U', 'D']) {
      const arm = s.arms[k]
      out[k] = arm.length ? arm[arm.length - 1][1] : r[0]
    }
  }
  return out
}

/** The total of the open ends, as scored by "multiples of five". */
export function count(s) {
  if (!s.root) return 0
  const r = s.root
  const L = s.arms.L
  const R = s.arms.R
  if (!L.length && !R.length) return r[0] + r[1]
  const endOf = arm => {
    const t = arm[arm.length - 1]
    return dbl(t) ? t[1] * 2 : t[1]
  }
  let sum = 0
  for (const arm of [L, R]) {
    if (arm.length) sum += endOf(arm)
    else sum += isSpinner(s) ? r[0] * 2 : arm === L ? r[0] : r[1]
  }
  for (const k of ['U', 'D']) if (s.arms[k].length) sum += endOf(s.arms[k])
  return sum
}

/** Where a tile can go: a list of sides ('L', 'R', 'U', 'D'). */
export function sidesFor(s, tile) {
  if (s.mustPlay) return sameTile(tile, s.mustPlay) ? ['R'] : []
  if (!s.root) return ['R']
  const ends = openEnds(s)
  return Object.keys(ends).filter(k => tile[0] === ends[k] || tile[1] === ends[k])
}

export const canMove = (s, p) => s.hands[p].some(t => sidesFor(s, t).length)

/** What the open ends would add up to after playing `tile` on `side`. */
export function countAfter(s, tile, side) {
  const t = {root: s.root, arms: {...s.arms}}
  place(t, tile, side)
  return count(t)
}

function place(s, tile, side) {
  if (!s.root) { s.root = [tile[0], tile[1]]; return s.root }
  const e = openEnds(s)[side]
  const placed = tile[0] === e ? [tile[0], tile[1]] : [tile[1], tile[0]]
  s.arms[side] = [...s.arms[side], placed]
  return placed
}

/**
 * Applies a move by player p. Returns an error text, or null when it worked.
 * Moves: {k: 'play', tile: [a, b], side}, {k: 'draw'}, {k: 'pass'}.
 */
export function move(s, p, m) {
  if (s.status !== 'play') return 'The round is over'
  if (p !== s.turn) return 'Not your turn'
  const hand = s.hands[p]
  const next = () => { s.turn = (p + 1) % s.hands.length }
  if (m.k === 'play') {
    if (!isTile(m.tile)) return 'Unknown tile'
    const i = hand.findIndex(t => sameTile(t, m.tile))
    if (i < 0) return 'You do not have that tile'
    const sides = sidesFor(s, hand[i])
    const side = sides.includes(m.side) ? m.side : sides.length === 1 ? sides[0] : null
    if (!side) return 'That tile does not fit there'
    const first = !s.root
    const placed = place(s, hand[i], side)
    hand.splice(i, 1)
    s.mustPlay = null
    s.passes = 0
    const c = count(s)
    const points = c > 0 && c % 5 === 0 ? c : 0
    s.scores[p] += points
    s.last = {p, k: 'play', tile: placed, side: first ? null : side, points}
    if (s.scores[p] >= TARGET) return finish(s, p, 'target', points), null
    if (!hand.length) return finish(s, p, 'domino'), null
    next()
    return null
  }
  if (m.k === 'draw') {
    if (canMove(s, p)) return 'You have a tile that fits'
    if (!s.pile.length) return 'The pile is empty'
    hand.push(s.pile.pop())
    s.last = {p, k: 'draw'}
    return null
  }
  if (m.k === 'pass') {
    if (canMove(s, p)) return 'You have a tile that fits'
    if (s.pile.length) return 'Draw from the pile first'
    s.passes++
    s.last = {p, k: 'pass'}
    if (s.passes >= s.hands.length) return blocked(s), null
    next()
    return null
  }
  return 'Unknown move'
}

function blocked(s) {
  const left = s.hands.map(pips)
  const low = Math.min(...left)
  const best = left.flatMap((v, i) => (v === low ? [i] : []))
  finish(s, best.length === 1 ? best[0] : null, 'blocked')
}

function finish(s, winner, how, points = null) {
  if (points == null) {
    points = winner == null ? 0 : round5(s.hands.reduce((sum, h, i) => (i === winner ? sum : sum + pips(h)), 0))
    if (winner != null) s.scores[winner] += points
  }
  s.status = s.scores.some(v => v >= TARGET) ? 'match' : 'round'
  s.result = {winner, how, points}
}

/** The next round after one has ended (or a fresh match after a match). */
export function nextRound(s, rand) {
  const players = s.hands.length
  if (s.status === 'match') return newRound({players, rand})
  return newRound({players, scores: s.scores, starter: s.result?.winner ?? null, round: s.round + 1, rand})
}
