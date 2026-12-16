// Thought bubble: a short note each person can show above their avatar
// ("Working on the Q1 report", "Open to chat"...). It travels inside the
// 'profile' user state, so people who arrive later see it too, and it needs
// no server. Kept on this device for the rest of the day; cleared on check out.
//
// Everything about how it looks is in drawThought() (render.js) and
// thought.css, so a restyle only needs to touch those.

import './thought.css'

export const THOUGHT_MAX = 60
const KEY = 'oc-thought'
const QUICK = ['Focusing, please don’t disturb', 'Open to chat', 'In a meeting', 'On a break', 'Need help']

export function cleanThought(v) {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, THOUGHT_MAX) : ''
}

const today = () => new Date().toDateString()

export function loadThought() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    return s && s.day === today() ? cleanThought(s.text) : ''
  } catch { return '' }
}

/**
 * Adds the bubble button to the toolbar and the small editor above it.
 * opts: { me, onChange(), toast(text) }. Sets me.thought.
 */
export function initThought({me, onChange, toast}) {
  me.thought = loadThought()

  const btn = document.createElement('button')
  btn.id = 'btn-thought'
  btn.className = 'round'
  btn.title = 'Thought bubble: show a short note above you'
  btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M5 5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-8l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01"/></svg>'
  const away = document.getElementById('btn-away')
  away.parentNode.insertBefore(btn, away)

  const box = document.createElement('form')
  box.id = 'thought-box'
  box.hidden = true
  box.innerHTML = `
    <label for="thought-in">What's on your mind?</label>
    <div class="row">
      <input id="thought-in" maxlength="${THOUGHT_MAX}" placeholder="e.g. Working on the sales deck" autocomplete="off">
      <span class="count"></span>
    </div>
    <div class="quick"></div>
    <div class="actions">
      <button type="button" class="clear">Clear</button>
      <button type="submit" class="save">Show above me</button>
    </div>`
  document.getElementById('toolbar').parentNode.append(box)
  const input = box.querySelector('input')
  const count = box.querySelector('.count')
  for (const q of QUICK) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = q
    b.onclick = () => { input.value = q; updateCount(); input.focus() }
    box.querySelector('.quick').append(b)
  }
  const updateCount = () => { count.textContent = `${input.value.length}/${THOUGHT_MAX}` }
  input.oninput = updateCount

  function set(text, quiet) {
    me.thought = cleanThought(text)
    try { localStorage.setItem(KEY, JSON.stringify({text: me.thought, day: today()})) } catch {}
    btn.classList.toggle('active', !!me.thought)
    onChange()
    if (!quiet) toast(me.thought ? 'Your thought bubble is showing' : 'Thought bubble cleared')
  }
  const open = show => {
    box.hidden = !show
    if (show) { input.value = me.thought; updateCount(); input.focus(); input.select() }
  }

  btn.onclick = () => open(box.hidden)
  box.onsubmit = e => { e.preventDefault(); set(input.value); open(false) }
  box.querySelector('.clear').onclick = () => { set(''); open(false) }
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); open(false) } })
  document.addEventListener('mousedown', e => { if (!box.hidden && !box.contains(e.target) && !btn.contains(e.target)) open(false) })
  // checking out for the day clears the bubble
  addEventListener('oc:attendance', e => { if (e.detail === 'out' && me.thought) set('', true) })

  btn.classList.toggle('active', !!me.thought)
  return {open: () => open(true), set}
}
