/* Min+ page-side helpers: SponsorBlock skipping and the JSON viewer */

/* captcha / "are you human" frames get the browser exactly as it is: any change there can look like a bot */
const plusCaptchaFrame = /(^|\.)(challenges\.cloudflare\.com|hcaptcha\.com|arkoselabs\.com|funcaptcha\.com|recaptcha\.net)$/.test(window.location.hostname) ||
  /^\/recaptcha\//.test(window.location.pathname)

/* "Sign in with Google" (and other FedCM logins) can't work in Electron: it has no FedCM UI, so
   navigator.credentials.get() fails and the button does nothing. Hiding FedCM makes sites fall back
   to the normal login popup. */
if (!plusCaptchaFrame) {
  try {
    electron.webFrame.executeJavaScript('try { delete window.IdentityCredential; delete window.IdentityProvider } catch (e) {}')
  } catch (e) {}
}

/* Passkey "autofill" (WebAuthn conditional mediation) isn't supported here: on Windows Chromium hands it to
   Windows Hello, which pops the "choose a passkey" window every time a login field is filled (Roblox does this).
   Report it as unavailable, and let such requests wait silently the way Chrome's do when you don't pick a passkey.
   Clicking a site's own "use a passkey" button still works. */
if (!plusCaptchaFrame) {
  try {
    electron.webFrame.executeJavaScript(`(function () {
    // keep patched functions looking like the browser's own (some bot checks look at this)
    const nativeLike = (fn, name) => { try { Object.defineProperty(fn, 'toString', { value: () => 'function ' + name + '() { [native code] }' }) } catch (e) {} return fn }
    if (window.PublicKeyCredential) {
      try { PublicKeyCredential.isConditionalMediationAvailable = nativeLike(function () { return Promise.resolve(false) }, 'isConditionalMediationAvailable') } catch (e) {}
      if (PublicKeyCredential.getClientCapabilities) {
        const orig = PublicKeyCredential.getClientCapabilities.bind(PublicKeyCredential)
        try { PublicKeyCredential.getClientCapabilities = nativeLike(function () { return orig().then(c => Object.assign({}, c, { conditionalGet: false, conditionalCreate: false })) }, 'getClientCapabilities') } catch (e) {}
      }
    }
    if (navigator.credentials && navigator.credentials.get) {
      const origGet = navigator.credentials.get.bind(navigator.credentials)
      navigator.credentials.get = nativeLike(function get (options) {
        if (options && options.mediation === 'conditional' && options.publicKey) {
          return new Promise((resolve, reject) => {
            if (options.signal) options.signal.addEventListener('abort', () => reject(options.signal.reason || new DOMException('Aborted', 'AbortError')))
          })
        }
        return origGet(options)
      }, 'get')
    }
  })()`)
  } catch (e) {}
}

/* On Google's sign-in page Min sends a Firefox user agent (Google blocks sign-in from embedded Chromium).
   Make the page's JavaScript see Firefox too, otherwise the mismatch gets flagged as "not secure". */
// top-level sign-in pages only: Google's buttons embedded in other sites (iframes) break with it
if (window.location.hostname === 'accounts.google.com' && window.self === window.top) {
  try {
    const fxUA = ipc.sendSync('plusGetFirefoxUA')
    if (fxUA) {
      electron.webFrame.executeJavaScript(`(function () {
        const ua = ${JSON.stringify(fxUA)}
        const def = (obj, prop, value) => { try { Object.defineProperty(obj, prop, { get: () => value, configurable: true }) } catch (e) {} }
        def(Navigator.prototype, 'userAgent', ua)
        def(Navigator.prototype, 'appVersion', ua.slice(ua.indexOf('/') + 1).replace(/ Gecko.*$/, ''))
        def(Navigator.prototype, 'vendor', '')
        def(Navigator.prototype, 'userAgentData', undefined)
        def(Navigator.prototype, 'oscpu', /Windows/.test(ua) ? 'Windows NT 10.0; Win64; x64' : (/Mac/.test(ua) ? 'Intel Mac OS X 10.15' : 'Linux x86_64'))
        try { delete window.chrome } catch (e) {}
        if (window.chrome) { try { Object.defineProperty(window, 'chrome', { value: undefined, configurable: true, writable: true }) } catch (e) {} }
      })()`)
    }
  } catch (e) {}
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
