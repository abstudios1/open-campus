// ---------------------------------------------------------------------------
//  Business news radio in the background (config.background = 'radio').
//
//  The station plays in TuneIn's own embed player (config.radio.embed), the
//  way TuneIn offers stations for websites, so nothing is copied or
//  re-broadcast and it costs nothing. People press the play button in the
//  small player under the Radio button.
//
//  - The Radio button turns the player on and off; the choice is remembered.
//  - Taking the player away is the only way to stop a TuneIn player from
//    outside, so "off" removes it. While your microphone is going out to
//    someone the player is removed too (the radio would otherwise be heard in
//    the call, see music.js), and it comes back a few seconds after the call;
//    then press play again.
//
//  It has the same methods as createMusic() so main.js can use either.
// ---------------------------------------------------------------------------

import './music.css'
import config from './config.js'

const KEY_ON = 'oc-radio'
const KEY_TIP = 'oc-radio-tip'
const RESUME_MS = 3000

const ICON = '<svg class="ic" viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l9-5"/><circle cx="15.5" cy="14" r="2.5"/><path d="M6.5 12.5h4M6.5 15.5h4"/><path class="slash" d="M3 3l18 18"/></svg>'

export function createRadio({say} = {}) {
  const st = config.radio || {}
  const saved = localStorage.getItem(KEY_ON)
  let wanted = saved ? saved !== 'off' : !navigator.webdriver
  let paused = false
  let started = false
  let resumeTimer = 0
  let afterBreak = false // the player was taken away for a call: ask to press play again

  const wrap = document.createElement('div')
  wrap.id = 'music-ctl'
  wrap.className = 'radio'
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.id = 'btn-music'
  btn.className = 'help-btn'
  btn.innerHTML = ICON + '<span class="mlbl"></span>'
  const box = document.createElement('div')
  box.id = 'radio-box'
  box.hidden = true
  box.innerHTML = '<div class="rb-head"><b></b><span></span></div><div class="rb-player"></div><div class="rb-msg"></div>'
  box.querySelector('b').textContent = st.name || 'Radio'
  box.querySelector('.rb-head span').textContent = st.note || ''
  wrap.append(btn, box)
  // clicks in the box must not walk your character
  for (const ev of ['mousedown', 'pointerdown', 'click', 'touchstart']) box.addEventListener(ev, e => e.stopPropagation())

  const showing = () => wanted && started && !paused

  function paint() {
    const hold = wanted && paused
    btn.classList.toggle('off', !wanted)
    btn.classList.toggle('paused', hold)
    btn.querySelector('.mlbl').textContent = !wanted ? 'Radio off' : hold ? 'Radio paused' : 'Radio on'
    btn.title = !wanted ? `Listen to ${st.name || 'the radio'}`
      : hold ? 'Paused while your microphone is on near someone, so the radio stays out of the call. It comes back by itself (press play again). Press to turn it off.'
        : 'Turn the radio off'
    btn.setAttribute('aria-pressed', String(wanted))
  }

  function apply() {
    const holder = box.querySelector('.rb-player')
    if (showing()) {
      if (!holder.firstChild) {
        const f = document.createElement('iframe')
        f.src = st.embed
        f.title = st.name || 'Radio'
        f.setAttribute('scrolling', 'no')
        f.setAttribute('frameborder', 'no')
        f.allow = 'autoplay; encrypted-media'
        holder.append(f)
      }
      box.querySelector('.rb-msg').textContent = afterBreak ? 'Paused for your call. Press ▶ to listen again' : 'Press ▶ in the player to listen'
      box.hidden = false
    } else {
      holder.replaceChildren() // removing the player is what stops the sound
      box.hidden = true
    }
  }
  paint()

  btn.onclick = e => {
    e.stopPropagation()
    wanted = !wanted
    localStorage.setItem(KEY_ON, wanted ? 'on' : 'off')
    started = true
    afterBreak = false
    paint()
    apply()
  }

  return {
    mount(parent) { parent.append(wrap); apply() },
    start() { started = true; apply() },
    duck() {}, // the player's own volume is used
    pause(on) {
      on = !!on
      if (on) {
        clearTimeout(resumeTimer); resumeTimer = 0
        if (paused) return
        if (showing()) afterBreak = true
        paused = true
        paint(); apply()
        if (wanted && started && say && !localStorage.getItem(KEY_TIP)) {
          localStorage.setItem(KEY_TIP, '1')
          say('The radio pauses while your microphone is on near someone, so it stays out of the call. Mute your mic to keep listening.', 7000)
        }
      } else if (paused && !resumeTimer) {
        resumeTimer = setTimeout(() => { resumeTimer = 0; paused = false; paint(); apply() }, RESUME_MS)
      }
    },
    get on() { return wanted },
    get paused() { return paused },
    level() { return 0 },
    /** the player is on screen (it plays once the person presses play) */
    get playing() { return !!box.querySelector('iframe') },
  }
}
