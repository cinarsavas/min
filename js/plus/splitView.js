/* Min+ split view: two tabs side by side with a draggable divider */

const webviews = require('webviews.js')
const ui = require('plus/ui.js')
const settings = require('util/settings/settings.js')

const GAP = 6

const splitView = {
  pair: null, // { a: left tab id, b: right tab id }
  ratio: 0.5,
  divider: null,
  originalGetViewBounds: null,

  isSplitTab: function (id) {
    return !!splitView.pair && (splitView.pair.a === id || splitView.pair.b === id)
  },

  half: function (full, side) {
    const leftWidth = Math.round((full.width - GAP) * splitView.ratio)
    if (side === 'left') {
      return { x: full.x, y: full.y, width: leftWidth, height: full.height }
    }
    return { x: full.x + leftWidth + GAP, y: full.y, width: full.width - leftWidth - GAP, height: full.height }
  },

  sideOf: function (id) {
    return splitView.pair && splitView.pair.a === id ? 'left' : 'right'
  },

  sync: function () {
    if (!splitView.pair) return
    const sel = webviews.selectedId
    if (!splitView.isSplitTab(sel)) {
      splitView.end()
      return
    }
    if (webviews.placeholderRequests.length > 0) return
    const { a, b } = splitView.pair
    ;[a, b].forEach(function (id) {
      if (!webviews.hasViewForTab(id)) webviews.add(id)
    })
    const full = splitView.originalGetViewBounds()
    ipc.send('plusSplitView', { a, b, boundsA: splitView.half(full, 'left'), boundsB: splitView.half(full, 'right') })
    splitView.positionDivider(full)
  },

  positionDivider: function (full) {
    const left = splitView.half(full, 'left')
    // #webviews is positioned below the navbar; the divider uses window coordinates
    splitView.divider.style.left = (left.x + left.width) + 'px'
    splitView.divider.style.top = full.y + 'px'
    splitView.divider.style.height = full.height + 'px'
    splitView.divider.style.width = GAP + 'px'
  },

  markTabs: function () {
    document.querySelectorAll('.tab-item').forEach(function (el) {
      el.classList.toggle('plus-split', splitView.isSplitTab(el.getAttribute('data-tab')))
    })
  },

  start: function (a, b) {
    if (!a || !b || a === b) return
    splitView.pair = { a, b }
    document.body.classList.add('plus-split-active')
    splitView.divider.hidden = false
    splitView.markTabs()
    webviews.resize()
    splitView.sync()
  },

  end: function () {
    if (!splitView.pair) return
    splitView.pair = null
    ipc.send('plusSplitView', null)
    document.body.classList.remove('plus-split-active')
    splitView.divider.hidden = true
    splitView.markTabs()
    webviews.resize()
  },

  toggle: function (otherId) {
    if (splitView.pair) {
      splitView.end()
      return
    }
    const current = tabs.getSelected()
    if (!tabs.get(current).url) {
      ui.toast('Open a page in this tab first', 'carbon:column')
      return
    }
    let partner = otherId
    if (!partner) {
      const candidates = tabs.get().filter(t => t.id !== current && t.url).sort((x, y) => y.lastActivity - x.lastActivity)
      partner = candidates[0] && candidates[0].id
    }
    if (!partner) {
      ui.toast('Open another tab first', 'carbon:column')
      return
    }
    splitView.start(current, partner)
  },

  openLinkInSplit: function (url) {
    const current = tabs.getSelected()
    const newTab = tabs.add({ url, private: tabs.get(current).private })
    require('navbar/tabBar.js').addTab(newTab)
    webviews.add(newTab)
    splitView.end()
    splitView.start(current, newTab)
  },

  initialize: function () {
    const divider = document.createElement('div')
    divider.id = 'plus-split-divider'
    divider.hidden = true
    divider.innerHTML = '<div class="grip"></div>'
    document.body.appendChild(divider)
    splitView.divider = divider
    const ghost = document.createElement('div')
    ghost.id = 'plus-split-ghost'
    ghost.innerHTML = '<div></div><div></div>'
    document.body.appendChild(ghost)

    splitView.originalGetViewBounds = webviews.getViewBounds
    webviews.getViewBounds = function () {
      const full = splitView.originalGetViewBounds()
      if (!splitView.pair || webviews.viewFullscreenMap[webviews.selectedId] || !splitView.isSplitTab(webviews.selectedId)) {
        return full
      }
      return splitView.half(full, splitView.sideOf(webviews.selectedId))
    }

    const originalResize = webviews.resize
    webviews.resize = function () {
      originalResize()
      splitView.sync()
    }

    webviews.bindEvent('view-shown', splitView.sync)

    // clicking into the other half selects that tab
    webviews.bindEvent('focus', function (tabId) {
      if (splitView.pair && splitView.isSplitTab(tabId) && tabId !== tabs.getSelected()) {
        require('browserUI.js').switchToTab(tabId, { focusWebview: false })
        // the click that focused the page already went through; nothing gets re-attached
      }
    })

    tasks.on('tab-destroyed', function (id) {
      if (splitView.isSplitTab(id)) splitView.end()
    })
    tasks.on('task-selected', () => splitView.end())

    new MutationObserver(splitView.markTabs).observe(document.getElementById('tabs-inner'), { childList: true })

    // dragging the divider
    divider.addEventListener('mousedown', function (e) {
      e.preventDefault()
      divider.classList.add('dragging')
      const full = splitView.originalGetViewBounds()
      // pages are native views that swallow mouse events, so hide them while dragging and show a live preview instead
      const ghost = document.getElementById('plus-split-ghost')
      const layoutGhost = function () {
        const l = splitView.half(full, 'left')
        const r = splitView.half(full, 'right')
        ghost.children[0].style.cssText = `left:${l.x}px;top:${l.y}px;width:${l.width}px;height:${l.height}px`
        ghost.children[1].style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px`
        splitView.positionDivider(full)
      }
      layoutGhost()
      document.body.classList.add('plus-split-dragging')
      webviews.requestPlaceholder('plusSplitDrag')
      const move = function (ev) {
        splitView.ratio = Math.max(0.15, Math.min(0.85, (ev.clientX - full.x) / full.width))
        layoutGhost()
      }
      const up = function () {
        document.body.classList.remove('plus-split-dragging')
        webviews.hidePlaceholder('plusSplitDrag')
        webviews.resize()
        divider.classList.remove('dragging')
        window.removeEventListener('mousemove', move)
        window.removeEventListener('mouseup', up)
      }
      window.addEventListener('mousemove', move)
      window.addEventListener('mouseup', up)
    })
    divider.addEventListener('dblclick', function () {
      splitView.ratio = 0.5
      webviews.resize()
    })

    require('keybindings.js').defineShortcut({ keys: 'shift+mod+s' }, () => splitView.toggle())

    // Ctrl+click a tab: show it next to the current one (Ctrl+click a split tab again to close the split)
    document.getElementById('tabs-inner').addEventListener('click', function (e) {
      if (!(e.ctrlKey || e.metaKey)) return
      const el = e.target.closest('.tab-item')
      if (!el || !el.getAttribute('data-tab')) return
      e.stopPropagation()
      e.preventDefault()
      const id = el.getAttribute('data-tab')
      if (splitView.pair && splitView.isSplitTab(id)) {
        splitView.end()
      } else if (id !== tabs.getSelected()) {
        splitView.end()
        splitView.start(tabs.getSelected(), id)
      }
    }, true)
  }
}

module.exports = splitView
