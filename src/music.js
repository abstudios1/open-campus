// ---------------------------------------------------------------------------
//  Background music: a calm, original anime-soundtrack-style tune.
//
//  The music is made live in the browser with Web Audio (piano arpeggios,
//  a string pad, a flute-like melody, bass and light drums). There are no
//  music files to download and nothing that needs a licence, and it never
//  repeats exactly.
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
const BPM = 84
const AHEAD = 0.35 // seconds of music scheduled ahead of time
const RESUME_MS = 3000 // after a call, wait this long before the music returns

// An original anime-soundtrack-style tune in D major: rolling piano
// arpeggios, a soft string pad, a gentle flute-like melody that is made up
// new for each section, light drums, and now and then a quiet part with only
// piano and strings. Chord progressions (MIDI note numbers), four bars each.
const CHORDS = [
  [ // Gmaj7, A, F#m7, Bm7 (IV V iii vi)
    {notes: [55, 59, 62, 66], bass: 43}, {notes: [57, 61, 64, 69], bass: 45},
    {notes: [54, 57, 61, 64], bass: 42}, {notes: [59, 62, 66, 69], bass: 47},
  ],
  [ // G, A, D, Bm (IV V I vi)
    {notes: [55, 59, 62, 67], bass: 43}, {notes: [57, 61, 64, 69], bass: 45},
    {notes: [57, 62, 64, 66], bass: 38}, {notes: [59, 62, 66, 71], bass: 47},
  ],
  [ // Bm, G, D, A (vi IV I V)
    {notes: [59, 62, 66, 71], bass: 47}, {notes: [55, 59, 62, 67], bass: 43},
    {notes: [57, 62, 64, 66], bass: 38}, {notes: [57, 61, 64, 69], bass: 45},
  ],
  [ // Em7, F#m7, Gmaj7, A (ii iii IV V)
    {notes: [52, 55, 59, 62], bass: 40}, {notes: [54, 57, 61, 64], bass: 42},
    {notes: [55, 59, 62, 66], bass: 43}, {notes: [57, 61, 64, 67], bass: 45},
  ],
]
// D major scale, high register, for the melody
const SCALE = [74, 76, 78, 79, 81, 83, 85, 86, 88]
// melody rhythms for one bar: [start, length] in eighth notes
const RHYTHMS = [
  [[0, 3], [3, 1], [4, 2], [6, 2]],
  [[0, 2], [2, 2], [4, 4]],
  [[0, 1], [1, 1], [2, 2], [4, 3], [7, 1]],
  [[0, 4], [4, 2], [6, 2]],
  [[0, 6], [6, 1], [7, 1]],
  [[2, 2], [4, 2], [6, 2]],
]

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
    const cg = ctx.createGain(); cg.gain.value = 0.015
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

  // soft string pad: three slightly detuned saw waves, slow swell
  function strings(m, t, dur, level) {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(level, t + 0.9)
    g.gain.setValueAtTime(level, t + dur)
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.1)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; lp.Q.value = 0.4
    lp.connect(g); g.connect(bus); g.connect(verb)
    for (const d of [-6, 0, 6]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d
      o.connect(lp); o.start(t); o.stop(t + dur + 1.2)
    }
  }

  // flute-like melody voice with a little vibrato
  function flute(m, t, dur, level) {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(level, t + 0.06)
    g.gain.setValueAtTime(level * 0.85, t + Math.max(0.07, dur - 0.08))
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.25)
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m)
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = hz(m) * 2
    const g2 = ctx.createGain(); g2.gain.value = 0.08
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2
    const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(hz(m) * 0.006, t + 0.4)
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency)
    o.connect(g); o2.connect(g2); g2.connect(g)
    g.connect(bus); g.connect(verb)
    const end = t + dur + 0.3
    for (const x of [o, o2, lfo]) { x.start(t); x.stop(end) }
  }

  // a new four-bar melody for a section: chord tones on strong beats,
  // small steps in between, so it sings instead of jumping around
  function makePhrase(chords) {
    let at = 2 + Math.floor(Math.random() * 4) // index in SCALE
    return chords.map((ch, bar) => {
      const r = pick(RHYTHMS)
      const tones = SCALE.map((m, i) => [m, i]).filter(([m]) => ch.notes.some(n => (n - m) % 12 === 0))
      return r.map(([st, len], k) => {
        if (k === 0 || st === 4) {
          // land on the nearest chord tone
          let best = tones[0]
          for (const tn of tones) if (Math.abs(tn[1] - at) < Math.abs(best[1] - at)) best = tn
          at = best[1]
        } else {
          at = Math.max(0, Math.min(SCALE.length - 1, at + pick([-2, -1, -1, 1, 1, 2])))
        }
        // the last note of the phrase rests on the chord's root
        if (bar === 3 && k === r.length - 1) {
          const root = tones.find(([m]) => (m - ch.bass) % 12 === 0)
          if (root) at = root[1]
        }
        return {st, len, m: SCALE[at]}
      })
    })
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

  // Song form, in sections of four bars: a new melody, the same melody
  // again, and every few sections a quiet part with only piano and strings.
  let section = 0, phrase = null, quiet = false

  function newSection() {
    if (section % 2 === 0) prog = Math.floor(Math.random() * CHORDS.length)
    quiet = section % 6 === 5
    if (section % 2 === 0 || !phrase) phrase = makePhrase(CHORDS[prog])
    section++
  }

  // one beat of music, starting at time t
  function playBeat(t) {
    const spb = 60 / BPM
    const e8 = spb / 2
    if (beat % 16 === 0) newSection()
    const bar = Math.floor(beat / 4) % 4
    const inBar = beat % 4
    const chord = CHORDS[prog][bar]

    // rolling piano arpeggio: two eighth notes per beat
    const arp = [chord.bass + 12, ...chord.notes]
    const order = [0, 2, 3, 4, 3, 2, 3, 1]
    for (let k = 0; k < 2; k++) {
      const i = order[inBar * 2 + k]
      piano(arp[i], t + k * e8 + rand(0, 0.008), e8 * 2.2, k === 0 && inBar === 0 ? 0.05 : 0.035)
    }
    if (inBar === 0) {
      chord.notes.forEach(m => strings(m, t, spb * 3.7, quiet ? 0.018 : 0.012))
      bass(chord.bass, t, spb * 1.8)
    }
    if (inBar === 2) bass(chord.bass, t, spb * 1.6)

    // light drums, left out in the quiet part
    if (!quiet) {
      if (inBar === 0 || inBar === 2) kick(t)
      if (inBar === 1 || inBar === 3) hiss(t, 'bandpass', 2400, 0.05, 0.12)
      hiss(t, 'highpass', 8000, 0.018, 0.04)
      hiss(t + e8, 'highpass', 8000, 0.012, 0.035)
    }

    // the melody (skipped in the quiet part)
    if (!quiet && phrase) {
      for (const n of phrase[bar]) {
        const st = n.st - inBar * 2
        if (st === 0 || st === 1) flute(n.m, t + st * e8, n.len * e8 * 0.95, 0.05)
      }
    }

    beat++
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
        // carry on where the tune stopped (it pauses for every call)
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
