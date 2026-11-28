/* Min+ navbar layout:
   left:  [tasks] [back] [forward] [reload]  tabs…
   right: …tabs  [page tools] [+] [⋮]                                                    */

const webviews = require('webviews.js')

const navbarLayout = {
  reloadButton: null,

  updateReload: function () {
    const tab = tabs.get(tabs.getSelected())
    const loading = !!(tab && tab.plusLoading)
    navbarLayout.reloadButton.classList.toggle('carbon:renew', !loading)
    navbarLayout.reloadButton.classList.toggle('carbon:close', loading)
    navbarLayout.reloadButton.title = loading ? 'Stop' : 'Reload (Ctrl+R)'
    navbarLayout.reloadButton.disabled = !tab || !tab.url
  },

  initialize: function () {
    const navbar = document.getElementById('navbar')
    const nav = document.getElementById('toolbar-navigation-buttons')

    // ⋮ goes to the right, after the new tab button
    const menuButton = document.getElementById('menu-button')
    document.querySelector('.navbar-right-actions').appendChild(menuButton)

    // reload / stop
    const reload = document.createElement('button')
    reload.id = 'plus-reload-button'
    reload.className = 'navbar-action-button i carbon:renew'
    reload.tabIndex = -1
    reload.addEventListener('click', function () {
      const tab = tabs.get(tabs.getSelected())
      if (!tab || !tab.url) return
      if (tab.plusLoading) webviews.callAsync(tab.id, 'stop')
      else webviews.callAsync(tab.id, 'reload')
    })
    nav.appendChild(reload)
    navbarLayout.reloadButton = reload

    webviews.bindEvent('did-start-loading', function (tabId) {
      const task = tasks.getTaskContainingTab(tabId)
      if (task && task.tabs.get(tabId)) task.tabs.update(tabId, { plusLoading: true }, false)
      if (tabId === tabs.getSelected()) navbarLayout.updateReload()
    })
    webviews.bindEvent('did-stop-loading', function (tabId) {
      const task = tasks.getTaskContainingTab(tabId)
      if (task && task.tabs.get(tabId)) task.tabs.update(tabId, { plusLoading: false }, false)
      if (tabId === tabs.getSelected()) navbarLayout.updateReload()
    })
    tasks.on('tab-selected', navbarLayout.updateReload)
    tasks.on('tab-updated', function (id, key) {
      if (key === 'url' && id === tabs.getSelected()) navbarLayout.updateReload()
    })

    document.body.classList.add('plus-navbar')
    navbar.dataset.plus = '1'
  }
}

module.exports = navbarLayout
