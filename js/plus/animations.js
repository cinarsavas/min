/* Min+ animations: tab open/close motion, sliding active-tab indicator, and global motion settings */

const config = require('plus/config.js')
const tabBar = require('navbar/tabBar.js')

const animations = {
  enabled: true,
  indicator: null,

  moveIndicator: function (instant) {
    const ind = animations.indicator
    const active = document.querySelector('.tab-item.active')
    if (!ind || !active || !animations.enabled) {
      if (ind) ind.style.opacity = 0
      return
    }
    const vertical = document.body.classList.contains('plus-vertical-tabs')
    const pr = ind.parentElement.getBoundingClientRect()
    const ar = active.getBoundingClientRect()
    const left = ar.left - pr.left
    const top = ar.top - pr.top
    if (instant) ind.classList.add('no-anim')
    ind.style.opacity = 1
    ind.style.transform = vertical
      ? `translate3d(0, ${top}px, 0)`
      : `translate3d(${left}px, 0, 0)`
    ind.style.width = vertical ? '' : ar.width + 'px'
    ind.style.height = vertical ? ar.height + 'px' : ''
    if (instant) {
      void ind.offsetWidth
      ind.classList.remove('no-anim')
    }
  },

  initialize: function () {
    config.listen('plusAnimations', function (cfg) {
      animations.enabled = cfg.enabled
      document.body.classList.toggle('plus-animations', !!cfg.enabled)
      document.body.style.setProperty('--plus-speed', cfg.speed || 1)
    })

    /* tab open: grow in */
    const originalAdd = tabBar.addTab
    tabBar.addTab = function (tabId) {
      originalAdd.apply(this, arguments)
      if (!animations.enabled) return
      const el = tabBar.getTab(tabId)
      if (!el) return
      el.classList.add('plus-tab-enter')
      requestAnimationFrame(() => requestAnimationFrame(() => {
        el.classList.remove('plus-tab-enter')
        animations.moveIndicator()
      }))
    }

    /* tab close: shrink out, then remove */
    const originalRemove = tabBar.removeTab
    tabBar.removeTab = function (tabId) {
      const el = tabBar.getTab(tabId)
      if (!animations.enabled || !el) {
        return originalRemove.apply(this, arguments)
      }
      const clone = el.cloneNode(true)
      clone.classList.add('plus-tab-leaving')
      clone.removeAttribute('data-tab')
      clone.classList.remove('active')
      clone.style.width = el.offsetWidth + 'px'
      clone.style.height = el.offsetHeight + 'px'
      el.parentNode.insertBefore(clone, el)
      originalRemove.apply(this, arguments)
      requestAnimationFrame(() => clone.classList.add('go'))
      setTimeout(() => {
        clone.remove()
        animations.moveIndicator()
      }, 160)
      animations.moveIndicator()
    }

    /* sliding indicator under the active tab */
    const setupIndicator = function () {
      const inner = document.getElementById('tabs-inner')
      if (!animations.indicator) {
        animations.indicator = document.createElement('div')
        animations.indicator.id = 'plus-tab-indicator'
      }
      if (animations.indicator.parentElement !== inner.parentElement) {
        inner.parentElement.appendChild(animations.indicator)
      }
      animations.moveIndicator(true)
    }
    const originalSetActive = tabBar.setActiveTab
    tabBar.setActiveTab = function () {
      originalSetActive.apply(this, arguments)
      requestAnimationFrame(() => animations.moveIndicator())
    }
    const originalUpdateAll = tabBar.updateAll
    tabBar.updateAll = function () {
      originalUpdateAll.apply(this, arguments)
      setupIndicator()
    }
    animations.setupIndicator = setupIndicator
    document.getElementById('tabs-inner').addEventListener('scroll', () => animations.moveIndicator(true), { passive: true })
    window.addEventListener('resize', debounce(() => animations.moveIndicator(true), 50))
    new ResizeObserver(() => animations.moveIndicator(true)).observe(document.getElementById('tabs-inner'))
    setupIndicator()
  }
}

module.exports = animations
