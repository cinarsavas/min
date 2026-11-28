/* Min+ sync: bookmarks, history, settings, start page, tabs, extensions and download history in one .minsync file.
   Point "sync folder" at OneDrive / Google Drive / Dropbox / a USB stick and it keeps itself up to date. */

const settings = require('util/settings/settings.js')
const places = require('places/places.js')
const ui = require('plus/ui.js')

// settings that belong to one computer and must not be copied
const LOCAL_ONLY = ['plusSync', 'clientID', 'installTime', 'usageData', 'filteringBlockedCount', 'darkThemeIsActive',
  'restartNow', 'lastBookmarksBackup', 'windowAlwaysOnTop', 'passwordManager']

function syncConfig () {
  const cfg = Object.assign({ folder: '', auto: false, includeTabs: true, includeHistory: true, includeMedia: true, deviceId: '', deviceName: '', lastImport: 0, lastExport: 0 }, settings.get('plusSync') || {})
  if (!cfg.deviceId) {
    cfg.deviceId = Math.random().toString(36).slice(2) + Date.now().toString(36)
    settings.set('plusSync', cfg)
  }
  return cfg
}

function saveSync (changes) {
  settings.set('plusSync', Object.assign(syncConfig(), changes))
}

function deviceName () {
  return syncConfig().deviceName || require('os').hostname()
}

const sync = {
  busy: false,

  collectPlaces: async function (includeHistory) {
    const all = includeHistory ? await places.getAllItemsLight() : await places.getBookmarksLight()
    return all
      .map(p => ({
        url: p.url,
        title: p.title,
        visitCount: p.visitCount || 0,
        lastVisit: p.lastVisit || 0,
        isBookmarked: !!p.isBookmarked,
        tags: p.tags || [],
        metadata: p.metadata || {}
      }))
  },

  export: async function (target = 'dialog', quiet = false) {
    if (sync.busy) return
    sync.busy = true
    try {
      const cfg = syncConfig()
      if (!quiet) ui.toast('Packing everything up…', 'carbon:cloud-upload', 1500)
      const result = await ipc.invoke('plusSyncExport', {
        target,
        places: await sync.collectPlaces(cfg.includeHistory),
        deviceId: cfg.deviceId,
        deviceName: deviceName(),
        includeMedia: cfg.includeMedia
      })
      if (result.ok) {
        saveSync({ lastExport: Date.now() })
        if (!quiet) ui.toast('Saved sync file (' + (result.bytes > 1048576 ? (result.bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(result.bytes / 1024)) + ' KB') + ')', 'carbon:checkmark-filled', 2800)
        if (!quiet && target === 'dialog') ipc.send('plusTdlShowFile', result.path)
      } else if (!result.cancelled && !quiet) {
        ui.toast('Sync failed: ' + result.error, 'carbon:warning', 4000)
      }
      return result
    } finally {
      sync.busy = false
    }
  },

  import: async function (source = 'dialog', quiet = false) {
    if (sync.busy) return
    sync.busy = true
    try {
      if (!quiet) ui.toast('Reading sync file…', 'carbon:cloud-download', 1500)
      const result = await ipc.invoke('plusSyncImport', { source })
      if (!result.ok) {
        if (!result.cancelled && !quiet) ui.toast(result.error, 'carbon:warning', 4000)
        return result
      }
      const cfg = syncConfig()

      // settings (everything except this computer's own)
      let settingCount = 0
      Object.keys(result.settings).forEach(function (key) {
        if (LOCAL_ONLY.includes(key)) return
        if (JSON.stringify(settings.get(key)) !== JSON.stringify(result.settings[key])) {
          settings.set(key, result.settings[key])
          settingCount++
        }
      })

      // bookmarks & history: merge, never delete
      const existing = {}
      ;(await places.getAllItemsLight()).forEach(p => { existing[p.url] = p })
      let bookmarks = 0
      let history = 0
      for (const item of result.places) {
        const old = existing[item.url]
        const merged = {
          title: (old && old.lastVisit > item.lastVisit ? old.title : item.title) || item.url,
          isBookmarked: !!((old && old.isBookmarked) || item.isBookmarked),
          tags: Array.from(new Set([].concat(old ? old.tags || [] : [], item.tags || []))),
          visitCount: Math.max(old ? old.visitCount || 0 : 0, item.visitCount || 0),
          lastVisit: Math.max(old ? old.lastVisit || 0 : 0, item.lastVisit || 0),
          metadata: Object.assign({}, item.metadata || {}, old ? old.metadata || {} : {})
        }
        const changed = !old || old.isBookmarked !== merged.isBookmarked || old.visitCount !== merged.visitCount ||
          old.lastVisit !== merged.lastVisit || (old.tags || []).length !== merged.tags.length
        if (changed) {
          await places.updateItem(item.url, merged)
          if (item.isBookmarked && !(old && old.isBookmarked)) bookmarks++
          else history++
        }
      }

      // open tabs from the other computer, as one task
      let tabCount = 0
      if (cfg.includeTabs && result.session && result.session.state && result.meta.deviceId !== cfg.deviceId) {
        const name = 'Tabs from ' + (result.meta.deviceName || 'another PC')
        const urls = []
        result.session.state.tasks.forEach(function (task) {
          const list = Array.isArray(task.tabs) ? task.tabs : (task.tabs && task.tabs.tabs) || []
          list.forEach(function (tab) {
            if (tab.url && !tab.private && !urls.includes(tab.url)) urls.push(tab.url)
          })
        })
        if (urls.length) {
          const old = tasks.find(t => t.name === name)
          if (old && old.id !== tasks.getSelected().id) {
            require('browserUI.js').destroyTask(old.id)
          }
          if (!old || old.id !== tasks.getSelected().id) {
            const taskId = tasks.add({ name }, tasks.getLength())
            const task = tasks.get(taskId)
            urls.forEach(url => task.tabs.add({ url, title: url }))
            tabCount = urls.length
          }
        }
      }

      // reload start page media (same file name, new content)
      require('newTabPage.js').config = null
      const ntp = require('newTabPage.js')
      ntp.config = ntp.getConfig()
      ntp.apply()
      ntp.loadMedia()

      saveSync({ lastImport: result.meta.createdAt })
      const parts = []
      if (bookmarks) parts.push(bookmarks + ' bookmarks')
      if (history) parts.push(history + ' history items')
      if (tabCount) parts.push(tabCount + ' tabs')
      if (settingCount) parts.push('settings')
      if (result.extCount) parts.push(result.extCount + ' extensions')
      if (!quiet || parts.length) {
        ui.toast('Synced from ' + (result.meta.deviceName || 'file') + (parts.length ? ': ' + parts.join(', ') : ' (nothing new)'), 'carbon:checkmark-filled', 4000)
      }
      return result
    } finally {
      sync.busy = false
    }
  },

  /* folder sync: pull newer files from other computers, push ours */
  tick: async function () {
    const cfg = syncConfig()
    if (!cfg.auto || !cfg.folder || sync.busy) return
    const remote = await ipc.invoke('plusSyncPeek')
    if (remote && remote.deviceId !== cfg.deviceId && remote.createdAt > cfg.lastImport) {
      await sync.import('folder', true)
    }
    // only re-pack when something actually changed
    const signature = await sync.signature()
    if (signature === sync.lastSignature && remote && remote.deviceId === cfg.deviceId) return
    const result = await sync.export('folder', true)
    if (result && result.ok) sync.lastSignature = signature
  },

  lastSignature: null,
  signature: async function () {
    const items = await places.getBookmarksLight()
    let latest = 0
    items.forEach(i => { if (i.lastVisit > latest) latest = i.lastVisit })
    // (plusSync itself changes on every export, so it's left out)
    const s = JSON.stringify(Object.assign({}, settings.list || {}, { plusSync: null }))
    let hash = 0
    for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) | 0
    const tabCount = tasks.getLength() + ':' + tasks.map(t => t.tabs.count()).join(',')
    return [items.length, latest, hash, tabCount].join('|')
  },

  initialize: function () {
    // the settings page asks for these through its preload
    require('webviews.js').bindIPC('plusAction', function (tabId, args) {
      const tab = tabs.get(tabId)
      if (!tab || !tab.url.startsWith('min://app/pages/settings')) return
      const action = args[0] && args[0].action
      if (action === 'syncExport') sync.export('dialog')
      if (action === 'syncImport') sync.import('dialog')
      if (action === 'syncNow') {
        if (!syncConfig().folder) ui.toast('Set a sync folder first', 'carbon:warning')
        else sync.tick().then(() => ui.toast('Sync folder is up to date', 'carbon:checkmark-filled'))
      }
      if (action === 'openExtensionsFolder') ipc.send('plusOpenExtensionsFolder')
      if (action === 'makeDefaultBrowser') ipc.send('plusMakeDefaultBrowser')
      if (action === 'showErrorLog') ipc.send('plusShowErrorLog')
      if (action === 'importBrowser') require('plus/browserImport.js').open()
    })

    syncConfig()
    setTimeout(sync.tick, 8000)
    setInterval(sync.tick, 5 * 60 * 1000)
    // also push when you switch away from Min (debounced)
    let blurTimer = null
    ipc.on('blur', function () {
      clearTimeout(blurTimer)
      blurTimer = setTimeout(sync.tick, 30 * 1000)
    })
  }
}

module.exports = sync
