// Runs every automated test against a fresh build, with its own local relays,
// so changes made in different branches are checked together.
//   npm run build && npm test          (TESTS=decor,sit to pick some)
// Needs Playwright with Chromium (npx playwright install chromium).
import {spawn} from 'node:child_process'
import {readdirSync} from 'node:fs'

const here = new URL('.', import.meta.url).pathname
const all = readdirSync(here).filter(f => /^test-.+\.cjs$/.test(f)).map(f => f.slice(5, -4)).sort()
const pick = process.env.TESTS ? process.env.TESTS.split(',') : all
const sleep = ms => new Promise(r => setTimeout(r, ms))

const helpers = [
  spawn('node', [here + 'relay.mjs'], {stdio: 'ignore'}),
  spawn('node', [here + 'nostr-relay.mjs'], {stdio: 'ignore'}),
  spawn('node', [here + 'turn-server.mjs'], {stdio: 'ignore'}), // only if node-turn is installed
  spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort', '--base', '/'], {stdio: 'ignore'})
]
const stop = () => helpers.forEach(h => { try { h.kill() } catch {} })
process.on('exit', stop)
await sleep(3000)

function run(name) {
  return new Promise(resolve => {
    const t0 = Date.now()
    let out = ''
    const p = spawn('node', [here + `test-${name}.cjs`], {env: {...process.env, NOSTR: 'ws://localhost:7447'}})
    p.stdout.on('data', d => { out += d })
    p.stderr.on('data', d => { out += d })
    const kill = setTimeout(() => { out += '\nFAIL timed out after 5 minutes'; p.kill() }, 300000)
    p.on('close', code => {
      clearTimeout(kill)
      const ok = code === 0 && !/^FAIL/m.test(out)
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${Math.round((Date.now() - t0) / 1000)} s)`)
      if (!ok) console.log(out.split('\n').filter(l => !/^PASS/.test(l)).slice(-25).join('\n'))
      resolve(ok)
    })
  })
}

let failed = 0
for (const name of pick) if (!(await run(name))) failed++
console.log(failed ? `\n${failed} of ${pick.length} test sets failed` : `\nAll ${pick.length} test sets passed`)
stop()
process.exit(failed ? 1 : 0)
