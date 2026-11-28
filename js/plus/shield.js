/* Min+ shield button (like Brave's): blocked count for this page + turn blocking off for this site in one click.
   Uses Min's own content blocker and its per-site exception list. */

const settings = require('util/settings/settings.js')
const contentBlockingToggle = require('navbar/contentBlockingToggle.js')
const ui = require('plus/ui.js')
const { t } = require('plus/i18n.js')

const shield = {
  button: null,
  counts: {},

  domainOf: function (url) {
    try { return new URL(url).hostname.replace(/^www\./, '') } catch (e) { return '' }
  },

  update: function () {
    const tab = window.tabs && tabs.get(tabs.getSelected())
    const b = shield.button
    if (!tab || !/^https?:/.test(tab.url || '')) {
      b.classList.remove('visible')
      return
    }
    const filtering = settings.get('filtering') || {}
    const globallyOff = filtering.blockingLevel === 0
    const on = !globallyOff && contentBlockingToggle.isBlockingEnabled(tab.url)
    b.classList.add('visible')
    b.classList.toggle('off', !on)
    const count = shield.counts[tab.id] || 0
    b.dataset.count = on && count ? (count > 99 ? '99+' : String(count)) : ''
    b.title = on ? t('shieldOnTitle').replace('%n', count) : t('shieldOffTitle')
  },

  openPanel: function () {
    const tab = tabs.get(tabs.getSelected())
    if (!tab || !tab.url) return
    const domain = shield.domainOf(tab.url)
    const filtering = settings.get('filtering') || {}
    const globallyOff = filtering.blockingLevel === 0
    const on = !globallyOff && contentBlockingToggle.isBlockingEnabled(tab.url)
    const count = shield.counts[tab.id] || 0

    const el = document.createElement('div')
    el.id = 'plus-shield'
    el.className = 'plus-menu'
    el.innerHTML = `
      <div class="sh-domain"></div>
      <button class="pm-item pm-toggle sh-toggle ${on ? 'on' : ''}">
        <i class="i carbon:manage-protection"></i><span class="pm-label"></span><span class="pm-switch"></span>
      </button>
      <div class="sh-count"></div>
      <div class="pm-divider"></div>
      <button class="pm-item sh-settings"><i class="i carbon:settings"></i><span class="pm-label"></span></button>
    `
    el.querySelector('.sh-domain').textContent = domain
    el.querySelector('.sh-toggle .pm-label').textContent = t('shieldToggle')
    el.querySelector('.sh-count').textContent = globallyOff
      ? t('shieldGlobalOff')
      : on ? t('shieldBlocked').replace('%n', count) : t('shieldOffHere')
    el.querySelector('.sh-settings .pm-label').textContent = t('shieldSettings')

    el.querySelector('.sh-toggle').addEventListener('click', function () {
      if (globallyOff) {
        ui.hidePopover()
        require('webviews.js').update(tabs.getSelected(), 'min://settings')
        return
      }
      const turnOn = !contentBlockingToggle.isBlockingEnabled(tab.url)
      this.classList.toggle('on', turnOn)
      // Min's toggle saves the exception and reloads the page
      setTimeout(function () {
        if (turnOn) contentBlockingToggle.enableBlocking(tab.url)
        else contentBlockingToggle.disableBlocking(tab.url)
        ui.hidePopover()
        ui.toast((turnOn ? t('shieldNowOn') : t('shieldNowOff')).replace('%s', domain), 'carbon:manage-protection')
        shield.update()
      }, 180)
    })
    el.querySelector('.sh-settings').addEventListener('click', function () {
      ui.hidePopover()
      require('browserUI.js').addTab(tabs.add({ url: 'min://settings' }), { enterEditMode: false })
    })

    ui.showPopover(el, shield.button, 'plusShield')
  },

  initialize: function () {
    const b = document.createElement('button')
    b.id = 'plus-shield-button'
    b.className = 'navbar-action-button i carbon:manage-protection'
    b.tabIndex = -1
    b.addEventListener('click', function (e) {
      e.stopPropagation()
      if (ui.isPopoverOpen()) ui.hidePopover()
      else shield.openPanel()
    })
    const right = document.querySelector('.navbar-right-actions')
    right.insertBefore(b, right.firstChild)
    shield.button = b

    ipc.on('plusBlockedCounts', function (e, counts) {
      shield.counts = counts || {}
      shield.update()
    })
    tasks.on('tab-selected', shield.update)
    tasks.on('tab-updated', function (id, key) {
      if (key === 'url' && id === tabs.getSelected()) shield.update()
    })
    settings.listen('filtering', () => shield.update())
  }
}

module.exports = shield
