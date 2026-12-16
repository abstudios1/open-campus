// Chat for Open Campus.
//
// Everything travels peer-to-peer over the same Trystero room as the rest of the
// app, so the chat costs nothing to run. Features:
//   - Public chat with three scopes (everyone / this office / nearby)
//   - Direct (private) messages with anyone online
//   - Replies, emoji reactions, editing and deleting your own messages
//   - @mentions with suggestions, highlighted when someone mentions you
//   - Unread counters per conversation, sound and desktop alerts
//   - Typing indicator, clickable links, image previews, simple formatting
//     (**bold**, *italic*, `code`)
//   - Sending images and files (up to 10 MB) straight to the other person
//   - Recent public messages shown to newcomers (asked from a peer) and kept
//     across a page reload on this device
//
// Wire format (action names are kept compatible with the first version so people
// on an older page still see plain messages):
//   'chat'      {id, text, scope, m, ts, reply?}           scope: all|map|near|dm
//   'chat-x'    {t:'react'|'edit'|'del'|'typing', ...}
//   'chat-file' binary + metadata {id, name, type, size, scope, m, ts, reply?}
//   'chat-hist' request -> up to 60 recent public ("everyone") messages

import './chat.css'

const MAX_TEXT = 1000
const MAX_FILE = 10 * 1024 * 1024
const KEEP = 300
const QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '😮', '🙏']
const EMOJI = ['😀', '😄', '😂', '🙂', '😉', '😍', '🤔', '😮', '😅', '😎', '🥳', '😴', '😢', '😡', '👍', '👎', '👏', '🙌', '🙏', '💪', '👋', '✋', '👀', '🔥', '✨', '🎉', '❤️', '💯', '✅', '❌', '⚠️', '❓', '☕', '🍕', '🚀', '📌', '📎', '💡', '📅', '⏰']
const SCOPE_LABEL = {all: '', map: 'office', near: 'nearby', dm: ''}
const ROOM = 'room'

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}
const fmtTime = ts => new Date(ts).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})
const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')

export function createChat({room, me, others, maps, campusId, showTab}) {
  const $ = s => document.querySelector(s)
  const box = $('#tab-chat')
  box.classList.add('cx')
  box.innerHTML = `
    <div class="cx-top">
      <div class="cx-convs"></div>
      <button type="button" class="cx-icon cx-bell" title="Sound and desktop alerts for direct messages and @mentions">🔔</button>
    </div>
    <div class="chat-scope">
      <label><input type="radio" name="scope" value="all" checked /> Everyone here</label>
      <label><input type="radio" name="scope" value="map" /> This office</label>
      <label><input type="radio" name="scope" value="near" /> Nearby</label>
    </div>
    <div class="cx-dmhead" hidden></div>
    <div id="messages"></div>
    <div class="cx-typing"></div>
    <div class="cx-bar" hidden><span></span><button type="button" class="cx-icon" title="Cancel">✕</button></div>
    <div class="cx-pop cx-mentions" hidden></div>
    <div class="cx-pop cx-emojis" hidden></div>
    <form id="chat-form">
      <button type="button" class="cx-icon cx-attach" title="Send a file or image">📎</button>
      <textarea id="chat-in" rows="1" placeholder="Message…" autocomplete="off" maxlength="${MAX_TEXT}"></textarea>
      <button type="button" class="cx-icon cx-emoji-btn" title="Emoji">😊</button>
      <button type="submit" class="cx-icon cx-send" title="Send">➤</button>
    </form>
    <input type="file" class="cx-file" hidden />
    <div class="cx-drop" hidden>Drop to send</div>`

  const q = s => box.querySelector(s)
  const list = q('#messages')
  const input = q('#chat-in')
  const convBar = q('.cx-convs')
  const scopeBar = q('.chat-scope')
  const dmHead = q('.cx-dmhead')
  const typingLine = q('.cx-typing')
  const bar = q('.cx-bar')
  const mentionPop = q('.cx-mentions')
  const emojiPop = q('.cx-emojis')
  const fileIn = q('.cx-file')
  const bell = q('.cx-bell')

  // The network room changes whenever you walk into another place (see
  // enterArea in main.js); attach() re-creates these for the new room.
  let chatA, xA, fileA, histA

  const msgs = new Map() // id -> message
  const convs = new Map() // key -> {key, userId, name, color, ids: [], unread, left}
  convs.set(ROOM, {key: ROOM, ids: [], unread: 0})
  let current = ROOM
  let replyTo = null // message
  let editing = null // message
  const typers = new Map() // `${conv}|${userId}` -> {name, until}
  let lastTypingSent = 0
  const prefKey = 'oc-chat-alerts'
  let alertsOn = localStorage.getItem(prefKey) !== 'off'
  const storeKey = 'oc-chat-' + campusId

  // ---------------------------------------------------------------- helpers
  const nameOf = userId => (userId === me.id ? me.name : others.get(userId)?.name) || 'Someone'
  const colorOf = userId => (userId === me.id ? me.color : others.get(userId)?.color) || '#888'
  const isDM = m => m.scope === 'dm'
  const convKeyOf = m => (isDM(m) ? 'dm:' + (m.from === me.id ? m.to : m.from) : ROOM)
  const chatVisible = () => !box.hidden
  const knownNames = () => [me.name, ...[...others.values()].map(o => o.name)].filter(Boolean)

  function ensureDM(userId) {
    const key = 'dm:' + userId
    if (!convs.has(key)) convs.set(key, {key, userId, ids: [], unread: 0})
    const c = convs.get(key)
    const o = others.get(userId)
    if (o?.name) { c.name = o.name; c.color = o.color }
    return c
  }

  function mentionsMe(text) {
    if (!me.name) return false
    return text.toLowerCase().includes('@' + me.name.toLowerCase())
  }

  // Turns message text into safe HTML with links, mentions and light formatting.
  function format(text) {
    const keep = []
    const hold = html => `\u0000${keep.push(html) - 1}\u0000`
    let s = esc(text)
    s = s.replace(/`([^`\n]+)`/g, (_, c) => hold(`<code>${c}</code>`))
    s = s.replace(/\bhttps?:\/\/[^\s<]+/g, url => {
      let tail = ''
      while (/[).,!?;:]$/.test(url) || url.endsWith('&#39;') || url.endsWith('&quot;')) {
        const cut = url.endsWith('&#39;') ? 5 : url.endsWith('&quot;') ? 6 : 1
        tail = url.slice(-cut) + tail
        url = url.slice(0, -cut)
      }
      return hold(`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`) + tail
    })
    const names = [...new Set(knownNames())].sort((a, b) => b.length - a.length)
    for (const n of names) {
      const safe = esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      s = s.replace(new RegExp('@' + safe + '(?![\\w])', 'gi'), m =>
        hold(`<span class="cx-at${n === me.name ? ' me' : ''}">${m}</span>`))
    }
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    s = s.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    s = s.replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?])/g, '$1<em>$2</em>')
    s = s.replace(/\n/g, '<br>')
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[i])
  }

  function imageLink(text) {
    const m = text.match(/\bhttps?:\/\/[^\s<>"']+\.(?:png|jpe?g|gif|webp)(?:\?[^\s<>"']*)?/i)
    return m ? m[0] : null
  }

  // ---------------------------------------------------------------- store
  function save() {
    try {
      const keepIds = convs.get(ROOM).ids.slice(-80)
      const out = keepIds.map(id => msgs.get(id)).filter(m => m && !m.deleted).map(m => ({
        id: m.id, from: m.from, name: m.name, color: m.color, text: m.text, ts: m.ts, scope: m.scope,
        where: m.where, reply: m.reply, file: m.file ? {name: m.file.name, size: m.file.size, type: m.file.type} : undefined
      }))
      localStorage.setItem(storeKey, JSON.stringify(out))
    } catch {}
  }
  let saveTimer
  const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 800) }

  function restore() {
    let saved = []
    try { saved = JSON.parse(localStorage.getItem(storeKey) || '[]') } catch {}
    if (!Array.isArray(saved) || !saved.length) return
    for (const m of saved) addHistory(m, true)
    sys('↑ Earlier messages')
  }

  // ---------------------------------------------------------------- model
  function add(m, {silent = false} = {}) {
    if (msgs.has(m.id)) return null
    m.reactions ||= {}
    msgs.set(m.id, m)
    const key = convKeyOf(m)
    const c = key === ROOM ? convs.get(ROOM) : ensureDM(isDM(m) && m.from === me.id ? m.to : m.from)
    c.ids.push(m.id)
    const overflow = c.ids.length > KEEP
    if (overflow) msgs.delete(c.ids.shift())
    if (key === current) {
      appendEl(render(m))
      if (overflow) list.firstElementChild?.remove()
    }
    const mine = m.from === me.id
    if (!mine && !silent) {
      const pinged = isDM(m) || mentionsMe(m.text || '')
      if (key !== current || !chatVisible() || document.hidden) {
        c.unread++
        if (pinged) c.ping = true
      }
      if (pinged) notify(m)
    }
    if (key === ROOM && !isDM(m) && !m.sys) saveSoon()
    drawConvs()
    return m
  }

  // Adds a message from history (newcomer catch-up or this device's storage).
  function addHistory(h, local = false) {
    if (!h || typeof h.id !== 'string' || msgs.has(h.id)) return
    const m = {
      id: h.id.slice(0, 40), from: str(h.from, 80), name: str(h.name, 40) || 'Someone', color: str(h.color, 20) || '#888',
      text: str(h.text, MAX_TEXT), ts: Number(h.ts) || Date.now(), scope: h.scope === 'all' ? 'all' : local ? (SCOPE_LABEL[h.scope] != null ? h.scope : 'all') : 'all',
      where: str(h.where, 60), history: true, reactions: {}
    }
    if (h.reply?.id) m.reply = {id: str(h.reply.id, 40), name: str(h.reply.name, 40), text: str(h.reply.text, 120)}
    if (h.file?.name) m.file = {name: str(h.file.name, 120), size: Number(h.file.size) || 0, type: str(h.file.type, 80), gone: true}
    if (m.scope === 'dm') return
    // keep the room in time order
    msgs.set(m.id, m)
    const c = convs.get(ROOM)
    let i = c.ids.length
    while (i > 0 && (msgs.get(c.ids[i - 1])?.ts || 0) > m.ts) i--
    c.ids.splice(i, 0, m.id)
    if (c.ids.length > KEEP) msgs.delete(c.ids.shift())
    if (current === ROOM) redraw()
  }

  function sys(text) {
    const m = {id: uid(), sys: true, text, ts: Date.now(), scope: 'all', from: ''}
    msgs.set(m.id, m)
    const c = convs.get(ROOM)
    c.ids.push(m.id)
    const overflow = c.ids.length > KEEP
    if (overflow) msgs.delete(c.ids.shift())
    if (current === ROOM) {
      appendEl(render(m))
      if (overflow) list.firstElementChild?.remove()
    }
  }

  // ---------------------------------------------------------------- view
  function render(m) {
    const wrap = el('div', 'msg')
    wrap.dataset.id = m.id
    if (m.sys) {
      wrap.classList.add('sys')
      wrap.textContent = m.text
      return wrap
    }
    const mine = m.from === me.id
    if (mine) wrap.classList.add('mine')
    if (m.history) wrap.classList.add('old')
    if (!mine && !m.deleted && mentionsMe(m.text || '')) wrap.classList.add('pinged')

    const head = el('div', 'cx-head')
    const who = el('b', null, mine ? me.name : (others.get(m.from)?.name || m.name))
    who.style.color = mine ? me.color : (others.get(m.from)?.color || m.color)
    if (!mine && others.has(m.from)) {
      who.classList.add('cx-who')
      who.title = 'Send a direct message'
      who.onclick = () => openDM(m.from)
    }
    head.append(who)
    const label = SCOPE_LABEL[m.scope]
    if (label) head.append(el('span', 'tag', `· ${label}${m.scope === 'map' && m.where && !mine ? ' (' + m.where + ')' : ''}`))
    head.append(el('span', 'cx-time', fmtTime(m.ts)))
    if (m.edited && !m.deleted) head.append(el('span', 'cx-time', '(edited)'))
    wrap.append(head)

    if (m.reply && !m.deleted) {
      const qt = el('div', 'cx-quote')
      const orig = msgs.get(m.reply.id)
      const qText = orig?.deleted ? 'Message deleted' : (m.reply.text || '📎 file').replace(/\*\*|`/g, '')
      qt.append(el('b', null, m.reply.name + ' '), document.createTextNode(qText))
      qt.onclick = () => {
        const target = list.querySelector(`[data-id="${CSS.escape(m.reply.id)}"]`)
        if (target) { target.scrollIntoView({block: 'center', behavior: 'smooth'}); flash(target) }
      }
      wrap.append(qt)
    }

    if (m.deleted) {
      wrap.append(el('div', 'cx-body cx-deleted', 'Message deleted'))
      return wrap
    }

    if (m.text) {
      const body = el('div', 'cx-body')
      body.innerHTML = format(m.text)
      wrap.append(body)
      const img = imageLink(m.text)
      if (img) {
        const a = el('a', 'cx-img')
        a.href = img
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
        const im = el('img')
        im.loading = 'lazy'
        im.referrerPolicy = 'no-referrer'
        im.src = img
        im.alt = ''
        im.onerror = () => a.remove()
        a.append(im)
        wrap.append(a)
      }
    }

    if (m.file) wrap.append(renderFile(m))

    const reacts = Object.entries(m.reactions).filter(([, s]) => s.size)
    if (reacts.length) {
      const r = el('div', 'cx-reacts')
      for (const [e, users] of reacts) {
        const b = el('button', 'cx-react' + (users.has(me.id) ? ' on' : ''), `${e} ${users.size}`)
        b.type = 'button'
        b.title = [...users].map(nameOf).join(', ')
        b.onclick = () => react(m, e)
        r.append(b)
      }
      wrap.append(r)
    }

    if (!m.history || m.scope !== 'dm') {
      const act = el('div', 'cx-actions')
      const btn = (t, title, fn) => {
        const b = el('button', null, t)
        b.type = 'button'
        b.title = title
        b.onclick = e => { e.stopPropagation(); fn(e) }
        act.append(b)
      }
      if (!m.history) {
        for (const e of QUICK_REACTIONS.slice(0, 3)) btn(e, 'React ' + e, () => react(m, e))
        btn('＋', 'More reactions', e => pickReaction(m, e.currentTarget))
      }
      btn('↩', 'Reply', () => startReply(m))
      if (mine && !m.history) {
        if (m.text) btn('✏️', 'Edit', () => startEdit(m))
        btn('🗑', 'Delete', () => { if (confirm('Delete this message for everyone?')) remove(m) })
      }
      wrap.append(act)
    }
    return wrap
  }

  function renderFile(m) {
    const f = m.file
    const card = el('div', 'cx-filecard')
    if (f.gone) {
      card.append(el('span', null, `📎 ${f.name} (${fmtSize(f.size)}), only available to people who were here`))
      card.classList.add('gone')
      return card
    }
    if (f.url && /^image\//.test(f.type)) {
      const a = el('a', 'cx-img')
      a.href = f.url
      a.target = '_blank'
      const im = el('img')
      im.src = f.url
      im.alt = f.name
      a.append(im)
      card.append(a)
    }
    const row = el('div', 'cx-filerow')
    row.append(el('span', 'cx-fname', '📎 ' + f.name), el('span', 'cx-time', fmtSize(f.size)))
    if (f.url) {
      const dl = el('a', 'cx-dl', 'Download')
      dl.href = f.url
      dl.download = f.name
      row.append(dl)
    } else if (f.progress != null) {
      row.append(el('span', 'cx-time', f.failed ? 'not sent' : Math.round(f.progress * 100) + '%'))
    }
    card.append(row)
    return card
  }

  function appendEl(node) {
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60
    list.append(node)
    if (atBottom) list.scrollTop = list.scrollHeight
  }

  function rerender(m) {
    const old = list.querySelector(`[data-id="${CSS.escape(m.id)}"]`)
    if (old) old.replaceWith(render(m))
    if (m.deleted) {
      for (const id of convs.get(convKeyOf(m))?.ids || []) {
        const r = msgs.get(id)
        if (r?.reply?.id === m.id) {
          r.reply.text = ''
          const node = list.querySelector(`[data-id="${CSS.escape(r.id)}"]`)
          if (node) node.replaceWith(render(r))
        }
      }
    }
  }

  function redraw() {
    list.innerHTML = ''
    const c = convs.get(current)
    for (const id of c.ids) { const m = msgs.get(id); if (m) list.append(render(m)) }
    list.scrollTop = list.scrollHeight
  }

  function flash(node) {
    node.classList.add('flash')
    setTimeout(() => node.classList.remove('flash'), 1200)
  }

  function drawConvs() {
    convBar.innerHTML = ''
    for (const c of convs.values()) {
      if (c.key !== ROOM) {
        const o = others.get(c.userId)
        if (o?.name) { c.name = o.name; c.color = o.color }
      }
      const chip = el('button', 'cx-conv' + (c.key === current ? ' active' : '') + (c.left ? ' left' : ''))
      chip.type = 'button'
      if (c.key === ROOM) chip.append(el('span', null, '# Public'))
      else {
        const dot = el('span', 'cx-dot', (c.name || '?')[0].toUpperCase())
        dot.style.background = c.color || '#888'
        chip.append(dot, el('span', null, c.name || 'Someone'))
        chip.title = c.left ? `${c.name} has left` : `Private chat with ${c.name}`
      }
      if (c.unread) chip.append(el('span', 'cx-badge' + (c.ping ? ' ping' : ''), c.unread > 99 ? '99+' : String(c.unread)))
      if (c.key !== ROOM) {
        const x = el('span', 'cx-close', '×')
        x.title = 'Close'
        x.onclick = e => {
          e.stopPropagation()
          convs.delete(c.key)
          if (current === c.key) switchTo(ROOM)
          else drawConvs()
        }
        chip.append(x)
      }
      chip.onclick = () => switchTo(c.key)
      convBar.append(chip)
    }
    const total = [...convs.values()].reduce((n, c) => n + c.unread, 0)
    const ping = [...convs.values()].some(c => c.unread && c.ping)
    const badge = $('#unread')
    if (badge) {
      badge.hidden = !total
      badge.textContent = total > 99 ? '99+' : total
      badge.classList.toggle('ping', ping)
    }
  }

  function switchTo(key) {
    if (!convs.has(key)) key = ROOM
    current = key
    const c = convs.get(key)
    c.unread = 0
    c.ping = false
    scopeBar.hidden = key !== ROOM
    dmHead.hidden = key === ROOM
    if (key !== ROOM) {
      const o = others.get(c.userId)
      dmHead.textContent = o ? `🔒 Private chat with ${o.name}. Only the two of you can see it.` : `${c.name || 'This person'} has left. You can read the chat but not send.`
      input.disabled = !o
      input.placeholder = o ? `Message ${o.name}…` : 'They have left'
    } else {
      input.disabled = false
      input.placeholder = 'Message…'
    }
    cancelBar()
    redraw()
    drawConvs()
    drawTyping()
  }

  function openDM(userId) {
    if (!others.has(userId) || userId === me.id) return
    ensureDM(userId)
    showTab('chat')
    switchTo('dm:' + userId)
    input.focus()
  }

  // ---------------------------------------------------------------- alerts
  let audioCtx
  function beep() {
    try {
      audioCtx ||= new AudioContext()
      const o = audioCtx.createOscillator()
      const g = audioCtx.createGain()
      o.type = 'sine'
      o.frequency.value = 880
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime)
      g.gain.exponentialRampToValueAtTime(0.15, audioCtx.currentTime + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.25)
      o.connect(g).connect(audioCtx.destination)
      o.start()
      o.stop(audioCtx.currentTime + 0.3)
    } catch {}
  }

  function notify(m) {
    if (!alertsOn) return
    beep()
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification(isDM(m) ? `${m.name} (private)` : `${m.name} mentioned you`, {
          body: m.text || (m.file ? '📎 ' + m.file.name : ''), tag: 'oc-' + m.id
        })
        n.onclick = () => { window.focus(); isDM(m) ? openDM(m.from) : (showTab('chat'), switchTo(ROOM)); n.close() }
      } catch {}
    }
  }

  function drawBell() {
    bell.textContent = alertsOn ? '🔔' : '🔕'
    bell.classList.toggle('off', !alertsOn)
  }
  bell.onclick = async () => {
    alertsOn = !alertsOn
    localStorage.setItem(prefKey, alertsOn ? 'on' : 'off')
    drawBell()
    if (alertsOn && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission() } catch {}
    }
  }
  drawBell()

  // ---------------------------------------------------------------- sending
  function targetFor(conv) {
    if (conv === ROOM) return {scope: box.querySelector('input[name=scope]:checked').value}
    const c = convs.get(conv)
    const o = others.get(c.userId)
    return o ? {scope: 'dm', to: c.userId} : null
  }

  // Peers who should receive a public message in the given scope. Undefined = everyone.
  function audience(scope) {
    if (scope === 'all') return undefined
    const ids = [...others.values()].filter(o => o.peerId && (scope === 'map' ? o.map === me.map : o.near)).map(o => o.id)
    return ids
  }

  async function sendText(text) {
    const t = targetFor(current)
    if (!t) return
    const m = {id: uid(), from: me.id, name: me.name, color: me.color, text, ts: Date.now(), scope: t.scope, to: t.to, where: maps[me.map]?.name}
    if (replyTo) m.reply = {id: replyTo.id, name: replyTo.from === me.id ? me.name : nameOf(replyTo.from) || replyTo.name, text: (replyTo.text || '').slice(0, 120)}
    const payload = {id: m.id, text, scope: m.scope, m: me.map, ts: m.ts, ...(m.reply ? {reply: m.reply} : {})}
    const target = t.scope === 'dm' ? t.to : audience(t.scope)
    if (Array.isArray(target) && !target.length) {
      sys(t.scope === 'near' ? 'Nobody is near you, so nobody got that message.' : 'Nobody else is in this office right now.')
    }
    add(m)
    cancelBar()
    if (Array.isArray(target) && !target.length) return
    try { await chatA.send(payload, target ? {target} : undefined) } catch { sys('That message could not be sent.') }
  }

  function sendX(m, data) {
    const target = isDM(m) ? (m.from === me.id ? m.to : m.from) : undefined
    xA.send(data, target ? {target} : undefined).catch(() => {})
  }

  function react(m, e) {
    const users = (m.reactions[e] ||= new Set())
    const on = !users.has(me.id)
    on ? users.add(me.id) : users.delete(me.id)
    rerender(m)
    sendX(m, {t: 'react', id: m.id, e, on})
  }

  function remove(m) {
    m.deleted = true
    m.text = ''
    if (m.file?.url) URL.revokeObjectURL(m.file.url)
    m.file = null
    rerender(m)
    saveSoon()
    sendX(m, {t: 'del', id: m.id})
  }

  function startReply(m) {
    editing = null
    replyTo = m
    bar.hidden = false
    bar.firstChild.textContent = `↩ Replying to ${m.from === me.id ? 'yourself' : nameOf(m.from) || m.name}: ${(m.text || '📎 file').slice(0, 80)}`
    input.focus()
  }

  function startEdit(m) {
    replyTo = null
    editing = m
    bar.hidden = false
    bar.firstChild.textContent = '✏️ Editing your message (Esc to cancel)'
    input.value = m.text
    autosize()
    input.focus()
  }

  function cancelBar() {
    if (editing) input.value = ''
    replyTo = null
    editing = null
    bar.hidden = true
    autosize()
  }
  bar.lastChild.onclick = cancelBar

  q('#chat-form').onsubmit = e => {
    e.preventDefault()
    const text = input.value.trim().slice(0, MAX_TEXT)
    hidePops()
    if (editing) {
      const m = editing
      if (text && text !== m.text) {
        m.text = text
        m.edited = true
        rerender(m)
        saveSoon()
        sendX(m, {t: 'edit', id: m.id, text})
      }
      input.value = ''
      cancelBar()
      return
    }
    if (!text) return
    input.value = ''
    autosize()
    sendText(text)
  }

  // ---------------------------------------------------------------- files
  async function shrinkImage(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size < 400 * 1024) return file
    try {
      const bmp = await createImageBitmap(file)
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
      const c = document.createElement('canvas')
      c.width = Math.round(bmp.width * scale)
      c.height = Math.round(bmp.height * scale)
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))
      if (!blob || blob.size >= file.size) return file
      return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', {type: 'image/jpeg'})
    } catch { return file }
  }

  async function sendFile(file) {
    const t = targetFor(current)
    if (!t || !file) return
    file = await shrinkImage(file)
    if (file.size > MAX_FILE) { sys(`"${file.name}" is too big. The limit is ${fmtSize(MAX_FILE)}.`); return }
    const target = t.scope === 'dm' ? t.to : audience(t.scope)
    if (Array.isArray(target) && !target.length) { sys('Nobody is here to receive that file.'); return }
    if (!target && ![...others.values()].some(o => o.peerId)) { sys('Nobody else is online to receive that file.'); return }
    const m = {
      id: uid(), from: me.id, name: me.name, color: me.color, text: '', ts: Date.now(), scope: t.scope, to: t.to, where: maps[me.map]?.name,
      file: {name: file.name.slice(0, 120), size: file.size, type: file.type || 'application/octet-stream', progress: 0}
    }
    if (replyTo) m.reply = {id: replyTo.id, name: nameOf(replyTo.from) || replyTo.name, text: (replyTo.text || '').slice(0, 120)}
    add(m)
    cancelBar()
    const meta = {id: m.id, name: m.file.name, type: m.file.type, size: file.size, scope: t.scope, m: me.map, ts: m.ts, ...(m.reply ? {reply: m.reply} : {})}
    let last = 0
    try {
      const buf = await file.arrayBuffer()
      await fileA.send(buf, {
        ...(target ? {target} : {}),
        metadata: meta,
        onProgress: p => {
          if (p - last < 0.05 && p < 1) return
          last = p
          m.file.progress = p
          rerender(m)
        }
      })
      m.file.url = URL.createObjectURL(file)
      delete m.file.progress
    } catch {
      m.file.failed = true
    }
    rerender(m)
  }

  q('.cx-attach').onclick = () => fileIn.click()
  fileIn.onchange = () => { for (const f of fileIn.files) sendFile(f); fileIn.value = '' }
  input.addEventListener('paste', e => {
    const files = [...(e.clipboardData?.files || [])]
    if (files.length) { e.preventDefault(); files.forEach(sendFile) }
  })
  const drop = q('.cx-drop')
  let dragDepth = 0
  box.addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files') && !input.disabled) { dragDepth++; drop.hidden = false } })
  box.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; drop.hidden = true } })
  box.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault() })
  box.addEventListener('drop', e => {
    dragDepth = 0
    drop.hidden = true
    if (!e.dataTransfer?.files?.length) return
    e.preventDefault()
    if (!input.disabled) [...e.dataTransfer.files].forEach(sendFile)
  })

  // ---------------------------------------------------------------- input UX
  function autosize() {
    input.style.height = 'auto'
    input.style.height = Math.min(input.scrollHeight, 120) + 'px'
  }

  let mentionIdx = 0
  let mentionList = []
  function mentionQuery() {
    const upto = input.value.slice(0, input.selectionStart)
    const m = upto.match(/(?:^|\s)@([^@\n]{0,24})$/)
    return m ? m[1] : null
  }
  function drawMentions() {
    const qy = mentionQuery()
    if (qy == null) { mentionPop.hidden = true; return }
    const ql = qy.toLowerCase()
    const pool = current === ROOM ? [...others.values()].filter(o => o.name) : [others.get(convs.get(current).userId)].filter(Boolean)
    mentionList = pool.filter(o => o.name.toLowerCase().startsWith(ql) || o.name.toLowerCase().includes(' ' + ql)).slice(0, 6)
    if (!mentionList.length) { mentionPop.hidden = true; return }
    mentionIdx = Math.min(mentionIdx, mentionList.length - 1)
    mentionPop.innerHTML = ''
    mentionList.forEach((o, i) => {
      const row = el('div', 'cx-opt' + (i === mentionIdx ? ' sel' : ''))
      const dot = el('span', 'cx-dot', o.name[0].toUpperCase())
      dot.style.background = o.color
      row.append(dot, el('span', null, o.name))
      row.onmousedown = e => { e.preventDefault(); pickMention(o) }
      mentionPop.append(row)
    })
    mentionPop.hidden = false
  }
  function pickMention(o) {
    const pos = input.selectionStart
    const upto = input.value.slice(0, pos).replace(/@([^@\n]{0,24})$/, '@' + o.name + ' ')
    input.value = upto + input.value.slice(pos)
    input.selectionStart = input.selectionEnd = upto.length
    mentionPop.hidden = true
    input.focus()
  }

  function hidePops() {
    mentionPop.hidden = true
    emojiPop.hidden = true
  }

  input.addEventListener('input', () => {
    autosize()
    mentionIdx = 0
    drawMentions()
    const now = Date.now()
    if (input.value && !editing && now - lastTypingSent > 2500) {
      lastTypingSent = now
      const t = targetFor(current)
      if (!t) return
      const target = t.scope === 'dm' ? t.to : audience(t.scope)
      if (Array.isArray(target) && !target.length) return
      xA.send({t: 'typing', scope: t.scope, m: me.map}, target ? {target} : undefined).catch(() => {})
    }
  })
  input.addEventListener('keydown', e => {
    if (!mentionPop.hidden && mentionList.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        mentionIdx = (mentionIdx + (e.key === 'ArrowDown' ? 1 : -1) + mentionList.length) % mentionList.length
        drawMentions()
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(mentionList[mentionIdx]); return }
      if (e.key === 'Escape') { e.stopPropagation(); mentionPop.hidden = true; return }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      q('#chat-form').requestSubmit()
    } else if (e.key === 'Escape' && (replyTo || editing)) {
      e.stopPropagation()
      cancelBar()
    } else if (e.key === 'ArrowUp' && !input.value) {
      const c = convs.get(current)
      for (let i = c.ids.length - 1; i >= 0; i--) {
        const m = msgs.get(c.ids[i])
        if (m && m.from === me.id && !m.deleted && !m.history && m.text) { e.preventDefault(); startEdit(m); break }
      }
    }
  })
  input.addEventListener('blur', () => setTimeout(() => { mentionPop.hidden = true }, 100))

  emojiPop.innerHTML = ''
  for (const e of EMOJI) {
    const b = el('button', null, e)
    b.type = 'button'
    b.onclick = () => {
      if (emojiPop._onPick) return emojiPop._onPick(e)
      const pos = input.selectionStart ?? input.value.length
      input.value = input.value.slice(0, pos) + e + input.value.slice(pos)
      input.selectionStart = input.selectionEnd = pos + e.length
      emojiPop.hidden = true
      input.focus()
    }
    emojiPop.append(b)
  }
  q('.cx-emoji-btn').onclick = () => {
    emojiPop._onPick = null
    emojiPop.classList.remove('float')
    emojiPop.style.top = ''
    emojiPop.hidden = !emojiPop.hidden
  }
  function pickReaction(m, anchor) {
    emojiPop._onPick = e => { emojiPop.hidden = true; emojiPop._onPick = null; react(m, e) }
    emojiPop.classList.add('float')
    const r = anchor.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    emojiPop.style.top = Math.max(40, Math.min(r.bottom - b.top + 4, b.height - 220)) + 'px'
    emojiPop.hidden = false
  }
  document.addEventListener('mousedown', e => {
    if (!emojiPop.hidden && !emojiPop.contains(e.target) && !e.target.closest('.cx-emoji-btn, .cx-actions')) emojiPop.hidden = true
  })

  // ---------------------------------------------------------------- typing
  function drawTyping() {
    const now = Date.now()
    const names = []
    for (const [k, v] of typers) {
      if (v.until < now) { typers.delete(k); continue }
      if (k.startsWith(current + '|')) names.push(v.name)
    }
    typingLine.textContent = !names.length ? '' : names.length === 1 ? `${names[0]} is typing…` : names.length === 2 ? `${names[0]} and ${names[1]} are typing…` : 'Several people are typing…'
  }
  setInterval(drawTyping, 1000)

  // ---------------------------------------------------------------- receiving
  function inScope(scope, m, o) {
    if (scope === 'map') return m === me.map
    if (scope === 'near') return !!o.near
    return true
  }

  function attach(room) {
    chatA = room.makeAction('chat')
    xA = room.makeAction('chat-x')
    fileA = room.makeAction('chat-file')
    histA = room.makeAction('chat-hist', {kind: 'request'})
    askedHistory = false
    chatA.onMessage((data, {userId}) => {
      const o = others.get(userId)
      if (!o || typeof data?.text !== 'string') return
      const scope = ['all', 'map', 'near', 'dm'].includes(data.scope) ? data.scope : 'all'
      if (scope !== 'dm' && !inScope(scope, data.m, o)) return
      const m = {
        id: typeof data.id === 'string' ? data.id.slice(0, 40) : uid(), from: userId, to: scope === 'dm' ? me.id : undefined,
        name: o.name, color: o.color, text: data.text.slice(0, MAX_TEXT), ts: Date.now(), scope, where: maps[data.m]?.name
      }
      if (data.reply?.id) m.reply = {id: str(data.reply.id, 40), name: str(data.reply.name, 40), text: str(data.reply.text, 120)}
      typers.delete(convKeyOf(m) + '|' + userId)
      add(m)
      drawTyping()
    })

    fileA.onMessage((data, {userId, metadata: md}) => {
      const o = others.get(userId)
      if (!o || !md || typeof md.id !== 'string' || msgs.has(md.id)) return
      const scope = ['all', 'map', 'near', 'dm'].includes(md.scope) ? md.scope : 'all'
      if (scope !== 'dm' && !inScope(scope, md.m, o)) return
      const type = str(md.type, 80) || 'application/octet-stream'
      // Never render anything that could run script (e.g. SVG/HTML) inline.
      const safeType = /^image\/(png|jpeg|gif|webp)$/.test(type) ? type : 'application/octet-stream'
      const blob = new Blob([data], {type: safeType})
      const file = {name: str(md.name, 120) || 'file', size: blob.size, type: safeType, url: URL.createObjectURL(blob)}
      const m = {id: md.id.slice(0, 40), from: userId, to: scope === 'dm' ? me.id : undefined, name: o.name, color: o.color, text: '', ts: Date.now(), scope, where: maps[md.m]?.name, file}
      if (md.reply?.id) m.reply = {id: str(md.reply.id, 40), name: str(md.reply.name, 40), text: str(md.reply.text, 120)}
      add(m)
    })

    xA.onMessage((d, {userId}) => {
      const o = others.get(userId)
      if (!o || !d || typeof d !== 'object') return
      if (d.t === 'typing') {
        const scope = d.scope
        if (scope !== 'dm' && !inScope(scope, d.m, o)) return
        const key = scope === 'dm' ? 'dm:' + userId : ROOM
        typers.set(key + '|' + userId, {name: o.name, until: Date.now() + 4000})
        drawTyping()
        return
      }
      const m = msgs.get(d.id)
      if (!m || m.sys) return
      if (isDM(m) && m.from !== userId && m.to !== userId) return
      if (d.t === 'react' && typeof d.e === 'string' && d.e.length <= 8) {
        const users = (m.reactions[d.e] ||= new Set())
        d.on ? users.add(userId) : users.delete(userId)
        rerender(m)
      } else if (d.t === 'edit' && m.from === userId && typeof d.text === 'string') {
        m.text = d.text.slice(0, MAX_TEXT)
        m.edited = true
        rerender(m)
        saveSoon()
      } else if (d.t === 'del' && m.from === userId) {
        m.deleted = true
        m.text = ''
        if (m.file?.url) URL.revokeObjectURL(m.file.url)
        m.file = null
        rerender(m)
        saveSoon()
      }
    })

    // Newcomers ask one peer for recent "everyone" messages.
    histA.onRequest(() => {
      return convs.get(ROOM).ids.map(id => msgs.get(id))
        .filter(m => m && !m.sys && !m.deleted && m.scope === 'all')
        .slice(-60)
        .map(m => ({
          id: m.id, from: m.from, name: m.from === me.id ? me.name : m.name, color: m.from === me.id ? me.color : m.color,
          text: m.text, ts: m.ts, scope: 'all', reply: m.reply,
          file: m.file ? {name: m.file.name, size: m.file.size, type: m.file.type} : undefined
        }))
    })
  }
  let askedHistory = false
  attach(room)
  async function askHistory(userId) {
    if (askedHistory) return
    askedHistory = true
    try {
      const res = await histA.request('', {target: userId, timeoutMs: 6000})
      if (Array.isArray(res)) res.slice(-60).forEach(h => addHistory(h))
    } catch { askedHistory = false }
  }

  restore()
  drawConvs()

  return {
    sys,
    openDM,
    attach,
    // call when the chat tab becomes visible
    shown() {
      const c = convs.get(current)
      c.unread = 0
      c.ping = false
      drawConvs()
      list.scrollTop = list.scrollHeight
    },
    focus() { input.focus() },
    // call when someone's profile arrives (name known) for the first time
    peerReady(userId) {
      const c = convs.get('dm:' + userId)
      if (c) { c.left = false; if (current === c.key) switchTo(c.key) }
      drawConvs()
      setTimeout(() => askHistory(userId), 800)
    },
    peerLeft(userId) {
      const c = convs.get('dm:' + userId)
      for (const k of [...typers.keys()]) if (k.endsWith('|' + userId)) typers.delete(k)
      if (c) {
        c.left = true
        if (current === c.key) switchTo(c.key)
      }
      drawConvs()
    }
  }
}
