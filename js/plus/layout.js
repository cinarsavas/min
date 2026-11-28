/* Min+ layout modes: vertical tabs and compact (auto-hiding) tab bar */

const webviews = require('webviews.js')
const config = require('plus/config.js')
const tabBar = require('navbar/tabBar.js')
const tabEditor = require('navbar/tabEditor.js')

const STRIP = 5 // px of tab bar left visible in compact mode

const layout = {
  vertical: false,
  verticalWidth: 0,
  sidebar: null,
  title: null,
  compact: false,
  compactOffset: 0, // current top margin offset (0 or negative)
  compactTarget: 0,
  compactAnim: null,
  hideTimer: null,

  /* ---------- vertical tabs ---------- */

  navbarHeight: function () {
    return document.getElementById('navbar').getBoundingClientRect().height
  },

  setVertical: function (on, width) {
    const inner = document.getElementById('tabs-inner')
    const tabsEl = document.getElementById('tabs')
    width = Math.max(150, Math.min(500, width || 240))

    if (on && !layout.vertical) {
      layout.sidebar.appendChild(inner)
      layout.vertical = true
      layout.verticalWidth = width
      document.body.classList.add('plus-vertical-tabs')
      document.body.style.setProperty('--plus-vtabs-width', width + 'px')
      webviews.adjustMargin([0, 0, 0, width])
    } else if (!on && layout.vertical) {
      tabsEl.appendChild(inner)
      layout.vertical = false
      document.body.classList.remove('plus-vertical-tabs')
      webviews.adjustMargin([0, 0, 0, -layout.verticalWidth])
      layout.verticalWidth = 0
    } else if (on && width !== layout.verticalWidth) {
      webviews.adjustMargin([0, 0, 0, width - layout.verticalWidth])
      layout.verticalWidth = width
      document.body.style.setProperty('--plus-vtabs-width', width + 'px')
    }

    // dragula needs to know the direction to reorder tabs correctly
    const direction = layout.vertical ? 'vertical' : 'horizontal'
    if (tabBar.dragDirection !== direction) {
      tabBar.dragDirection = direction
      if (tabBar.dragulaInstance) tabBar.dragulaInstance.destroy()
      tabBar.initializeTabDragging()
    }
    layout.updateTitle()
    const anim = require('plus/animations.js')
    if (anim.setupIndicator) anim.setupIndicator()
  },

  updateTitle: function () {
    if (!layout.vertical || !window.tabs) return
    const tab = tabs.get(tabs.getSelected())
    if (!tab) return
    layout.title.querySelector('.t').textContent = tab.title || (tab.url ? tab.url : 'New tab')
    layout.title.querySelector('.u').textContent = tab.url ? require('util/urlParser.js').getDomain(tab.url) : ''
  },

  /* ---------- compact mode ---------- */

  animateCompact: function () {
    cancelAnimationFrame(layout.compactAnim)
    const step = function () {
      const diff = layout.compactTarget - layout.compactOffset
      let next = Math.abs(diff) < 0.6 ? layout.compactTarget : layout.compactOffset + diff * 0.28
      next = Math.round(next * 10) / 10
      const delta = next - layout.compactOffset
      layout.compactOffset = next
      document.body.style.setProperty('--plus-compact-offset', next + 'px')
      if (delta !== 0) webviews.adjustMargin([delta, 0, 0, 0])
      if (next !== layout.compactTarget) {
        layout.compactAnim = requestAnimationFrame(step)
      }
    }
    layout.compactAnim = requestAnimationFrame(step)
  },

  reveal: function (show) {
    if (!layout.compact) return
    clearTimeout(layout.hideTimer)
    const target = show ? 0 : -(layout.navbarHeight() - STRIP)
    document.body.classList.toggle('plus-compact-revealed', show)
    if (target !== layout.compactTarget) {
      layout.compactTarget = target
      layout.animateCompact()
    }
  },

  scheduleHide: function () {
    clearTimeout(layout.hideTimer)
    layout.hideTimer = setTimeout(function () {
      if (!document.body.classList.contains('is-edit-mode') && !document.body.classList.contains('is-ntp') && !document.querySelector('.plus-popover.open')) {
        layout.reveal(false)
      }
    }, 700)
  },

  setCompact: function (on) {
    if (on === layout.compact) return
    layout.compact = on
    document.body.classList.toggle('plus-compact', on)
    if (on) {
      layout.reveal(false)
    } else {
      document.body.classList.remove('plus-compact-revealed')
      layout.compactTarget = 0
      layout.animateCompact()
    }
  },

  initialize: function () {
    const sidebar = document.createElement('div')
    sidebar.id = 'plus-vtabs'
    sidebar.className = 'theme-background-color theme-text-color'
    const resizer = document.createElement('div')
    resizer.className = 'plus-vtabs-resizer'
    sidebar.appendChild(resizer)
    document.body.appendChild(sidebar)
    layout.sidebar = sidebar

    const title = document.createElement('div')
    title.id = 'plus-vtabs-title'
    title.innerHTML = '<span class="t"></span><span class="u"></span>'
    title.addEventListener('click', () => tabEditor.show(tabs.getSelected()))
    document.getElementById('tabs').appendChild(title)
    layout.title = title

    resizer.addEventListener('mousedown', function (e) {
      e.preventDefault()
      webviews.requestPlaceholder('plusResize')
      const move = ev => {
        layout.pendingWidth = Math.max(150, Math.min(500, ev.clientX))
        document.body.style.setProperty('--plus-vtabs-width', layout.pendingWidth + 'px')
      }
      const up = () => {
        window.removeEventListener('mousemove', move)
        window.removeEventListener('mouseup', up)
        if (layout.pendingWidth) config.set('plusLayout', { verticalWidth: layout.pendingWidth })
        webviews.hidePlaceholder('plusResize')
      }
      window.addEventListener('mousemove', move)
      window.addEventListener('mouseup', up)
    })

    config.listen('plusLayout', function (cfg) {
      layout.setVertical(!!cfg.verticalTabs, cfg.verticalWidth)
      layout.setCompact(!!cfg.compact)
    })

    tasks.on('tab-selected', layout.updateTitle)
    tasks.on('tab-updated', function (id, key) {
      if (id === tabs.getSelected() && (key === 'title' || key === 'url')) layout.updateTitle()
    })

    // compact mode: the strip and the bar itself reveal it
    const navbar = document.getElementById('navbar')
    navbar.addEventListener('mouseenter', () => layout.reveal(true))
    navbar.addEventListener('mouseleave', () => layout.scheduleHide())
    new MutationObserver(function () {
      if (!layout.compact) return
      if (document.body.classList.contains('is-edit-mode') || document.body.classList.contains('is-ntp')) {
        layout.reveal(true)
      } else if (!navbar.matches(':hover')) {
        layout.scheduleHide()
      }
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] })
  }
}

module.exports = layout
