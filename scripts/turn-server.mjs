// A small local relay (TURN) server, only for the automated tests: it lets
// test-turn.cjs check that two people can talk when the relay is the ONLY way
// to connect, without touching the internet. Not used by the live site.
//   npm i --no-save node-turn && node scripts/turn-server.mjs
// Listens on 127.0.0.1:34780 (UDP). It accepts the fixed login test / test and,
// like coturn with use-auth-secret, any login made from the shared secret
// "test-secret" (name "<expiry>:<id>", password base64(HMAC-SHA1(secret, name))).
import {createHmac} from 'node:crypto'

let Turn
try {
  Turn = (await import('node-turn')).default
} catch {
  console.log('node-turn is not installed, so the relay-only test will be skipped (npm i --no-save node-turn).')
  process.exit(0)
}
const SECRET = 'test-secret'
const passwordFor = user => {
  if (user === 'test') return 'test'
  const expires = Number(/^(\d+):/.exec(user)?.[1])
  return expires > Date.now() / 1000 ? createHmac('sha1', SECRET).update(user).digest('base64') : undefined
}
const credentials = new Proxy({}, {get: (_, user) => (typeof user === 'string' ? passwordFor(user) : undefined), has: () => true})
const port = Number(process.env.TURN_PORT || 34780)
new Turn({authMech: 'long-term', credentials, listeningPort: port, realm: 'open-campus.test', debugLevel: 'ERROR'}).start()
console.log(`Test relay server listening on 127.0.0.1:${port}`)
