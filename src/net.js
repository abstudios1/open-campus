// Connects to the campus. By default peers find each other through free public
// Nostr relays (no server of your own). Add ?relay=ws://host:port to the URL to
// use your own tiny relay instead (see scripts/relay.mjs).
export async function joinCampus({config, campusId, relayUrl}) {
  const base = {
    appId: config.appId,
    identity: 'none',
    ...(config.campusPassword ? {password: config.campusPassword} : {}),
    ...(config.turnServers?.length ? {turnConfig: config.turnServers} : {})
  }
  if (relayUrl) {
    const {joinRoom} = await import('@trystero-p2p/ws-relay')
    return joinRoom({...base, relayConfig: {urls: [relayUrl]}}, campusId)
  }
  const {joinRoom} = await import('trystero')
  return joinRoom(base, campusId)
}
