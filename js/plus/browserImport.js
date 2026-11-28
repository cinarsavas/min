/* Min+ import from browsers already installed on this PC (bookmarks + history) */

const places = require('places/places.js')
const settings = require('util/settings/settings.js')
const ui = require('plus/ui.js')
const { t } = require('plus/i18n.js')

const ICONS = {
  'Google Chrome': 'carbon:application-web',
  'Microsoft Edge': 'carbon:application-web',
  Brave: 'carbon:application-web',
  Firefox: 'carbon:application-web'
}

const browserImport = {
  profiles: null,

  scan: async function () {
    browserImport.profiles = await ipc.invoke('plusImportScan')
    return browserImport.profiles
  },

  run: async function (profile, what, statusEl) {
    statusEl.textContent = t('importReading')
    const data = await ipc.invoke('plusImportRead', profile.id, what)
    if (data.error) {
      statusEl.textContent = data.error
      return null
    }
    const items = []
    ;(data.history || []).forEach(h => items.push(h))
    ;(data.bookmarks || []).forEach(b => items.push(Object.assign({}, b, { isBookmarked: true, visitCount: b.visitCount || 0 })))
    statusEl.textContent = t('importSaving')
    // in chunks so a huge history doesn't freeze anything
    let added = 0
    for (let i = 0; i < items.length; i += 1000) {
      const r = await places.importItems(items.slice(i, i + 1000))
      added += (r && r.added) || 0
    }
    return { bookmarks: (data.bookmarks || []).length, history: (data.history || []).length, added }
  },

  open: async function () {
    const el = document.createElement('div')
    el.id = 'plus-import'
    el.className = 'plus-menu'
    el.innerHTML = '<div class="imp-title"></div><div class="imp-sub"></div><div class="imp-list">…</div>'
    el.querySelector('.imp-title').textContent = t('importTitle')
    el.querySelector('.imp-sub').textContent = t('importSub')
    ui.showPopover(el, null, 'plusImport')
    // centre it
    el.style.left = Math.round(window.innerWidth / 2 - el.offsetWidth / 2) + 'px'
    el.style.top = '70px'

    const list = el.querySelector('.imp-list')
    const profiles = await browserImport.scan()
    list.textContent = ''
    if (!profiles.length) {
      list.textContent = t('importNone')
      return
    }

    profiles.forEach(function (p) {
      const row = document.createElement('div')
      row.className = 'imp-row'
      row.innerHTML = '<i class="i ' + (ICONS[p.browser] || 'carbon:application-web') + '"></i><div class="imp-name"><span></span><small></small></div>' +
        '<label class="imp-check"><input type="checkbox" checked data-k="bookmarks"><span></span></label>' +
        '<label class="imp-check"><input type="checkbox" checked data-k="history"><span></span></label>' +
        '<button class="imp-go"></button>'
      row.querySelector('.imp-name span').textContent = p.browser
      const status = row.querySelector('.imp-name small')
      status.textContent = p.profile || ''
      const [cb1, cb2] = row.querySelectorAll('input')
      row.querySelectorAll('.imp-check span')[0].textContent = t('bookmarksWord')
      row.querySelectorAll('.imp-check span')[1].textContent = t('historyWord')
      if (!p.hasBookmarks) { cb1.checked = false; cb1.disabled = true }
      if (!p.hasHistory) { cb2.checked = false; cb2.disabled = true }
      const go = row.querySelector('.imp-go')
      go.textContent = t('importButton')
      go.addEventListener('click', async function () {
        if (!cb1.checked && !cb2.checked) return
        go.disabled = true
        row.classList.add('busy')
        const result = await browserImport.run(p, { bookmarks: cb1.checked, history: cb2.checked, historyLimit: 5000 }, status)
        row.classList.remove('busy')
        if (result) {
          row.classList.add('done')
          go.textContent = '✓'
          status.textContent = result.bookmarks + ' ' + t('bookmarksWord').toLowerCase() + ', ' + result.history + ' ' + t('historyWord').toLowerCase()
          settings.set('plusImportOffered', true)
          // show the new bookmarks on the start page
          const ntp = require('newTabPage.js')
          if (ntp.els && ntp.els.bookmarks) {
            delete ntp.els.bookmarks.dataset.signature
            ntp.renderBookmarks()
          }
        } else {
          go.disabled = false
        }
      })
      list.appendChild(row)
    })
  },

  /* one-time offer on the start page while Min has no bookmarks */
  maybeOffer: async function () {
    if (settings.get('plusImportOffered')) return
    const ntp = require('newTabPage.js')
    if (!ntp.els || !ntp.els.root || document.getElementById('ntp-import-offer')) return
    const bookmarks = await places.getBookmarksLight()
    if (bookmarks.length > 3) {
      settings.set('plusImportOffered', true)
      return
    }
    const profiles = await browserImport.scan()
    if (!profiles.length) return
    const names = Array.from(new Set(profiles.map(p => p.browser))).slice(0, 2).join(' / ')
    const offer = document.createElement('div')
    offer.id = 'ntp-import-offer'
    offer.innerHTML = '<span></span><button class="go"></button><button class="x i carbon:close"></button>'
    offer.querySelector('span').textContent = t('importOffer').replace('%s', names)
    offer.querySelector('.go').textContent = t('importButton')
    offer.querySelector('.go').addEventListener('click', function () {
      offer.remove()
      browserImport.open()
    })
    offer.querySelector('.x').addEventListener('click', function () {
      settings.set('plusImportOffered', true)
      offer.remove()
    })
    document.getElementById('ntp-main').appendChild(offer)
  },

  initialize: function () {
    setTimeout(browserImport.maybeOffer, 2500)
  }
}

module.exports = browserImport
