/* TurboDL, built into Min: download videos (MP4) or audio (MP3) from YouTube, TikTok, Instagram and anything else yt-dlp supports */

const webviews = require('webviews.js')
const settings = require('util/settings/settings.js')
const ui = require('plus/ui.js')

const SITE_PATTERNS = [
  /(^|\.)youtube\.com\/(watch|shorts|live|embed)/,
  /(^|\.)youtu\.be\//,
  /(^|\.)music\.youtube\.com\/watch/,
  /(^|\.)tiktok\.com\/.+\/video\//,
  /(^|\.)tiktok\.com\/@/,
  /(^|\.)instagram\.com\/(p|reel|reels|tv|stories)\//,
  /(^|\.)(twitter|x)\.com\/.+\/status\//,
  /(^|\.)twitch\.tv\/(videos|.+\/clip)\//,
  /(^|\.)clips\.twitch\.tv\//,
  /(^|\.)reddit\.com\/r\/.+\/comments\//,
  /(^|\.)vimeo\.com\/\d+/,
  /(^|\.)soundcloud\.com\/.+\/.+/,
  /(^|\.)dailymotion\.com\/video\//,
  /(^|\.)facebook\.com\/.+\/videos\//,
  /(^|\.)facebook\.com\/(watch|reel)/,
  /(^|\.)bilibili\.com\/video\//,
  /(^|\.)kick\.com\/.+/,
  /(^|\.)streamable\.com\//,
  /(^|\.)pinterest\.[a-z.]+\/pin\//
]

const VIDEO_QUALITIES = [['best', 'Best'], ['2160', '4K'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']]
const AUDIO_QUALITIES = [['320', '320k'], ['256', '256k'], ['192', '192k'], ['128', '128k']]

const turbodl = {
  button: null,
  popover: null,
  tray: null,
  trayShown: false,
  trayHeight: 64,
  jobs: {}, // id: { el, status, file, url }
  format: 'mp4',

  config: function () {
    return Object.assign({ videoQuality: 'best', audioQuality: '320', lastFormat: 'mp4' }, settings.get('plusTurboDL') || {})
  },
  saveConfig: function (changes) {
    settings.set('plusTurboDL', Object.assign({}, settings.get('plusTurboDL') || {}, changes))
  },

  isSupported: function (url) {
    if (!url || !/^https?:/.test(url)) return false
    const stripped = url.replace(/^https?:\/\/(www\.|m\.)?/, '')
    return SITE_PATTERNS.some(re => re.test(stripped))
  },

  // feed pages (TikTok For You, Instagram home…) aren't a single video, but the button still makes sense there
  isMediaHost: function (url) {
    try {
      return /(^|\.)(tiktok\.com|instagram\.com|youtube\.com|x\.com|twitter\.com|twitch\.tv|reddit\.com|facebook\.com)$/.test(new URL(url).hostname)
    } catch (e) {
      return false
    }
  },

  updateButton: function () {
    const tab = tabs.get(tabs.getSelected())
    const show = !!tab && (turbodl.isSupported(tab.url) || turbodl.isMediaHost(tab.url))
    turbodl.button.classList.toggle('visible', show)
  },

  /* asks the page which video is on screen (used on feed pages) */
  pendingMediaRequest: null,
  resolveURL: function () {
    const tab = tabs.get(tabs.getSelected())
    if (!tab || !tab.url) return Promise.resolve(null)
    if (turbodl.isSupported(tab.url)) return Promise.resolve(tab.url)
    return new Promise(function (resolve) {
      const timer = setTimeout(() => { turbodl.pendingMediaRequest = null; resolve(null) }, 1000)
      turbodl.pendingMediaRequest = function (url) {
        clearTimeout(timer)
        turbodl.pendingMediaRequest = null
        resolve(url)
      }
      webviews.callAsync(tab.id, 'send', ['plusGetMediaURL'])
    })
  },
  openForCurrentPage: async function (anchor) {
    const url = await turbodl.resolveURL()
    if (!url) {
      ui.toast('Open a video (or scroll one into view) first', 'carbon:video-off', 2600)
      return
    }
    turbodl.openPopover(url, anchor)
  },

  /* ---------- popover ---------- */

  buildPopover: function () {
    const el = document.createElement('div')
    el.id = 'plus-tdl-popover'
    el.hidden = true
    el.innerHTML = `
      <div class="tdl-title"><i class="i carbon:document-video"></i><span>TurboDL</span></div>
      <div class="tdl-url"></div>
      <div class="tdl-segment">
        <div class="tdl-segment-pill"></div>
        <button data-format="mp4"><i class="i carbon:video"></i> Video</button>
        <button data-format="mp3"><i class="i carbon:music"></i> Audio</button>
      </div>
      <div class="tdl-chips"></div>
      <button class="tdl-go"><span>Download</span><i class="i carbon:arrow-right"></i></button>
    `
    el.querySelectorAll('.tdl-segment button').forEach(b => {
      b.addEventListener('click', () => turbodl.setFormat(b.dataset.format))
    })
    el.querySelector('.tdl-go').addEventListener('click', function () {
      const btn = el.querySelector('.tdl-go')
      btn.classList.add('launch')
      setTimeout(function () {
        btn.classList.remove('launch')
        ui.hidePopover()
        const cfg = turbodl.config()
        turbodl.start(el.dataset.url, turbodl.format, turbodl.format === 'mp3' ? cfg.audioQuality : cfg.videoQuality)
      }, 260)
    })
    turbodl.popover = el
  },
  setFormat: function (format) {
    turbodl.format = format
    turbodl.saveConfig({ lastFormat: format })
    const el = turbodl.popover
    el.dataset.format = format
    el.querySelectorAll('.tdl-segment button').forEach(b => b.classList.toggle('active', b.dataset.format === format))
    turbodl.renderChips()
  },
  renderChips: function () {
    const cfg = turbodl.config()
    const chips = turbodl.popover.querySelector('.tdl-chips')
    empty(chips)
    const list = turbodl.format === 'mp3' ? AUDIO_QUALITIES : VIDEO_QUALITIES
    const key = turbodl.format === 'mp3' ? 'audioQuality' : 'videoQuality'
    list.forEach(function ([value, label], i) {
      const c = document.createElement('button')
      c.className = 'tdl-chip'
      c.textContent = label
      c.style.setProperty('--i', i)
      c.classList.toggle('active', String(cfg[key]) === value)
      c.addEventListener('click', function () {
        turbodl.saveConfig({ [key]: value })
        chips.querySelectorAll('.tdl-chip').forEach(x => x.classList.toggle('active', x === c))
      })
      chips.appendChild(c)
    })
  },
  openPopover: function (url, anchor) {
    if (!turbodl.popover) turbodl.buildPopover()
    const el = turbodl.popover
    el.dataset.url = url
    el.querySelector('.tdl-url').textContent = url.replace(/^https?:\/\/(www\.)?/, '')
    turbodl.setFormat(turbodl.config().lastFormat || 'mp4')
    ui.showPopover(el, anchor || turbodl.button, 'turbodl')
  },

  /* ---------- downloads ---------- */

  start: function (url, format = 'mp4', quality) {
    if (!url) return
    const id = 'tdl' + Date.now() + Math.random().toString(36).slice(2, 6)
    const card = turbodl.createCard(id, url, format)
    turbodl.jobs[id] = { el: card, status: 'queued', url, format }
    turbodl.showTray()
    ipc.invoke('plusTdlStart', { id, url, format, quality })
    return id
  },

  createCard: function (id, url, format) {
    const card = document.createElement('div')
    card.className = 'tdl-card entering'
    card.dataset.status = 'starting'
    card.innerHTML = `
      <div class="tdl-ring">
        <svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15.5"/><circle class="fg" cx="18" cy="18" r="15.5"/></svg>
        <i class="i ${format === 'mp3' ? 'carbon:music' : 'carbon:video'}"></i>
        <i class="i carbon:checkmark tdl-done-icon"></i>
      </div>
      <div class="tdl-info">
        <div class="tdl-name"></div>
        <div class="tdl-meta">Starting…</div>
      </div>
      <button class="tdl-action i carbon:close" title="Cancel"></button>
      <div class="tdl-bar"><div></div></div>
    `
    card.querySelector('.tdl-name').textContent = url.replace(/^https?:\/\/(www\.)?/, '')
    card.querySelector('.tdl-action').addEventListener('click', function (e) {
      e.stopPropagation()
      const job = turbodl.jobs[id]
      if (job && (job.status === 'done' || job.status === 'error' || job.status === 'cancelled')) {
        turbodl.removeCard(id)
      } else {
        ipc.send('plusTdlCancel', id)
      }
    })
    card.addEventListener('click', function () {
      const job = turbodl.jobs[id]
      if (job && job.status === 'done') {
        ipc.send('plusTdlShowFile', job.file)
      } else if (job && job.status === 'error') {
        ui.toast(job.error || 'Download failed', 'carbon:warning', 5000)
      }
    })
    card.addEventListener('dblclick', function () {
      const job = turbodl.jobs[id]
      if (job && job.status === 'done') ipc.send('plusTdlOpenFile', job.file)
    })
    turbodl.tray.querySelector('.tdl-cards').prepend(card)
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.remove('entering')))
    return card
  },

  setProgress: function (card, percent) {
    const p = Math.max(0, Math.min(100, percent || 0))
    card.style.setProperty('--p', p)
    const circle = card.querySelector('.fg')
    circle.style.strokeDashoffset = (97.4 * (1 - p / 100)).toFixed(2)
    card.querySelector('.tdl-bar div').style.transform = 'scaleX(' + (p / 100) + ')'
  },

  onProgress: function (data) {
    const job = turbodl.jobs[data.id]
    if (!job) return
    const card = job.el
    const meta = card.querySelector('.tdl-meta')
    job.status = data.status
    card.dataset.status = data.status

    if (data.title) card.querySelector('.tdl-name').textContent = data.title

    switch (data.status) {
      case 'starting':
        meta.textContent = 'Fetching info…'
        break
      case 'downloading':
        turbodl.setProgress(card, data.percent)
        meta.textContent = [Math.round(data.percent || 0) + '%', data.speed, data.eta && data.eta !== 'NA' ? data.eta + ' left' : ''].filter(Boolean).join(' · ')
        break
      case 'processing':
        turbodl.setProgress(card, 100)
        meta.textContent = job.format === 'mp3' ? 'Converting to MP3…' : 'Merging…'
        break
      case 'done':
        job.file = data.file
        turbodl.setProgress(card, 100)
        meta.textContent = 'Done · click to show'
        card.querySelector('.tdl-action').className = 'tdl-action i carbon:close'
        card.querySelector('.tdl-action').title = 'Dismiss'
        card.classList.add('burst')
        turbodl.recordDownload({ title: card.querySelector('.tdl-name').textContent, url: job.url, file: data.file, format: job.format, device: require('os').hostname() })
        ui.toast('Downloaded ' + (card.querySelector('.tdl-name').textContent || '').slice(0, 50), 'carbon:checkmark-filled')
        setTimeout(() => turbodl.removeCard(data.id), 12000)
        break
      case 'error':
        job.error = data.error
        meta.textContent = (data.error || 'Failed').replace(/^ERROR:\s*/, '').slice(0, 120)
        card.querySelector('.tdl-action').title = 'Dismiss'
        card.classList.add('shake')
        break
      case 'cancelled':
        meta.textContent = 'Cancelled'
        setTimeout(() => turbodl.removeCard(data.id), 1500)
        break
    }
  },

  removeCard: function (id) {
    const job = turbodl.jobs[id]
    if (!job) return
    delete turbodl.jobs[id]
    job.el.classList.add('leaving')
    setTimeout(function () {
      job.el.remove()
      if (Object.keys(turbodl.jobs).length === 0) turbodl.hideTray()
    }, 320)
  },

  /* ---------- download history (synced with everything else) ---------- */

  recordDownload: function (entry) {
    const list = (settings.get('plusDownloadHistory') || []).filter(d => d.file !== entry.file || !entry.file)
    list.unshift(Object.assign({ date: Date.now() }, entry))
    settings.set('plusDownloadHistory', list.slice(0, 200))
  },

  showHistory: function () {
    const list = settings.get('plusDownloadHistory') || []
    const el = document.createElement('div')
    el.id = 'plus-dl-history'
    el.innerHTML = '<div class="mem-title">Downloads</div>'
    if (!list.length) {
      const empty = document.createElement('div')
      empty.className = 'mem-sub'
      empty.textContent = 'Nothing downloaded yet'
      el.appendChild(empty)
    }
    list.slice(0, 30).forEach(function (d, i) {
      const row = document.createElement('div')
      row.className = 'ext-row'
      row.style.setProperty('--i', i)
      const icon = document.createElement('div')
      icon.className = 'ext-icon i ' + (d.format === 'mp3' ? 'carbon:music' : d.format === 'mp4' ? 'carbon:video' : 'carbon:document')
      const name = document.createElement('div')
      name.className = 'ext-name'
      name.textContent = d.title || d.name || d.url
      const when = document.createElement('small')
      when.textContent = new Date(d.date).toLocaleString() + (d.device ? ' · ' + d.device : '')
      name.appendChild(when)
      row.appendChild(icon)
      row.appendChild(name)
      row.title = d.file || d.url || ''
      row.addEventListener('click', function () {
        ui.hidePopover()
        if (d.file) ipc.send('plusTdlShowFile', d.file)
      })
      if (d.url) {
        const again = document.createElement('button')
        again.className = 'i carbon:renew'
        again.title = 'Download again'
        again.addEventListener('click', function (e) {
          e.stopPropagation()
          ui.hidePopover()
          if (d.format === 'mp3' || d.format === 'mp4') turbodl.start(d.url, d.format)
          else require('browserUI.js').addTab(tabs.add({ url: d.url }), { enterEditMode: false, openInBackground: true })
        })
        row.appendChild(again)
      }
      el.appendChild(row)
    })
    ui.showPopover(el, null, 'plusDownloads')
  },

  /* ---------- tray ---------- */

  buildTray: function () {
    const tray = document.createElement('div')
    tray.id = 'plus-tdl-tray'
    tray.innerHTML = `
      <div class="tdl-setup" hidden><span></span><div class="tdl-bar"><div></div></div></div>
      <div class="tdl-cards has-thin-scrollbar"></div>
      <button class="tdl-folder i carbon:folder" title="Open download folder"></button>
    `
    tray.querySelector('.tdl-folder').addEventListener('click', () => ipc.send('plusTdlShowFile', null))
    document.body.appendChild(tray)
    turbodl.tray = tray
  },
  showTray: function () {
    if (turbodl.trayShown) return
    turbodl.trayShown = true
    webviews.adjustMargin([0, 0, turbodl.trayHeight, 0])
    requestAnimationFrame(() => turbodl.tray.classList.add('shown'))
  },
  hideTray: function () {
    if (!turbodl.trayShown) return
    turbodl.trayShown = false
    turbodl.tray.classList.remove('shown')
    setTimeout(function () {
      if (!turbodl.trayShown) webviews.adjustMargin([0, 0, -turbodl.trayHeight, 0])
    }, 300)
  },

  initialize: function () {
    // navbar button that pops in on supported sites
    const button = document.createElement('button')
    button.id = 'plus-tdl-button'
    button.className = 'navbar-action-button i carbon:document-video'
    button.title = 'Download with TurboDL (Alt+D)'
    button.tabIndex = -1
    button.addEventListener('click', function (e) {
      e.stopPropagation()
      if (ui.isPopoverOpen()) {
        ui.hidePopover()
        return
      }
      turbodl.openForCurrentPage(button)
    })
    const right = document.querySelector('.navbar-right-actions')
    right.insertBefore(button, right.firstChild)
    turbodl.button = button

    turbodl.buildTray()

    tasks.on('tab-updated', function (id, key) {
      if (key === 'url' && id === tabs.getSelected()) turbodl.updateButton()
    })
    tasks.on('tab-selected', turbodl.updateButton)
    tasks.on('task-selected', turbodl.updateButton)

    ipc.on('plusTdlProgress', (e, data) => turbodl.onProgress(data))
    ipc.on('plusTdlSetup', function (e, data) {
      const setup = turbodl.tray.querySelector('.tdl-setup')
      if (data.stage === 'done') {
        setup.classList.add('finished')
        setTimeout(() => { setup.hidden = true; setup.classList.remove('finished') }, 600)
        return
      }
      turbodl.showTray()
      setup.hidden = false
      setup.querySelector('span').textContent = data.stage + (data.progress ? ' ' + Math.round(data.progress * 100) + '%' : '…')
      setup.querySelector('.tdl-bar div').style.transform = 'scaleX(' + (data.progress || 0) + ')'
    })

    // normal file downloads go into the same history
    const seenDownloads = {}
    ipc.on('download-info', function (e, info) {
      if (info.status === 'completed' && info.path && !seenDownloads[info.path]) {
        seenDownloads[info.path] = true
        turbodl.recordDownload({ title: info.name, file: info.path, format: 'file', device: require('os').hostname() })
      }
    })

    webviews.bindIPC('plusMediaURL', function (tabId, args) {
      if (turbodl.pendingMediaRequest) turbodl.pendingMediaRequest(args[0])
    })

    require('keybindings.js').defineShortcut({ keys: 'alt+d' }, function () {
      turbodl.openForCurrentPage(turbodl.button.classList.contains('visible') ? turbodl.button : null)
    })
  }
}

module.exports = turbodl
