// ---------------------------------------------------------------------------
//  Upload a company logo from inside the app (the picture button in the
//  toolbar). The logo appears on the sign above the company's building.
//
//  - Who may upload is set in config.js (`logoUpload`): 'members' (people who
//    picked that company in the lobby), 'everyone' or 'nobody'.
//  - The picture is shrunk to a small square in the browser, then
//    shared at once with everyone in the same place (peer to peer),
//    kept in your browser, and saved on the same free public relays as the
//    team attendance record (encrypted with the campus key), so everyone who
//    opens the site later sees it too. No server, no cost.
//  - The newest upload for a company wins. "Remove" goes back to the logo in
//    config.js, or to the company's initials.
//  Everything for this feature lives in this file plus logo.css.
// ---------------------------------------------------------------------------
import './logo.css'
import config from './config.js'
import {setUploadedLogo} from './render.js'
import {generateSecretKey, finalizeEvent} from 'nostr-tools/pure'
import {SimplePool} from 'nostr-tools/pool'

const KIND = 30078
const DEFAULT_RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://nostr.mom']
const SIZE = 128 // logos are stored as SIZE x SIZE pictures
const MAX_CHARS = 30000 // biggest stored picture (as text); public relays refuse big messages

const $ = s => document.querySelector(s)
const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}
const enc = new TextEncoder()
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
const unhex = h => Uint8Array.from(h.match(/../g).map(b => parseInt(b, 16)))
const sha256 = async s => crypto.subtle.digest('SHA-256', enc.encode(s))
function b64(u8) {
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000))
  return btoa(s)
}
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))

const rule = () => config.logoUpload ?? 'members'
const company = id => config.companies.find(c => c.id === id)

/** Which companies `myCompany` may set the logo of. */
function allowed(myCompany) {
  if (rule() === 'everyone') return config.companies
  if (rule() === 'members') return config.companies.filter(c => c.id === myCompany)
  return []
}

// Only small raster pictures made by this app are accepted from others.
const validLogo = v => v === '' || (typeof v === 'string' && v.length <= MAX_CHARS && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v))

function clean(rec) {
  if (!rec || typeof rec !== 'object' || !company(rec.c) || !validLogo(rec.logo)) return null
  const at = Number(rec.at)
  if (!Number.isFinite(at) || at > Date.now() + 5 * 60000) return null
  return {c: rec.c, logo: rec.logo, at, by: String(rec.by || '').slice(0, 40)}
}

/** Shrinks any picture file to a SIZE x SIZE square (transparent padding). */
async function shrink(file) {
  if (!/^image\//.test(file.type)) throw new Error('Please pick a picture file (PNG, JPG, SVG or WebP).')
  if (file.size > 10 * 1024 * 1024) throw new Error('That picture is over 10 MB. Please pick a smaller one.')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    let w = img.naturalWidth || SIZE
    let h = img.naturalHeight || SIZE
    for (const size of [SIZE, 96, 72]) {
      const c = document.createElement('canvas')
      c.width = c.height = size
      const ctx = c.getContext('2d')
      const k = Math.min(size / w, size / h)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k)
      for (const [type, q] of [['image/webp', 0.9], ['image/png'], ['image/webp', 0.7]]) {
        const out = c.toDataURL(type, q)
        if (out.startsWith(`data:${type}`) && out.length <= MAX_CHARS) return out
      }
    }
    throw new Error('That picture is too detailed to store. Try a simpler version of the logo.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ---------------------------------------------------------------------------
export function createLogos({campusId, me, toast, onRepaint}) {
  const storeKey = `oc-logos:${campusId}`
  let store = {} // company id -> {c, logo, at, by}
  try { store = JSON.parse(localStorage.getItem(storeKey)) || {} } catch {}
  if (typeof store !== 'object' || Array.isArray(store)) store = {}
  const save = () => { try { localStorage.setItem(storeKey, JSON.stringify(store)) } catch {} }

  function apply(rec) {
    rec = clean(rec)
    if (!rec || rule() === 'nobody') return false
    const cur = store[rec.c]
    if (cur && cur.at >= rec.at) return false
    store[rec.c] = rec
    save()
    setUploadedLogo(rec.c, rec.logo || null)
    onRepaint()
    if (!panel.hidden) render()
    return true
  }
  // show what we saved last time straight away
  if (rule() !== 'nobody') for (const rec of Object.values(store)) if (clean(rec)) setUploadedLogo(rec.c, rec.logo || null)

  // --- peer to peer: share with people in the same place ---------------------
  let action = null
  function attach(room) {
    action = room.makeAction('logo')
    action.onMessage(data => apply(data))
  }
  function peerReady(userId) {
    if (!action) return
    for (const rec of Object.values(store)) action.send(rec, {target: userId}).catch(() => {})
  }

  // --- free public relays, so people who arrive later see it too -------------
  let cloud = null
  async function startCloud() {
    if (rule() === 'nobody') return
    try {
      const extra = new URLSearchParams(location.search).getAll('attrelay')
      const list = extra.length ? extra : config.attendanceRelays?.length ? config.attendanceRelays : DEFAULT_RELAYS
      const urls = [...new Set(list.filter(u => /^wss?:\/\//.test(u)))]
      const tag = hex(await sha256(`open-campus-logo|${config.appId}|${campusId}`)).slice(0, 32)
      const aes = await crypto.subtle.importKey('raw', await sha256(`oc-logo|${config.appId}|${campusId}|${config.campusPassword || ''}`), 'AES-GCM', false, ['encrypt', 'decrypt'])
      let k = null
      try { k = localStorage.getItem('oc-logo-key') } catch {}
      if (!k || !/^[0-9a-f]{64}$/.test(k)) {
        k = hex(generateSecretKey())
        try { localStorage.setItem('oc-logo-key', k) } catch {}
      }
      const sk = unhex(k)
      const pool = new SimplePool()
      pool.subscribeMany(urls, {kinds: [KIND], '#t': [tag], limit: 500}, {
        onevent: async ev => {
          if (ev.content.length > MAX_CHARS * 2) return
          try {
            const [iv, ct] = String(ev.content).split('.')
            const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(iv)}, aes, unb64(ct))
            apply(JSON.parse(new TextDecoder().decode(pt)))
          } catch {} // another campus or wrong password
        },
        maxWait: 8000
      })
      cloud = {
        async publish(rec) {
          const iv = crypto.getRandomValues(new Uint8Array(12))
          const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, aes, enc.encode(JSON.stringify(rec))))
          const ev = finalizeEvent({
            kind: KIND, created_at: Math.floor(rec.at / 1000),
            tags: [['d', `${tag}:${rec.c}`], ['t', tag]],
            content: b64(iv) + '.' + b64(ct)
          }, sk)
          const results = await Promise.allSettled(pool.publish(urls, ev, {maxWait: 8000}))
          return results.filter(r => r.status === 'fulfilled').length
        }
      }
    } catch (err) {
      console.warn('Shared logos unavailable', err)
    }
  }

  async function share(rec) {
    apply(rec)
    action?.send(rec).catch(() => {})
    setStatus('Saving for everyone…')
    let ok = 0
    try { ok = cloud ? await cloud.publish(rec) : 0 } catch {}
    setStatus(ok ? 'Saved. Everyone sees it now, and people who come later too.' : 'Shared with people here now. Saving for later visitors failed; try again later.')
  }

  // --- the panel -------------------------------------------------------------
  const btn = el('button', 'round')
  btn.id = 'btn-logo'
  btn.title = 'Company logo'
  btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>'
  btn.onclick = () => (panel.hidden ? open() : close())
  if (rule() === 'nobody') btn.hidden = true
  const toolbar = $('#toolbar')
  const anchor = $('#btn-away')
  if (anchor?.parentNode === toolbar) toolbar.insertBefore(btn, anchor)
  else toolbar?.append(btn)

  const panel = el('div')
  panel.id = 'logo-panel'
  panel.hidden = true
  $('#app')?.append(panel)
  const file = el('input')
  file.type = 'file'
  file.accept = 'image/png,image/jpeg,image/webp,image/svg+xml,image/gif'
  file.hidden = true
  document.body.append(file)

  let target = ''
  let statusText = ''
  function setStatus(t) {
    statusText = t
    const s = panel.querySelector('.lg-status')
    if (s) s.textContent = t
  }

  function render() {
    const list = allowed(me.company)
    if (!list.some(c => c.id === target)) target = list[0]?.id || ''
    panel.replaceChildren()
    const head = el('div', 'lg-head')
    head.append(el('div', 'lg-title', 'Company logo'))
    const x = el('button', 'lg-x', '✕')
    x.title = 'Close'
    x.onclick = close
    head.append(x)
    panel.append(head)

    if (!list.length) {
      panel.append(el('div', 'lg-hint', rule() === 'members'
        ? 'Only people from a company can change its logo. Pick your company in the lobby (Leave, then join again) to upload one.'
        : 'Uploading logos is turned off.'))
      return
    }
    if (list.length > 1) {
      const sel = el('select', 'lg-select')
      for (const c of list) {
        const o = el('option', null, c.name)
        o.value = c.id
        sel.append(o)
      }
      sel.value = target
      sel.onchange = () => { target = sel.value; render() }
      panel.append(sel)
    }
    const c = company(target)
    const rec = store[target]
    const current = rec?.logo || c.logo || ''
    const row = el('div', 'lg-row')
    const prev = el('div', 'lg-preview')
    prev.style.borderColor = c.color
    if (current) {
      const img = el('img')
      img.src = current
      img.alt = `${c.name} logo`
      prev.append(img)
    } else {
      prev.append(el('span', null, c.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()))
      prev.style.color = c.color
    }
    const info = el('div', 'lg-info')
    info.append(el('div', 'lg-name', c.name))
    info.append(el('div', 'lg-hint', rec?.logo ? `Uploaded${rec.by ? ' by ' + rec.by : ''}, ${new Date(rec.at).toLocaleDateString()}` : current ? 'Logo from the site settings' : 'No logo yet: the sign shows initials'))
    row.append(prev, info)
    panel.append(row)

    const acts = el('div', 'lg-acts')
    const up = el('button', 'lg-up', current ? 'Upload a new logo' : 'Upload logo')
    up.onclick = () => { file.value = ''; file.click() }
    acts.append(up)
    if (rec?.logo) {
      const rm = el('button', 'lg-rm', 'Remove')
      rm.title = 'Go back to the logo in the site settings, or the initials'
      rm.onclick = () => share({c: target, logo: '', at: Date.now(), by: me.name})
      acts.append(rm)
    }
    panel.append(acts)
    panel.append(el('div', 'lg-hint', 'A square picture with a plain or see-through background looks best. Everyone on the campus sees it on the sign above your building.'))
    panel.append(el('div', 'lg-status', statusText))
  }

  file.onchange = async () => {
    const f = file.files?.[0]
    if (!f || !target) return
    const id = target
    try {
      setStatus('Preparing picture…')
      const logo = await shrink(f)
      await share({c: id, logo, at: Date.now(), by: me.name})
      toast(`New logo for ${company(id).name} is up`)
    } catch (err) {
      setStatus(err.message || 'Could not read that picture.')
    }
  }

  function open() {
    statusText = ''
    render()
    panel.hidden = false
    btn.classList.add('active')
  }
  function close() {
    panel.hidden = true
    btn.classList.remove('active')
  }

  return {attach, peerReady, startCloud, open, close, uploaded: () => ({...store})}
}
