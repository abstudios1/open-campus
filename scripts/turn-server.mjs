// A small local relay (TURN) server, only for the automated tests: it lets
// test-turn.cjs check that two people can talk when the relay is the ONLY way
// to connect, without touching the internet. Not used by the live site.
//   npm i --no-save node-turn && node scripts/turn-server.mjs
// Listens on 127.0.0.1:34780 (UDP) with the login test / test.
let Turn
try {
  Turn = (await import('node-turn')).default
} catch {
  console.log('node-turn is not installed, so the relay-only test will be skipped (npm i --no-save node-turn).')
  process.exit(0)
}
const port = Number(process.env.TURN_PORT || 34780)
new Turn({authMech: 'long-term', credentials: {test: 'test'}, listeningPort: port, realm: 'open-campus.test', debugLevel: 'ERROR'}).start()
console.log(`Test relay server listening on 127.0.0.1:${port}`)
