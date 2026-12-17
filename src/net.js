// Networking: how browsers find each other and connect.
//
// The campus is split into AREAS: the plaza, every district and every office
// is its own network room. You only connect to people in the same area as you,
// so the number of connections per person stays small no matter how many
// people use the campus in total.
//
// An area can also fill up. Each area has a capacity (config.areaCapacity);
// when copy 1 of the plaza is full, newcomers land in copy 2, then copy 3, and
// so on, like parallel "instances" in an online game.
//
// Inside one copy, Trystero's scale() plugin keeps each browser connected to
// only a handful of neighbours and relays small messages (positions, chat)
// across them, so a crowded copy doesn't overload anyone's laptop. Video and
// audio always go directly to the few people standing next to you.
//
// By default peers find each other through free public Nostr relays (no
// server of your own). config.relayUrls lets you list your own Nostr relays,
// and ?relay=ws://host:port in the URL switches to the tiny self-hosted relay
// in scripts/relay.mjs.
//
// To move to paid servers later (e.g. a media server for very large events),
// replace this file: main.js only uses the small `room` API below
// (makeUserState, makeAction, addStream, onPeerJoin, ...).

import {turnServers} from './turn.js'

const MAX_COPIES = 500

let trystero = null
async function lib(relayUrl) {
  if (relayUrl) return import('@trystero-p2p/ws-relay')
  return (trystero ||= await import('trystero'))
}

// Remember which copies of an area were full, so the next visit skips ahead.
const fullKey = (campusId, areaId) => `oc-full:${campusId}/${areaId}`
function rememberFull(campusId, areaId, copy) {
  try { sessionStorage.setItem(fullKey(campusId, areaId), String(copy)) } catch {}
}
function lastFull(campusId, areaId) {
  try { return Number(sessionStorage.getItem(fullKey(campusId, areaId))) || 0 } catch { return 0 }
}

export function roomName(campusId, areaId, copy) {
  return `${campusId}/${areaId}/${copy}`
}

// Joins one copy of an area. Resolves with {room, copy, close}.
// `onFull()` is called if the copy later turns out to be full (the "room full"
// answer can arrive a moment after joining); the caller should then join
// copy + 1.
export async function joinArea({config, campusId, areaId, copy, relayUrl, capacity, mesh, onFull, onError}) {
  const {joinRoom, scale} = await lib(relayUrl)
  const start = copy || Math.max(1, lastFull(campusId, areaId) + 1)
  const n = Math.min(MAX_COPIES, start)
  const turn = await turnServers(config)
  const base = {
    appId: config.appId,
    identity: 'none',
    maxUsers: capacity,
    // maxDirectPeers: 0 turns scale() off (everyone connects to everyone)
    ...(!mesh && config.maxDirectPeers !== 0 ? {use: [scale({maxDirectPeers: config.maxDirectPeers || 8})]} : {}),
    ...(config.campusPassword ? {password: config.campusPassword} : {}),
    ...(turn.length ? {turnConfig: turn} : {}),
    // ?ice=relay sends every call through the relay server only (to test it)
    ...(new URLSearchParams(location.search).get('ice') === 'relay' ? {rtcConfig: {iceTransportPolicy: 'relay'}} : {})
  }
  const relayConfig = relayUrl
    ? {urls: [relayUrl]}
    : config.relayUrls?.length ? {urls: config.relayUrls} : undefined
  const room = joinRoom({...base, ...(relayConfig ? {relayConfig} : {})}, roomName(campusId, areaId, n))

  let gone = false
  room.onError(err => {
    if (gone) return
    if (err.code === 'room-full' && Object.keys(room.getPeers()).length === 0) {
      gone = true
      rememberFull(campusId, areaId, n)
      onFull?.(n)
      return
    }
    onError?.(err)
  })
  const close = () => { gone = true; return room.leave() }
  return {room, copy: n, close}
}
