// ---------------------------------------------------------------------------
//  Saying why the microphone does not work, and how to fix it
//
//  A blocked permission, a computer with no microphone, another app holding
//  it, or an app's built-in browser that cannot use one: each of these used to
//  leave the person in the office with a red microphone button and not a word
//  of why, while the people next to them heard nothing. This shows what is
//  wrong in plain words, with the steps for the device in hand and a
//  "Try again" button.
//
//  main.js decides when to open it (a press on the microphone button while
//  there is no microphone) and tells the people nearby.
// ---------------------------------------------------------------------------

import './mic-help.css'

export const MIC_PROBLEMS = ['blocked', 'system', 'none', 'busy', 'unsupported']

/** What kind of failure a getUserMedia error is. */
export function micProblemOf(err) {
  const n = String(err?.name || '')
  if (/NotAllowed|PermissionDenied|Security/i.test(n)) return /system/i.test(String(err?.message || '')) ? 'system' : 'blocked'
  if (/NotFound|DevicesNotFound|Overconstrained/i.test(n)) return 'none'
  if (/NotReadable|TrackStart|Abort/i.test(n)) return 'busy'
  return 'blocked'
}

/** Finishes the sentence "NAME's microphone is …" for the people next to them. */
export function micShort(problem) {
  return {
    blocked: 'blocked in their browser', system: 'blocked on their device', none: 'missing (their device has none)',
    busy: 'held by another app on their device', unsupported: 'not available in the browser they opened'
  }[problem] || 'not working'
}

/** Which device and browser this is, for the steps. */
export function deviceKind(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints || 0) {
  const os = /Android/i.test(ua) ? 'android'
    : /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1) ? 'ios'
      : /Windows/i.test(ua) ? 'windows'
        : /Macintosh|Mac OS X/i.test(ua) ? 'mac' : 'other'
  const browser = /Edg(e|A|iOS)?\//.test(ua) ? 'edge'
    : /SamsungBrowser/.test(ua) ? 'samsung'
      : /Firefox|FxiOS/.test(ua) ? 'firefox'
        : /CriOS|Chrome/.test(ua) ? 'chrome'
          : /Safari/.test(ua) ? 'safari' : 'other'
  // An app's built-in browser (a link opened inside a chat or a feed) usually
  // cannot use the microphone at all.
  const inApp = /; wv\)|FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|musical_ly|LinkedInApp|KAKAOTALK/i.test(ua) ||
    (os === 'ios' && !/Safari\//.test(ua))
  return {os, browser, inApp}
}

const BROWSER_NAME = {chrome: 'Chrome', edge: 'Edge', samsung: 'Samsung Internet', firefox: 'Firefox', safari: 'Safari', other: 'your browser'}

/**
 * The words for one problem on one kind of device:
 * {title, why, steps: [text], link: {href, text} | null, copy: bool}
 */
export function micWords(problem, kind = deviceKind()) {
  const {os, browser, inApp} = kind
  const phone = os === 'android' || os === 'ios'
  const tap = phone ? 'Tap' : 'Click'
  const again = 'Come back here and press Try again.'
  const name = BROWSER_NAME[browser] || 'your browser'

  if (problem === 'unsupported' || (inApp && (problem === 'blocked' || problem === 'system'))) {
    const real = os === 'ios' ? 'Safari' : 'Chrome'
    return {
      title: 'This browser cannot use the microphone',
      why: inApp
        ? 'You opened Open Campus inside another app. Its built-in browser cannot use the microphone, so nobody can hear you.'
        : 'This browser is too old or too limited to use the microphone, so nobody can hear you.',
      steps: inApp
        ? [os === 'ios' ? 'Tap the share or compass button and choose "Open in Safari".' : 'Tap the three dots at the top and choose "Open in Chrome".',
          `Or copy the link below and paste it into ${real}.`]
        : ['Copy the link below.', 'Open it in a current Chrome, Edge or Safari.'],
      link: null, copy: true
    }
  }

  if (problem === 'none') {
    return {
      title: 'No microphone found',
      why: 'This device has no microphone the browser can use, so nobody can hear you. You can still hear the others.',
      steps: ['Plug in a headset, earphones with a microphone, or a webcam.', 'Press Try again.'],
      link: os === 'windows' ? {href: 'ms-settings:privacy-microphone', text: 'One is plugged in? Check that Windows allows it'} : null,
      copy: false
    }
  }

  if (problem === 'busy') {
    return {
      title: 'Another app is using the microphone',
      why: 'The browser found a microphone but could not open it, so nobody can hear you.',
      steps: ['Close other apps and tabs that use it: a phone call, WhatsApp, Zoom, Teams, a recorder.', 'Press Try again.'],
      link: os === 'windows' ? {href: 'ms-settings:privacy-microphone', text: 'Nothing else is using it? Check that Windows allows it'} : null,
      copy: false
    }
  }

  if (problem === 'system') {
    const steps = os === 'windows' ? ['Open Windows Settings, then Privacy & security, then Microphone.', 'Switch on "Microphone access" and "Let desktop apps access your microphone".', again]
      : os === 'mac' ? ['Open System Settings, then Privacy & Security, then Microphone.', `Switch it on for ${name}.`, `Close ${name} fully, open it again and come back.`]
        : os === 'android' ? [`Open the phone's Settings, then Apps, then ${name}, then Permissions.`, 'Tap Microphone and allow it.', again]
          : os === 'ios' ? [`Open the Settings app and find ${name} in the list.`, 'Switch Microphone on.', again]
            : ['Open your system settings and allow the browser to use the microphone.', again]
    return {
      title: phone ? 'Your phone is blocking the microphone' : 'Your computer is blocking the microphone',
      why: `${phone ? 'The phone' : 'The computer'} does not let ${name} use the microphone, so nobody can hear you.`,
      steps,
      link: os === 'windows' ? {href: 'ms-settings:privacy-microphone', text: 'Open the Windows microphone settings'} : null,
      copy: false
    }
  }

  // blocked in the browser, for this site
  let steps
  if (os === 'ios' && browser === 'safari') {
    steps = ['Tap the button at the left of the address bar (it shows AA or a small page).', 'Tap Website Settings, then Microphone, then Allow.', again]
  } else if (os === 'ios') {
    steps = [`Open the Settings app and find ${name} in the list.`, 'Switch Microphone on.', again]
  } else if (browser === 'firefox') {
    steps = [`${tap} the crossed-out microphone at the left of the address bar.`, 'Remove "Blocked" next to Microphone.', again]
  } else if (browser === 'safari') {
    steps = ['In the Safari menu choose Settings for This Website.', 'Next to Microphone choose Allow.', again]
  } else if (os === 'android') {
    steps = ['Tap the small icon at the left of the address bar (a lock or two sliders).', 'Tap Permissions, then Microphone, then Allow.', again]
  } else {
    steps = ['Click the small icon at the left of the address bar (a lock or two sliders).', 'Switch Microphone on.', 'Press Try again. If the browser asks to reload the page, do that.']
  }
  return {
    title: 'Your microphone is blocked',
    why: `${name[0].toUpperCase() + name.slice(1)} was told not to let Open Campus use the microphone, so nobody can hear you.`,
    steps,
    link: os === 'windows' ? {href: 'ms-settings:privacy-microphone', text: 'Already allowed there? Check the Windows microphone settings'}
      : null,
    copy: false
  }
}

/**
 * createMicHelp({retry})
 * retry(): asks the browser for the microphone again and resolves with the
 * problem that is left ('' when the microphone works).
 * Returns {open(problem), close(), isOpen}.
 */
export function createMicHelp({retry}) {
  const el = document.createElement('div')
  el.id = 'mic-help'
  el.hidden = true
  el.innerHTML = `
    <div class="mh-card" role="dialog" aria-modal="true" aria-labelledby="mh-title">
      <div class="mh-icon"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/><path d="M4 4l16 16"/></svg></div>
      <h3 id="mh-title"></h3>
      <p class="mh-why"></p>
      <ol class="mh-steps"></ol>
      <a class="mh-link" hidden></a>
      <p class="mh-result" aria-live="polite"></p>
      <div class="mh-btns">
        <button type="button" class="mh-copy" hidden>Copy link</button>
        <button type="button" class="mh-close">Close</button>
        <button type="button" class="mh-retry">Try again</button>
      </div>
    </div>`
  document.body.append(el)
  const q = s => el.querySelector(s)
  // presses in the panel must not walk your character or reach the map
  for (const ev of ['mousedown', 'pointerdown', 'click', 'touchstart', 'keydown']) el.addEventListener(ev, e => e.stopPropagation())

  let closeTimer = 0
  function fill(problem) {
    const w = micWords(problem)
    q('#mh-title').textContent = w.title
    q('.mh-why').textContent = w.why
    q('.mh-steps').replaceChildren(...w.steps.map(s => Object.assign(document.createElement('li'), {textContent: s})))
    const a = q('.mh-link')
    a.hidden = !w.link
    if (w.link) { a.href = w.link.href; a.textContent = w.link.text }
    q('.mh-copy').hidden = !w.copy
    el.dataset.problem = problem
  }
  function close() {
    clearTimeout(closeTimer)
    el.hidden = true
  }
  q('.mh-close').onclick = close
  el.addEventListener('click', e => { if (e.target === el) close() })
  q('.mh-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      q('.mh-result').textContent = 'Link copied. Paste it into your browser.'
    } catch {
      q('.mh-result').textContent = location.href
    }
  }
  q('.mh-retry').onclick = async () => {
    const btn = q('.mh-retry')
    btn.disabled = true
    q('.mh-result').textContent = 'Asking the browser…'
    let left
    try { left = await retry() } catch { left = el.dataset.problem }
    btn.disabled = false
    if (!left) {
      q('.mh-result').textContent = 'It works now. People next to you can hear you.'
      el.classList.add('ok')
      closeTimer = setTimeout(close, 1800)
    } else {
      fill(left)
      q('.mh-result').textContent = 'Still not working. Follow the steps above, then press Try again.'
    }
  }

  return {
    open(problem) {
      clearTimeout(closeTimer)
      el.classList.remove('ok')
      q('.mh-result').textContent = ''
      fill(problem)
      el.hidden = false
    },
    close,
    get isOpen() { return !el.hidden }
  }
}
