// ---------------------------------------------------------------------------
//  Dominoes rules: the classic "draw" game for two players with a double-six
//  set (28 tiles). Pure functions, no screen and no network, so the rules can
//  be read, changed and tested on their own. dominoes.js does the rest.
//
//  The rules, in plain words:
//  - Each player takes 7 tiles; the other 14 stay face down in the pile.
//  - First round: whoever holds the highest double (6|6, then 5|5 ...) puts
//    it down first. If nobody has a double, the highest tile starts.
//    Later rounds: the winner of the last round starts with any tile.
//  - On your turn, put down a tile whose number matches one of the two open
//    ends of the line. If none of your tiles fits, draw from the pile until one
//    fits. If the pile is empty too, you pass.
//  - The round ends when someone plays their last tile ("Domino!") or when
//    nobody can move (the game is "blocked"). In a blocked game the player with
//    fewer points left in hand wins the round.
//  - The round winner scores the points (pips) left in the other player's
//    hand. First to TARGET points wins the match.
// ---------------------------------------------------------------------------

export const TARGET = 100
export const HAND = 7

/** All 28 tiles of a double-six set, as [a, b] with a <= b. */
export function fullSet() {
  const set = []
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) set.push([a, b])
  return set
}

export const pips = hand => hand.reduce((s, t) => s + t[0] + t[1], 0)
export const sameTile = (t, u) => (t[0] === u[0] && t[1] === u[1]) || (t[0] === u[1] && t[1] === u[0])
export const isTile = t => Array.isArray(t) && t.length === 2 && t.every(v => Number.isInteger(v) && v >= 0 && v <= 6)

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
  for (let p = 0; p < 2; p++) {
    for (const t of hands[p]) {
      const dbl = t[0] === t[1]
      const score = (dbl ? 100 : 0) + t[0] + t[1] + Math.max(t[0], t[1]) / 10
      if (!best || score > best.score) best = {p, t, score}
    }
  }
  return best
}

/**
 * A new round. `scores` carries over from earlier rounds; `starter` is the
 * index (0 or 1) of last round's winner, or null for the first round.
 */
export function newRound({scores = [0, 0], starter = null, round = 1, rand} = {}) {
  const tiles = shuffle(fullSet(), rand)
  const hands = [tiles.slice(0, HAND), tiles.slice(HAND, HAND * 2)]
  const pile = tiles.slice(HAND * 2)
  const s = {
    round, scores: scores.slice(), hands, pile, line: [], left: 0,
    turn: 0, mustPlay: null, passes: 0, status: 'play', last: null, result: null
  }
  if (starter == null) {
    const o = opener(hands)
    s.turn = o.p
    s.mustPlay = o.t.slice()
  } else s.turn = starter
  return s
}

/** The two open numbers of the line: [left, right], or null when it is empty. */
export function ends(s) {
  if (!s.line.length) return null
  return [s.line[0][0], s.line[s.line.length - 1][1]]
}

/** Where a tile can go: a list of 'L' / 'R' (empty when it doesn't fit). */
export function sidesFor(s, tile) {
  if (s.mustPlay) return sameTile(tile, s.mustPlay) ? ['R'] : []
  const e = ends(s)
  if (!e) return ['R']
  const out = []
  if (tile[0] === e[0] || tile[1] === e[0]) out.push('L')
  if (tile[0] === e[1] || tile[1] === e[1]) out.push('R')
  // when both ends show the same number, one side is enough
  if (out.length === 2 && e[0] === e[1]) out.pop()
  return out
}

export const canMove = (s, p) => s.hands[p].some(t => sidesFor(s, t).length)

/**
 * Applies a move by player p. Returns an error text, or null when it worked.
 * Moves: {k: 'play', tile: [a, b], side: 'L'|'R'}, {k: 'draw'}, {k: 'pass'}.
 */
export function move(s, p, m) {
  if (s.status !== 'play') return 'The round is over'
  if (p !== s.turn) return 'Not your turn'
  const hand = s.hands[p]
  if (m.k === 'play') {
    if (!isTile(m.tile)) return 'Unknown tile'
    const i = hand.findIndex(t => sameTile(t, m.tile))
    if (i < 0) return 'You do not have that tile'
    const sides = sidesFor(s, hand[i])
    const side = sides.includes(m.side) ? m.side : sides.length === 1 ? sides[0] : null
    if (!side) return 'That tile does not fit there'
    const t = hand[i]
    const e = ends(s)
    let placed
    if (!e) placed = [t[0], t[1]]
    else if (side === 'L') placed = t[1] === e[0] ? [t[0], t[1]] : [t[1], t[0]]
    else placed = t[0] === e[1] ? [t[0], t[1]] : [t[1], t[0]]
    if (side === 'L') { s.line.unshift(placed); s.left++ }
    else s.line.push(placed)
    hand.splice(i, 1)
    s.mustPlay = null
    s.passes = 0
    s.last = {p, k: 'play', tile: placed, side}
    if (!hand.length) return finish(s, p, 'domino'), null
    s.turn = 1 - p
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
    if (s.passes >= 2) return blocked(s), null
    s.turn = 1 - p
    return null
  }
  return 'Unknown move'
}

function blocked(s) {
  const a = pips(s.hands[0])
  const b = pips(s.hands[1])
  if (a === b) return finish(s, null, 'blocked')
  finish(s, a < b ? 0 : 1, 'blocked')
}

function finish(s, winner, how) {
  const points = winner == null ? 0 : pips(s.hands[1 - winner])
  if (winner != null) s.scores[winner] += points
  s.status = s.scores.some(v => v >= TARGET) ? 'match' : 'round'
  s.result = {winner, how, points}
}

/** The next round after one has ended (or a fresh match after a match). */
export function nextRound(s, rand) {
  if (s.status === 'match') return newRound({rand})
  return newRound({scores: s.scores, starter: s.result?.winner ?? null, round: s.round + 1, rand})
}
