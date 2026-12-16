// Optional: a tiny self-hosted signaling relay. You do NOT need this for normal
// use (public relays are used by default). Useful for local testing or if
// public relays are blocked on your network.
//   npm run relay            -> ws://localhost:8787
//   open  http://localhost:5173/?relay=ws://localhost:8787
import {createWsRelayServer} from '@trystero-p2p/ws-relay/server'

const port = Number(process.env.PORT || 8787)
const relay = createWsRelayServer({port})
await relay.ready
console.log(`Relay listening on ws://localhost:${port}`)
