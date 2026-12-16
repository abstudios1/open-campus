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
//                       REST API" scheme of coturn (use-auth-secret), for a
//                       relay you host yourself. Used when turnCredentialsUrl
//                       is empty or gives nothing.
//
// Switches in the page address: ?turn=off (direct connections only),
// ?ice=relay (relay only, see net.js). For tests: ?turnurl=... (another logins
// address), ?turnsecret=secret@turn:host:port (a shared-secret relay), and
// ?turn=on (use the relay from config.js even while an automated test drives
// the browser; tests normally stay off the internet).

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
  // Automated tests stay off the internet: they only get what they ask for in
  // the page address, unless they say ?turn=on.
  const auto = navigator.webdriver && mode !== 'on'
  const testUrl = q.get('turnurl')
  const testSecret = /^([^@]+)@(turns?:.+)$/i.exec(q.get('turnsecret') || '') // secret@turn:host:port
  const out = auto ? [] : (config.turnServers || []).filter(isTurn)
  const url = testUrl || (auto ? '' : config.turnCredentialsUrl)
  const got = url ? await fromUrl(url) : []
  out.push(...got)
  const ss = testSecret ? {urls: [testSecret[2]], secret: testSecret[1]} : auto || got.length ? null : config.turnSharedSecret
  if (ss?.secret && ss.urls?.length && globalThis.crypto?.subtle) {
    try {
      out.push({urls: ss.urls, ...(await secretLogin(ss.secret, ss.hours || 24))})
    } catch (err) {
      console.warn('[network] could not make a TURN login', err?.message || err)
    }
  }
  return out
}
