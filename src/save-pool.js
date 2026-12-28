// One connection per saved-record server, shared by every feature that uses
// them (attendance, who's online, decorations, logos, style ideas).
//
// The free public servers limit how many connections and messages they take
// from one internet address, and everyone on the same office Wi-Fi shares one
// address. When each feature opened its own connections, a visitor used seven
// per server, and a small team was enough to get the whole office refused
// ("429 too many requests"), also for finding each other.
import {SimplePool} from 'nostr-tools/pool'

let pool = null
export function savePool() {
  // enableReconnect: pick the subscriptions up again after a network drop
  return (pool ||= new SimplePool({enableReconnect: true}))
}
