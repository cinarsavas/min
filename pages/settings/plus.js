/* Min+ settings section */

;(function () {
  const DEFAULTS = {
    plusTabSleep: { enabled: true, minutes: 10, keepAudible: true, ramMeter: false, limitMB: 1200 },
    plusMemory: { lowMemory: false, freeClosedTabs: true, unloadOtherTasks: true, otherTasksMinutes: 15 },
    plusDefaultBrowser: {},
    plusGameMode: { enabled: false, sleepTabs: true, keepAudible: true },
    plusDpi: { enabled: false, exePath: '', args: '', port: 1080, mode: 'list', sites: 'discord.com\ndiscord.gg\ndiscordapp.com\ndiscordapp.net\ndiscord.media\ndiscordcdn.com' },
    plusVideo: { enabled: false, sponsorBlock: true, sponsorCategories: 'sponsor,selfpromo,interaction,intro,outro', speedStep: 0.25 },
    plusPalette: { enabled: false },
    plusTurboDL: { outputDir: '', videoQuality: 'best', audioQuality: '320', cookiesFromBrowser: '', ytdlpPath: '', ffmpegPath: '' },
    plusLayout: { verticalTabs: false, verticalWidth: 240, compact: false },
    plusAnimations: { enabled: true, speed: 1 },
    plusSiteCSS: { enabled: true, rules: '' },
    plusExtensions: { enabled: true },
    plusClipboard: { mode: 'ask' },
    plusSitePermissions: {},
    plusSync: { folder: '', auto: false, includeTabs: true, includeHistory: true, includeMedia: true, deviceName: '' }
  }

  const SECTIONS = [
    {
      title: 'Site permissions',
      icon: 'carbon:locked',
      key: 'plusClipboard',
      desc: 'Pages can silently put text on your clipboard, like a fake "verify you\'re human" page that copies a PowerShell command and tells you to paste it into Win+R. Min+ keeps your clipboard as it was and asks you first. Copying text you selected yourself is never asked about.',
      fields: [
        { name: 'mode', type: 'select', label: 'When a site wants to change your clipboard', options: [['ask', 'Ask me (recommended)'], ['allow', 'Always allow'], ['block', 'Always block']] },
        { name: '_sites', type: 'sitelist', label: 'Answers you\'ve given to sites' }
      ]
    },
    {
      title: 'Default browser',
      icon: 'carbon:application-web',
      key: 'plusDefaultBrowser',
      desc: 'Opens Windows\' default apps page with Min selected. Set "Min" for HTTP, HTTPS and .html so links from other apps open here.',
      fields: [
        { name: '_default', type: 'button', label: 'Make Min+ the default browser…', action: 'makeDefaultBrowser', icon: 'carbon:checkmark', primary: true }
      ]
    },
    {
      title: 'Problems',
      icon: 'carbon:warning',
      key: 'plusDefaultBrowser',
      desc: 'Errors and crashes are written to a log instead of popping up. If something breaks, send this file.',
      fields: [
        { name: '_log', type: 'button', label: 'Open error log', action: 'showErrorLog', icon: 'carbon:document' }
      ]
    },
    {
      title: 'Sync',
      icon: 'carbon:cloud',
      key: 'plusSync',
      wide: true,
      desc: 'One file with everything: bookmarks, history, settings, your start page (with its video), open tabs, download history, userscripts and extensions. Take it to another PC and import it. Or set a sync folder inside OneDrive / Google Drive / Dropbox and every PC that uses it stays in sync on its own.',
      fields: [
        { name: '_export', type: 'button', label: 'Export everything…', action: 'syncExport', icon: 'carbon:cloud-upload', primary: true },
        { name: '_import', type: 'button', label: 'Import a sync file…', action: 'syncImport', icon: 'carbon:cloud-download' },
        { name: '_importBrowser', type: 'button', label: 'Import from Chrome, Edge, Brave, Opera, Firefox…', action: 'importBrowser', icon: 'carbon:application-web' },
        { name: 'folder', type: 'text', label: 'Sync folder (e.g. C:\\Users\\you\\OneDrive\\Min)', placeholder: 'Leave empty to only use export / import' },
        { name: 'auto', type: 'toggle', label: 'Keep the sync folder up to date automatically (every 5 minutes)', showIf: c => !!c.folder },
        { name: '_now', type: 'button', label: 'Sync now', action: 'syncNow', icon: 'carbon:renew', showIf: c => !!c.folder },
        { name: 'deviceName', type: 'text', label: 'This computer\'s name', placeholder: 'Shown as "Tabs from …" on your other PCs' },
        { name: 'includeTabs', type: 'toggle', label: 'Bring over open tabs (as a "Tabs from …" task)' },
        { name: 'includeHistory', type: 'toggle', label: 'Include history (not just bookmarks)' },
        { name: 'includeMedia', type: 'toggle', label: 'Include the start page image/video' }
      ]
    },
    {
      title: 'Memory',
      icon: 'carbon:chip',
      key: 'plusMemory',
      desc: 'Most of Min\'s memory is used by the websites themselves. These free it sooner. Low memory mode costs some isolation between sites.',
      fields: [
        { name: 'lowMemory', type: 'toggle', label: 'Low memory mode: share processes between tabs of the same site (restart needed)' },
        { name: 'unloadOtherTasks', type: 'toggle', label: 'Unload pages in other tasks you haven\'t used for a while' },
        { name: 'otherTasksMinutes', type: 'number', label: 'After this many minutes', min: 5, max: 600, dep: 'unloadOtherTasks' }
      ]
    },
    {
      title: 'Tab sleeping',
      icon: 'carbon:moon',
      key: 'plusTabSleep',
      desc: 'Unloads tabs you haven\'t looked at for a while. They reload when you click them.',
      fields: [
        { name: 'enabled', type: 'toggle', label: 'Put inactive tabs to sleep' },
        { name: 'minutes', type: 'number', label: 'After this many minutes', min: 1, max: 600, dep: 'enabled' },
        { name: 'limitMB', type: 'number', label: 'Also sleep the oldest tabs when Min+ uses more than this many MB (0 = off)', min: 0, max: 32000, dep: 'enabled' },
        { name: 'keepAudible', type: 'toggle', label: 'Never sleep tabs that are playing audio', dep: 'enabled' },
        { name: 'ramMeter', type: 'toggle', label: 'Show RAM meter in the tab bar (click it for per-tab usage)', dep: 'enabled' }
      ]
    },
    {
      title: 'Game mode',
      icon: 'carbon:game-console',
      key: 'plusGameMode',
      desc: 'Ctrl+Shift+G (or /game) frees memory and lowers Min\'s CPU priority while you play.',
      fields: [
        { name: 'enabled', type: 'toggle', label: 'Enable game mode' },
        { name: 'sleepTabs', type: 'toggle', label: 'Sleep all background tabs when turned on', dep: 'enabled' },
        { name: 'keepAudible', type: 'toggle', label: 'Keep music tabs playing', dep: 'enabled' }
      ]
    },
    {
      title: 'DPI bypass',
      icon: 'carbon:network-3',
      key: 'plusDpi',
      desc: 'Routes sites through a local DPI-bypass proxy such as ByeDPI (ciadpi.exe). Min starts and stops it for you. Leave the path empty if you already run a SOCKS5 proxy yourself (for example WARP in proxy mode on port 40000).',
      fields: [
        { name: 'enabled', type: 'toggle', label: 'Enable DPI bypass' },
        { name: 'mode', type: 'select', label: 'Use it for', options: [['list', 'Only the sites below'], ['all', 'All sites']], dep: 'enabled' },
        { name: 'sites', type: 'textarea', label: 'Sites (one per line, subdomains included)', dep: 'enabled', showIf: c => c.mode !== 'all' },
        { name: 'exePath', type: 'text', label: 'ByeDPI path', placeholder: 'C:\\Tools\\byedpi\\ciadpi.exe', dep: 'enabled' },
        { name: 'args', type: 'text', label: 'Arguments ({port} is replaced)', placeholder: '-i 127.0.0.1 -p {port} -d 1 -r 1+s', dep: 'enabled' },
        { name: 'port', type: 'number', label: 'SOCKS port', min: 1, max: 65535, dep: 'enabled' }
      ]
    },
    {
      title: 'Video tools',
      icon: 'carbon:video',
      key: 'plusVideo',
      desc: 'Alt+P picture-in-picture · Alt+. faster · Alt+, slower · Alt+/ toggle 1×/2×.',
      fields: [
        { name: 'enabled', type: 'toggle', label: 'Enable video tools' },
        { name: 'speedStep', type: 'number', label: 'Speed step', min: 0.05, max: 2, step: 0.05, dep: 'enabled' },
        { name: 'sponsorBlock', type: 'toggle', label: 'Skip YouTube sponsors (SponsorBlock)', dep: 'enabled' },
        { name: 'sponsorCategories', type: 'text', label: 'Categories to skip', dep: 'enabled', showIf: c => c.sponsorBlock }
      ]
    },
    {
      title: 'Command palette',
      icon: 'carbon:terminal',
      key: 'plusPalette',
      desc: 'Type / in the address bar (or press Ctrl+/) for commands: /yt, /gh, /dl, /mp3, /pip, /speed, /sleep, /game, /dpi, /split, /vtabs, /compact, /curl, /isolate, /ntp …',
      fields: [
        { name: 'enabled', type: 'toggle', label: 'Enable command palette' }
      ]
    },
    {
      title: 'TurboDL',
      icon: 'carbon:download',
      key: 'plusTurboDL',
      desc: 'Built-in video and audio downloader (yt-dlp + FFmpeg, fetched automatically on first use). Alt+D, the download button on video sites, or right-click.',
      fields: [
        { name: 'outputDir', type: 'text', label: 'Save to', placeholder: 'Your Downloads folder' },
        { name: 'videoQuality', type: 'select', label: 'Default video quality', options: [['best', 'Best'], ['2160', '4K'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']] },
        { name: 'audioQuality', type: 'select', label: 'Default MP3 quality', options: [['320', '320 kbps'], ['256', '256 kbps'], ['192', '192 kbps'], ['128', '128 kbps']] },
        { name: 'cookiesFromBrowser', type: 'select', label: 'Use logins from (for age-restricted/private videos)', options: [['', 'Nothing'], ['firefox', 'Firefox'], ['chrome', 'Chrome'], ['edge', 'Edge'], ['brave', 'Brave'], ['opera', 'Opera']] },
        { name: 'ytdlpPath', type: 'text', label: 'Custom yt-dlp.exe (optional)', placeholder: 'Downloaded automatically' },
        { name: 'ffmpegPath', type: 'text', label: 'Custom FFmpeg folder (optional)', placeholder: 'Downloaded automatically' }
      ]
    },
    {
      title: 'Layout',
      icon: 'carbon:open-panel-left',
      key: 'plusLayout',
      desc: 'Split view: Ctrl+Shift+S or right-click a link → Open link in split view.',
      fields: [
        { name: 'verticalTabs', type: 'toggle', label: 'Vertical tabs' },
        { name: 'verticalWidth', type: 'number', label: 'Sidebar width (or drag its edge)', min: 150, max: 500, dep: 'verticalTabs' },
        { name: 'compact', type: 'toggle', label: 'Compact mode (tab bar hides until you hover the top edge)' }
      ]
    },
    {
      title: 'Animations',
      icon: 'carbon:magic-wand',
      key: 'plusAnimations',
      fields: [
        { name: 'enabled', type: 'toggle', label: 'Smooth animations' },
        { name: 'speed', type: 'range', label: 'Animation speed', min: 0.5, max: 2, step: 0.1, dep: 'enabled' }
      ]
    },
    {
      title: 'Custom CSS for sites',
      icon: 'carbon:paint-brush',
      key: 'plusSiteCSS',
      desc: 'Start each block with @site and the domains it applies to (or * for every site).',
      fields: [
        { name: 'enabled', type: 'toggle', label: 'Apply custom CSS' },
        { name: 'rules', type: 'code', label: '', dep: 'enabled', placeholder: '@site youtube.com\nytd-rich-shelf-renderer { display: none !important; }\n\n@site *\n::-webkit-scrollbar { width: 8px; }' }
      ]
    },
    {
      title: 'Chrome extensions',
      icon: 'carbon:plug',
      key: 'plusExtensions',
      desc: 'Open any extension on the Chrome Web Store and press "Add to Min" in the tab bar. Installed extensions live behind the plug button. Content-blocking and page-changing extensions work best; ones that need Chrome-only APIs may not.',
      restart: true,
      fields: [
        { name: 'enabled', type: 'toggle', label: 'Enable extensions' },
        { name: '_folder', type: 'button', label: 'Open extensions folder', action: 'openExtensionsFolder', icon: 'carbon:folder', dep: 'enabled' }
      ]
    }
  ]

  // order on the page: everyday things first, optional extras after
  const ORDER = ['Sync', 'Site permissions', 'Default browser', 'TurboDL', 'Chrome extensions', 'Layout', 'Animations', 'Custom CSS for sites',
    'Memory', 'Tab sleeping', 'Game mode', 'DPI bypass', 'Video tools', 'Command palette', 'Problems']

  const container = document.getElementById('plus-settings-body')
  const values = {}

  function save (key) {
    settings.set(key, values[key])
  }

  // rendered with the same markup as Min's own sections (h3, setting-section, native controls, links)
  function render () {
    container.textContent = ''
    ORDER.forEach(function (title) {
      const section = SECTIONS.find(x => x.title === title)
      if (!section) return
      const c = values[section.key]

      const box = document.createElement('div')
      box.className = 'settings-container plus-section'
      box.id = 'plus-' + section.key + '-container'

      const h3 = document.createElement('h3')
      h3.textContent = section.title
      box.appendChild(h3)

      if (section.desc) {
        const d = document.createElement('div')
        d.className = 'settings-info-subheading'
        d.textContent = section.desc
        box.appendChild(d)
      }

      section.fields.forEach(function (f) {
        if (f.dep && !c[f.dep]) return
        if (f.showIf && !f.showIf(c)) return
        const row = document.createElement('div')
        row.className = 'setting-section'
        const id = 'plus-' + section.key + '-' + f.name

        if (f.type === 'sitelist') {
          const KIND = { notifications: 'Notifications', media: 'Camera/microphone', pointerLock: 'Mouse lock', clipboard: 'Clipboard' }
          const sites = values.plusSitePermissions || {}
          const hosts = Object.keys(sites).sort()
          const title = document.createElement('div')
          title.textContent = f.label + (hosts.length ? '' : ': none yet')
          row.appendChild(title)
          hosts.forEach(function (host) {
            Object.keys(sites[host]).forEach(function (kind) {
              const line = document.createElement('div')
              line.className = 'plus-site-perm'
              line.textContent = host + ' · ' + (KIND[kind] || kind) + ': ' + (sites[host][kind] === 'allow' ? 'allowed' : 'blocked') + '  '
              const a = document.createElement('a')
              a.href = '#'
              a.className = 'plus-link'
              a.textContent = 'Forget'
              a.addEventListener('click', function (e) {
                e.preventDefault()
                delete sites[host][kind]
                if (!Object.keys(sites[host]).length) delete sites[host]
                settings.set('plusSitePermissions', sites)
                render()
              })
              line.appendChild(a)
              row.appendChild(line)
            })
          })
          box.appendChild(row)
          return
        }

        if (f.type === 'button') {
          const a = document.createElement('a')
          a.href = '#'
          a.className = 'plus-link'
          a.textContent = f.label
          a.addEventListener('click', function (e) {
            e.preventDefault()
            postMessage({ message: 'plusAction', action: f.action })
          })
          row.appendChild(a)
          box.appendChild(row)
          return
        }

        const label = document.createElement('label')
        label.htmlFor = id
        label.textContent = f.label
        let input

        if (f.type === 'toggle') {
          input = document.createElement('input')
          input.type = 'checkbox'
          input.checked = !!c[f.name]
          input.addEventListener('change', function () {
            c[f.name] = input.checked
            save(section.key)
            if (section.restart) document.getElementById('restart-required-banner').hidden = false
            render()
          })
          input.id = id
          row.appendChild(input)
          row.appendChild(label)
        } else if (f.type === 'select') {
          input = document.createElement('select')
          f.options.forEach(function ([v, t]) {
            const o = document.createElement('option')
            o.value = v
            o.textContent = t
            input.appendChild(o)
          })
          input.value = c[f.name]
          input.addEventListener('change', function () {
            c[f.name] = input.value
            save(section.key)
            render()
          })
          input.id = id
          row.appendChild(label)
          row.appendChild(input)
        } else if (f.type === 'textarea' || f.type === 'code') {
          input = document.createElement('textarea')
          input.rows = f.type === 'code' ? 8 : 5
          input.spellcheck = false
          input.placeholder = f.placeholder || ''
          input.value = c[f.name] || ''
          input.className = 'plus-textarea'
          input.addEventListener('change', function () {
            c[f.name] = input.value
            save(section.key)
          })
          input.id = id
          if (f.label) {
            row.appendChild(label)
            row.appendChild(document.createElement('br'))
          }
          row.appendChild(input)
        } else {
          input = document.createElement('input')
          input.type = f.type === 'range' || f.type === 'number' ? 'number' : 'text'
          if (f.min !== undefined) input.min = f.min
          if (f.max !== undefined) input.max = f.max
          if (f.step !== undefined) input.step = f.step
          input.placeholder = f.placeholder || ''
          input.value = c[f.name] === undefined ? '' : c[f.name]
          input.className = input.type === 'number' ? 'plus-number' : 'plus-text'
          input.addEventListener('change', function () {
            c[f.name] = input.type === 'number' ? parseFloat(input.value) : input.value.trim().replace(/^"|"$/g, '')
            save(section.key)
          })
          input.id = id
          row.appendChild(label)
          row.appendChild(input)
        }
        box.appendChild(row)
      })

      container.appendChild(box)
    })
  }

  let pending = Object.keys(DEFAULTS).length
  Object.keys(DEFAULTS).forEach(function (key) {
    settings.get(key, function (value) {
      values[key] = Object.assign({}, DEFAULTS[key], value || {})
      pending--
      if (pending === 0) render()
    })
  })
})()
