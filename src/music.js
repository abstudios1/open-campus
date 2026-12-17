// ---------------------------------------------------------------------------
//  Study music: calm lo-fi music in the background.
//
//  The music is made live in the browser with Web Audio (soft electric piano
//  chords, a warm bass, quiet drums, a few slow melody notes and a little
//  record crackle). There are no music files to download and nothing that
//  needs a licence, and it never repeats exactly.
//
//  - A "Music" button at the top left turns it on and off; the choice and the
//    volume are remembered in this browser (localStorage).
//  - Browsers only allow sound after a tap or click, so it starts with the
//    "Join campus" press (or the first tap after that).
//  - It gets quieter by itself while someone is near you (duck()).
//  - It stops completely while your microphone is going out to someone
//    (pause()), and comes back a few seconds after. A phone or laptop speaker
//    would otherwise feed the music into the call: the browser's echo
//    cancelling does not cover it on phones, and the microphone's automatic
//    volume then turns it up as loud as a voice for the other person.
//  - When it is off or paused the audio engine is suspended, so it costs nothing.
//
//  To change the sound, change CHORDS, BPM or the voices below.
// ---------------------------------------------------------------------------

import './music.css'

const KEY_ON = 'oc-music'
const KEY_VOL = 'oc-music-vol'
const KEY_TIP = 'oc-music-tip' // the "music pauses in calls" note was shown
const BPM = 72
const SWING = 0.58 // share of a beat taken by the first of two eighth notes
const AHEAD = 0.35 // seconds of music scheduled ahead of time
const RESUME_MS = 3000 // after a call, wait this long before the music returns

// Chord progressions (MIDI note numbers), four bars each. bass = root note.
const CHORDS = [
  [ // Fmaj7, Em7, Dm7, Cmaj9
    {notes: [53, 57, 60, 64], bass: 41}, {notes: [52, 55, 59, 62], bass: 40},
    {notes: [50, 53, 57, 60], bass: 38}, {notes: [48, 55, 59, 62], bass: 36},
  ],
  [ // Dm9, G7sus, Cmaj7, Am7
    {notes: [50, 53, 57, 64], bass: 38}, {notes: [50, 53, 55, 60], bass: 43},
    {notes: [48, 52, 55, 59], bass: 36}, {notes: [45, 52, 55, 60], bass: 45},
  ],
  [ // Am7, Fmaj7, Cmaj7, G6
    {notes: [45, 52, 55, 60], bass: 45}, {notes: [53, 57, 60, 64], bass: 41},
    {notes: [48, 52, 55, 59], bass: 36}, {notes: [50, 52, 55, 59], bass: 43},
  ],
]
const MELODY = [72, 74, 76, 79, 81, 84] // C major pentatonic, one octave up

const hz = m => 440 * Math.pow(2, (m - 69) / 12)
const rand = (a, b) => a + Math.random() * (b - a)
const pick = a => a[Math.floor(Math.random() * a.length)]

const ICON = '<svg class="ic" viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path class="slash" d="M3 3l18 18"/></svg>'

export function createMusic({say} = {}) {
  // on unless turned off before; automated test browsers start with it off
  // so many test windows are not all making music at once
  const saved = localStorage.getItem(KEY_ON)
  let wanted = saved ? saved !== 'off' : !navigator.webdriver
  let volume = Number(localStorage.getItem(KEY_VOL) ?? 0.5)
  if (!(volume >= 0 && volume <= 1)) volume = 0.5
  let ducked = false
  let paused = false // our microphone is going out to someone: no music at all
  let started = false // the person has pressed something, so sound is allowed
  let resumeTimer = 0, sleepTimer = 0
  // should sound be coming out right now?
  const active = () => wanted && started && !paused

  let ctx = null, out, duckGain, bus, verb, noise, crackle = null
  let timer = 0, nextBeat = 0, beat = 0, prog = Math.floor(Math.random() * CHORDS.length)

  // ---- the button (top left, next to Help) ----
  const wrap = document.createElement('div')
  wrap.id = 'music-ctl'
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.id = 'btn-music'
  btn.className = 'help-btn'
  btn.innerHTML = ICON + '<span class="mlbl"></span>'
  const vol = document.createElement('input')
  vol.type = 'range'
  vol.min = 0; vol.max = 100; vol.step = 1
  vol.value = Math.round(volume * 100)
  vol.title = 'Music volume'
  vol.setAttribute('aria-label', 'Music volume')
  wrap.append(btn, vol)

  function paint() {
    const hold = wanted && paused
    btn.classList.toggle('off', !wanted)
    btn.classList.toggle('paused', hold)
    btn.querySelector('.mlbl').textContent = !wanted ? 'Music off' : hold ? 'Music paused' : 'Music on'
    btn.title = !wanted ? 'Play calm study music'
      : hold ? 'Paused while your microphone is on near someone, so the music stays out of the call. It comes back by itself. Press to turn it off.'
        : 'Stop the study music'
    btn.setAttribute('aria-pressed', String(wanted))
    vol.hidden = !wanted
  }
  paint()

  btn.onclick = e => {
    e.stopPropagation()
    wanted = !wanted
    localStorage.setItem(KEY_ON, wanted ? 'on' : 'off')
    started = true
    paint()
    apply()
  }
  vol.oninput = () => {
    volume = vol.value / 100
    localStorage.setItem(KEY_VOL, String(volume))
    setLevel()
  }
  // the slider is inside the map area: keep clicks from walking the avatar
  for (const ev of ['mousedown', 'pointerdown', 'click', 'touchstart']) vol.addEventListener(ev, e => e.stopPropagation())

  // ---- audio engine ----
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return false
    ctx = new AC()
    out = ctx.createGain()
    out.gain.value = 0
    duckGain = ctx.createGain()
    const warm = ctx.createBiquadFilter()
    warm.type = 'lowpass'; warm.frequency.value = 3200; warm.Q.value = 0.3
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -20; comp.ratio.value = 3
    bus = ctx.createGain()
    bus.connect(warm); warm.connect(comp); comp.connect(duckGain); duckGain.connect(out); out.connect(ctx.destination)

    // a soft room: decaying noise as the reverb's echo
    verb = ctx.createConvolver()
    const len = ctx.sampleRate * 2.6
    const ir = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
    }
    verb.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = 0.35
    verb.connect(wet); wet.connect(warm)

    // one second of white noise, reused by the drums
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const n = noise.getChannelData(0)
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1

    // record crackle: a few quiet clicks, looped
    const cl = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const c = cl.getChannelData(0)
    for (let i = 0; i < c.length; i++) if (Math.random() < 0.0006) c[i] = (Math.random() * 2 - 1) * rand(0.2, 1)
    crackle = ctx.createBufferSource()
    crackle.buffer = cl; crackle.loop = true
    const cg = ctx.createGain(); cg.gain.value = 0.05
    const chp = ctx.createBiquadFilter(); chp.type = 'highpass'; chp.frequency.value = 1500
    crackle.connect(chp); chp.connect(cg); cg.connect(bus)
    crackle.start()
    return true
  }

  function setLevel(slow) {
    if (!ctx) return
    const t = ctx.currentTime
    const on = wanted && !paused
    const target = on ? 0.6 * volume * volume + 0.0001 : 0.0001
    const len = slow ? 2.5 : 0.25
    out.gain.cancelScheduledValues(t)
    out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), t)
    out.gain.exponentialRampToValueAtTime(target, t + len)
    if (!on) out.gain.setValueAtTime(0, t + len) // then really nothing
    duckGain.gain.setTargetAtTime(ducked ? 0.35 : 1, t, 0.4)
  }

  // ---- voices ----
  function piano(m, t, dur, level, dest = bus) {
    const f = hz(m)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(level, t + 0.02)
    g.gain.exponentialRampToValueAtTime(level * 0.35, t + 0.9)
    g.gain.setTargetAtTime(0.0001, t + dur, 0.35)
    const a = ctx.createOscillator(); a.type = 'sine'; a.frequency.value = f
    const b = ctx.createOscillator(); b.type = 'sine'; b.frequency.value = f * 2.001
    const bg = ctx.createGain(); bg.gain.value = 0.18
    a.connect(g); b.connect(bg); bg.connect(g)
    g.connect(dest); g.connect(verb)
    const end = t + dur + 2
    a.start(t); b.start(t); a.stop(end); b.stop(end)
  }

  function bass(m, t, dur) {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.03)
    g.gain.setTargetAtTime(0.0001, t + dur, 0.12)
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380
    o.connect(lp); lp.connect(g); g.connect(bus)
    o.start(t); o.stop(t + dur + 1)
  }

  function kick(t) {
    const o = ctx.createOscillator(); o.type = 'sine'
    o.frequency.setValueAtTime(110, t)
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.5, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
    o.connect(g); g.connect(bus)
    o.start(t); o.stop(t + 0.35)
  }

  function hiss(t, type, freq, level, len) {
    const s = ctx.createBufferSource(); s.buffer = noise
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.8
    const g = ctx.createGain()
    g.gain.setValueAtTime(level, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    s.connect(f); f.connect(g); g.connect(bus)
    s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02)
  }

  // one beat of music, starting at time t
  function playBeat(t) {
    const spb = 60 / BPM
    const bar = Math.floor(beat / 4) % 4
    const inBar = beat % 4
    const chord = CHORDS[prog][bar]

    if (inBar === 0) {
      // chord, gently strummed, held for the bar
      chord.notes.forEach((m, i) => piano(m, t + i * 0.025 + rand(0, 0.01), spb * 3.6, 0.06))
      bass(chord.bass, t, spb * 1.6)
    }
    if (inBar === 2) {
      bass(chord.bass + (Math.random() < 0.3 ? 7 : 0), t, spb * 1.2)
      if (Math.random() < 0.4) chord.notes.slice(1).forEach((m, i) => piano(m, t + spb * SWING * 2 + i * 0.02, spb * 1.2, 0.035))
    }
    // drums: kick on 1 and the "and" of 3, soft snare on 2 and 4, quiet hats
    if (inBar === 0) kick(t)
    if (inBar === 2 && Math.random() < 0.8) kick(t + spb * SWING * 2 * 0.5 + spb * 0.5)
    if (inBar === 1 || inBar === 3) hiss(t, 'bandpass', 1900, 0.09, 0.16)
    hiss(t, 'highpass', 7500, 0.025, 0.05)
    if (Math.random() < 0.85) hiss(t + spb * SWING, 'highpass', 7500, 0.015, 0.04)

    // a slow, sparse melody
    if (Math.random() < 0.32) piano(pick(MELODY), t + (Math.random() < 0.5 ? 0 : spb * SWING), spb * rand(1, 2.5), 0.04)

    beat++
    if (beat % 16 === 0) prog = Math.random() < 0.5 ? prog : Math.floor(Math.random() * CHORDS.length)
  }

  function tick() {
    if (!ctx || ctx.state !== 'running') return
    const spb = 60 / BPM
    if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.05
    while (nextBeat < ctx.currentTime + AHEAD) {
      playBeat(nextBeat)
      nextBeat += spb
    }
  }

  async function apply() {
    if (!started) return
    if (active()) {
      if (!ctx && !build()) return
      clearTimeout(sleepTimer)
      try { await ctx.resume() } catch {}
      if (!active()) return apply() // switched off or paused while waking up
      if (ctx.state !== 'running') return // the browser wants a tap first: onTap tries again
      if (!timer) {
        nextBeat = ctx.currentTime + 0.1
        timer = setInterval(tick, 60)
        tick()
      }
      setLevel(true)
    } else if (ctx) {
      setLevel()
      clearInterval(timer); timer = 0
      // let it fade, then stop the engine so it uses nothing
      clearTimeout(sleepTimer)
      sleepTimer = setTimeout(() => { if (!active() && ctx.state === 'running') ctx.suspend() }, 400)
    }
  }

  // Browsers allow sound only after a tap: start on the first one, and if the
  // browser ever refuses to wake the music up by itself, the next tap does it.
  const onTap = () => {
    if (!wrap.isConnected) return
    if (!started) { started = true; apply() } else if (active() && (!ctx || ctx.state !== 'running')) apply()
  }

  return {
    /** Put the button on screen. Call when the person joins (a click). */
    mount(parent) {
      parent.append(wrap)
      addEventListener('pointerdown', onTap, true)
      addEventListener('keydown', onTap, true)
    },
    /** Call from the join click so music can start straight away. */
    start() { started = true; apply() },
    /** Quieter while someone is near you. */
    duck(on) {
      on = !!on
      if (on === ducked) return
      ducked = on
      if (ctx && active()) setLevel()
    },
    /**
     * No music at all while our microphone is going out to someone (see the
     * top of this file). It stops at once and returns a few seconds after.
     */
    pause(on) {
      on = !!on
      if (on) {
        clearTimeout(resumeTimer); resumeTimer = 0
        if (paused) return
        paused = true
        paint()
        apply()
        // say why, the first time it happens in this browser
        if (wanted && started && say && !localStorage.getItem(KEY_TIP)) {
          localStorage.setItem(KEY_TIP, '1')
          say('Music pauses while your microphone is on near someone, so it stays out of the call. Mute your mic to keep listening.', 7000)
        }
      } else if (paused && !resumeTimer) {
        resumeTimer = setTimeout(() => { resumeTimer = 0; paused = false; paint(); apply() }, RESUME_MS)
      }
    },
    get on() { return wanted },
    get paused() { return paused },
    /** Loudness right now, 0..1 (used by the automated test). */
    level() {
      if (!ctx || ctx.state !== 'running') return 0
      if (!this._an) { this._an = ctx.createAnalyser(); out.connect(this._an) }
      const d = new Float32Array(this._an.fftSize)
      this._an.getFloatTimeDomainData(d)
      return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length)
    },
    get playing() { return !!ctx && ctx.state === 'running' && !!timer },
  }
}
