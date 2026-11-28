/* Min+ app menu: replaces the native "⋮" popup with a real panel (keyboard friendly, quick toggles, zoom) */

const webviews = require('webviews.js')
const config = require('plus/config.js')
const ui = require('plus/ui.js')
const { t } = require('plus/i18n.js')
const keyMapModule = require('util/keyMap.js')
const settings = require('util/settings/settings.js')

function shortcut (name) {
  const map = keyMapModule.userKeyMap(settings.get('keyMap'))
  let value = map[name]
  if (Array.isArray(value)) value = value[0]
  if (!value) return ''
  const order = { mod: 0, ctrl: 0, shift: 1, option: 2, alt: 2 }
  return value.split('+').sort((a, b) => (order[a] !== undefined ? order[a] : 9) - (order[b] !== undefined ? order[b] : 9)).map(k => ({ mod: 'Ctrl', shift: 'Shift', option: 'Alt', alt: 'Alt' }[k] || (k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1)))).join('+')
}

// runs one of the handlers Min's own menu uses
function emit (name, data = {}) {
  ipc.emit(name, {}, data)
}

const appMenu = {
  el: null,

  close: function () {
    ui.hidePopover()
  },

  action: function (fn) {
    return function () {
      appMenu.close()
      setTimeout(fn, 60)
    }
  },

  item: function (icon, label, hint, onClick, opts = {}) {
    const b = document.createElement('button')
    b.className = 'pm-item' + (opts.danger ? ' danger' : '')
    b.innerHTML = '<i class="i ' + icon + '"></i><span class="pm-label"></span><span class="pm-hint"></span>'
    b.querySelector('.pm-label').textContent = label
    b.querySelector('.pm-hint').textContent = hint || ''
    b.addEventListener('click', onClick)
    return b
  },

  toggle: function (icon, label, isOn, onChange) {
    const b = document.createElement('button')
    b.className = 'pm-item pm-toggle' + (isOn ? ' on' : '')
    b.innerHTML = '<i class="i ' + icon + '"></i><span class="pm-label"></span><span class="pm-switch"></span>'
    b.querySelector('.pm-label').textContent = label
    b.addEventListener('click', function () {
      const on = !b.classList.contains('on')
      b.classList.toggle('on', on)
      onChange(on)
    })
    return b
  },

  section: function (title) {
    const d = document.createElement('div')
    d.className = 'pm-section'
    d.textContent = title
    return d
  },

  divider: function () {
    const d = document.createElement('div')
    d.className = 'pm-divider'
    return d
  },

  updateZoom: function (label) {
    webviews.callAsync(tabs.getSelected(), 'zoomFactor', function (err, factor) {
      label.textContent = err || !factor ? '100%' : Math.round(factor * 100) + '%'
    })
  },

  build: function () {
    const el = document.createElement('div')
    el.id = 'plus-app-menu'
    el.className = 'plus-menu'
    const tab = tabs.get(tabs.getSelected())
    const hasPage = !!(tab && tab.url)

    /* new tab / private / task / window */
    const tiles = document.createElement('div')
    tiles.className = 'pm-tiles'
    ;[
      ['carbon:add', t('newTab'), shortcut('addTab'), () => emit('addTab')],
      ['carbon:view-off', t('privateTab'), shortcut('addPrivateTab'), () => emit('addPrivateTab')],
      ['carbon:folder-add', t('newTask'), shortcut('addTask'), () => emit('addTask')],
      ['carbon:application', t('newWindow'), shortcut('addWindow'), () => ipc.send('plusMenuAction', 'newWindow')]
    ].forEach(function ([icon, label, hint, fn]) {
      const b = document.createElement('button')
      b.className = 'pm-tile'
      b.title = hint
      b.innerHTML = '<i class="i ' + icon + '"></i><span></span>'
      b.querySelector('span').textContent = label
      b.addEventListener('click', appMenu.action(fn))
      tiles.appendChild(b)
    })
    el.appendChild(tiles)

    /* zoom */
    if (hasPage) {
      const zoom = document.createElement('div')
      zoom.className = 'pm-zoom'
      zoom.innerHTML = '<span class="pm-zoom-label"></span><div class="pm-zoom-controls"><button class="i carbon:subtract" title="Ctrl+-"></button><button class="pm-zoom-value"></button><button class="i carbon:add" title="Ctrl++"></button></div><button class="pm-zoom-fs i carbon:maximize" title="F11"></button>'
      zoom.querySelector('.pm-zoom-label').textContent = t('zoom')
      const value = zoom.querySelector('.pm-zoom-value')
      const [minus, , plus] = zoom.querySelectorAll('.pm-zoom-controls button')
      minus.addEventListener('click', () => { emit('zoomOut'); setTimeout(() => appMenu.updateZoom(value), 80) })
      plus.addEventListener('click', () => { emit('zoomIn'); setTimeout(() => appMenu.updateZoom(value), 80) })
      value.addEventListener('click', () => { emit('zoomReset'); setTimeout(() => appMenu.updateZoom(value), 80) })
      zoom.querySelector('.pm-zoom-fs').addEventListener('click', appMenu.action(() => ipc.send('plusMenuAction', 'fullscreen')))
      appMenu.updateZoom(value)
      el.appendChild(zoom)
    }

    el.appendChild(appMenu.divider())

    /* main list */
    el.appendChild(appMenu.item('carbon:bookmark', l('appMenuBookmarks'), shortcut('showBookmarks'), appMenu.action(() => emit('showBookmarks'))))
    el.appendChild(appMenu.item('carbon:time', l('appMenuHistory'), shortcut('showHistory'), appMenu.action(() => emit('showHistory'))))
    el.appendChild(appMenu.item('carbon:download', t('downloads'), '', appMenu.action(() => require('plus/turbodl.js').showHistory())))
    if (hasPage) {
      el.appendChild(appMenu.item('carbon:document-video', t('turbodl'), 'Alt+D', appMenu.action(() => require('plus/turbodl.js').openForCurrentPage(null))))
    }
    if (config.get('plusExtensions').enabled !== false) {
      el.appendChild(appMenu.item('carbon:plug', t('extensions'), '', appMenu.action(() => require('plus/extensions.js').showMenu())))
    }
    if (hasPage) {
      el.appendChild(appMenu.divider())
      el.appendChild(appMenu.item('carbon:search', t('find'), 'Ctrl+F', appMenu.action(() => emit('findInPage'))))
      el.appendChild(appMenu.item('carbon:printer', t('print'), 'Ctrl+P', appMenu.action(() => emit('print'))))
      el.appendChild(appMenu.item('carbon:save', t('savePage'), 'Ctrl+S', appMenu.action(() => emit('saveCurrentPage'))))
    }

    /* quick toggles */
    el.appendChild(appMenu.divider())
    el.appendChild(appMenu.section(t('quickToggles')))
    const layout = config.get('plusLayout')
    const split = require('plus/splitView.js')
    el.appendChild(appMenu.toggle('carbon:column', t('splitView'), !!split.pair, () => setTimeout(() => split.toggle(), 60)))
    el.appendChild(appMenu.toggle('carbon:open-panel-left', t('verticalTabs'), !!layout.verticalTabs, on => config.set('plusLayout', { verticalTabs: on })))
    el.appendChild(appMenu.toggle('carbon:minimize', t('compactMode'), !!layout.compact, on => config.set('plusLayout', { compact: on })))
    if (config.get('plusGameMode').enabled) {
      const perf = require('plus/performance.js')
      el.appendChild(appMenu.toggle('carbon:game-console', t('gameMode'), perf.gameMode, on => perf.setGameMode(on)))
    }
    const dpi = config.get('plusDpi')
    if (dpi.enabled || dpi.exePath) {
      el.appendChild(appMenu.toggle('carbon:network-3', t('dpiBypass'), !!dpi.enabled, on => config.set('plusDpi', { enabled: on })))
    }

    /* bottom */
    el.appendChild(appMenu.divider())
    el.appendChild(appMenu.item('carbon:settings', l('appMenuPreferences'), '', appMenu.action(() => emit('addTab', { url: 'min://settings' }))))
    el.appendChild(appMenu.item('carbon:download', t('importFromBrowser'), '', appMenu.action(() => require('plus/browserImport.js').open())))
    el.appendChild(appMenu.item('carbon:cloud-upload', t('exportSync'), '', appMenu.action(() => require('plus/sync.js').export('dialog'))))
    el.appendChild(appMenu.item('carbon:overflow-menu-horizontal', t('more'), '', function () {
      appMenu.close()
      setTimeout(() => require('navbar/menuButton.js').showSecondaryMenu(), 60)
    }))
    el.appendChild(appMenu.item('carbon:power', l('appMenuQuit').replace('%n', 'Min'), 'Ctrl+Q', appMenu.action(() => ipc.send('plusMenuAction', 'quit')), { danger: true }))

    // keyboard navigation
    el.addEventListener('keydown', function (e) {
      const items = Array.from(el.querySelectorAll('button')).filter(b => b.offsetParent)
      const i = items.indexOf(document.activeElement)
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus() }
      if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus() }
    })
    return el
  },

  open: function () {
    const el = appMenu.build()
    const button = document.getElementById('menu-button')
    ui.showPopover(el, button, 'plusAppMenu')
    // align with the button's edge (it sits at the right end of the tab bar)
    const r = button.getBoundingClientRect()
    const left = Math.max(6, Math.min(window.innerWidth - el.offsetWidth - 6, r.right - el.offsetWidth))
    el.style.left = left + 'px'
    el.style.setProperty('--origin-x', (r.left + r.width / 2 - left) + 'px')
    setTimeout(() => { const first = el.querySelector('.pm-tile'); if (first) first.focus({ preventScroll: true }) }, 50)
  },

  initialize: function () {
    const button = document.getElementById('menu-button')
    // take over the click before Min's handler opens the native menu
    button.addEventListener('click', function (e) {
      e.stopImmediatePropagation()
      if (ui.isPopoverOpen()) ui.hidePopover()
      else appMenu.open()
    }, true)
    require('keybindings.js').defineShortcut({ keys: 'alt+m' }, () => appMenu.open())
  }
}

module.exports = appMenu
