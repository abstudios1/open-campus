// ---------------------------------------------------------------------------
//  New version check.
//
//  GitHub Pages lets browsers keep a copy of the page for up to 10 minutes,
//  and an open tab keeps running the old version forever. So now and then we
//  ask the server for the page (skipping every cache) and compare the name
//  of its main script, which changes with every release. If it changed:
//    - on the join screen the page simply reloads itself;
//    - inside the office a small "New version ready" bar offers a refresh,
//      so nobody is thrown out of a call.
//  Costs one small request every few minutes; nothing to set up.
// ---------------------------------------------------------------------------

const EVERY_MS = 3 * 60 * 1000

function scriptOf(html) {
  const m = /<script[^>]+type="module"[^>]+src="([^"]+)"/.exec(html)
  return m ? m[1].replace(/^.*\//, '') : null
}

export function watchForUpdates() {
  const mine = [...document.querySelectorAll('script[type="module"][src]')].map(s => s.src.replace(/^.*\//, ''))[0]
  if (!mine || import.meta.env?.DEV) return
  let shown = false
  let busy = false

  async function check() {
    if (busy || shown) return
    busy = true
    try {
      const url = new URL(location.href)
      url.search = ''
      url.hash = ''
      url.searchParams.set('v', Date.now())
      const res = await fetch(url, {cache: 'no-store'})
      if (!res.ok) return
      const latest = scriptOf(await res.text())
      if (latest && latest !== mine) newVersion()
    } catch {} finally { busy = false }
  }

  function newVersion() {
    const inApp = document.getElementById('app') && !document.getElementById('app').hidden
    if (!inApp) { location.reload(); return }
    shown = true
    const bar = document.createElement('div')
    bar.id = 'update-bar'
    bar.setAttribute('role', 'status')
    bar.innerHTML = '<span>A new version of the office is ready.</span>'
    const b = document.createElement('button')
    b.textContent = 'Refresh now'
    b.onclick = () => location.reload()
    bar.append(b)
    Object.assign(bar.style, {
      position: 'fixed', top: '64px', left: '50%', transform: 'translateX(-50%)', zIndex: 60,
      display: 'flex', alignItems: 'center', gap: '12px', padding: '8px 8px 8px 16px',
      background: '#1f2335', color: '#fff', borderRadius: '999px', font: '600 13.5px Inter, system-ui, sans-serif',
      boxShadow: '0 8px 24px rgba(31,35,53,.25)'
    })
    Object.assign(b.style, {
      border: 0, borderRadius: '999px', padding: '7px 14px', background: '#5b6cff', color: '#fff',
      font: 'inherit', cursor: 'pointer'
    })
    document.body.append(bar)
  }

  setTimeout(check, 5000)
  setInterval(check, EVERY_MS)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
}
