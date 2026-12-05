/* Min+: one bar under the toolbar for "site wants to…" questions — notifications, camera/microphone, pointer
   lock, and the clipboard guard. Answers can be remembered per site (Preferences → Site permissions). */

const { ipcRenderer } = require('electron')
const webviews = require('webviews.js')
const ui = require('plus/ui.js')

const KIND_TEXT = {
  notifications: { icon: 'carbon:notification', text: 'wants to show notifications' },
  pointerLock: { icon: 'carbon:cursor-1', text: 'wants to hide and lock your mouse pointer' }
}

function mediaText (details) {
  const types = (details && details.mediaTypes) || []
  if (types.includes('video') && types.includes('audio')) return 'wants to use your camera and microphone'
  if (types.includes('video')) return 'wants to use your camera'
  return 'wants to use your microphone'
}

const sitePrompts = {
  bar: null,
  height: 0,
  queue: [], // { key, tabId, kind, ... }
  current: null,

  ensureBar: function () {
    if (sitePrompts.bar) return sitePrompts.bar
    const bar = document.createElement('div')
    bar.id = 'plus-site-bar'
    bar.hidden = true
    document.body.appendChild(bar)
    sitePrompts.bar = bar
    return bar
  },

  add: function (item) {
    if (sitePrompts.queue.some(q => q.key === item.key)) return
    sitePrompts.queue.push(item)
    sitePrompts.render()
  },

  remove: function (key) {
    sitePrompts.queue = sitePrompts.queue.filter(q => q.key !== key)
    sitePrompts.render()
  },

  render: function () {
    const selected = window.tabs ? tabs.getSelected() : null
    const item = sitePrompts.queue.find(q => !q.tabId || q.tabId === selected) || null
    if (item === sitePrompts.current && item) return
    sitePrompts.current = item
    const bar = sitePrompts.ensureBar()

    if (!item) {
      if (!bar.hidden) {
        bar.hidden = true
        webviews.adjustMargin([-sitePrompts.height, 0, 0, 0])
        sitePrompts.height = 0
      }
      return
    }

    bar.textContent = ''
    bar.classList.toggle('danger', !!item.danger)

    const icon = document.createElement('i')
    icon.className = 'i ' + item.icon
    bar.appendChild(icon)

    const text = document.createElement('div')
    text.className = 'plus-site-text'
    const host = document.createElement('b')
    host.textContent = item.host
    text.appendChild(host)
    text.appendChild(document.createTextNode(' ' + item.text))
    if (item.preview != null) {
      const code = document.createElement('code')
      code.textContent = item.preview.replace(/\s+/g, ' ').slice(0, 160)
      code.title = item.preview
      text.appendChild(code)
    }
    if (item.note) {
      const note = document.createElement('div')
      note.className = 'plus-site-note'
      note.textContent = item.note
      text.appendChild(note)
    }
    bar.appendChild(text)

    const buttons = document.createElement('div')
    buttons.className = 'plus-site-buttons'
    item.buttons.forEach(function (b) {
      const btn = document.createElement('button')
      btn.textContent = b.label
      if (b.primary) btn.className = 'primary'
      btn.addEventListener('click', function () {
        sitePrompts.remove(item.key)
        b.action()
      })
      buttons.appendChild(btn)
    })
    bar.appendChild(buttons)

    const wasHidden = bar.hidden
    bar.hidden = false
    const h = bar.getBoundingClientRect().height
    webviews.adjustMargin([h - (wasHidden ? 0 : sitePrompts.height), 0, 0, 0])
    sitePrompts.height = h
  },

  remember: function (host, kind, value) {
    ipcRenderer.send('plusSitePermission', { host, kind, value })
  },

  onPermissions: function (data) {
    // drop questions the page no longer asks
    const pendingIds = new Set(data.filter(p => !p.granted).map(p => 'perm-' + p.permissionId))
    sitePrompts.queue = sitePrompts.queue.filter(q => q.kind !== 'permission' || pendingIds.has(q.key))

    data.forEach(function (p) {
      if (p.granted) return
      let info = KIND_TEXT[p.permission]
      if (p.permission === 'media') info = { icon: 'carbon:video', text: mediaText(p.details) }
      if (!info) return
      sitePrompts.add({
        key: 'perm-' + p.permissionId,
        kind: 'permission',
        tabId: p.tabId,
        host: p.origin.replace(/^www\./, ''),
        icon: info.icon,
        text: info.text,
        buttons: [
          {
            label: 'Block',
            action: function () {
              ipcRenderer.send('plusPermissionDenied', p.permissionId)
              sitePrompts.remember(p.origin, p.permission, 'block')
            }
          },
          {
            label: 'Allow',
            primary: true,
            action: function () {
              ipcRenderer.send('permissionGranted', p.permissionId)
              sitePrompts.remember(p.origin, p.permission, 'allow')
            }
          }
        ]
      })
    })
    sitePrompts.current = null
    sitePrompts.render()
  },

  onClipPrompt: function (data) {
    const decide = (allow, remember) => ipcRenderer.send('plusClipDecision', { id: data.id, allow, remember })
    sitePrompts.add({
      key: 'clip-' + data.id,
      kind: 'clipboard',
      tabId: data.tabId,
      host: data.host,
      icon: data.danger ? 'carbon:warning-alt' : 'carbon:copy',
      danger: data.danger,
      text: data.danger
        ? 'tried to put a command on your clipboard:'
        : 'wants to put this on your clipboard' + (data.lines > 1 ? ' (' + data.lines + ' lines):' : ':'),
      preview: data.preview,
      note: data.danger
        ? "Never paste a command into Run (Win+R), PowerShell or a terminal because a website told you to. That's how malware gets installed."
        : null,
      buttons: data.danger
        ? [
            { label: 'Copy anyway', action: () => decide(true, false) },
            { label: 'Block', primary: true, action: () => decide(false, false) }
          ]
        : [
            { label: 'Block', action: () => decide(false, true) },
            { label: 'Allow once', action: () => decide(true, false) },
            { label: 'Always allow', primary: true, action: () => decide(true, true) }
          ]
    })
  },

  focusTab: function (tabId) {
    const task = tasks.getTaskContainingTab(tabId)
    if (!task) return
    const browserUI = require('browserUI.js')
    if (task.id !== tasks.getSelected().id) browserUI.switchToTask(task.id)
    browserUI.switchToTab(tabId)
    ipcRenderer.send('plusFocusWindow')
  },

  initialize: function () {
    ipcRenderer.on('updatePermissions', (e, data) => sitePrompts.onPermissions(data))
    ipcRenderer.on('plusClipPrompt', (e, data) => sitePrompts.onClipPrompt(data))
    ipcRenderer.on('plusClipBlocked', function (e, data) {
      ui.toast((data.danger ? 'Blocked a command ' : 'Blocked ') + data.host + ' from changing your clipboard', 'carbon:copy', 3000)
    })
    ipcRenderer.on('plusFocusTab', (e, data) => sitePrompts.focusTab(data.tabId))
    tasks.on('tab-selected', function () {
      sitePrompts.current = null
      sitePrompts.render()
    })
    tasks.on('tab-destroyed', function (id) {
      sitePrompts.queue = sitePrompts.queue.filter(q => q.tabId !== id)
      sitePrompts.render()
    })
  }
}

module.exports = sitePrompts
