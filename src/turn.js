// Relay servers (TURN): how a call gets through when two people can't connect
// directly, for example phones on mobile data or strict office Wi-Fi. The
// relay only passes the encrypted call along and can't listen in. Calls that
// can connect directly never touch it.
//
// Three optional sources in config.js:
//   turnServers         a fixed list with a login
//   turnCredentialsUrl  an address that answers with fresh logins (a JSON list
//                       of iceServers), e.g. your own Metered account
//   turnSharedSecret    {urls, secret, hours}: the login is made right here in
//                       the browser from a shared secret. This is the "TURN
//                       REST API" scheme that coturn (use-auth-secret) and
//                       Metered's free public Open Relay understand, so it
//                       needs no account and no server. Used when
//                       turnCredentialsUrl is empty or gives nothing.
//
// Switches in the page address: ?turn=off (direct connections only),
// ?turnurl=... (another logins address), ?turn=on (also use the relay while an
// automated test drives the browser; tests normally stay off the internet).

const KEY = 'oc-turn'
const FRESH_MS = 6 * 3600e3
let fetched = null // {at, url, list}

const isTurn = s => !!s && [].concat(s.urls || []).some(u => /^turns?:/i.test(u))

// Logins from an address, fetched once per tab and refreshed every 6 hours.
async function fromUrl(url) {
  const fresh = c => c && c.url === url && Date.now() - c.at < FRESH_MS && Array.isArray(c.list)
  if (!fresh(fetched)) {
    try { fetched = JSON.parse(sessionStorage.getItem(KEY)) } catch {}
  }
  if (fresh(fetched)) return fetched.list
  try {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 5000)
    const res = await fetch(url, {signal: ctl.signal, cache: 'no-store'})
    clearTimeout(t)
    const body = await res.json()
    const list = (Array.isArray(body) ? body : body?.iceServers || []).filter(isTurn)
    if (!list.length) throw new Error('no TURN servers in the answer')
    fetched = {at: Date.now(), url, list}
    try { sessionStorage.setItem(KEY, JSON.stringify(fetched)) } catch {}
    return list
  } catch (err) {
    console.warn('[network] could not get TURN logins', err?.message || err)
    return []
  }
}

// A login made from a shared secret: the name is "<when it expires, in unix
// seconds>:<random id>" and the password is base64(HMAC-SHA1(secret, name)).
// The server checks the password with the same secret, so nothing is fetched.
export async function secretLogin(secret, hours = 24, now = Date.now()) {
  const username = `${Math.floor(now / 1000) + Math.round(hours * 3600)}:oc${Math.random().toString(36).slice(2, 10)}`
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), {name: 'HMAC', hash: 'SHA-1'}, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(username)))
  return {username, credential: btoa(String.fromCharCode(...sig))}
}

// The relay servers to hand to every call connection right now ([] = none).
export async function turnServers(config) {
  const q = new URLSearchParams(location.search)
  const mode = q.get('turn')
  if (mode === 'off') return []
  const out = (config.turnServers || []).filter(isTurn)
  const testUrl = q.get('turnurl')
  // Automated tests stay off the internet unless they ask for the relay.
  const auto = navigator.webdriver && mode !== 'on'
  if (auto && !testUrl) return out
  const url = testUrl || config.turnCredentialsUrl
  const got = url ? await fromUrl(url) : []
  out.push(...got)
  const ss = config.turnSharedSecret
  if (!got.length && !auto && ss?.secret && ss.urls?.length && globalThis.crypto?.subtle) {
    try {
      out.push({urls: ss.urls, ...(await secretLogin(ss.secret, ss.hours || 24))})
    } catch (err) {
      console.warn('[network] could not make a TURN login', err?.message || err)
    }
  }
  return out
}
