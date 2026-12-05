/* Min+ page-side helpers: page fixes, clipboard guard, notification clicks, SponsorBlock and the JSON viewer */

/* captcha / "are you human" frames get the browser exactly as it is: any change there can look like a bot */
const plusCaptchaFrame = /(^|\.)(challenges\.cloudflare\.com|hcaptcha\.com|arkoselabs\.com|funcaptcha\.com|recaptcha\.net)$/.test(window.location.hostname) ||
  /^\/recaptcha\//.test(window.location.pathname)

/* Runs a function in the page's own JavaScript world *before* any of the page's scripts.
   (webFrame.executeJavaScript is queued and can run after the page's first scripts, which made these
   fixes work only some of the time.) */
function plusInMainWorld (func, args) {
  try {
    if (electron.contextBridge && electron.contextBridge.executeInMainWorld) {
      electron.contextBridge.executeInMainWorld({ func: func, args: args || [] })
      return
    }
  } catch (e) {}
  try {
    electron.webFrame.executeJavaScript('(' + func.toString() + ').apply(null, ' + JSON.stringify(args || []) + ')')
  } catch (e) {}
}

if (!plusCaptchaFrame) {
  plusInMainWorld(function () {
    // patched functions keep looking like the browser's own (some bot checks look at this)
    const nativeLike = function (fn, name) {
      try { Object.defineProperty(fn, 'toString', { value: function () { return 'function ' + name + '() { [native code] }' } }) } catch (e) {}
      return fn
    }

    /* "Sign in with Google" (and other FedCM logins) can't work in Electron: it has no FedCM UI, so
       navigator.credentials.get() fails and the button does nothing. Hiding FedCM makes sites fall back
       to the normal login popup. */
    try { delete window.IdentityCredential; delete window.IdentityProvider } catch (e) {}

    /* Passkey "autofill" (WebAuthn conditional mediation): on Windows Chromium hands it to Windows Hello, which
       pops the "choose a passkey" window whenever a login form is filled (Roblox does this). Report it as
       unavailable, and let such requests wait silently like Chrome's do. A site's own passkey button still works. */
    if (window.PublicKeyCredential) {
      try { PublicKeyCredential.isConditionalMediationAvailable = nativeLike(function () { return Promise.resolve(false) }, 'isConditionalMediationAvailable') } catch (e) {}
      if (PublicKeyCredential.getClientCapabilities) {
        const origCaps = PublicKeyCredential.getClientCapabilities.bind(PublicKeyCredential)
        try { PublicKeyCredential.getClientCapabilities = nativeLike(function () { return origCaps().then(function (c) { return Object.assign({}, c, { conditionalGet: false, conditionalCreate: false }) }) }, 'getClientCapabilities') } catch (e) {}
      }
    }
    if (navigator.credentials && navigator.credentials.get) {
      const origGet = navigator.credentials.get.bind(navigator.credentials)
      navigator.credentials.get = nativeLike(function get (options) {
        if (options && options.mediation === 'conditional' && options.publicKey) {
          return new Promise(function (resolve, reject) {
            if (options.signal) options.signal.addEventListener('abort', function () { reject(options.signal.reason || new DOMException('Aborted', 'AbortError')) })
          })
        }
        return origGet(options)
      }, 'get')
    }

    /* clipboard guard: tell Min+ (in the isolated world, via synchronous DOM events) before and after a page
       writes to the clipboard with the async clipboard API. Copy events are watched from the isolated world. */
    if (window.Clipboard && Clipboard.prototype) {
      ['writeText', 'write'].forEach(function (name) {
        const orig = Clipboard.prototype[name]
        if (!orig) return
        Clipboard.prototype[name] = nativeLike(function () {
          document.dispatchEvent(new CustomEvent('__minplus-clip-before'))
          const p = orig.apply(this, arguments)
          p.then(function () { document.dispatchEvent(new CustomEvent('__minplus-clip-after')) }, function () {})
          return p
        }, name)
      })
    }

    /* clicking a site's notification switches to its tab */
    if (window.Notification) {
      const OrigNotification = window.Notification
      const Wrapped = function Notification (title, options) {
        const n = new OrigNotification(title, options)
        try { n.addEventListener('click', function () { document.dispatchEvent(new CustomEvent('__minplus-notification-click')) }) } catch (e) {}
        return n
      }
      Wrapped.prototype = OrigNotification.prototype
      try {
        Object.defineProperty(Wrapped, 'permission', { get: function () { return OrigNotification.permission } })
        Object.defineProperty(Wrapped, 'maxActions', { get: function () { return OrigNotification.maxActions } })
      } catch (e) {}
      Wrapped.requestPermission = OrigNotification.requestPermission.bind(OrigNotification)
      nativeLike(Wrapped, 'Notification')
      try { window.Notification = Wrapped } catch (e) {}
    }
  })
}

/* On Google's sign-in page Min sends a Firefox user agent (Google blocks sign-in from embedded Chromium).
   The page's JavaScript has to see Firefox too, from the very first script, or the mismatch gets flagged as
   "this browser may not be secure". Top-level pages only: Google's buttons inside other sites break with it. */
if (window.location.hostname === 'accounts.google.com' && window.self === window.top) {
  let fxUA = null
  try { fxUA = ipc.sendSync('plusGetFirefoxUA') } catch (e) {}
  if (fxUA) {
    plusInMainWorld(function (ua) {
      const def = function (obj, prop, value) { try { Object.defineProperty(obj, prop, { get: function () { return value }, configurable: true }) } catch (e) {} }
      def(Navigator.prototype, 'userAgent', ua)
      def(Navigator.prototype, 'appVersion', '5.0 (' + (ua.match(/\(([^)]+)\)/) || ['', 'Windows'])[1].split(';')[0] + ')')
      def(Navigator.prototype, 'vendor', '')
      def(Navigator.prototype, 'productSub', '20100101')
      def(Navigator.prototype, 'userAgentData', undefined)
      def(Navigator.prototype, 'oscpu', /Windows/.test(ua) ? 'Windows NT 10.0; Win64; x64' : (/Mac/.test(ua) ? 'Intel Mac OS X 10.15' : 'Linux x86_64'))
    }, [fxUA])
  }
}

/* ---------- clipboard guard (isolated world) ---------- */
// Sites can silently put text on your clipboard (e.g. a fake "verify you're human" page that copies a
// PowerShell command and tells you to paste it into Win+R). Min+ notes the clipboard before a page copies,
// and if what ends up there isn't what you selected, puts the old content back and asks you first.
if (!plusCaptchaFrame) {
  const plusSelectedText = function () {
    const el = document.activeElement
    if (el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|url|email|tel|password|number)?$/i.test(el.type || '')))) {
      try { if (el.selectionEnd > el.selectionStart) return el.value.substring(el.selectionStart, el.selectionEnd) } catch (e) {}
    }
    const sel = window.getSelection ? window.getSelection() : null
    return sel ? sel.toString() : ''
  }
  const plusClipBefore = function () {
    try { ipc.sendSync('plusClipSnapshot') } catch (e) {}
  }
  const plusClipCheck = function (expected) {
    setTimeout(function () {
      ipc.send('plusClipCheck', { host: window.location.hostname, expected: expected })
    }, 60)
  }
  const onCopy = function () {
    plusClipBefore()
    plusClipCheck(plusSelectedText())
  }
  document.addEventListener('copy', onCopy, true)
  document.addEventListener('cut', onCopy, true)
  document.addEventListener('__minplus-clip-before', plusClipBefore, true)
  document.addEventListener('__minplus-clip-after', function () { plusClipCheck(null) }, true)
  document.addEventListener('__minplus-notification-click', function () { ipc.send('plusNotificationClick') }, true)
}

;(function () {
  /* ---------- SponsorBlock ---------- */
  var sponsor = { videoID: null, segments: [], skipped: {} }

  function currentVideoID () {
    try {
      var u = new URL(location.href)
      if (u.pathname === '/watch') return u.searchParams.get('v')
      var m = u.pathname.match(/^\/(shorts|live|embed)\/([\w-]{11})/)
      return m ? m[2] : null
    } catch (e) { return null }
  }

  // the checker only runs on pages that actually got segments (it used to tick in every tab, every 300 ms)
  var sponsorTimer = null
  ipc.on('plusSponsorSegments', function (e, data) {
    sponsor.videoID = data.videoID
    sponsor.segments = data.segments || []
    sponsor.skipped = {}
    if (sponsor.segments.length && !sponsorTimer) {
      sponsorTimer = setInterval(checkSponsor, 300)
    } else if (!sponsor.segments.length && sponsorTimer) {
      clearInterval(sponsorTimer)
      sponsorTimer = null
    }
  })

  function checkSponsor () {
    if (!sponsor.segments.length || currentVideoID() !== sponsor.videoID) return
    var video = document.querySelector('video.html5-main-video') || document.querySelector('video')
    if (!video || video.paused) return
    var t = video.currentTime
    for (var i = 0; i < sponsor.segments.length; i++) {
      var s = sponsor.segments[i]
      if (t >= s.start && t < s.end - 0.4 && !sponsor.skipped[i]) {
        sponsor.skipped[i] = true
        video.currentTime = s.end
        ipc.send('plusSponsorSkipped', { category: s.category })
        break
      }
      // allow re-skipping if the user seeks back before the segment
      if (t < s.start - 1) sponsor.skipped[i] = false
    }
  }

  /* ---------- find the video/post the user means ---------- */

  var MEDIA_LINK = /tiktok\.com\/@[^/]*\/(video|photo)\/\d+|instagram\.com\/(p|reel|reels|tv)\/[\w-]+|(twitter|x)\.com\/[^/]+\/status\/\d+|youtube\.com\/(watch\?|shorts\/)|youtu\.be\/|twitch\.tv\/.+\/clip\/|clips\.twitch\.tv\/|reddit\.com\/r\/[^/]+\/comments\/|vimeo\.com\/\d+|facebook\.com\/(reel|watch)|\/videos\/\d+/

  function tiktokIdIn (el) {
    // TikTok's player wrappers carry the video id: id="xgwrapper-0-7312345678901234567"
    var nodes = [el].concat(Array.prototype.slice.call(el.querySelectorAll ? el.querySelectorAll('[id]') : []))
    for (var i = 0; i < nodes.length; i++) {
      var m = (nodes[i].id || '').match(/(\d{18,20})/)
      if (m) return m[1]
    }
    return null
  }

  function mediaURLFrom (start) {
    var el = start
    for (var depth = 0; el && depth < 10; depth++, el = el.parentElement) {
      if (el.tagName === 'A' && MEDIA_LINK.test(el.href)) return el.href
      if (/tiktok\.com$/.test(location.hostname)) {
        var id = tiktokIdIn(el)
        if (id) {
          var author = el.querySelector && el.querySelector('a[href*="/@"]')
          var user = author ? (author.getAttribute('href').match(/@([\w.-]+)/) || [])[1] : ''
          if (!user) {
            var pageUser = location.pathname.match(/^\/@([\w.-]+)/)
            user = pageUser ? pageUser[1] : ''
          }
          return 'https://www.tiktok.com/@' + (user || '') + '/video/' + id
        }
      }
      if (el.querySelectorAll && depth > 1) {
        var links = Array.prototype.filter.call(el.querySelectorAll('a[href]'), function (a) { return MEDIA_LINK.test(a.href) })
        if (links.length) return links[0].href
      }
    }
    return null
  }

  window.plusFindMediaURL = function (x, y) {
    var els = document.elementsFromPoint(x, y)
    for (var i = 0; i < els.length && i < 6; i++) {
      var found = mediaURLFrom(els[i])
      if (found) return found
    }
    return null
  }

  // the video closest to the middle of the screen (for the download button on feed pages)
  ipc.on('plusGetMediaURL', function () {
    var best = null
    var bestScore = -1
    Array.prototype.forEach.call(document.querySelectorAll('video'), function (v) {
      var r = v.getBoundingClientRect()
      var visible = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) * Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0))
      if (visible > bestScore) { bestScore = visible; best = v }
    })
    var url = null
    if (best && bestScore > 0) {
      var r = best.getBoundingClientRect()
      url = window.plusFindMediaURL(r.left + r.width / 2, r.top + r.height / 2) || mediaURLFrom(best)
    }
    ipc.send('plusMediaURL', url)
  })

  /* ---------- JSON viewer ---------- */

  function renderJSON () {
    if (!document.contentType || !/json/.test(document.contentType)) return
    var pre = document.body && document.body.querySelector('pre')
    if (!pre) return
    var raw = pre.textContent
    var data
    try { data = JSON.parse(raw) } catch (e) { return }

    var dark = window.matchMedia('(prefers-color-scheme: dark)').matches
    var style = document.createElement('style')
    style.textContent = [
      'body{margin:0;font:13px/1.6 "Cascadia Code",Consolas,monospace;background:' + (dark ? '#16161d' : '#fbfbfd') + ';color:' + (dark ? '#d6d6e0' : '#222') + '}',
      '.jv-bar{position:sticky;top:0;display:flex;gap:6px;padding:8px 12px;background:' + (dark ? 'rgba(30,30,40,.9)' : 'rgba(255,255,255,.9)') + ';backdrop-filter:blur(10px);border-bottom:1px solid rgba(127,127,127,.2);z-index:2}',
      '.jv-bar button{font:inherit;padding:3px 10px;border-radius:6px;border:1px solid rgba(127,127,127,.3);background:transparent;color:inherit;cursor:pointer;transition:background .2s}',
      '.jv-bar button:hover,.jv-bar button.on{background:rgba(127,127,255,.18)}',
      '.jv{padding:10px 16px}',
      '.jv details{margin-left:16px}',
      '.jv details>summary{cursor:pointer;list-style:none;margin-left:-16px}',
      '.jv details>summary::before{content:"▸";display:inline-block;width:16px;transition:transform .2s;opacity:.5}',
      '.jv details[open]>summary::before{transform:rotate(90deg)}',
      '.jv .row{margin-left:16px;animation:jvin .25s ease both}',
      '@keyframes jvin{from{opacity:0;transform:translateX(-4px)}to{opacity:1;transform:none}}',
      '.k{color:' + (dark ? '#c792ea' : '#7c3aed') + '}.s{color:' + (dark ? '#a5d6a7' : '#15803d') + '}.n{color:' + (dark ? '#f78c6c' : '#c2410c') + '}.b{color:' + (dark ? '#82aaff' : '#1d4ed8') + '}.z{opacity:.5}.c{opacity:.45;font-style:italic}',
      'pre.raw{padding:12px 16px;margin:0;white-space:pre-wrap;word-break:break-all}'
    ].join('\n')

    function el (tag, cls, text) {
      var e = document.createElement(tag)
      if (cls) e.className = cls
      if (text !== undefined) e.textContent = text
      return e
    }
    function valueNode (v) {
      if (v === null) return el('span', 'z', 'null')
      if (typeof v === 'string') return el('span', 's', JSON.stringify(v))
      if (typeof v === 'number') return el('span', 'n', String(v))
      if (typeof v === 'boolean') return el('span', 'b', String(v))
      return null
    }
    function build (key, v, depth) {
      var prefix = key !== null ? [el('span', 'k', JSON.stringify(key)), document.createTextNode(': ')] : []
      var simple = valueNode(v)
      if (simple) {
        var row = el('div', 'row')
        prefix.forEach(function (p) { row.appendChild(p) })
        row.appendChild(simple)
        return row
      }
      var isArr = Array.isArray(v)
      var keys = Object.keys(v)
      var d = el('details')
      d.open = depth < 2
      var sum = el('summary')
      prefix.forEach(function (p) { sum.appendChild(p) })
      sum.appendChild(document.createTextNode(isArr ? '[' : '{'))
      sum.appendChild(el('span', 'c', ' ' + keys.length + (isArr ? ' items' : ' keys') + ' '))
      d.appendChild(sum)
      var filled = false
      function fill () {
        if (filled) return
        filled = true
        keys.forEach(function (k) { d.appendChild(build(isArr ? null : k, v[k], depth + 1)) })
        d.appendChild(el('div', '', isArr ? ']' : '}'))
      }
      if (d.open) fill()
      d.addEventListener('toggle', fill)
      var wrap = el('div', 'row')
      wrap.style.marginLeft = depth === 0 ? '0' : ''
      wrap.appendChild(d)
      return wrap
    }

    var tree = el('div', 'jv')
    tree.appendChild(build(null, data, 0))
    var rawPre = el('pre', 'raw', JSON.stringify(data, null, 2))
    rawPre.hidden = true
    var bar = el('div', 'jv-bar')
    var bTree = el('button', 'on', 'Tree')
    var bRaw = el('button', '', 'Pretty')
    var bOrig = el('button', '', 'Raw')
    var bCopy = el('button', '', 'Copy')
    var original = el('pre', 'raw', raw)
    original.hidden = true
    function show (which) {
      tree.hidden = which !== 'tree'
      rawPre.hidden = which !== 'pretty'
      original.hidden = which !== 'raw'
      bTree.className = which === 'tree' ? 'on' : ''
      bRaw.className = which === 'pretty' ? 'on' : ''
      bOrig.className = which === 'raw' ? 'on' : ''
    }
    bTree.onclick = function () { show('tree') }
    bRaw.onclick = function () { show('pretty') }
    bOrig.onclick = function () { show('raw') }
    bCopy.onclick = function () {
      navigator.clipboard.writeText(JSON.stringify(data, null, 2)).then(function () {
        bCopy.textContent = 'Copied ✓'
        setTimeout(function () { bCopy.textContent = 'Copy' }, 1200)
      })
    }
    ;[bTree, bRaw, bOrig, bCopy].forEach(function (b) { bar.appendChild(b) })

    document.head.appendChild(style)
    document.body.textContent = ''
    document.body.appendChild(bar)
    document.body.appendChild(tree)
    document.body.appendChild(rawPre)
    document.body.appendChild(original)
  }

  document.addEventListener('DOMContentLoaded', function () {
    try {
      renderJSON()
    } catch (e) {}
  })
})()
