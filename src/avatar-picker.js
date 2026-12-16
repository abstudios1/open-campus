// ---------------------------------------------------------------------------
//  Choose your character: a grid of the avatars in avatars.js plus a skin
//  tone row. Shown on the join screen and from "More → Change my avatar".
//
//  The previews are drawn with the same drawAvatar() the map uses, so they
//  always match whatever character art the app has.
// ---------------------------------------------------------------------------
import './avatar-picker.css'
import {AVATARS, SKIN_TONES, isAvatarId, isSkin, DEFAULT_AVATAR} from './avatars.js'
import {drawAvatar, TILE} from './render.js'

const W = 60
const H = 66
const el = (tag, cls, html) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  return e
}

// Draw one character into a small canvas (feet near the bottom, no name tag).
function paint(canvas, me, id, now, moving) {
  const dpr = Math.min(2, devicePixelRatio || 1)
  if (canvas.width !== W * dpr) { canvas.width = W * dpr; canvas.height = H * dpr }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const z = 1.25
  ctx.translate(W / 2, H - 6)
  ctx.scale(z, z)
  ctx.translate(-TILE / 2, -(TILE - 3))
  drawAvatar(ctx, {
    name: me.name || 'You', avatar: id, skin: me.skin, color: me.color,
    rx: 0, ry: 0, dir: 'down', moving
  }, now, {noTag: true})
}

// me: the shared "me" object (avatar, skin, color, name).
// onChange(): called after a pick; the caller saves and shares it.
export function createAvatarPicker({me, onChange}) {
  if (!isAvatarId(me.avatar)) me.avatar = DEFAULT_AVATAR
  const views = new Set()
  let raf = 0

  function tick(now) {
    raf = 0
    let any = false
    for (const v of views) {
      if (!v.root.isConnected || v.root.offsetParent === null) continue
      any = true
      for (const [id, c] of v.canvases) paint(c, me, id, now, id === me.avatar)
    }
    if (any) raf = requestAnimationFrame(tick)
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick) }

  function refresh() {
    for (const v of views) {
      for (const b of v.root.querySelectorAll('.av-opt')) {
        const on = b.dataset.id === me.avatar
        b.classList.toggle('sel', on)
        b.setAttribute('aria-checked', on)
      }
      for (const b of v.root.querySelectorAll('.av-skin button')) {
        const on = b.dataset.skin === 'auto' ? !isSkin(me.skin) : +b.dataset.skin === me.skin
        b.classList.toggle('sel', on)
        b.setAttribute('aria-checked', on)
      }
    }
    wake()
  }
  function pick(fn) { fn(); refresh(); onChange?.() }

  // Builds a picker inside `box` (an element). Several can exist at once.
  function mount(box) {
    box.innerHTML = ''
    const root = el('div', 'av-picker')
    const grid = el('div', 'av-grid')
    grid.setAttribute('role', 'radiogroup')
    grid.setAttribute('aria-label', 'Avatar')
    const canvases = new Map()
    for (const a of AVATARS) {
      const b = el('button', 'av-opt')
      b.type = 'button'
      b.dataset.id = a.id
      b.title = a.name
      b.setAttribute('role', 'radio')
      const c = el('canvas')
      c.style.width = W + 'px'
      c.style.height = H + 'px'
      canvases.set(a.id, c)
      b.append(c, el('span', 'av-name', a.name))
      b.onclick = () => pick(() => { me.avatar = a.id })
      grid.append(b)
    }
    const skins = el('div', 'av-skin')
    skins.setAttribute('role', 'radiogroup')
    skins.setAttribute('aria-label', 'Skin tone')
    skins.append(el('span', 'av-label', 'Skin tone'))
    SKIN_TONES.forEach((t, i) => {
      const b = el('button')
      b.type = 'button'
      b.dataset.skin = i
      b.style.background = t
      b.title = `Skin tone ${i + 1}`
      b.setAttribute('role', 'radio')
      b.onclick = () => pick(() => { me.skin = i })
      skins.append(b)
    })
    const auto = el('button', 'auto', 'Auto')
    auto.type = 'button'
    auto.dataset.skin = 'auto'
    auto.title = 'Picked from your name'
    auto.onclick = () => pick(() => { me.skin = null })
    skins.append(auto)
    root.append(grid, skins)
    box.append(root)
    const v = {root, canvases}
    views.add(v)
    for (const [id, c] of canvases) paint(c, me, id, performance.now(), false)
    refresh()
    return v
  }

  // In-app window, opened from the More menu.
  let panel = null
  function openPanel() {
    if (!panel) {
      panel = el('div', 'av-panel')
      panel.id = 'avatar-panel'
      panel.setAttribute('role', 'dialog')
      panel.setAttribute('aria-label', 'Change my avatar')
      const head = el('div', 'av-head', '<b>Choose your avatar</b><span>Everyone sees your pick right away.</span>')
      const x = el('button', 'av-close', '×')
      x.type = 'button'
      x.title = 'Close'
      x.onclick = closePanel
      head.append(x)
      const body = el('div')
      panel.append(head, body)
      document.getElementById('app')?.append(panel)
      mount(body)
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel && !panel.hidden) closePanel() })
    }
    panel.hidden = false
    btn.classList.add('active')
    refresh()
  }
  function closePanel() {
    if (panel) panel.hidden = true
    btn.classList.remove('active')
  }

  const btn = el('button', 'round', '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.4-7 8-7s7 2.5 8 7"/></svg>')
  btn.id = 'btn-avatar'
  btn.title = 'Change my avatar'
  btn.onclick = () => (panel && !panel.hidden ? closePanel() : openPanel())
  const toolbar = document.getElementById('toolbar')
  const anchor = document.getElementById('btn-away')
  if (anchor?.parentNode === toolbar) toolbar.insertBefore(btn, anchor)
  else toolbar?.append(btn)

  return {mount, refresh, open: openPanel, close: closePanel}
}
