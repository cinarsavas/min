/* Min+ video tools: picture-in-picture, speed hotkeys, SponsorBlock (off by default) */

const webviews = require('webviews.js')
const config = require('plus/config.js')
const ui = require('plus/ui.js')
const keybindings = require('keybindings.js')

const PIP_SCRIPT = `(function () {
  if (document.pictureInPictureElement) { document.exitPictureInPicture(); return 'exit' }
  var vids = Array.from(document.querySelectorAll('video')).filter(function (v) { return v.readyState > 0 && !v.disablePictureInPicture })
  vids.sort(function (a, b) { return (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight) })
  if (!vids[0]) return 'none'
  vids[0].requestPictureInPicture()
  return 'enter'
})()`

function speedScript (mode, step) {
  return `(function () {
    var vids = Array.from(document.querySelectorAll('video'))
    if (!vids.length) return null
    var main = vids.sort(function (a, b) { return (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight) })[0]
    var rate = main.playbackRate
    var mode = ${JSON.stringify(mode)}
    if (mode === 'up') rate = Math.min(16, rate + ${step})
    else if (mode === 'down') rate = Math.max(0.1, rate - ${step})
    else if (mode === 'reset') rate = rate === 1 ? 2 : 1
    else rate = parseFloat(mode) || 1
    rate = Math.round(rate * 100) / 100
    vids.forEach(function (v) { v.playbackRate = rate })
    return rate
  })()`
}

function youtubeID (url) {
  try {
    const u = new URL(url)
    if (/(^|\.)youtube\.com$/.test(u.hostname)) {
      if (u.pathname === '/watch') return u.searchParams.get('v')
      const m = u.pathname.match(/^\/(shorts|live|embed)\/([\w-]{11})/)
      if (m) return m[2]
    }
    if (u.hostname === 'youtu.be') return u.pathname.slice(1, 12)
  } catch (e) {}
  return null
}

const videoTools = {
  lastVideoID: {},

  enabled: function () {
    return config.get('plusVideo').enabled
  },

  run: function (code) {
    return new Promise(function (resolve) {
      webviews.callAsync(tabs.getSelected(), 'executeJavaScript', [code, true], function (err, result) {
        resolve(err ? null : result)
      })
    })
  },

  togglePiP: async function () {
    const r = await videoTools.run(PIP_SCRIPT)
    if (r === 'none') ui.toast('No video on this page', 'carbon:video-off')
  },

  setSpeed: async function (mode) {
    const step = config.get('plusVideo').speedStep || 0.25
    const rate = await videoTools.run(speedScript(String(mode), step))
    if (rate === null || rate === undefined) {
      ui.toast('No video on this page', 'carbon:video-off')
    } else {
      ui.toast('Speed ' + rate + '×', 'carbon:meter', 1200)
    }
  },

  sponsorBlock: async function (tabId, url) {
    const cfg = config.get('plusVideo')
    if (!cfg.enabled || !cfg.sponsorBlock) return
    const id = youtubeID(url)
    if (!id || videoTools.lastVideoID[tabId] === id) return
    videoTools.lastVideoID[tabId] = id
    const categories = cfg.sponsorCategories.split(/[\s,]+/).filter(Boolean)
    try {
      const res = await fetch('https://sponsor.ajay.app/api/skipSegments?videoID=' + encodeURIComponent(id) + '&categories=' + encodeURIComponent(JSON.stringify(categories)))
      const segments = res.ok ? (await res.json()).map(s => ({ start: s.segment[0], end: s.segment[1], category: s.category })) : []
      webviews.callAsync(tabId, 'send', ['plusSponsorSegments', { videoID: id, segments }])
    } catch (e) {
      // no segments for this video, or offline
      webviews.callAsync(tabId, 'send', ['plusSponsorSegments', { videoID: id, segments: [] }])
    }
  },

  initialize: function () {
    const guard = fn => function () {
      if (!videoTools.enabled()) return
      fn()
    }
    keybindings.defineShortcut({ keys: 'alt+p' }, guard(() => videoTools.togglePiP()))
    keybindings.defineShortcut({ keys: 'alt+.' }, guard(() => videoTools.setSpeed('up')))
    keybindings.defineShortcut({ keys: 'alt+,' }, guard(() => videoTools.setSpeed('down')))
    keybindings.defineShortcut({ keys: 'alt+/' }, guard(() => videoTools.setSpeed('reset')))

    const onNav = function (tabId, url) {
      if (typeof url !== 'string') return
      if (!youtubeID(url)) delete videoTools.lastVideoID[tabId]
      videoTools.sponsorBlock(tabId, url)
    }
    webviews.bindEvent('did-navigate', onNav)
    webviews.bindEvent('did-navigate-in-page', function (tabId, url, isMainFrame) {
      if (isMainFrame !== false) onNav(tabId, url)
    })
    webviews.bindEvent('did-finish-load', function (tabId) {
      const tab = tabs.get(tabId)
      // a reload resets the page, so send segments again
      if (tab) {
        delete videoTools.lastVideoID[tabId]
        videoTools.sponsorBlock(tabId, tab.url)
      }
    })

    webviews.bindIPC('plusSponsorSkipped', function (tabId, args) {
      if (tabId === tabs.getSelected()) {
        const cat = (args[0] && args[0].category) || 'sponsor'
        ui.toast('Skipped ' + cat.replace('selfpromo', 'self-promo'), 'carbon:skip-forward', 1600)
      }
    })
  }
}

module.exports = videoTools
