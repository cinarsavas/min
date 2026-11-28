/* Min+ Chrome extensions: install straight from the Chrome Web Store, toolbar menu with popups */

const config = require('plus/config.js')
const ui = require('plus/ui.js')

const STORE_PATTERNS = [
  /^https:\/\/chromewebstore\.google\.com\/detail\/(?:[^/]+\/)?([a-p]{32})/,
  /^https:\/\/chrome\.google\.com\/webstore\/detail\/(?:[^/]+\/)?([a-p]{32})/
]

function storeIdFor (url) {
  for (const re of STORE_PATTERNS) {
    const m = (url || '').match(re)
    if (m) return m[1]
  }
  return null
}

const extensions = {
  list: [],
  button: null,
  addButton: null,

  refresh: async function () {
    extensions.list = await ipc.invoke('plusListExtensions')
    extensions.updateButtons()
    return extensions.list
  },

  updateButtons: function () {
    const enabled = config.get('plusExtensions').enabled !== false
    const tab = window.tabs && tabs.get(tabs.getSelected())
    const id = tab && storeIdFor(tab.url)
    const installed = id && extensions.list.some(e => e.id === id)
    extensions.addButton.classList.toggle('visible', enabled && !!id)
    extensions.addButton.classList.toggle('installed', !!installed)
    extensions.addButton.classList.toggle('carbon:add-alt', !installed)
    extensions.addButton.classList.toggle('carbon:checkmark', !!installed)
    extensions.addButton.title = installed ? 'Added to Min' : 'Add this extension to Min'
    extensions.addButton.dataset.id = id || ''
    extensions.button.classList.toggle('visible', enabled && (extensions.list.length > 0 || !!id))
  },

  install: async function (id) {
    const btn = extensions.addButton
    if (btn.classList.contains('busy')) return
    btn.classList.add('busy')
    btn.title = 'Adding…'
    const result = await ipc.invoke('plusInstallFromStore', id)
    btn.classList.remove('busy')
    if (result.ok) {
      btn.classList.add('success')
      setTimeout(() => btn.classList.remove('success'), 1200)
      ui.toast((result.extension.name || 'Extension') + ' added', 'carbon:checkmark-filled', 2400)
      if (result.warning) setTimeout(() => ui.toast(result.warning, 'carbon:warning', 6000), 2500)
      await extensions.refresh()
      extensions.button.classList.add('bump')
      setTimeout(() => extensions.button.classList.remove('bump'), 700)
    } else {
      btn.classList.add('failed')
      setTimeout(() => btn.classList.remove('failed'), 600)
      ui.toast('Couldn\'t add it: ' + result.error, 'carbon:warning', 5000)
      extensions.updateButtons()
    }
  },

  openPopup: function (ext) {
    ui.hidePopover()
    if (ext.popup) {
      const r = extensions.button.getBoundingClientRect()
      ipc.send('plusOpenExtensionPopup', { url: ext.popup, x: r.right, y: r.bottom + 4 })
    } else if (ext.options) {
      extensions.openTab(ext.options)
    } else {
      ui.toast(ext.name + ' has no popup', 'carbon:information')
    }
  },

  openTab: function (url) {
    require('browserUI.js').addTab(tabs.add({ url }), { enterEditMode: false })
  },

  showMenu: async function () {
    await extensions.refresh()
    const el = document.createElement('div')
    el.id = 'plus-ext-popover'
    const title = document.createElement('div')
    title.className = 'ext-title'
    title.textContent = 'Extensions'
    el.appendChild(title)

    if (!extensions.list.length) {
      const empty = document.createElement('div')
      empty.className = 'ext-empty'
      empty.textContent = 'Nothing installed yet. Open an extension in the Chrome Web Store and press "Add to Min".'
      el.appendChild(empty)
    }

    extensions.list.forEach(function (ext, i) {
      const row = document.createElement('div')
      row.className = 'ext-row'
      row.style.setProperty('--i', i)
      const icon = document.createElement('div')
      icon.className = 'ext-icon'
      if (ext.icon) {
        const img = document.createElement('img')
        img.src = ext.icon
        icon.appendChild(img)
      } else {
        icon.textContent = (ext.name || '?').charAt(0)
      }
      const name = document.createElement('div')
      name.className = 'ext-name'
      name.textContent = ext.name
      const version = document.createElement('small')
      version.textContent = ext.version
      name.appendChild(version)
      row.appendChild(icon)
      row.appendChild(name)
      row.addEventListener('click', () => extensions.openPopup(ext))

      if (ext.options) {
        const opt = document.createElement('button')
        opt.className = 'i carbon:settings'
        opt.title = 'Options'
        opt.addEventListener('click', function (e) {
          e.stopPropagation()
          ui.hidePopover()
          extensions.openTab(ext.options)
        })
        row.appendChild(opt)
      }
      const del = document.createElement('button')
      del.className = 'i carbon:trash-can ext-remove'
      del.title = 'Remove'
      del.addEventListener('click', async function (e) {
        e.stopPropagation()
        if (!del.classList.contains('armed')) {
          del.classList.add('armed')
          del.title = 'Click again to remove'
          setTimeout(() => del.classList.remove('armed'), 2500)
          return
        }
        row.classList.add('gone')
        await ipc.invoke('plusRemoveExtension', ext.id)
        ui.toast(ext.name + ' removed', 'carbon:trash-can')
        setTimeout(() => { row.remove(); extensions.refresh() }, 300)
      })
      row.appendChild(del)
      el.appendChild(row)
    })

    const footer = document.createElement('div')
    footer.className = 'ext-footer'
    const store = document.createElement('button')
    store.textContent = 'Chrome Web Store'
    store.addEventListener('click', () => { ui.hidePopover(); extensions.openTab('https://chromewebstore.google.com/') })
    const folder = document.createElement('button')
    folder.textContent = 'Open folder'
    folder.addEventListener('click', () => { ui.hidePopover(); ipc.send('plusOpenExtensionsFolder') })
    footer.appendChild(store)
    footer.appendChild(folder)
    el.appendChild(footer)

    ui.showPopover(el, extensions.button, 'plusExtensions')
  },

  initialize: function () {
    const right = document.querySelector('.navbar-right-actions')

    const add = document.createElement('button')
    add.id = 'plus-cws-add'
    add.className = 'navbar-action-button i carbon:add-alt'
    add.tabIndex = -1
    add.addEventListener('click', function (e) {
      e.stopPropagation()
      if (add.dataset.id && !add.classList.contains('installed')) extensions.install(add.dataset.id)
    })
    right.insertBefore(add, right.firstChild)
    extensions.addButton = add

    const button = document.createElement('button')
    button.id = 'plus-ext-button'
    button.className = 'navbar-action-button i carbon:plug'
    button.title = 'Extensions'
    button.tabIndex = -1
    button.addEventListener('click', function (e) {
      e.stopPropagation()
      if (ui.isPopoverOpen()) ui.hidePopover()
      else extensions.showMenu()
    })
    right.insertBefore(button, add.nextSibling)
    extensions.button = button

    tasks.on('tab-updated', function (id, key) {
      if (key === 'url' && id === tabs.getSelected()) extensions.updateButtons()
    })
    tasks.on('tab-selected', extensions.updateButtons)
    config.listen('plusExtensions', () => extensions.updateButtons())

    // extensions load in the background at startup
    setTimeout(extensions.refresh, 1500)
  }
}

module.exports = extensions
