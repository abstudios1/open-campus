// Wandering zombies test: 5 zombies appear, walk slowly, stay on open floor
// (never in walls or private rooms), never block people, and are off with
// ?zombies=off. Saves pictures to /tmp/zombies-*.png.
//   npm run relay  /  npm run build && npx vite preview  /  node scripts/test-zombies.cjs
const {chromium} = require('playwright')
const URL_BASE = process.env.URL || 'http://localhost:4173/'
const base = `${URL_BASE}?campus=zombie-${Date.now()}&relay=ws://localhost:8787&plaza=city&hq=large&only=none&attrelay=ws://localhost:1`
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failures = 0
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failures++ }

;(async () => {
  const browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-sandbox']})
  const errors = []
  async function join(name, extra, scale = 1) {
    const ctx = await browser.newContext({permissions: ['camera', 'microphone'], viewport: {width: 1400, height: 860}, deviceScaleFactor: scale})
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    await page.goto(base + extra)
    await page.fill('#in-name', name)
    await page.click('#join-btn')
    await page.waitForSelector('#app:not([hidden])')
    return page
  }
  const zs = (p, m) => p.evaluate(m => {
    const map = window.__campus.maps[m || window.__campus.me.map]
    return window.__campus.zombiesOn(map).map(z => ({...z, bad: !Number.isInteger(z.rx) || !Number.isInteger(z.ry) ? false : (map.grid[z.ry][z.rx] === '#')}))
  }, m)
  const a = await join('Ana', '&zombies=now', 2)
  const b = await join('Ben', '&zombies=now')
  await sleep(2500)
  const m = await a.evaluate(() => window.__campus.me.map)
  const z1 = await zs(a)
  check(z1.length === 5, `5 zombies on the ${m} (got ${z1.length})`)
  const z1b = await zs(b)
  check(JSON.stringify(z1.map(z => [Math.round(z.rx), Math.round(z.ry)])) === JSON.stringify(z1b.map(z => [Math.round(z.rx), Math.round(z.ry)])), 'two people see the zombies in the same spots')

  // they stay on open, non-private tiles all along their walk
  const ok = await a.evaluate(async () => {
    const C = window.__campus
    for (const id of [C.me.map, 'hq']) {
      const map = C.maps[id]
      for (let t = Date.now(); t < Date.now() + 90000; t += 250) {
        for (const z of C.zombiesOn(map, t)) {
          for (const [x, y] of [[Math.floor(z.rx), Math.floor(z.ry)], [Math.ceil(z.rx), Math.ceil(z.ry)]]) {
            const zone = map.zones.find(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h)
            if (map.grid[y][x] === '#' || map.solid?.has(y * map.w + x) || zone?.private) return `${id} ${x},${y}`
          }
        }
      }
    }
    return 'ok'
  })
  check(ok === 'ok', `zombies keep to open floor and stay out of private rooms (${ok})`)

  // slow shambling: a little movement over 3 s, but much slower than walking
  // Sampled every half second: with ?zombies=now a fresh group of zombies
  // replaces the old one every few seconds, so a jump of more than 2 tiles
  // between samples is a new zombie, not walking, and isn't counted.
  let prev = await zs(a)
  const moved = prev.map(() => 0)
  for (let s = 0; s < 6; s++) {
    await sleep(500)
    const cur = await zs(a)
    for (const z of cur) {
      const p = prev.find(q => q.id === z.id)
      const d = p ? Math.abs(z.rx - p.rx) + Math.abs(z.ry - p.ry) : 0
      if (d <= 2 && z.id < moved.length) moved[z.id] += d
    }
    prev = cur
  }
  check(moved.some(d => d >= 1) && moved.every(d => d <= 5), `zombies shamble slowly (tiles in 3 s: ${moved.map(d => d.toFixed(1)).join(', ')})`)

  // they do not block: walk Ana straight onto a zombie's tile
  const z = (await zs(a))[0]
  const free = await a.evaluate(([x, y]) => { window.__campus.teleport(window.__campus.me.map, x, y); return [window.__campus.me.x, window.__campus.me.y] }, [Math.round(z.rx), Math.round(z.ry)])
  check(free[0] === Math.round(z.rx) && free[1] === Math.round(z.ry), 'people can stand on a zombie tile (no blocking)')

  // pictures: the city around a zombie, then the office
  await a.evaluate(() => window.__campus.teleport('plaza', 20, 20))
  await sleep(2500)
  const zp = await zs(a, 'plaza')
  check(zp.length === 5, `5 zombies in the city (got ${zp.length})`)
  await a.evaluate(([x, y]) => window.__campus.teleport('plaza', x, y), [Math.round(zp[0].rx), Math.round(zp[0].ry) + 2])
  await sleep(800)
  await a.screenshot({path: '/tmp/zombies-city.png'})
  await a.evaluate(() => window.__campus.teleport('hq', 10, 12))
  await sleep(3000)
  const zh = await zs(a, 'hq')
  check(zh.length === 5, `5 zombies in the main office too (got ${zh.length})`)
  await a.evaluate(([x, y]) => window.__campus.teleport('hq', x, y + 1), [Math.round(zh[0].rx), Math.round(zh[0].ry)])
  await sleep(600)
  await a.screenshot({path: '/tmp/zombies-office.png'})

  // off switch, and none outside a visit without ?zombies=now
  const c = await join('Cy', '&zombies=off')
  check((await zs(c)).length === 0, '?zombies=off hides them')
  const plain = await c.evaluate(() => {
    const C = window.__campus
    let seen = 0
    const t0 = Date.now()
    for (let t = t0; t < t0 + 3600000; t += 5000) if (C.zombiesOn(C.maps.hq, t).length) seen++
    return seen
  })
  check(plain === 0, 'with ?zombies=off none appear all hour')
  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await browser.close()
  console.log(failures ? `${failures} FAILED` : 'all passed')
  process.exit(failures ? 1 : 0)
})()
