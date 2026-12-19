// ---------------------------------------------------------------------------
//  Clear toolbar + first-time guide.
//
//  1. Every toolbar button gets a short text name under its icon, and the
//     buttons are sorted into groups: "your mic and camera", "work together",
//     "your day", and a "More" menu for things you use now and then
//     (decorate, company logo, away). Buttons made by other files
//     (whiteboard, check in, decorate, logo, thought bubble) are found by id
//     and moved into place, so those files need no changes.
//  2. A short guided tour shows where everything is. It opens by itself the
//     first time someone joins, and again from the Help button (or the ? key).
//
//  To rename a button, change LABELS. To change the tour, change STEPS.
// ---------------------------------------------------------------------------

import './guide.css'

// Button id -> its name under the icon. A function gets the button and
// returns the name for its current state (on / off).
const LABELS = {
  'btn-mic': b => (b.classList.contains('problem') ? 'Fix mic' : b.classList.contains('off') ? 'Mic off' : 'Mic on'),
  'btn-cam': b => (b.classList.contains('off') ? 'Camera off' : 'Camera on'),
  'btn-screen': b => (b.classList.contains('active') ? 'Stop sharing' : 'Share screen'),
  'btn-panel': () => 'Chat',
  'btn-react': () => 'React',
  'btn-board': () => 'Whiteboard',
  'btn-invite': () => 'Invite',
  'btn-thought': () => 'Thought',
  'btn-more': () => 'More',
  'btn-leave': () => 'Leave',
}

// What sits where in the toolbar, left to right. 'sep' is a thin divider.
const ORDER = [
  'btn-mic', 'btn-cam', 'btn-screen', 'sep',
  'btn-panel', 'react-wrap', 'btn-board', 'btn-invite', 'sep',
  'btn-attend', 'btn-thought', 'btn-more', 'sep',
  'btn-leave',
]

// Buttons that live in the "More" menu, with the name shown there.
const MORE = [
  {id: 'btn-avatar', label: 'Change my avatar', hint: 'Pick a character and skin tone'},
  {id: 'btn-dominoes', label: 'Play dominoes', hint: 'Challenge someone here to a game'},
  {id: 'btn-decor', label: 'Decorate this place', hint: 'Add plants, furniture and more'},
  {id: 'btn-logo', label: 'Company logo', hint: 'Put your logo on your building'},
  {id: 'btn-ideas', label: 'Style ideas', hint: 'Suggest a new look, see everyone’s ideas'},
  {id: 'btn-away', label: b => (b.classList.contains('active') ? "I'm back" : 'Set me as away'),
    hint: 'Pauses your mic and camera'},
]

// Phones show only Mic, Camera, Chat, React and More in the toolbar (see
// guide.css). These other buttons then appear at the top of the More menu,
// and Leave at its bottom; each menu entry presses the real button.
const PHONE_TOOLBAR = '(max-width: 600px)'
const PHONE_MORE = [
  {id: 'btn-attend', label: b => (/out/i.test(b.textContent) ? 'Check out' : 'Check in'), hint: 'Start or end your work day',
    icon: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>'},
  {id: 'btn-board', label: 'Whiteboard', hint: 'Draw and write together'},
  {id: 'btn-invite', label: 'Invite', hint: 'Copy a link to this place'},
  {id: 'btn-thought', label: 'Thought', hint: 'A short note above your head'},
]
const PHONE_LEAVE = {id: 'btn-leave', label: 'Leave', hint: 'Go back to the start screen'}

// The tour. `at` lists the things to point at (ids); none = centre of screen.
const STEPS = [
  {title: 'Welcome to Open Campus 👋',
    text: 'This is your office. You are the person with your name above them. <b>Move</b> with the arrow keys (or W A S D), or <b>click the floor</b> to walk there.<br><br><b>To talk to someone, walk up to them.</b> Their video appears at the top and you can hear each other. Walk away and the call ends by itself.'},
  {at: ['btn-mic', 'btn-cam', 'btn-screen'], title: 'Your mic and camera',
    text: 'Turn your <b>microphone</b> and <b>camera</b> on or off. Blue means on, red means off.<br><b>Share screen</b> shows your screen to the people near you.'},
  {at: ['btn-panel', 'react-wrap'], title: 'Chat and reactions',
    text: '<b>Chat</b> opens the side panel: write to everyone, to people nearby, or to one person. The <b>People</b> tab shows who is here; click a name to walk to them.<br><b>React</b> pops a quick emoji above your head, like 👋 or 👍.'},
  {at: ['btn-board'], title: 'Whiteboard',
    text: 'Draw and write together. In a meeting room everyone inside sees the same board. You can also walk up to a whiteboard on the map and press <b>X</b>.'},
  {at: ['btn-invite'], title: 'Invite people',
    text: 'Copies a link to this place. Send it to a colleague and they land right here.'},
  {at: ['btn-attend'], title: 'Check in for your day',
    text: 'Press <b>Check in</b> when you start work and <b>Check out</b> when you finish. The <b>Attendance</b> tab in the side panel shows your team’s record.'},
  {at: ['btn-thought'], title: 'Thought bubble',
    text: 'Show a short note above your head, like “In focus mode” or “Back at 3pm”, so people know what you are up to.'},
  {at: ['btn-more'], title: 'More',
    text: '<b>Change my avatar</b> (pick a character), <b>decorate this place</b>, upload your <b>company logo</b>, or <b>set yourself as away</b>.'},
  {at: ['btn-help', 'btn-music'], title: 'That’s it!',
    text: 'Press <b>Help</b> any time to see this guide again. The <b>Music / Radio</b> button next to Help turns the background sound on or off. <b>Leave</b> (the red button) takes you out of the office.'},
]

const SEEN_KEY = 'oc-guide-seen'
const $ = id => document.getElementById(id)
const el = (tag, cls, html) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  return e
}
const ICON = {
  more: '<svg class="ic" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>',
  help: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/></svg>',
}

// ---------------------------------------------------------------------------
//  Toolbar
// ---------------------------------------------------------------------------
function labelOf(b) {
  const f = LABELS[b.id]
  return f ? f(b) : ''
}

/** Gives a button its name under the icon (once), and keeps it up to date. */
function addLabel(b) {
  if (!b || !LABELS[b.id]) return
  // a button that already shows its name (the whiteboard) reuses that text
  let lbl = b.querySelector('.lbl') || [...b.children].find(c => c.tagName === 'SPAN' && !c.id && c.textContent.trim())
  if (!lbl) { lbl = el('span'); b.append(lbl) }
  lbl.className = 'lbl'
  const set = () => { const t = labelOf(b); if (lbl.textContent !== t) lbl.textContent = t }
  set()
  if (!b.dataset.labelled) {
    b.dataset.labelled = '1'
    b.classList.add('tb')
    // main.js resets className on mic/cam/screen; put our class back and update the name
    new MutationObserver(() => { if (!b.classList.contains('tb')) b.classList.add('tb'); set() })
      .observe(b, {attributes: true, attributeFilter: ['class']})
  }
}

function moreItem(b, spec) {
  if (b.dataset.inMenu) return
  b.dataset.inMenu = '1'
  // the menu shows its own name + hint: drop a button's own text label
  for (const t of [...b.children]) if (t.tagName === 'SPAN' && !t.className) t.remove()
  const name = el('span', 'mi-name')
  const hint = el('span', 'mi-hint', spec.hint)
  const text = el('span', 'mi-text')
  text.append(name, hint)
  b.append(text)
  const set = () => { name.textContent = typeof spec.label === 'function' ? spec.label(b) : spec.label }
  set()
  new MutationObserver(set).observe(b, {attributes: true, attributeFilter: ['class']})
}

export function initGuide() {
  const toolbar = $('toolbar')
  const app = $('app')
  if (!toolbar || !app) return {open() {}}

  // "More" button and its menu
  const more = el('button', 'round', ICON.more)
  more.id = 'btn-more'
  more.title = 'More: avatar, decorate, company logo, away'
  more.setAttribute('aria-haspopup', 'menu')
  const menu = el('div')
  menu.id = 'more-menu'
  menu.setAttribute('role', 'menu')
  menu.hidden = true
  app.append(menu)
  const placeMenu = () => {
    const r = more.getBoundingClientRect()
    const a = app.getBoundingClientRect()
    menu.style.left = Math.max(8, Math.min(r.left + r.width / 2 - a.left - 130, a.width - 268)) + 'px'
    menu.style.bottom = (a.bottom - r.top + 10) + 'px'
  }
  // phone-only entries that press a toolbar button hidden on phones
  const proxy = spec => {
    const b = el('button', 'phone-only')
    b.type = 'button'
    b.dataset.for = spec.id
    const name = el('span', 'mi-name')
    const text = el('span', 'mi-text')
    text.append(name, el('span', 'mi-hint', spec.hint))
    b.innerHTML = spec.icon || ''
    b.append(text)
    b.refresh = () => {
      const real = $(spec.id)
      b.hidden = !real
      if (!real) return
      if (!spec.icon && !b.querySelector('.ic')) { const ic = real.querySelector('svg'); if (ic) b.prepend(ic.cloneNode(true)) }
      name.textContent = typeof spec.label === 'function' ? spec.label(real) : spec.label
    }
    b.onclick = e => { e.stopPropagation(); openMenu(false); $(spec.id)?.click() }
    return b
  }
  const phoneItems = PHONE_MORE.map(proxy)
  const phoneLeave = proxy(PHONE_LEAVE)
  phoneLeave.classList.add('mi-leave')
  const openMenu = show => {
    if (show) [...phoneItems, phoneLeave].forEach(b => b.refresh())
    menu.hidden = !show
    more.classList.toggle('active', show)
    if (show) placeMenu()
  }
  more.onclick = e => { e.stopPropagation(); openMenu(menu.hidden) }
  menu.addEventListener('click', e => { if (e.target.closest('button')) openMenu(false) })
  document.addEventListener('mousedown', e => { if (!menu.hidden && !menu.contains(e.target) && !more.contains(e.target)) openMenu(false) })
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) openMenu(false) })
  addEventListener('resize', () => { if (!menu.hidden) placeMenu() })

  // Help button, top left next to the place name
  const help = el('button', 'help-btn', ICON.help + '<span>Help</span>')
  help.id = 'btn-help'
  help.title = 'Show the guide (?)'
  $('hud-top')?.append(help)

  // Put every button in its place. Runs again when another file adds a
  // button later (check in appears once you are connected).
  let busy = false
  function arrange() {
    if (busy) return
    busy = true
    let seps = [...toolbar.querySelectorAll(':scope > .sep')]
    const parts = []
    for (const id of ORDER) {
      if (id === 'sep') { parts.push(seps.shift() || el('span', 'sep')); continue }
      const node = id === 'btn-more' ? more : $(id)
      if (node) parts.push(node)
    }
    // anything we do not know about stays, just before Leave
    const known = new Set(parts)
    const extras = [...toolbar.children].filter(c => !known.has(c) && !c.classList.contains('sep') && !menu.contains(c))
    const leaveAt = parts.indexOf($('btn-leave'))
    if (extras.length) parts.splice(leaveAt < 0 ? parts.length : leaveAt - 1, 0, ...extras)
    for (const s of seps) s.remove() // spare dividers
    // drop dividers that would stand next to each other or at the ends
    const clean = parts.filter((p, i) => !(p.classList?.contains('sep') && (i === 0 || parts[i - 1]?.classList?.contains('sep'))))
    clean.forEach((p, i) => { if (toolbar.children[i] !== p) toolbar.insertBefore(p, toolbar.children[i] || null) })

    for (const spec of MORE) {
      const b = $(spec.id)
      if (b && b.parentNode !== menu) { menu.append(b); moreItem(b, spec) }
    }
    // order inside the menu
    for (const spec of MORE) { const b = $(spec.id); if (b) menu.append(b) }
    menu.prepend(...phoneItems)
    menu.append(phoneLeave)
    for (const id of Object.keys(LABELS)) addLabel(id === 'btn-more' ? more : $(id))
    const anyActive = () => MORE.some(s => $(s.id)?.classList.contains('active'))
    more.classList.toggle('has-active', anyActive())
    busy = false
  }
  // When the window is too narrow for the names, show icons only
  // (hovering a button still shows what it does).
  function fit() {
    toolbar.classList.remove('tight', 'compact', 'wrap')
    // phones: five buttons with their names, the rest are in More
    if (matchMedia(PHONE_TOOLBAR).matches) return
    const side = parseFloat(getComputedStyle(app).getPropertyValue('--side')) || 0
    const room = app.clientWidth - side - 24
    // a bit short of room: smaller buttons, names kept
    toolbar.classList.toggle('tight', toolbar.scrollWidth > room)
    toolbar.classList.toggle('compact', toolbar.scrollWidth > room)
    // phones: still too wide, so use two rows
    toolbar.classList.toggle('wrap', toolbar.scrollWidth > room)
  }
  arrange()
  fit()
  new MutationObserver(() => { arrange(); fit() }).observe(toolbar, {childList: true})
  new MutationObserver(fit).observe(app, {attributes: true, attributeFilter: ['class', 'hidden']})
  addEventListener('resize', fit)
  // show a dot on More while decorating / away / editing the logo
  new MutationObserver(() => more.classList.toggle('has-active', MORE.some(s => $(s.id)?.classList.contains('active'))))
    .observe(menu, {attributes: true, subtree: true, attributeFilter: ['class']})

  // the old keyboard line above the toolbar is replaced by the guide
  $('help')?.remove()

  // -------------------------------------------------------------------------
  //  The tour
  // -------------------------------------------------------------------------
  const layer = el('div')
  layer.id = 'guide'
  layer.hidden = true
  layer.innerHTML = `
    <div class="g-shade"></div>
    <div class="g-spot"></div>
    <div class="g-card" role="dialog" aria-modal="true" aria-labelledby="g-title">
      <div class="g-step"></div>
      <h3 id="g-title"></h3>
      <p class="g-text"></p>
      <div class="g-foot">
        <div class="g-dots"></div>
        <button type="button" class="g-skip">Skip</button>
        <button type="button" class="g-back">Back</button>
        <button type="button" class="g-next">Next</button>
      </div>
    </div>`
  app.append(layer)
  const card = layer.querySelector('.g-card')
  const spot = layer.querySelector('.g-spot')
  const dots = layer.querySelector('.g-dots')
  STEPS.forEach(() => dots.append(el('i')))
  let step = 0

  function targets(s) {
    return (s.at || []).map(id => $(id)).filter(n => n && n.offsetParent !== null)
  }
  function render() {
    const s = STEPS[step]
    layer.querySelector('.g-step').textContent = `Step ${step + 1} of ${STEPS.length}`
    layer.querySelector('#g-title').textContent = s.title
    layer.querySelector('.g-text').innerHTML = s.text
    layer.querySelector('.g-back').hidden = step === 0
    layer.querySelector('.g-skip').hidden = step === STEPS.length - 1
    layer.querySelector('.g-next').textContent = step === STEPS.length - 1 ? 'Got it' : step === 0 ? 'Show me around' : 'Next'
    ;[...dots.children].forEach((d, i) => d.classList.toggle('on', i === step))
    position()
    layer.querySelector('.g-next').focus({preventScroll: true})
  }
  function position() {
    const s = STEPS[step]
    const t = targets(s)
    const a = app.getBoundingClientRect()
    layer.classList.toggle('centred', !t.length)
    if (!t.length) { spot.hidden = true; card.style.cssText = ''; return }
    let L = Infinity, T = Infinity, R = -Infinity, B = -Infinity
    for (const n of t) {
      const r = n.getBoundingClientRect()
      L = Math.min(L, r.left); T = Math.min(T, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom)
    }
    const pad = 6
    spot.hidden = false
    Object.assign(spot.style, {left: L - a.left - pad + 'px', top: T - a.top - pad + 'px', width: R - L + pad * 2 + 'px', height: B - T + pad * 2 + 'px'})
    // card above the target if there is room (toolbar is at the bottom), else below
    const cw = card.offsetWidth, ch = card.offsetHeight
    const cx = Math.max(12, Math.min((L + R) / 2 - a.left - cw / 2, a.width - cw - 12))
    const above = T - a.top - pad - 16 - ch >= 8
    const cy = above ? T - a.top - pad - 16 - ch : B - a.top + pad + 16
    card.style.cssText = `left:${cx}px;top:${Math.min(cy, a.height - ch - 8)}px`
    card.dataset.side = above ? 'above' : 'below'
    card.style.setProperty('--arrow', ((L + R) / 2 - a.left - cx) + 'px')
  }
  function open(at = 0) {
    openMenu(false)
    step = at
    layer.hidden = false
    render()
  }
  function close() {
    layer.hidden = true
    try { localStorage.setItem(SEEN_KEY, '1') } catch {}
  }
  layer.querySelector('.g-next').onclick = () => (step < STEPS.length - 1 ? (step++, render()) : close())
  layer.querySelector('.g-back').onclick = () => { if (step > 0) { step--; render() } }
  layer.querySelector('.g-skip').onclick = close
  layer.querySelector('.g-shade').onclick = close
  // keys: arrows move through the tour, Esc closes it; keep them away from walking
  addEventListener('keydown', e => {
    if (layer.hidden) {
      if (e.key === '?' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) open()
      return
    }
    e.stopImmediatePropagation()
    if (e.key === 'Escape') { e.preventDefault(); close() }
    else if (e.key === 'ArrowRight') { e.preventDefault(); layer.querySelector('.g-next').click() }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); layer.querySelector('.g-back').click() }
  }, true)
  addEventListener('resize', () => { if (!layer.hidden) position() })
  help.onclick = () => open()

  return {
    open,
    /** Opens the tour the first time someone joins (not again after they close it). */
    firstTime() {
      let seen = false
      try { seen = localStorage.getItem(SEEN_KEY) === '1' } catch {}
      // ?guide=0 skips it; automated browser tests skip it unless ?guide=1
      const q = new URLSearchParams(location.search).get('guide')
      if (q === '0' || (navigator.webdriver && q !== '1')) seen = true
      if (!seen) setTimeout(() => open(), 700)
    },
  }
}
