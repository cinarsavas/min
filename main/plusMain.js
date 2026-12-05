/* Min+ main-process features: TurboDL, DPI bypass, memory stats, game mode, extensions */
/* concatenated into main.build.js, so everything is wrapped to avoid name collisions */
;(function () {
  const childProcess = require('child_process')
  const os = require('os')

  /* ---------- crash handling: log instead of error dialogs, recover the window ---------- */

  function errorLogPath () {
    return path.join(app.getPath('userData'), 'minplus-errors.log')
  }
  function logError (kind, detail) {
    try {
      const file = errorLogPath()
      // keep the log small
      try { if (fs.statSync(file).size > 1024 * 1024) fs.writeFileSync(file, '') } catch (e) {}
      fs.appendFileSync(file, new Date().toISOString() + ' [' + kind + '] ' + String(detail).slice(0, 4000) + '\n')
    } catch (e) {}
  }
  global.plusLogError = logError

  // Electron shows a dialog for every uncaught main-process error but keeps running anyway;
  // write it to a log instead so one bad callback doesn't interrupt you
  process.on('uncaughtException', function (err) {
    console.error(err)
    logError('main', err && err.stack ? err.stack : err)
  })
  process.on('unhandledRejection', function (reason) {
    logError('main-promise', reason && reason.stack ? reason.stack : reason)
  })

  app.on('render-process-gone', function (e, contents, details) {
    let url = ''
    try { url = contents.getURL() } catch (err) {}
    logError('renderer-gone', details.reason + ' (exit ' + details.exitCode + ') ' + url)
    if (details.reason === 'clean-exit') return
    // if a browser window's own page died (it can share a process with min:// pages), bring it back
    setTimeout(function () {
      windows.getAll().forEach(function (win) {
        try {
          const ui = getWindowWebContents(win)
          if (ui && !ui.isDestroyed() && ui.isCrashed()) {
            logError('recover', 'reloading crashed browser window')
            ui.reload()
          }
        } catch (err) {}
      })
    }, 500)
  })
  app.on('child-process-gone', function (e, details) {
    if (details.reason !== 'clean-exit' && !(global.plusWasFreed && details.pid && global.plusWasFreed(details.pid))) logError('process-gone', details.type + ' ' + details.reason + ' (exit ' + details.exitCode + ')' + (details.name ? ' ' + details.name : ''))
  })

  ipc.on('plusLogError', function (e, text) {
    logError('ui', text)
  })
  ipc.on('plusShowErrorLog', function () {
    const file = errorLogPath()
    if (!fs.existsSync(file)) fs.writeFileSync(file, '')
    shell.showItemInFolder(file)
  })

  // the window a message came from, or null if it's gone already
  function senderWindow (e) {
    try {
      const w = windows.windowFromContents(e.sender)
      return w && w.win && !w.win.isDestroyed() ? w.win : null
    } catch (err) {
      return null
    }
  }

  /* ---------- low memory mode (needs a restart) ----------
     Chromium normally gives every site (and every cross-site iframe: ads, embeds, YouTube players…) its own
     process, and keeps a spare one ready for the next tab. That isolation is good for security but each process
     costs tens of MB. Low memory mode shares processes per site and skips the spare one. */
  // one-time switch to lighter defaults (users kept running into 1+ GB). Everything stays changeable in Preferences.
  if (!settings.get('plusLeanDefaults')) {
    settings.set('plusMemory', Object.assign({ freeClosedTabs: true, unloadOtherTasks: true }, settings.get('plusMemory') || {}, { otherTasksMinutes: 15 }))
    settings.set('plusTabSleep', Object.assign({ ramMeter: false }, settings.get('plusTabSleep') || {}, { enabled: true, minutes: 10, keepAudible: true }))
    // sites like TikTok start muted when autoplay with sound is blocked
    if (settings.get('enableAutoplay') === undefined) settings.set('enableAutoplay', true)
    settings.set('plusLeanDefaults', true)
  }

  // low memory mode barely saved anything in testing (sites are what use the RAM), but sharing processes made
  // pages feel slower and can upset captcha checks. Turn it back off once; the memory limit does the real work.
  if (!settings.get('plusLeanDefaults2')) {
    settings.set('plusMemory', Object.assign({}, settings.get('plusMemory') || {}, { lowMemory: false }))
    settings.set('plusLeanDefaults2', true)
  }

  const memoryCfg = settings.get('plusMemory') || {}
  if (memoryCfg.lowMemory) {
    app.commandLine.appendSwitch('process-per-site')
    app.commandLine.appendSwitch('disable-site-isolation-trials')
    // the back/forward cache keeps pages you left in memory, the spare renderer is a process kept ready for the
    // next page. Both make things snappier, so they're only turned off in low memory mode.
    app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess,BackForwardCache')
  }

  /* ---------- TurboDL (built in: yt-dlp + FFmpeg) ---------- */

  function splitArgs (str) {
    // splits a command line, respecting double quotes
    const out = []
    const re = /"([^"]*)"|(\S+)/g
    let m
    while ((m = re.exec(str || '')) !== null) {
      out.push(m[1] !== undefined ? m[1] : m[2])
    }
    return out
  }

  const isWin = process.platform === 'win32'
  const tdlBinDir = path.join(app.getPath('userData'), 'turbodl-bin')
  const exe = name => name + (isWin ? '.exe' : '')
  const tdlJobs = {} // id: { proc, sender }
  let tdlSetupPromise = null

  function tdlConfig () {
    return Object.assign({
      outputDir: '',
      ytdlpPath: '',
      ffmpegPath: '',
      videoQuality: 'best',
      audioQuality: '320',
      cookiesFromBrowser: ''
    }, settings.get('plusTurboDL') || {})
  }

  function whichSync (name) {
    const dirs = (process.env.PATH || '').split(path.delimiter)
    for (const d of dirs) {
      const p = path.join(d, exe(name))
      try { if (fs.statSync(p).isFile()) return p } catch (e) {}
    }
    return null
  }

  function findYtDlp () {
    const cfg = tdlConfig()
    if (cfg.ytdlpPath && fs.existsSync(cfg.ytdlpPath)) return cfg.ytdlpPath
    const local = path.join(tdlBinDir, exe('yt-dlp'))
    if (fs.existsSync(local)) return local
    return whichSync('yt-dlp')
  }

  function findFfmpegDir () {
    const cfg = tdlConfig()
    if (cfg.ffmpegPath && fs.existsSync(cfg.ffmpegPath)) {
      return fs.statSync(cfg.ffmpegPath).isDirectory() ? cfg.ffmpegPath : path.dirname(cfg.ffmpegPath)
    }
    if (fs.existsSync(path.join(tdlBinDir, exe('ffmpeg')))) return tdlBinDir
    const sys = whichSync('ffmpeg')
    return sys ? path.dirname(sys) : null
  }

  async function downloadFile (url, dest, onProgress) {
    const res = await net.fetch(url, { redirect: 'follow' })
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url)
    const total = parseInt(res.headers.get('content-length')) || 0
    const tmp = dest + '.part'
    const out = fs.createWriteStream(tmp)
    const reader = res.body.getReader()
    let received = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      received += value.length
      if (!out.write(Buffer.from(value))) {
        await new Promise(resolve => out.once('drain', resolve))
      }
      onProgress && total && onProgress(received / total)
    }
    await new Promise(resolve => out.end(resolve))
    fs.renameSync(tmp, dest)
  }

  function sendTo (sender, channel, data) {
    try { if (!sender.isDestroyed()) sender.send(channel, data) } catch (e) {}
  }

  // fetches yt-dlp and FFmpeg into userData on first use
  function ensureTools (sender) {
    if (tdlSetupPromise) return tdlSetupPromise
    tdlSetupPromise = (async function () {
      fs.mkdirSync(tdlBinDir, { recursive: true })
      if (!findYtDlp()) {
        sendTo(sender, 'plusTdlSetup', { stage: 'Downloading yt-dlp', progress: 0 })
        const url = isWin
          ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
          : (process.platform === 'darwin' ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos' : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux')
        const dest = path.join(tdlBinDir, exe('yt-dlp'))
        await downloadFile(url, dest, p => sendTo(sender, 'plusTdlSetup', { stage: 'Downloading yt-dlp', progress: p }))
        if (!isWin) fs.chmodSync(dest, 0o755)
      }
      if (!findFfmpegDir() && isWin) {
        sendTo(sender, 'plusTdlSetup', { stage: 'Downloading FFmpeg', progress: 0 })
        const zip = path.join(tdlBinDir, 'ffmpeg.zip')
        await downloadFile('https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip', zip,
          p => sendTo(sender, 'plusTdlSetup', { stage: 'Downloading FFmpeg', progress: p }))
        sendTo(sender, 'plusTdlSetup', { stage: 'Unpacking FFmpeg', progress: 1 })
        const extractDir = path.join(tdlBinDir, 'ffmpeg-extract')
        fs.mkdirSync(extractDir, { recursive: true })
        // Windows 10+ ships bsdtar, which can read zip files
        await new Promise((resolve, reject) => {
          const p = childProcess.spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', extractDir], { windowsHide: true })
          p.on('error', reject)
          p.on('exit', code => code === 0 ? resolve() : reject(new Error('tar exited with ' + code)))
        })
        const findIn = function (dir, name) {
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name)
            if (entry.isDirectory()) {
              const r = findIn(full, name)
              if (r) return r
            } else if (entry.name.toLowerCase() === name) {
              return full
            }
          }
          return null
        }
        for (const name of ['ffmpeg.exe', 'ffprobe.exe']) {
          const found = findIn(extractDir, name)
          if (found) fs.copyFileSync(found, path.join(tdlBinDir, name))
        }
        fs.rmSync(extractDir, { recursive: true, force: true })
        fs.rmSync(zip, { force: true })
      }
      sendTo(sender, 'plusTdlSetup', { stage: 'done', progress: 1 })
      // keep yt-dlp fresh: self-update at most once a day (only our own copy)
      const own = path.join(tdlBinDir, exe('yt-dlp'))
      const stamp = path.join(tdlBinDir, 'last-update')
      let last = 0
      try { last = parseInt(fs.readFileSync(stamp, 'utf8')) || 0 } catch (e) {}
      if (fs.existsSync(own) && Date.now() - last > 24 * 3600 * 1000) {
        fs.writeFileSync(stamp, String(Date.now()))
        childProcess.spawn(own, ['-U'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {})
      }
    })()
    tdlSetupPromise.catch(() => { tdlSetupPromise = null })
    return tdlSetupPromise
  }

  ipc.handle('plusTdlStatus', function () {
    return { ytdlp: findYtDlp(), ffmpeg: findFfmpegDir(), outputDir: tdlConfig().outputDir || app.getPath('downloads') }
  })

  ipc.handle('plusTdlStart', async function (e, job) {
    // job: { id, url, format: 'mp4' | 'mp3', quality }
    const sender = e.sender
    try {
      await ensureTools(sender)
    } catch (err) {
      sendTo(sender, 'plusTdlProgress', { id: job.id, status: 'error', error: 'Setup failed: ' + err.message })
      return
    }
    const ytdlp = findYtDlp()
    if (!ytdlp) {
      sendTo(sender, 'plusTdlProgress', { id: job.id, status: 'error', error: 'yt-dlp not found' })
      return
    }
    const cfg = tdlConfig()
    const outDir = cfg.outputDir || app.getPath('downloads')
    const ffDir = findFfmpegDir()

    const args = [
      '--newline', '--no-playlist', '--no-mtime', '--windows-filenames',
      '--progress-template', 'download:TDLP|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(info.title)s',
      '--print', 'before_dl:TDLT|%(title)s',
      '--print', 'after_move:TDLF|%(filepath)s',
      '--no-simulate',
      '-P', outDir,
      '-o', '%(title).150B [%(id)s].%(ext)s'
    ]
    if (ffDir) args.push('--ffmpeg-location', ffDir)
    if (cfg.cookiesFromBrowser) args.push('--cookies-from-browser', cfg.cookiesFromBrowser)

    if (job.format === 'mp3') {
      const q = job.quality || cfg.audioQuality || '320'
      args.push('-f', 'bestaudio/best', '-x', '--audio-format', 'mp3', '--audio-quality', q === 'best' ? '0' : q + 'K', '--embed-thumbnail', '--embed-metadata')
    } else {
      const q = job.quality || cfg.videoQuality || 'best'
      const h = q === 'best' ? '' : '[height<=' + parseInt(q) + ']'
      args.push('-f', 'bv*' + h + '[ext=mp4]+ba[ext=m4a]/bv*' + h + '+ba/b' + h + '/b', '--merge-output-format', 'mp4', '--remux-video', 'mp4')
    }
    args.push('--', job.url)

    const proc = childProcess.spawn(ytdlp, args, { windowsHide: true })
    tdlJobs[job.id] = { proc, cancelled: false }
    let filePath = null
    let stderr = ''
    let buffer = ''

    sendTo(sender, 'plusTdlProgress', { id: job.id, status: 'starting' })

    proc.stdout.on('data', function (chunk) {
      buffer += chunk.toString('utf8')
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop()
      lines.forEach(function (line) {
        if (line.startsWith('TDLP|')) {
          const parts = line.split('|')
          sendTo(sender, 'plusTdlProgress', {
            id: job.id,
            status: 'downloading',
            percent: parseFloat(parts[1]) || 0,
            speed: (parts[2] || '').trim(),
            eta: (parts[3] || '').trim(),
            title: parts.slice(4).join('|')
          })
        } else if (line.startsWith('TDLT|')) {
          sendTo(sender, 'plusTdlProgress', { id: job.id, status: 'downloading', title: line.slice(5), percent: 0 })
        } else if (line.startsWith('TDLF|')) {
          filePath = line.slice(5).trim()
        } else if (/\[(Merger|ExtractAudio|VideoRemuxer|EmbedThumbnail|Metadata)\]/.test(line)) {
          sendTo(sender, 'plusTdlProgress', { id: job.id, status: 'processing' })
        }
      })
    })
    proc.stderr.on('data', d => { stderr = (stderr + d.toString()).slice(-2000) })
    proc.on('error', err => sendTo(sender, 'plusTdlProgress', { id: job.id, status: 'error', error: err.message }))
    proc.on('exit', function (code) {
      const cancelled = tdlJobs[job.id] && tdlJobs[job.id].cancelled
      delete tdlJobs[job.id]
      if (cancelled) {
        sendTo(sender, 'plusTdlProgress', { id: job.id, status: 'cancelled' })
      } else if (code === 0) {
        sendTo(sender, 'plusTdlProgress', { id: job.id, status: 'done', percent: 100, file: filePath })
      } else {
        const msg = (stderr.match(/ERROR:.*$/m) || [stderr.trim().split('\n').pop() || 'yt-dlp exited with code ' + code])[0]
        sendTo(sender, 'plusTdlProgress', { id: job.id, status: 'error', error: msg })
      }
    })
  })

  ipc.on('plusTdlCancel', function (e, id) {
    if (tdlJobs[id]) {
      tdlJobs[id].cancelled = true
      try { tdlJobs[id].proc.kill() } catch (err) {}
    }
  })

  ipc.on('plusTdlShowFile', function (e, file) {
    if (file && fs.existsSync(file)) {
      shell.showItemInFolder(file)
    } else {
      shell.openPath(tdlConfig().outputDir || app.getPath('downloads'))
    }
  })

  ipc.on('plusTdlOpenFile', function (e, file) {
    if (file && fs.existsSync(file)) shell.openPath(file)
  })

  /* ---------- DPI bypass (ByeDPI / any local SOCKS proxy) ---------- */

  let dpiProcess = null

  function stopDpi () {
    if (dpiProcess) {
      try { dpiProcess.kill() } catch (e) {}
      dpiProcess = null
    }
  }

  function buildDpiPac (cfg) {
    const port = parseInt(cfg.port) || 1080
    const proxy = 'SOCKS5 127.0.0.1:' + port + '; SOCKS 127.0.0.1:' + port + '; DIRECT'
    const sites = (cfg.sites || '').split(/[\s,]+/).map(s => s.trim().toLowerCase().replace(/^\*\./, '').replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(Boolean)
    let script
    if (cfg.mode === 'list') {
      script = 'function FindProxyForURL(url, host) { host = host.toLowerCase(); var s = ' + JSON.stringify(sites) +
        '; for (var i = 0; i < s.length; i++) { if (host === s[i] || dnsDomainIs(host, "." + s[i])) { return "' + proxy + '"; } } return "DIRECT"; }'
    } else {
      script = 'function FindProxyForURL(url, host) { if (isPlainHostName(host) || host === "127.0.0.1" || host === "localhost") { return "DIRECT"; } return "' + proxy + '"; }'
    }
    return 'data:application/x-ns-proxy-autoconfig;base64,' + Buffer.from(script).toString('base64')
  }

  function applyDpi () {
    const cfg = settings.get('plusDpi') || {}
    stopDpi()
    if (!cfg.enabled) {
      global.plusProxyOverride = null
      global.plusApplyProxy && global.plusApplyProxy()
      return
    }
    const port = parseInt(cfg.port) || 1080
    if (cfg.exePath && fs.existsSync(cfg.exePath)) {
      const argStr = (cfg.args === undefined || cfg.args === '') ? '-i 127.0.0.1 -p {port} -d 1 -r 1+s' : cfg.args
      const args = splitArgs(argStr).map(a => a.replace(/\{port\}/g, port))
      try {
        dpiProcess = childProcess.spawn(cfg.exePath, args, { windowsHide: true, stdio: 'ignore' })
        dpiProcess.on('error', e => console.warn('DPI bypass failed to start', e))
        dpiProcess.on('exit', () => { dpiProcess = null })
      } catch (e) {
        console.warn(e)
      }
    }
    global.plusProxyOverride = { pacScript: buildDpiPac(cfg) }
    global.plusApplyProxy && global.plusApplyProxy()
  }

  app.on('will-quit', stopDpi)

  app.once('ready', function () {
    settings.listen('plusDpi', function () {
      applyDpi()
    })
  })

  ipc.handle('plusDpiStatus', function () {
    const cfg = settings.get('plusDpi') || {}
    return { enabled: !!cfg.enabled, running: !!dpiProcess }
  })

  /* ---------- memory stats ---------- */

  ipc.handle('plusGetMemory', function () {
    // Task Manager shows private memory; workingSetSize includes shared pages and double-counts them across processes
    const metrics = app.getAppMetrics()
    const byPid = {}
    let total = 0
    let gpu = 0
    metrics.forEach(function (m) {
      const kb = (m.memory && (m.memory.privateBytes || m.memory.workingSetSize)) || 0
      byPid[m.pid] = kb
      total += kb
      if (m.type === 'GPU') gpu += kb
    })
    const perTab = {}
    let tabsTotal = 0
    for (const id in viewMap) {
      try {
        const pid = viewMap[id].webContents.getOSProcessId()
        perTab[id] = byPid[pid] || 0
        tabsTotal += perTab[id]
      } catch (e) {}
    }
    return { totalKB: total, perTab, gpuKB: gpu, otherKB: Math.max(0, total - tabsTotal - gpu) }
  })

  /* ---------- blocked ads/trackers per tab (shield button) ---------- */
  const blockedCounts = {} // tab id -> count since the page loaded
  const watched = new WeakSet()
  let blockedFlush = null
  function flushBlocked () {
    blockedFlush = null
    windows.getAll().forEach(win => {
      try { sendIPCToWindow(win, 'plusBlockedCounts', blockedCounts) } catch (e) {}
    })
  }
  global.plusCountBlocked = function (wcId) {
    if (!wcId) return
    let tabId = null
    for (const id in viewMap) {
      if (viewMap[id].webContents.id === wcId) { tabId = id; break }
    }
    if (!tabId) return
    const wc = viewMap[tabId].webContents
    if (!watched.has(wc)) {
      watched.add(wc)
      wc.on('did-start-navigation', function (e) {
        if (e.isMainFrame && !e.isSameDocument) {
          blockedCounts[tabId] = 0
          if (!blockedFlush) blockedFlush = setTimeout(flushBlocked, 300)
        }
      })
      wc.once('destroyed', () => { delete blockedCounts[tabId] })
    }
    blockedCounts[tabId] = (blockedCounts[tabId] || 0) + 1
    if (!blockedFlush) blockedFlush = setTimeout(flushBlocked, 500)
  }

  /* ---------- free memory of closed tabs ----------
     Chromium can keep a closed tab's renderer process (and everything it allocated) alive for a while.
     If no other open page uses that process, end it. */
  const freedPids = new Set()
  /* Killing a closed tab's renderer process looked like a RAM win, but Chromium shares processes: the same
     process can still run an iframe (YouTube embeds, captchas, sign-in buttons) or the service worker of a
     site open in another tab. Killing it made those crash at random. Chromium ends unused processes itself,
     so this does nothing now. */
  global.plusFreeProcess = function () {}
  global.plusWasFreed = pid => freedPids.has(pid)

  /* ---------- game mode ---------- */

  ipc.on('plusGameMode', function (e, enabled) {
    const prio = enabled ? os.constants.priority.PRIORITY_BELOW_NORMAL : os.constants.priority.PRIORITY_NORMAL
    app.getAppMetrics().forEach(function (m) {
      try { os.setPriority(m.pid, prio) } catch (err) {}
    })
    for (const id in viewMap) {
      try { viewMap[id].webContents.setBackgroundThrottling(true) } catch (err) {}
    }
  })

  /* ---------- Chrome extensions: unpacked folders + Chrome Web Store installs ---------- */

  const zlib = require('zlib')
  const crypto = require('crypto')
  const extensionsDir = path.join(app.getPath('userData'), 'extensions')

  function extApi () {
    const ses = session.fromPartition('persist:webcontent')
    return ses.extensions || ses
  }

  // minimal zip reader (stored + deflate), enough for extension packages
  function unzipTo (buf, dest) {
    let eocd = -1
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
      if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
    }
    if (eocd < 0) throw new Error('not a zip file')
    const count = buf.readUInt16LE(eocd + 10)
    let p = buf.readUInt32LE(eocd + 16)
    const root = path.resolve(dest)
    for (let n = 0; n < count; n++) {
      if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip directory')
      const method = buf.readUInt16LE(p + 10)
      const compSize = buf.readUInt32LE(p + 20)
      const nameLen = buf.readUInt16LE(p + 28)
      const extraLen = buf.readUInt16LE(p + 30)
      const commentLen = buf.readUInt16LE(p + 32)
      const localOffset = buf.readUInt32LE(p + 42)
      const name = buf.slice(p + 46, p + 46 + nameLen).toString('utf8')
      p += 46 + nameLen + extraLen + commentLen

      const target = path.resolve(root, name)
      if (!target.startsWith(root + path.sep) && target !== root) continue // zip-slip guard
      if (name.endsWith('/')) {
        fs.mkdirSync(target, { recursive: true })
        continue
      }
      const lNameLen = buf.readUInt16LE(localOffset + 26)
      const lExtraLen = buf.readUInt16LE(localOffset + 28)
      const dataStart = localOffset + 30 + lNameLen + lExtraLen
      const data = buf.slice(dataStart, dataStart + compSize)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      if (method === 0) fs.writeFileSync(target, data)
      else if (method === 8) fs.writeFileSync(target, zlib.inflateRawSync(data))
      else throw new Error('unsupported zip compression ' + method)
    }
  }

  // tiny protobuf reader for the CRX3 header
  function readProto (buf) {
    const fields = []
    let i = 0
    const varint = function () {
      let result = 0
      let shift = 0
      let b
      do {
        b = buf[i++]
        result += (b & 0x7f) * Math.pow(2, shift)
        shift += 7
      } while (b & 0x80)
      return result
    }
    while (i < buf.length) {
      const key = varint()
      const field = Math.floor(key / 8)
      const type = key & 7
      if (type === 2) {
        const len = varint()
        fields.push({ field, value: buf.slice(i, i + len) })
        i += len
      } else if (type === 0) {
        fields.push({ field, value: varint() })
      } else {
        break
      }
    }
    return fields
  }

  function idFromKey (der) {
    const hex = crypto.createHash('sha256').update(der).digest('hex').slice(0, 32)
    return hex.split('').map(c => String.fromCharCode(97 + parseInt(c, 16))).join('')
  }

  // returns { zip, publicKey } from a .crx file
  function parseCrx (buf, expectedId) {
    if (buf.toString('latin1', 0, 4) !== 'Cr24') {
      return { zip: buf, publicKey: null } // already a zip
    }
    const version = buf.readUInt32LE(4)
    if (version === 2) {
      const keyLen = buf.readUInt32LE(8)
      const sigLen = buf.readUInt32LE(12)
      return { zip: buf.slice(16 + keyLen + sigLen), publicKey: buf.slice(16, 16 + keyLen) }
    }
    const headerLen = buf.readUInt32LE(8)
    const header = buf.slice(12, 12 + headerLen)
    let publicKey = null
    readProto(header).filter(f => f.field === 2 || f.field === 3).forEach(function (proof) {
      const key = readProto(proof.value).find(f => f.field === 1)
      if (key && (!expectedId || idFromKey(key.value) === expectedId)) publicKey = key.value
    })
    return { zip: buf.slice(12 + headerLen), publicKey }
  }

  function localizedName (dir, manifest) {
    let name = manifest.name || ''
    const m = name.match(/^__MSG_(.+)__$/)
    if (m) {
      const locales = [app.getLocale().replace('-', '_'), app.getLocale().split('-')[0], manifest.default_locale, 'en']
      for (const loc of locales) {
        try {
          const msgs = JSON.parse(fs.readFileSync(path.join(dir, '_locales', loc, 'messages.json'), 'utf8'))
          const key = Object.keys(msgs).find(k => k.toLowerCase() === m[1].toLowerCase())
          if (key) return msgs[key].message
        } catch (e) {}
      }
    }
    return name
  }

  function extensionInfo (ext) {
    const manifest = ext.manifest || {}
    const action = manifest.action || manifest.browser_action || manifest.page_action || {}
    let icon = null
    const icons = Object.assign({}, manifest.icons || {}, typeof action.default_icon === 'object' ? action.default_icon : {})
    const sizes = Object.keys(icons).map(Number).sort((a, b) => b - a)
    const iconPath = sizes.length ? icons[sizes.find(s => s <= 64) || sizes[sizes.length - 1]] : (typeof action.default_icon === 'string' ? action.default_icon : null)
    if (iconPath) {
      try {
        const file = path.join(ext.path, iconPath.replace(/^\//, ''))
        icon = 'data:image/png;base64,' + fs.readFileSync(file).toString('base64')
      } catch (e) {}
    }
    return {
      id: ext.id,
      name: localizedName(ext.path, manifest),
      version: ext.version,
      icon,
      popup: action.default_popup ? 'chrome-extension://' + ext.id + '/' + action.default_popup.replace(/^\//, '') : null,
      options: (manifest.options_ui && manifest.options_ui.page) || manifest.options_page
        ? 'chrome-extension://' + ext.id + '/' + ((manifest.options_ui && manifest.options_ui.page) || manifest.options_page).replace(/^\//, '')
        : null
    }
  }

  async function loadExtensionDir (dir) {
    return extApi().loadExtension(dir, { allowFileAccess: true })
  }

  async function loadExtensions () {
    const cfg = settings.get('plusExtensions') || {}
    if (cfg.enabled === false) return
    try { fs.mkdirSync(extensionsDir, { recursive: true }) } catch (e) {}
    let dirs = []
    try {
      dirs = fs.readdirSync(extensionsDir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(extensionsDir, d.name))
    } catch (e) {}
    for (const dir of dirs) {
      if (!fs.existsSync(path.join(dir, 'manifest.json'))) continue
      try {
        await loadExtensionDir(dir)
      } catch (e) {
        console.warn('failed to load extension', dir, e)
      }
    }
  }

  app.once('ready', loadExtensions)

  ipc.on('plusOpenExtensionsFolder', function () {
    try { fs.mkdirSync(extensionsDir, { recursive: true }) } catch (e) {}
    shell.openPath(extensionsDir)
  })

  ipc.handle('plusListExtensions', function () {
    try {
      return extApi().getAllExtensions().map(extensionInfo)
    } catch (e) {
      return []
    }
  })

  ipc.handle('plusInstallFromStore', (e, id) => installFromStore(id))

  async function installFromStore (id) {
    if (!/^[a-p]{32}$/.test(id)) return { ok: false, error: 'Not a Chrome Web Store extension ID' }
    try {
      const url = 'https://clients2.google.com/service/update2/crx?response=redirect&prodversion=' + process.versions.chrome +
        '&acceptformat=crx2,crx3&x=id%3D' + id + '%26installsource%3Dondemand%26uc'
      const res = await net.fetch(url, { redirect: 'follow' })
      if (!res.ok) throw new Error('download failed (HTTP ' + res.status + ')')
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length < 100) throw new Error('the store returned nothing — the extension may not be available')
      const { zip, publicKey } = parseCrx(buf, id)

      const dir = path.join(extensionsDir, id)
      // unload & replace an older version
      try { extApi().removeExtension(id) } catch (err) {}
      fs.rmSync(dir, { recursive: true, force: true })
      fs.mkdirSync(dir, { recursive: true })
      unzipTo(zip, dir)

      // keep the same ID as in Chrome by putting the store's public key in the manifest
      const manifestPath = path.join(dir, 'manifest.json')
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^﻿/, ''))
      if (publicKey && !manifest.key) {
        manifest.key = publicKey.toString('base64')
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
      }
      // remove Chrome's verified-contents folder; Electron doesn't use it
      fs.rmSync(path.join(dir, '_metadata'), { recursive: true, force: true })

      const ext = await loadExtensionDir(dir)
      const info = extensionInfo(ext)
      return { ok: true, extension: info, warning: manifest.manifest_version === 3 && (manifest.permissions || []).some(p => /declarativeNetRequest/.test(p)) ? 'This extension uses declarativeNetRequest, which Electron only partly supports — blocking may not work.' : null }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  }

  ipc.handle('plusRemoveExtension', function (e, id) {
    try {
      const ext = extApi().getExtension(id)
      extApi().removeExtension(id)
      if (ext && ext.path && path.resolve(ext.path).startsWith(path.resolve(extensionsDir))) {
        fs.rmSync(ext.path, { recursive: true, force: true })
      }
      return true
    } catch (err) {
      return false
    }
  })

  // extension toolbar popups open in a small frameless window under the button
  let extPopup = null
  ipc.on('plusOpenExtensionPopup', function (e, data) {
    const win = senderWindow(e)
    if (!win) return
    if (extPopup && !extPopup.isDestroyed()) extPopup.close()
    const bounds = win.getContentBounds()
    extPopup = new BrowserWindow({
      parent: win,
      x: Math.round(bounds.x + data.x - 380),
      y: Math.round(bounds.y + data.y),
      width: 380,
      height: 480,
      frame: false,
      resizable: false,
      show: false,
      roundedCorners: true,
      skipTaskbar: true,
      webPreferences: {
        session: session.fromPartition('persist:webcontent'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    const popup = extPopup
    popup.loadURL(data.url)
    popup.webContents.on('did-finish-load', async function () {
      try {
        const size = await popup.webContents.executeJavaScript('[Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0), Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)]')
        const w = Math.min(800, Math.max(200, size[0]))
        const h = Math.min(600, Math.max(80, size[1]))
        popup.setBounds({ x: Math.round(bounds.x + data.x - w), y: Math.round(bounds.y + data.y), width: w, height: h })
      } catch (err) {}
      if (!popup.isDestroyed()) popup.show()
    })
    popup.on('blur', function () {
      if (!popup.isDestroyed()) popup.close()
    })
  })

  /* ---------- sync: everything in one .minsync file ---------- */

  const SYNC_FILE_NAME = 'Min Sync.minsync'
  const userData = app.getPath('userData')

  function walkFiles (dir, base, out, limitBytes) {
    let entries = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch (e) { return }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      const rel = path.posix.join(base, entry.name)
      if (entry.isDirectory()) {
        walkFiles(full, rel, out, limitBytes)
      } else {
        const size = fs.statSync(full).size
        if (size <= limitBytes) out[rel] = fs.readFileSync(full).toString('base64')
      }
    }
  }

  function readJSON (file, fallback) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { return fallback }
  }

  function syncFolderPath () {
    const cfg = settings.get('plusSync') || {}
    return cfg.folder ? path.join(cfg.folder, SYNC_FILE_NAME) : null
  }

  ipc.handle('plusSyncExport', async function (e, data) {
    // data: { target: 'dialog' | 'folder', places, deviceId, deviceName, includeMedia }
    let target
    if (data.target === 'folder') {
      target = syncFolderPath()
      if (!target) return { ok: false, error: 'No sync folder set' }
      fs.mkdirSync(path.dirname(target), { recursive: true })
    } else {
      const win = senderWindow(e)
      const result = await dialog.showSaveDialog(win || undefined, {
        defaultPath: path.join(app.getPath('downloads'), SYNC_FILE_NAME),
        filters: [{ name: 'Min sync file', extensions: ['minsync'] }]
      })
      if (result.canceled || !result.filePath) return { ok: false, cancelled: true }
      target = result.filePath
    }

    const files = {}
    // start page background
    try {
      fs.readdirSync(userData).filter(f => f.startsWith('plusNtpMedia')).forEach(function (f) {
        const full = path.join(userData, f)
        // automatic folder sync skips big videos (re-packing them every few minutes is slow); manual export keeps them
        const mediaLimit = data.target === 'folder' ? 40 * 1024 * 1024 : 300 * 1024 * 1024
        if (data.includeMedia !== false && fs.statSync(full).size < mediaLimit) files[f] = fs.readFileSync(full).toString('base64')
      })
    } catch (err) {}
    walkFiles(path.join(userData, 'userscripts'), 'userscripts', files, 20 * 1024 * 1024)

    // store extensions are reinstalled from the store on the other side; unpacked ones are copied
    const storeExtensions = []
    try {
      fs.readdirSync(extensionsDir, { withFileTypes: true }).filter(d => d.isDirectory()).forEach(function (d) {
        const manifest = readJSON(path.join(extensionsDir, d.name, 'manifest.json'), {})
        if (/^[a-p]{32}$/.test(d.name) && manifest.key) {
          storeExtensions.push(d.name)
        } else {
          walkFiles(path.join(extensionsDir, d.name), 'extensions/' + d.name, files, 50 * 1024 * 1024)
        }
      })
    } catch (err) {}

    const bundle = {
      format: 'minplus-sync',
      version: 1,
      createdAt: Date.now(),
      deviceId: data.deviceId,
      deviceName: data.deviceName,
      settings: readJSON(path.join(userData, 'settings.json'), {}),
      session: readJSON(path.join(userData, 'sessionRestore.json'), null),
      places: data.places || [],
      storeExtensions,
      files
    }
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify(bundle)), { level: 6 })
    // write atomically so a sync client never picks up half a file
    fs.writeFileSync(target + '.tmp', gz)
    fs.renameSync(target + '.tmp', target)
    // small side file so other PCs can check "is there something new?" without unpacking everything
    try {
      fs.writeFileSync(target.replace(/\.minsync$/, '') + '.meta.json', JSON.stringify({ createdAt: bundle.createdAt, deviceId: bundle.deviceId, deviceName: bundle.deviceName }))
    } catch (err) {}
    return { ok: true, path: target, bytes: gz.length }
  })

  ipc.handle('plusSyncPeek', function () {
    // tells the UI whether the sync folder has a file from another device
    const target = syncFolderPath()
    if (!target || !fs.existsSync(target)) return null
    const meta = readJSON(target.replace(/\.minsync$/, '') + '.meta.json', null)
    if (meta && meta.createdAt) return meta
    try {
      const bundle = JSON.parse(zlib.gunzipSync(fs.readFileSync(target)).toString('utf8'))
      return { createdAt: bundle.createdAt, deviceId: bundle.deviceId, deviceName: bundle.deviceName }
    } catch (err) {
      return null
    }
  })

  ipc.handle('plusSyncImport', async function (e, data) {
    // data: { source: 'dialog' | 'folder' }
    let source
    if (data.source === 'folder') {
      source = syncFolderPath()
      if (!source || !fs.existsSync(source)) return { ok: false, error: 'No sync file in the folder yet' }
    } else {
      const win = senderWindow(e)
      const result = await dialog.showOpenDialog(win || undefined, {
        properties: ['openFile'],
        filters: [{ name: 'Min sync file', extensions: ['minsync'] }]
      })
      if (result.canceled || !result.filePaths[0]) return { ok: false, cancelled: true }
      source = result.filePaths[0]
    }
    let bundle
    try {
      bundle = JSON.parse(zlib.gunzipSync(fs.readFileSync(source)).toString('utf8'))
    } catch (err) {
      return { ok: false, error: 'That isn\'t a Min sync file' }
    }
    if (bundle.format !== 'minplus-sync') return { ok: false, error: 'That isn\'t a Min sync file' }

    // write files (start page media, userscripts, unpacked extensions)
    const root = path.resolve(userData)
    let fileCount = 0
    Object.keys(bundle.files || {}).forEach(function (rel) {
      const target = path.resolve(root, rel)
      if (!target.startsWith(root + path.sep)) return
      if (!/^(plusNtpMedia[^/]*|userscripts\/.+|extensions\/.+)$/.test(rel)) return
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, Buffer.from(bundle.files[rel], 'base64'))
      fileCount++
    })

    // load unpacked extensions that came with it, reinstall store ones we don't have
    const installed = new Set(extApi().getAllExtensions().map(x => x.id))
    let extCount = 0
    const unpacked = new Set(Object.keys(bundle.files || {}).filter(r => r.startsWith('extensions/')).map(r => r.split('/')[1]))
    for (const dirName of unpacked) {
      try { await loadExtensionDir(path.join(extensionsDir, dirName)); extCount++ } catch (err) {}
    }
    for (const id of bundle.storeExtensions || []) {
      if (!installed.has(id)) {
        const r = await installFromStore(id)
        if (r.ok) extCount++
      }
    }

    return {
      ok: true,
      meta: { createdAt: bundle.createdAt, deviceId: bundle.deviceId, deviceName: bundle.deviceName, path: source },
      settings: bundle.settings || {},
      session: bundle.session,
      places: bundle.places || [],
      fileCount,
      extCount
    }
  })

  /* ---------- split view ---------- */

  ipc.on('plusSplitView', function (e, data) {
    // data: { a, b, boundsA, boundsB } to show two tabs side by side, or null to end it
    const win = senderWindow(e)
    if (!win) return
    const contentView = win.getContentView()
    const state = windows.getState(win)
    const previous = state.plusSplit || []
    state.plusSplit = data ? [data.a, data.b] : null

    // whatever was part of the old split but isn't selected any more goes away
    previous.forEach(function (id) {
      if (viewMap[id] && id !== state.selectedView && (!state.plusSplit || !state.plusSplit.includes(id))) {
        try { contentView.removeChildView(viewMap[id]) } catch (err) {}
      }
    })
    if (!data) return
    // if the page is hidden (search bar, popover open), don't attach anything
    if (!state.selectedView) return
    ;[[data.a, data.boundsA], [data.b, data.boundsB]].forEach(function ([id, bounds]) {
      if (!viewMap[id]) return
      // attach even if the page hasn't finished its first load yet (a just-woken tab), otherwise its half stays empty
      if (!contentView.children.includes(viewMap[id])) {
        contentView.addChildView(viewMap[id])
      }
      viewMap[id].setBounds(bounds)
    })
  })

  /* ---------- actions for the Min+ app menu that only the main process can do ---------- */

  ipc.on('plusMenuAction', function (e, action) {
    const win = senderWindow(e)
    if (!win && action !== 'quit' && action !== 'newWindow') return
    switch (action) {
      case 'newWindow':
        if (isFocusMode) showFocusModeDialog2()
        else createWindow()
        break
      case 'fullscreen':
        win.setFullScreen(!win.isFullScreen())
        break
      case 'focusMode':
        if (isFocusMode) {
          isFocusMode = false
          windows.getAll().forEach(w => sendIPCToWindow(w, 'exitFocusMode'))
        } else {
          isFocusMode = true
          windows.getAll().forEach(w => sendIPCToWindow(w, 'enterFocusMode'))
          setTimeout(showFocusModeDialog1, 16)
        }
        break
      case 'quit':
        app.quit()
        break
    }
  })

  /* ---------- one language everywhere ----------
     Chromium's navigator.language (used by the browser UI) and app.getLocale() (used by the native menus)
     can disagree on Windows, which gave a half-English, half-Turkish browser. The UI tells us its language
     and the native menus follow it. */

  ipc.on('plusUILanguage', function (e, lang) {
    if (!lang || lang === userLanguage) return
    userLanguage = lang
    try {
      mainMenu = buildAppMenu()
      Menu.setApplicationMenu(mainMenu)
      secondaryMenu = null
    } catch (err) {}
  })

  /* ---------- Windows: keep the "Min" browser registration pointing at this exe ----------
     Min only registers itself (http/https/.html handler) when its installer runs. The zip build never did,
     so links from other apps went to a stale path and Windows said "link couldn't be opened".
     Re-registering on every start is cheap (current user only, no admin) and follows the folder if it moves. */

  function registerWithWindows () {
    if (process.platform !== 'win32' || !app.isPackaged) return Promise.resolve(false)
    return registryInstaller.install().then(() => true).catch(err => {
      console.warn('could not register with Windows', err)
      return false
    })
  }

  app.once('ready', function () {
    setTimeout(registerWithWindows, 3000)
  })

  ipc.on('plusMakeDefaultBrowser', async function () {
    await registerWithWindows()
    // Windows doesn't let apps set themselves as default; this opens the right settings page
    shell.openExternal('ms-settings:defaultapps?registeredAppUser=Min').catch(() => shell.openExternal('ms-settings:defaultapps'))
  })

  /* ---------- import from other browsers installed on this PC ----------
     Bookmarks and history only. Passwords and cookies are encrypted by those browsers (on Windows
     Chrome/Edge/Brave tie them to the app itself), so they can't be read from outside. */

  const home = os.homedir()
  const LOCAL = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local')
  const ROAMING = process.env.APPDATA || path.join(home, 'AppData', 'Roaming')

  function chromiumRoots () {
    if (process.platform === 'win32') {
      return [
        ['Google Chrome', path.join(LOCAL, 'Google', 'Chrome', 'User Data')],
        ['Microsoft Edge', path.join(LOCAL, 'Microsoft', 'Edge', 'User Data')],
        ['Brave', path.join(LOCAL, 'BraveSoftware', 'Brave-Browser', 'User Data')],
        ['Vivaldi', path.join(LOCAL, 'Vivaldi', 'User Data')],
        ['Chromium', path.join(LOCAL, 'Chromium', 'User Data')],
        ['Opera', path.join(ROAMING, 'Opera Software', 'Opera Stable'), true],
        ['Opera GX', path.join(ROAMING, 'Opera Software', 'Opera GX Stable'), true]
      ]
    }
    if (process.platform === 'darwin') {
      const sup = path.join(home, 'Library', 'Application Support')
      return [
        ['Google Chrome', path.join(sup, 'Google', 'Chrome')],
        ['Microsoft Edge', path.join(sup, 'Microsoft Edge')],
        ['Brave', path.join(sup, 'BraveSoftware', 'Brave-Browser')],
        ['Vivaldi', path.join(sup, 'Vivaldi')],
        ['Chromium', path.join(sup, 'Chromium')]
      ]
    }
    const cfg = path.join(home, '.config')
    return [
      ['Google Chrome', path.join(cfg, 'google-chrome')],
      ['Microsoft Edge', path.join(cfg, 'microsoft-edge')],
      ['Brave', path.join(cfg, 'BraveSoftware', 'Brave-Browser')],
      ['Vivaldi', path.join(cfg, 'vivaldi')],
      ['Chromium', path.join(cfg, 'chromium')],
      ['Opera', path.join(cfg, 'opera'), true]
    ]
  }

  function firefoxRoot () {
    if (process.platform === 'win32') return path.join(ROAMING, 'Mozilla', 'Firefox', 'Profiles')
    if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Firefox', 'Profiles')
    return path.join(home, '.mozilla', 'firefox')
  }

  function scanBrowsers () {
    const found = []
    chromiumRoots().forEach(function ([browser, root, singleProfile]) {
      if (!fs.existsSync(root)) return
      const names = (readJSON(path.join(root, 'Local State'), {}).profile || {}).info_cache || {}
      const dirs = singleProfile
        ? ['']
        : fs.readdirSync(root).filter(d => d === 'Default' || /^Profile \d+$/.test(d))
      dirs.forEach(function (dir) {
        const profileDir = path.join(root, dir)
        const hasBookmarks = fs.existsSync(path.join(profileDir, 'Bookmarks'))
        const hasHistory = fs.existsSync(path.join(profileDir, 'History'))
        if (!hasBookmarks && !hasHistory) return
        const info = names[dir] || {}
        found.push({
          id: browser + '|' + dir,
          browser,
          profile: singleProfile ? '' : (info.name || dir),
          type: 'chromium',
          dir: profileDir,
          hasBookmarks,
          hasHistory
        })
      })
    })
    const ff = firefoxRoot()
    try {
      fs.readdirSync(ff).forEach(function (d) {
        const profileDir = path.join(ff, d)
        if (!fs.existsSync(path.join(profileDir, 'places.sqlite'))) return
        found.push({
          id: 'Firefox|' + d,
          browser: 'Firefox',
          profile: d.replace(/^[^.]*\./, ''),
          type: 'firefox',
          dir: profileDir,
          hasBookmarks: true,
          hasHistory: true
        })
      })
    } catch (e) {}
    return found
  }

  // browsers keep their databases locked/in WAL mode while running, so read a private copy
  function openCopy (file) {
    const tmp = path.join(os.tmpdir(), 'minplus-import-' + Date.now() + '-' + path.basename(file))
    fs.copyFileSync(file, tmp)
    for (const ext of ['-wal', '-shm']) {
      try { fs.copyFileSync(file + ext, tmp + ext) } catch (e) {}
    }
    const { DatabaseSync } = require('node:sqlite')
    const db = new DatabaseSync(tmp)
    return {
      db,
      close: function () {
        try { db.close() } catch (e) {}
        for (const ext of ['', '-wal', '-shm']) {
          try { fs.rmSync(tmp + ext, { force: true }) } catch (e) {}
        }
      }
    }
  }

  const ROOT_FOLDERS = /^(bookmarks bar|bookmark bar|other bookmarks|mobile bookmarks|synced bookmarks|favorites bar|favourites bar|other favorites|yer imleri çubuğu|diğer yer imleri|mobil yer imleri|sık kullanılanlar çubuğu|toolbar|menu|unfiled|mobile|bookmarks menu|bookmarks toolbar|other)$/i

  function folderTag (name) {
    if (!name || ROOT_FOLDERS.test(name.trim())) return []
    const tag = name.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 40)
    return tag ? [tag] : []
  }

  const chromeTime = t => t ? Math.round(Number(t) / 1000 - 11644473600000) : 0

  function readChromium (entry, what) {
    const out = { bookmarks: [], history: [] }
    if (what.bookmarks && entry.hasBookmarks) {
      const data = readJSON(path.join(entry.dir, 'Bookmarks'), { roots: {} })
      const walk = function (node, folder) {
        if (!node) return
        if (node.type === 'url' && /^(https?|file|ftp):/i.test(node.url || '')) {
          out.bookmarks.push({ url: node.url, title: node.name || node.url, tags: folderTag(folder), lastVisit: chromeTime(node.date_added) })
        }
        ;(node.children || []).forEach(child => walk(child, node.type === 'folder' ? node.name : folder))
      }
      Object.values(data.roots || {}).forEach(root => { if (root && typeof root === 'object') walk(root, root.name) })
    }
    if (what.history && entry.hasHistory) {
      const c = openCopy(path.join(entry.dir, 'History'))
      try {
        const stmt = c.db.prepare("SELECT url, title, visit_count, last_visit_time FROM urls WHERE hidden = 0 AND (url LIKE 'http%') ORDER BY last_visit_time DESC LIMIT ?")
        stmt.setReadBigInts(true) // Chrome's timestamps don't fit in a normal number
        const rows = stmt.all(what.historyLimit || 5000)
        rows.forEach(r => out.history.push({ url: r.url, title: r.title || r.url, visitCount: Number(r.visit_count) || 1, lastVisit: chromeTime(r.last_visit_time) }))
      } finally {
        c.close()
      }
    }
    return out
  }

  function readFirefox (entry, what) {
    const out = { bookmarks: [], history: [] }
    const c = openCopy(path.join(entry.dir, 'places.sqlite'))
    try {
      if (what.bookmarks) {
        const stmt = c.db.prepare("SELECT p.url AS url, b.title AS title, f.title AS folder, b.dateAdded AS added FROM moz_bookmarks b JOIN moz_places p ON b.fk = p.id LEFT JOIN moz_bookmarks f ON b.parent = f.id WHERE b.type = 1 AND p.url NOT LIKE 'place:%'")
        stmt.setReadBigInts(true)
        const rows = stmt.all()
        rows.forEach(r => out.bookmarks.push({ url: r.url, title: r.title || r.url, tags: folderTag(r.folder), lastVisit: r.added ? Math.round(Number(r.added) / 1000) : 0 }))
      }
      if (what.history) {
        const stmt = c.db.prepare("SELECT url, title, visit_count, last_visit_date FROM moz_places WHERE hidden = 0 AND visit_count > 0 AND url LIKE 'http%' ORDER BY last_visit_date DESC LIMIT ?")
        stmt.setReadBigInts(true)
        const rows = stmt.all(what.historyLimit || 5000)
        rows.forEach(r => out.history.push({ url: r.url, title: r.title || r.url, visitCount: Number(r.visit_count) || 1, lastVisit: r.last_visit_date ? Math.round(Number(r.last_visit_date) / 1000) : 0 }))
      }
    } finally {
      c.close()
    }
    return out
  }

  ipc.handle('plusImportScan', function () {
    try {
      return scanBrowsers().map(({ dir, ...rest }) => rest)
    } catch (e) {
      logError('import-scan', e.stack)
      return []
    }
  })

  ipc.handle('plusImportRead', function (e, id, what) {
    const entry = scanBrowsers().find(x => x.id === id)
    if (!entry) return { error: 'That browser profile is gone' }
    try {
      return entry.type === 'firefox' ? readFirefox(entry, what) : readChromium(entry, what)
    } catch (err) {
      logError('import-read', err.stack)
      return { error: /EBUSY|EPERM|locked/i.test(err.message) ? entry.browser + ' is using its files; close it and try again' : err.message }
    }
  })

  /* ---------- misc ---------- */

  ipc.handle('plusShowVideoDialog', async function (e) {
    const win = senderWindow(e)
    const result = await dialog.showOpenDialog(win || undefined, {
      properties: ['openFile'],
      filters: [{ name: 'Images & videos', extensions: ['mp4', 'webm', 'mov', 'mkv', 'm4v', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'] }]
    })
    return result.canceled ? null : result.filePaths[0]
  })

  ipc.handle('plusPickFile', async function (e, filters) {
    const win = senderWindow(e) || undefined
    const result = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: filters || [] })
    return result.canceled ? null : result.filePaths[0]
  })
})()

/* ---------- Min+: remembered site permissions, clipboard guard, notifications ---------- */
;(function () {
  const SITE_KEY = 'plusSitePermissions'
  const hostOf = h => String(h || '').replace(/^www\./, '').toLowerCase()

  // 'allow' | 'block' | null
  global.plusSitePerm = function (host, kind) {
    const all = settings.get(SITE_KEY) || {}
    const entry = all[hostOf(host)]
    if (kind === 'clipboard') {
      const mode = (settings.get('plusClipboard') || {}).mode || 'ask'
      if (entry && entry.clipboard) return entry.clipboard
      if (mode === 'allow') return 'allow'
      if (mode === 'block') return 'block'
      return null
    }
    return entry && entry[kind] ? entry[kind] : null
  }
  function setSitePerm (host, kind, value) {
    const all = Object.assign({}, settings.get(SITE_KEY) || {})
    const h = hostOf(host)
    const entry = Object.assign({}, all[h] || {})
    if (value) entry[kind] = value
    else delete entry[kind]
    if (Object.keys(entry).length) all[h] = entry
    else delete all[h]
    settings.set(SITE_KEY, all)
  }
  ipc.on('plusSitePermission', function (e, data) {
    if (data && data.host && data.kind) setSitePerm(data.host, data.kind, data.value || null)
  })

  function sendToAllWindows (channel, data) {
    windows.getAll().forEach(function (win) {
      try { sendIPCToWindow(win, channel, data) } catch (err) {}
    })
  }

  /* --- clipboard guard --- */
  const snapshots = new Map() // webContents id -> { text, html, image, time }
  const pendingClips = new Map()
  let nextClipId = 1
  const lastPrompt = new Map() // host -> time, so one site can't flood you with prompts

  const DANGER = /(powershell|pwsh|\bcmd(\.exe)?\b|mshta|rundll32|regsvr32|certutil|bitsadmin|wscript|cscript|\biex\b|invoke-expression|invoke-webrequest|\biwr\b|start-process|frombase64string|-enc(odedcommand)?\s|\bmsiexec\b|\bcurl\b[^\n]*\|\s*(ba)?sh|\bwget\b|\bsh\s+-c\b|\bbash\s+-c\b|%comspec%|\bschtasks\b|\breg\s+add\b|\.(hta|ps1|bat|vbs)\b)/i

  // (Electron's clipboard is asynchronous now: read() / write() / readText() return promises)
  ipc.on('plusClipSnapshot', async function (e) {
    try {
      const [items, text] = await Promise.all([clipboard.read().catch(() => []), clipboard.readText().catch(() => '')])
      snapshots.set(e.sender.id, { items: items, text: text, time: Date.now() })
    } catch (err) {}
    e.returnValue = true
  })

  const squash = s => String(s || '').replace(/\s+/g, ' ').trim()
  const letters = s => String(s || '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase()

  ipc.on('plusClipCheck', async function (e, data) {
    const senderId = e.sender.id
    const snap = snapshots.get(senderId)
    snapshots.delete(senderId)
    if (!snap || Date.now() - snap.time > 5000) return
    let now
    try { now = await clipboard.readText() } catch (err) { return }
    if (now === snap.text) return // nothing was written

    // you copied what you had selected: that's always fine
    if (data.expected && (squash(now) === squash(data.expected) || (letters(now) && letters(now) === letters(data.expected)))) return

    const host = hostOf(data.host)
    const decision = global.plusSitePerm(host, 'clipboard')
    if (decision === 'allow') return

    // put back what was there before
    try {
      if (snap.items && snap.items.length) await clipboard.write(snap.items)
      else if (snap.text) await clipboard.writeText(snap.text)
      else clipboard.clear()
    } catch (err) {
      try { if (snap.text) await clipboard.writeText(snap.text); else clipboard.clear() } catch (err2) {}
    }

    const danger = DANGER.test(now)
    if (decision === 'block') {
      sendToAllWindows('plusClipBlocked', { host: host, danger: danger })
      return
    }
    const last = lastPrompt.get(host) || 0
    if (Date.now() - last < 1500) return
    lastPrompt.set(host, Date.now())

    const id = nextClipId++
    pendingClips.set(id, { text: now, host: host })
    setTimeout(() => pendingClips.delete(id), 10 * 60 * 1000)
    sendToAllWindows('plusClipPrompt', {
      id: id,
      host: host,
      tabId: getTabIDFromWebContents(e.sender),
      preview: now.length > 400 ? now.slice(0, 400) + '…' : now,
      lines: now.split('\n').length,
      danger: danger
    })
  })

  ipc.on('plusClipDecision', function (e, data) {
    const pending = pendingClips.get(data.id)
    if (!pending) return
    pendingClips.delete(data.id)
    if (data.allow) clipboard.writeText(pending.text).catch(() => {})
    if (data.remember) setSitePerm(pending.host, 'clipboard', data.allow ? 'allow' : 'block')
  })

  /* --- notifications --- */
  ipc.on('plusNotificationClick', function (e) {
    const tabId = getTabIDFromWebContents(e.sender)
    if (tabId) sendToAllWindows('plusFocusTab', { tabId: tabId })
  })
  ipc.on('plusFocusWindow', function (e) {
    let win = null
    try { const w = windows.windowFromContents(e.sender); win = w && w.win && !w.win.isDestroyed() ? w.win : null } catch (err) {}
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })

  // Windows only shows notifications for apps it knows: an app ID plus a Start menu shortcut with that ID.
  // The portable zip has no installer, so Min+ creates the shortcut itself (it's also a handy Start menu entry).
  if (process.platform === 'win32') {
    const appId = 'Min.Plus.Browser'
    try { app.setAppUserModelId(appId) } catch (e) {}
    app.whenReady().then(function () {
      try {
        const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Min+.lnk')
        let current = null
        try { current = shell.readShortcutLink(lnk) } catch (e) {}
        if (!current || current.target !== process.execPath || current.appUserModelId !== appId) {
          shell.writeShortcutLink(lnk, current ? 'replace' : 'create', {
            target: process.execPath,
            cwd: path.dirname(process.execPath),
            appUserModelId: appId,
            description: 'Min+ web browser',
            icon: process.execPath,
            iconIndex: 0
          })
        }
      } catch (e) {}
    })
  }
})()
