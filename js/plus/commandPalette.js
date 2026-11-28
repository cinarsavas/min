/* Min+ command palette: type "/" in the address bar (off by default) */

const searchbarPlugins = require('searchbar/searchbarPlugins.js')
const config = require('plus/config.js')
const ui = require('plus/ui.js')
const keybindings = require('keybindings.js')

function openURL (url) {
  require('webviews.js').update(tabs.getSelected(), url)
  require('navbar/tabEditor.js').hide()
}

function currentTab () {
  return tabs.get(tabs.getSelected())
}

function search (template) {
  return function (args) {
    if (!args) {
      openURL(template.replace(/[?#].*$/, '').replace('%s', ''))
    } else {
      openURL(template.replace('%s', encodeURIComponent(args)))
    }
  }
}

function done () {
  require('navbar/tabEditor.js').hide()
}

const COMMANDS = [
  { name: 'yt', icon: 'carbon:logo-youtube', desc: 'Search YouTube', run: search('https://www.youtube.com/results?search_query=%s') },
  { name: 'gh', icon: 'carbon:logo-github', desc: 'Search GitHub', run: search('https://github.com/search?q=%s') },
  { name: 'g', icon: 'carbon:search', desc: 'Search Google', run: search('https://www.google.com/search?q=%s') },
  { name: 'r', icon: 'carbon:logo-reddit', desc: 'Search Reddit', run: search('https://www.reddit.com/search/?q=%s') },
  { name: 'wiki', icon: 'carbon:book', desc: 'Search Wikipedia', run: search('https://en.wikipedia.org/w/index.php?search=%s') },
  { name: 'tr', icon: 'carbon:translate', desc: 'Translate page (or text → Google Translate)', run: function (args) {
    if (args) {
      openURL('https://translate.google.com/?sl=auto&tl=en&text=' + encodeURIComponent(args))
    } else {
      const pt = require('pageTranslations.js')
      done()
      pt.translateInto(tabs.getSelected(), 'en')
    }
  } },
  { name: 'dl', icon: 'carbon:video', desc: 'Download this video as MP4 (TurboDL)', run: function (args) {
    done()
    const t = require('plus/turbodl.js')
    if (args) t.start(args, 'mp4')
    else t.resolveURL().then(url => url ? t.start(url, 'mp4') : ui.toast('Open a video first', 'carbon:video-off'))
  } },
  { name: 'mp3', icon: 'carbon:music', desc: 'Download this page\'s audio as MP3 (TurboDL)', run: function (args) {
    done()
    const t = require('plus/turbodl.js')
    if (args) t.start(args, 'mp3')
    else t.resolveURL().then(url => url ? t.start(url, 'mp3') : ui.toast('Open a video first', 'carbon:video-off'))
  } },
  { name: 'pip', icon: 'carbon:popup', desc: 'Picture-in-picture for the video on this page', run: function () {
    done()
    require('plus/videoTools.js').togglePiP()
  } },
  { name: 'speed', icon: 'carbon:meter', desc: 'Set video speed, e.g. /speed 2', run: function (args) {
    done()
    require('plus/videoTools.js').setSpeed(args || 'reset')
  } },
  { name: 'sleep', icon: 'carbon:moon', desc: 'Put all background tabs to sleep', run: function () {
    done()
    const n = require('plus/performance.js').sleepInactive(true)
    ui.toast(n + ' tab' + (n === 1 ? '' : 's') + ' put to sleep', 'carbon:moon')
  } },
  { name: 'game', icon: 'carbon:game-console', desc: 'Toggle game mode', run: function () {
    done()
    const p = require('plus/performance.js')
    p.setGameMode(!p.gameMode)
  } },
  { name: 'dpi', icon: 'carbon:network-3', desc: 'Toggle DPI bypass', run: function () {
    done()
    const cfg = config.get('plusDpi')
    config.set('plusDpi', { enabled: !cfg.enabled })
    ui.toast('DPI bypass ' + (!cfg.enabled ? 'on' : 'off'), 'carbon:network-3')
  } },
  { name: 'split', icon: 'carbon:column', desc: 'Split view with the previous tab (again to close)', run: function () {
    done()
    require('plus/splitView.js').toggle()
  } },
  { name: 'vtabs', icon: 'carbon:open-panel-left', desc: 'Toggle vertical tabs', run: function () {
    done()
    const cfg = config.get('plusLayout')
    config.set('plusLayout', { verticalTabs: !cfg.verticalTabs })
  } },
  { name: 'compact', icon: 'carbon:minimize', desc: 'Toggle compact mode (tab bar hides until hovered)', run: function () {
    done()
    const cfg = config.get('plusLayout')
    config.set('plusLayout', { compact: !cfg.compact })
  } },
  { name: 'curl', icon: 'carbon:terminal', desc: 'Copy this page as a curl command', run: function () {
    done()
    require('plus/devHelpers.js').copyAsCurl(currentTab().url)
  } },
  { name: 'isolate', icon: 'carbon:locked', desc: 'Give this task its own cookies & logins (toggle)', run: function () {
    done()
    require('plus/workspaces.js').toggleIsolation()
  } },
  { name: 'css', icon: 'carbon:paint-brush', desc: 'Edit custom CSS for sites', run: function () {
    openURL('min://settings#plus-settings-container')
  } },
  { name: 'ext', icon: 'carbon:plug', desc: 'Open the extensions folder', run: function () {
    done()
    ipc.send('plusOpenExtensionsFolder')
  } },
  { name: 'ntp', icon: 'carbon:settings-adjust', desc: 'Customize the start page', run: function () {
    done()
    require('browserUI.js').addTab(tabs.add(), { enterEditMode: false })
    setTimeout(() => require('newTabPage.js').toggleCustomizer(true), 350)
  } },
  { name: 'export', icon: 'carbon:cloud-upload', desc: 'Export everything (bookmarks, history, settings, tabs…) to one sync file', run: function () {
    done()
    require('plus/sync.js').export('dialog')
  } },
  { name: 'import', icon: 'carbon:cloud-download', desc: 'Import a sync file', run: function () {
    done()
    require('plus/sync.js').import('dialog')
  } },
  { name: 'downloads', icon: 'carbon:download', desc: 'Download history', run: function () {
    done()
    require('plus/turbodl.js').showHistory()
  } },
  { name: 'settings', icon: 'carbon:settings', desc: 'Open settings', run: function () {
    openURL('min://settings')
  } }
]

function parse (text) {
  const m = text.match(/^\/(\S*)\s*(.*)$/)
  if (!m) return null
  return { name: m[1].toLowerCase(), args: m[2].trim() }
}

function matches (name) {
  return COMMANDS.filter(c => c.name.startsWith(name))
}

function find (name) {
  const exact = COMMANDS.find(c => c.name === name)
  if (exact) return exact
  const list = matches(name)
  return list.length >= 1 ? list[0] : null
}

function showResults (text) {
  searchbarPlugins.reset('plusCommands')
  const q = parse(text)
  if (!q) return
  const list = q.args ? [find(q.name)].filter(Boolean) : matches(q.name)
  list.slice(0, 10).forEach(function (cmd, i) {
    searchbarPlugins.addResult('plusCommands', {
      icon: cmd.icon,
      title: '/' + cmd.name + (q.args && cmd === list[0] ? ' ' + q.args : ''),
      descriptionBlock: cmd.desc,
      click: function () {
        cmd.run(q.args)
      }
    })
  })
  const container = searchbarPlugins.getContainer('plusCommands')
  Array.from(container.children).forEach(function (el, i) {
    el.classList.add('plus-command-item')
    el.style.setProperty('--i', i)
  })
}

function initialize () {
  searchbarPlugins.register('plusCommands', {
    index: 0,
    trigger: function (text) {
      return config.get('plusPalette').enabled && text.startsWith('/')
    },
    showResults: showResults
  })

  searchbarPlugins.registerURLHandler(function (text) {
    if (!config.get('plusPalette').enabled || !text.startsWith('/')) return false
    const q = parse(text)
    const cmd = q && find(q.name)
    if (!cmd) return false
    cmd.run(q.args)
    return true
  })

  keybindings.defineShortcut({ keys: 'mod+/' }, function () {
    if (!config.get('plusPalette').enabled) return
    require('navbar/tabEditor.js').show(tabs.getSelected(), '/')
  })
}

module.exports = { initialize, COMMANDS }
