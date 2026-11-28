/* Min+ start page: fully customizable, video/image/gradient backgrounds that pause when you're not looking */

const path = require('path')
const statistics = require('js/statistics.js')
const settings = require('util/settings/settings.js')
const Sortable = require('sortablejs')
const { t } = require('plus/i18n.js')

const userDataPath = window.globalArgs['user-data-path']
const legacyImagePath = path.join(userDataPath, 'newTabBackground')

const DEFAULTS = {
  // background
  bgType: 'gradient', // none | gradient | image | video
  gradient1: '#0d1117',
  gradient2: '#1b2433',
  gradient3: '#28384a',
  gradientAngle: 135,
  animatedGradient: true,
  gradientSpeed: 40,
  mediaFile: '',
  blur: 0,
  dim: 0,
  saturation: 100,
  brightness: 100,
  kenBurns: false,
  parallax: 0,
  videoSpeed: 1,
  videoMuted: true,
  videoVolume: 30,
  pauseOnBlur: true,
  pauseOnIdle: 0,
  // overlay & effects
  vignette: 25,
  grain: 0,
  spotlight: false,
  spotlightSize: 520,
  particles: 'none', // none | stars | snow | fireflies | bubbles | sakura
  particleCount: 70,
  particleSpeed: 1,
  particleColor: '#ffffff',
  // clock
  showClock: true,
  clock24: true,
  clockSeconds: false,
  clockSize: 104,
  clockWeight: 200,
  clockBlink: true,
  showDate: true,
  dateLocale: '', // empty = browser language
  // greeting
  showGreeting: true,
  greetingName: '',
  // search
  showSearch: true,
  searchPlaceholder: '', // empty = in the browser's language
  searchWidth: 580,
  searchRadius: 28,
  searchGlass: false,
  // shortcuts
  showShortcuts: true,
  shortcuts: [
    { title: 'YouTube', url: 'https://www.youtube.com' },
    { title: 'GitHub', url: 'https://github.com' },
    { title: 'Discord', url: 'https://discord.com/app' },
    { title: 'Reddit', url: 'https://www.reddit.com' },
    { title: 'Twitch', url: 'https://www.twitch.tv' },
    { title: 'Gmail', url: 'https://mail.google.com' }
  ],
  shortcutColumns: 6,
  shortcutSize: 64,
  shortcutStyle: 'glass', // glass | circle | minimal | solid
  shortcutLabels: true,
  tilt: false,
  magnetic: false,
  // bookmarks
  showBookmarks: true,
  bookmarksStyle: 'chips', // chips | tiles | list
  bookmarksSort: 'recent', // recent | most | alpha
  bookmarksMax: 12,
  bookmarksTag: '',
  // quote
  showQuote: false,
  quoteText: 'stay curious.',
  // layout & type
  vAlign: 'center', // top | center | bottom
  hAlign: 'center', // left | center | right
  offsetY: -4,
  gap: 28,
  textColor: '#ffffff',
  accent: '#9fb3c8',
  font: 'system',
  textShadow: true,
  // motion
  entrance: 'rise', // rise | zoom | blur | drop | fade | none
  animSpeed: 1,
  stagger: 70,
  // advanced
  customCSS: ''
}

const FONTS = {
  system: '"Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif',
  bahnschrift: 'Bahnschrift, "Segoe UI", sans-serif',
  inter: 'Inter, "Segoe UI", sans-serif',
  consolas: '"Cascadia Code", Consolas, monospace',
  georgia: 'Georgia, "Times New Roman", serif',
  impact: 'Impact, "Arial Black", sans-serif',
  comic: '"Comic Sans MS", "Comic Neue", cursive'
}

// customizer schema: [section, [fields]]
const SCHEMA = [
  ['Background', [
    { key: 'bgType', type: 'select', label: 'Type', options: [['none', 'None (theme color)'], ['gradient', 'Gradient'], ['image', 'Image'], ['video', 'Video']] },
    { key: '_pickMedia', type: 'button', label: 'Choose image or video…', show: c => c.bgType === 'image' || c.bgType === 'video' },
    { key: 'gradient1', type: 'color', label: 'Color 1', show: c => c.bgType === 'gradient' },
    { key: 'gradient2', type: 'color', label: 'Color 2', show: c => c.bgType === 'gradient' },
    { key: 'gradient3', type: 'color', label: 'Color 3', show: c => c.bgType === 'gradient' },
    { key: 'gradientAngle', type: 'range', label: 'Angle', min: 0, max: 360, unit: '°', show: c => c.bgType === 'gradient' },
    { key: 'animatedGradient', type: 'toggle', label: 'Animate gradient', show: c => c.bgType === 'gradient' },
    { key: 'gradientSpeed', type: 'range', label: 'Gradient cycle', min: 4, max: 60, unit: 's', show: c => c.bgType === 'gradient' && c.animatedGradient },
    { key: 'blur', type: 'range', label: 'Blur', min: 0, max: 40, unit: 'px' },
    { key: 'dim', type: 'range', label: 'Darken', min: 0, max: 90, unit: '%' },
    { key: 'brightness', type: 'range', label: 'Brightness', min: 30, max: 160, unit: '%' },
    { key: 'saturation', type: 'range', label: 'Saturation', min: 0, max: 200, unit: '%' },
    { key: 'kenBurns', type: 'toggle', label: 'Slow zoom (Ken Burns)' },
    { key: 'parallax', type: 'range', label: 'Mouse parallax', min: 0, max: 50, unit: 'px' }
  ]],
  ['Video', [
    { key: 'videoSpeed', type: 'range', label: 'Playback speed', min: 0.25, max: 2, step: 0.05, unit: '×' },
    { key: 'videoMuted', type: 'toggle', label: 'Muted' },
    { key: 'videoVolume', type: 'range', label: 'Volume', min: 0, max: 100, unit: '%', show: c => !c.videoMuted },
    { key: 'pauseOnBlur', type: 'toggle', label: 'Pause when window isn\'t focused' },
    { key: 'pauseOnIdle', type: 'range', label: 'Pause after idle (0 = never)', min: 0, max: 300, step: 5, unit: 's' }
  ], c => c.bgType === 'video'],
  ['Effects', [
    { key: 'particles', type: 'select', label: 'Particles', options: [['none', 'None'], ['stars', 'Twinkling stars'], ['snow', 'Snow'], ['fireflies', 'Fireflies'], ['bubbles', 'Bubbles'], ['sakura', 'Sakura petals']] },
    { key: 'particleCount', type: 'range', label: 'Amount', min: 5, max: 300, show: c => c.particles !== 'none' },
    { key: 'particleSpeed', type: 'range', label: 'Speed', min: 0.1, max: 4, step: 0.1, unit: '×', show: c => c.particles !== 'none' },
    { key: 'particleColor', type: 'color', label: 'Color', show: c => c.particles !== 'none' && c.particles !== 'sakura' },
    { key: 'vignette', type: 'range', label: 'Vignette', min: 0, max: 100, unit: '%' },
    { key: 'grain', type: 'range', label: 'Film grain', min: 0, max: 30, unit: '%' },
    { key: 'spotlight', type: 'toggle', label: 'Cursor spotlight' },
    { key: 'spotlightSize', type: 'range', label: 'Spotlight size', min: 150, max: 1200, unit: 'px', show: c => c.spotlight }
  ]],
  ['Clock & greeting', [
    { key: 'showClock', type: 'toggle', label: 'Show clock' },
    { key: 'clock24', type: 'toggle', label: '24-hour', show: c => c.showClock },
    { key: 'clockSeconds', type: 'toggle', label: 'Seconds', show: c => c.showClock },
    { key: 'clockBlink', type: 'toggle', label: 'Blinking colon', show: c => c.showClock },
    { key: 'clockSize', type: 'range', label: 'Size', min: 32, max: 220, unit: 'px', show: c => c.showClock },
    { key: 'clockWeight', type: 'range', label: 'Weight', min: 100, max: 900, step: 100, show: c => c.showClock },
    { key: 'showDate', type: 'toggle', label: 'Show date' },
    { key: 'dateLocale', type: 'select', label: 'Date language', options: [['', 'Same as Min'], ['en-GB', 'English'], ['tr-TR', 'Türkçe'], ['ja-JP', '日本語'], ['de-DE', 'Deutsch']], show: c => c.showDate },
    { key: 'showGreeting', type: 'toggle', label: 'Show greeting' },
    { key: 'greetingName', type: 'text', label: 'Your name', show: c => c.showGreeting },
    { key: 'showQuote', type: 'toggle', label: 'Show tagline' },
    { key: 'quoteText', type: 'text', label: 'Tagline', show: c => c.showQuote }
  ]],
  ['Search box', [
    { key: 'showSearch', type: 'toggle', label: 'Show search box' },
    { key: 'searchPlaceholder', type: 'text', label: 'Placeholder', show: c => c.showSearch },
    { key: 'searchWidth', type: 'range', label: 'Width', min: 280, max: 1000, unit: 'px', show: c => c.showSearch },
    { key: 'searchRadius', type: 'range', label: 'Roundness', min: 0, max: 40, unit: 'px', show: c => c.showSearch },
    { key: 'searchGlass', type: 'toggle', label: 'Frosted glass', show: c => c.showSearch }
  ]],
  ['Shortcuts', [
    { key: 'showShortcuts', type: 'toggle', label: 'Show shortcuts' },
    { key: 'shortcutStyle', type: 'select', label: 'Style', options: [['glass', 'Glass tiles'], ['circle', 'Circles'], ['solid', 'Solid tiles'], ['minimal', 'Icons only']], show: c => c.showShortcuts },
    { key: 'shortcutSize', type: 'range', label: 'Size', min: 36, max: 120, unit: 'px', show: c => c.showShortcuts },
    { key: 'shortcutColumns', type: 'range', label: 'Per row', min: 2, max: 12, show: c => c.showShortcuts },
    { key: 'shortcutLabels', type: 'toggle', label: 'Labels', show: c => c.showShortcuts },
    { key: 'tilt', type: 'toggle', label: '3D tilt on hover', show: c => c.showShortcuts },
    { key: 'magnetic', type: 'toggle', label: 'Magnetic hover', show: c => c.showShortcuts },
    { key: '_shortcutEditor', type: 'shortcuts', show: c => c.showShortcuts }
  ]],
  ['Bookmarks', [
    { key: 'showBookmarks', type: 'toggle', label: 'Show bookmarks' },
    { key: 'bookmarksStyle', type: 'select', label: 'Style', options: [['chips', 'Chips'], ['tiles', 'Tiles'], ['list', 'List']], show: c => c.showBookmarks },
    { key: 'bookmarksSort', type: 'select', label: 'Order', options: [['recent', 'Recently visited'], ['most', 'Most visited'], ['alpha', 'A → Z']], show: c => c.showBookmarks },
    { key: 'bookmarksMax', type: 'range', label: 'How many', min: 1, max: 60, show: c => c.showBookmarks },
    { key: 'bookmarksTag', type: 'text', label: 'Only with tag (optional)', show: c => c.showBookmarks }
  ]],
  ['Layout & text', [
    { key: 'vAlign', type: 'select', label: 'Vertical position', options: [['top', 'Top'], ['center', 'Center'], ['bottom', 'Bottom']] },
    { key: 'hAlign', type: 'select', label: 'Horizontal position', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] },
    { key: 'offsetY', type: 'range', label: 'Nudge up/down', min: -40, max: 40, unit: 'vh' },
    { key: 'gap', type: 'range', label: 'Spacing', min: 4, max: 80, unit: 'px' },
    { key: 'font', type: 'select', label: 'Font', options: [['system', 'Segoe UI'], ['bahnschrift', 'Bahnschrift'], ['inter', 'Inter'], ['consolas', 'Cascadia / Consolas'], ['georgia', 'Georgia'], ['impact', 'Impact'], ['comic', 'Comic Sans']] },
    { key: 'textColor', type: 'color', label: 'Text color' },
    { key: 'accent', type: 'color', label: 'Accent color' },
    { key: 'textShadow', type: 'toggle', label: 'Text shadow' }
  ]],
  ['Motion', [
    { key: 'entrance', type: 'select', label: 'Entrance animation', options: [['rise', 'Rise'], ['zoom', 'Zoom'], ['blur', 'Blur in'], ['drop', 'Drop'], ['fade', 'Fade'], ['none', 'None']] },
    { key: 'animSpeed', type: 'range', label: 'Animation speed', min: 0.25, max: 3, step: 0.05, unit: '×' },
    { key: 'stagger', type: 'range', label: 'Stagger', min: 0, max: 250, unit: 'ms' }
  ]],
  ['Custom CSS', [
    { key: 'customCSS', type: 'textarea', label: 'Applied to the start page (#ntp-content)' },
    { key: '_io', type: 'io' }
  ]]
]

const $ = id => document.getElementById(id)

const newTabPage = {
  config: null,
  hasBackground: false,
  mediaURL: null,
  mediaKind: null,
  idleTimer: null,
  isIdle: false,
  rafRunning: false,
  particles: [],
  pointer: { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, px: 0, py: 0 },
  els: {},

  getConfig: function () {
    const saved = Object.assign({}, settings.get('plusNtp') || {})
    // earlier defaults were too flashy/heavy: anything still on those values moves to the new calmer ones
    const OLD1 = { searchPlaceholder: 'Search or type a URL', dateLocale: 'en-GB', gradient1: '#0f0c29', gradient2: '#6d28d9', gradient3: '#0ea5e9', gradientSpeed: 18, dim: 20, vignette: 35, grain: 4, spotlight: true, particles: 'stars', accent: '#a78bfa', tilt: true, magnetic: true }
    const OLD2 = { kenBurns: true, parallax: 14, searchGlass: true }
    const migrate = old => Object.keys(old).forEach(k => { if (saved[k] === old[k]) delete saved[k] })
    if (!saved.calmDefaults) migrate(OLD1)
    if (!saved.calmDefaults2) migrate(OLD2)
    saved.calmDefaults = true
    saved.calmDefaults2 = true
    return Object.assign({}, DEFAULTS, saved, { shortcuts: saved.shortcuts || DEFAULTS.shortcuts.slice() })
  },
  save: function (changes) {
    newTabPage.config = Object.assign({}, newTabPage.config, changes)
    // dragging a slider fires dozens of changes a second; write the settings file once it settles
    clearTimeout(newTabPage.saveTimer)
    newTabPage.saveTimer = setTimeout(() => settings.set('plusNtp', newTabPage.config), 300)
  },
  isVisible: function () {
    return document.body.classList.contains('is-ntp') && document.visibilityState === 'visible' && !document.body.classList.contains('plus-game-mode')
  },

  /* ---------- media ---------- */

  mediaPath: function () {
    return newTabPage.config.mediaFile ? path.join(userDataPath, newTabPage.config.mediaFile) : null
  },
  loadMedia: async function () {
    const c = newTabPage.config
    const video = newTabPage.els.video
    const img = newTabPage.els.image

    if (newTabPage.mediaURL) {
      URL.revokeObjectURL(newTabPage.mediaURL)
      newTabPage.mediaURL = null
    }
    video.pause()
    video.removeAttribute('src')
    video.load()
    img.removeAttribute('src')
    video.hidden = true
    img.hidden = true
    newTabPage.mediaKind = null

    if (c.bgType !== 'image' && c.bgType !== 'video') {
      newTabPage.updateBackgroundState()
      return
    }

    let file = newTabPage.mediaPath()
    if (!file && c.bgType === 'image' && fs.existsSync(legacyImagePath)) {
      file = legacyImagePath
    }
    if (!file) {
      newTabPage.updateBackgroundState()
      return
    }

    try {
      const ext = path.extname(file).slice(1).toLowerCase()
      const isVideo = ['mp4', 'webm', 'mov', 'mkv', 'm4v'].includes(ext)
      if (file === legacyImagePath) {
        // Min's old background: small image, fine to load directly
        const data = await fs.promises.readFile(file)
        newTabPage.mediaURL = URL.createObjectURL(new Blob([data]))
      } else {
        // stream from disk (min://media) instead of loading the whole file into memory
        const stamp = Math.round((await fs.promises.stat(file)).mtimeMs)
        newTabPage.mediaURL = null
        newTabPage.mediaSrc = 'min://media/' + encodeURIComponent(path.basename(file)) + '?v=' + stamp
      }
      const src = newTabPage.mediaURL || newTabPage.mediaSrc
      if (isVideo) {
        video.src = src
        video.hidden = false
        newTabPage.mediaKind = 'video'
        video.addEventListener('loadeddata', () => video.classList.add('loaded'), { once: true })
      } else {
        img.src = src
        img.hidden = false
        newTabPage.mediaKind = 'image'
        img.decode().then(() => img.classList.add('loaded')).catch(() => img.classList.add('loaded'))
      }
    } catch (e) {
      console.warn('start page media failed to load', e)
    }
    newTabPage.updateBackgroundState()
    newTabPage.updatePlayback()
  },
  pickMedia: async function () {
    const file = await ipc.invoke('plusShowVideoDialog')
    if (!file) return
    const ext = path.extname(file).toLowerCase()
    const isVideo = ['.mp4', '.webm', '.mov', '.mkv', '.m4v'].includes(ext)
    const name = 'plusNtpMedia' + ext
    // remove old media files
    try {
      fs.readdirSync(userDataPath).filter(f => f.startsWith('plusNtpMedia')).forEach(f => fs.unlinkSync(path.join(userDataPath, f)))
    } catch (e) {}
    await fs.promises.copyFile(file, path.join(userDataPath, name))
    newTabPage.save({ mediaFile: name, bgType: isVideo ? 'video' : 'image' })
    newTabPage.apply()
    newTabPage.loadMedia()
    newTabPage.renderCustomizer()
  },
  updateBackgroundState: function () {
    const c = newTabPage.config
    const has = c.bgType === 'gradient' || !!newTabPage.mediaKind
    newTabPage.hasBackground = has
    document.body.classList.toggle('ntp-has-background', has)
  },

  /* ---------- playback control: only animate when someone is looking ---------- */

  updatePlayback: function () {
    const c = newTabPage.config
    const visible = newTabPage.isVisible()
    const focusedOK = !c.pauseOnBlur || document.body.classList.contains('focused')
    const shouldPlay = visible && focusedOK && !newTabPage.isIdle

    const video = newTabPage.els.video
    if (newTabPage.mediaKind === 'video') {
      clearTimeout(newTabPage.unloadTimer)
      if (shouldPlay) {
        // came back after the video was unloaded
        if (!video.getAttribute('src') && newTabPage.mediaSrc) {
          video.src = newTabPage.mediaSrc
        }
        video.playbackRate = c.videoSpeed
        video.muted = c.videoMuted
        video.volume = Math.min(1, c.videoVolume / 100)
        if (video.paused) video.play().catch(() => {})
      } else {
        if (!video.paused) video.pause()
        // free the video decoder's memory when the start page isn't used for a while
        if (!visible && newTabPage.mediaSrc) {
          newTabPage.unloadTimer = setTimeout(function () {
            if (!newTabPage.isVisible()) {
              video.removeAttribute('src')
              video.load()
              video.classList.remove('loaded')
              video.addEventListener('loadeddata', () => video.classList.add('loaded'), { once: true })
            }
          }, 30000)
        }
      }
    }
    newTabPage.els.root.classList.toggle('ntp-paused', !shouldPlay)

    if (visible && !newTabPage.rafRunning) {
      newTabPage.rafRunning = true
      requestAnimationFrame(newTabPage.frame)
    }
  },
  resetIdle: function () {
    const c = newTabPage.config
    if (newTabPage.isIdle) {
      newTabPage.isIdle = false
      newTabPage.updatePlayback()
    }
    clearTimeout(newTabPage.idleTimer)
    if (c.pauseOnIdle > 0) {
      newTabPage.idleTimer = setTimeout(function () {
        newTabPage.isIdle = true
        newTabPage.updatePlayback()
      }, c.pauseOnIdle * 1000)
    }
  },

  /* ---------- render loop (parallax, spotlight, particles) ---------- */

  frame: function (t) {
    if (!newTabPage.isVisible()) {
      newTabPage.rafRunning = false
      return
    }
    const c = newTabPage.config
    const p = newTabPage.pointer
    const moving = Math.abs(p.tx - p.x) > 0.0005 || Math.abs(p.ty - p.y) > 0.0005
    // only touch styles while the mouse is actually moving (writing them every frame made the whole UI re-style 60×/s)
    if (moving && (c.parallax > 0 || c.spotlight)) {
      p.x += (p.tx - p.x) * 0.12
      p.y += (p.ty - p.y) * 0.12
      const root = newTabPage.els.root
      if (c.parallax > 0) {
        root.style.setProperty('--px', ((p.x - 0.5) * -2 * c.parallax).toFixed(1) + 'px')
        root.style.setProperty('--py', ((p.y - 0.5) * -2 * c.parallax).toFixed(1) + 'px')
      }
      if (c.spotlight) {
        root.style.setProperty('--mx', (p.x * 100).toFixed(1) + '%')
        root.style.setProperty('--my', (p.y * 100).toFixed(1) + '%')
      }
    }
    const particlesOn = c.particles !== 'none' && !newTabPage.els.root.classList.contains('ntp-paused')
    if (particlesOn) {
      newTabPage.drawParticles(t)
    }
    // nothing left to animate: stop the loop until the mouse moves again
    if (!moving && !particlesOn) {
      newTabPage.rafRunning = false
      return
    }
    requestAnimationFrame(newTabPage.frame)
  },
  kick: function () {
    if (!newTabPage.rafRunning && newTabPage.isVisible()) {
      newTabPage.rafRunning = true
      requestAnimationFrame(newTabPage.frame)
    }
  },

  initParticles: function () {
    const c = newTabPage.config
    const canvas = newTabPage.els.canvas
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = canvas.clientWidth * dpr
    canvas.height = canvas.clientHeight * dpr
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    newTabPage.particles = []
    if (c.particles === 'none') return
    for (let i = 0; i < c.particleCount; i++) {
      newTabPage.particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: c.particles === 'bubbles' ? 3 + Math.random() * 14 : (c.particles === 'sakura' ? 4 + Math.random() * 5 : 0.6 + Math.random() * 2.2),
        vx: (Math.random() - 0.5) * 0.4,
        vy: c.particles === 'bubbles' ? -(0.3 + Math.random() * 0.8) : (0.3 + Math.random() * 0.9),
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.04,
        angle: Math.random() * Math.PI * 2,
        depth: 0.4 + Math.random() * 0.6
      })
    }
  },
  drawParticles: function (t) {
    const c = newTabPage.config
    const canvas = newTabPage.els.canvas
    const ctx = canvas.getContext('2d')
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    const s = c.particleSpeed
    ctx.clearRect(0, 0, w, h)
    const px = (newTabPage.pointer.x - 0.5) * -c.parallax * 1.5
    const py = (newTabPage.pointer.y - 0.5) * -c.parallax * 1.5
    ctx.fillStyle = c.particleColor
    ctx.strokeStyle = c.particleColor

    newTabPage.particles.forEach(function (p) {
      p.phase += 0.02 * s
      let alpha = 1
      switch (c.particles) {
        case 'stars':
          alpha = 0.25 + 0.75 * Math.abs(Math.sin(p.phase * 0.7))
          p.x += p.vx * 0.05 * s
          break
        case 'snow':
          p.y += p.vy * s * p.depth
          p.x += Math.sin(p.phase) * 0.4 * s
          alpha = 0.5 + p.depth * 0.5
          break
        case 'fireflies':
          p.x += Math.cos(p.phase * 0.6 + p.depth * 10) * 0.6 * s
          p.y += Math.sin(p.phase * 0.5) * 0.4 * s
          alpha = Math.max(0, Math.sin(p.phase * 0.9))
          break
        case 'bubbles':
          p.y += p.vy * s * p.depth
          p.x += Math.sin(p.phase) * 0.5 * s
          alpha = 0.35
          break
        case 'sakura':
          p.y += p.vy * s * 0.8
          p.x += (Math.sin(p.phase) * 0.8 + 0.5) * s
          p.angle += p.spin * s
          alpha = 0.85
          break
      }
      // wrap around
      if (p.y > h + 20) { p.y = -20; p.x = Math.random() * w }
      if (p.y < -20) { p.y = h + 20; p.x = Math.random() * w }
      if (p.x > w + 20) p.x = -20
      if (p.x < -20) p.x = w + 20

      const x = p.x + px * p.depth
      const y = p.y + py * p.depth
      ctx.globalAlpha = alpha
      if (c.particles === 'bubbles') {
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(x, y, p.r, 0, Math.PI * 2)
        ctx.stroke()
      } else if (c.particles === 'sakura') {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(p.angle)
        ctx.fillStyle = '#ffc0d9'
        ctx.beginPath()
        ctx.ellipse(0, 0, p.r, p.r * 0.6, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      } else {
        if (c.particles === 'fireflies') {
          ctx.shadowBlur = 12
          ctx.shadowColor = c.particleColor
        }
        ctx.beginPath()
        ctx.arc(x, y, p.r, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
      }
    })
    ctx.globalAlpha = 1
  },

  /* ---------- content ---------- */

  updateClock: function () {
    const c = newTabPage.config
    if (!newTabPage.isVisible()) return
    const now = new Date()
    let hours = now.getHours()
    let suffix = ''
    if (!c.clock24) {
      suffix = hours >= 12 ? ' PM' : ' AM'
      hours = hours % 12 || 12
    }
    const pad = n => String(n).padStart(2, '0')
    const colon = '<span class="ntp-colon">:</span>'
    let html = (c.clock24 ? pad(hours) : hours) + colon + pad(now.getMinutes())
    if (c.clockSeconds) html += colon + pad(now.getSeconds())
    if (suffix) html += '<span class="ntp-ampm">' + suffix + '</span>'
    if (newTabPage.els.time.innerHTML !== html) {
      newTabPage.els.time.innerHTML = html
    }
    const dateText = now.toLocaleDateString(c.dateLocale || (window.getCurrentLanguage ? window.getCurrentLanguage() : undefined), { weekday: 'long', day: 'numeric', month: 'long' })
    if (newTabPage.els.date.textContent !== dateText) newTabPage.els.date.textContent = dateText

    const h = now.getHours()
    const part = t(h < 5 ? 'goodNight' : h < 12 ? 'goodMorning' : h < 18 ? 'goodAfternoon' : 'goodEvening')
    const greeting = part + (c.greetingName ? ', ' + c.greetingName : '')
    if (newTabPage.els.greeting.textContent !== greeting) newTabPage.els.greeting.textContent = greeting
  },

  faviconFor: function (url) {
    try {
      const host = new URL(url).hostname
      return 'https://icons.duckduckgo.com/ip3/' + host + '.ico'
    } catch (e) {
      return ''
    }
  },
  openURL: function (url, background) {
    const browserUI = require('browserUI.js')
    if (background) {
      browserUI.addTab(tabs.add({ url }), { enterEditMode: false, openInBackground: true })
    } else {
      require('webviews.js').update(tabs.getSelected(), url)
      require('navbar/tabEditor.js').hide()
    }
  },
  renderShortcuts: function () {
    const c = newTabPage.config
    const container = newTabPage.els.shortcuts
    empty(container)
    c.shortcuts.forEach(function (sc, i) {
      const a = document.createElement('button')
      a.className = 'ntp-shortcut ntp-anim'
      a.title = sc.url
      const icon = document.createElement('div')
      icon.className = 'ntp-shortcut-icon'
      const letter = document.createElement('span')
      letter.className = 'ntp-shortcut-letter'
      letter.textContent = (sc.title || '?').trim().charAt(0).toUpperCase()
      icon.appendChild(letter)
      const img = document.createElement('img')
      img.src = sc.icon || newTabPage.faviconFor(sc.url)
      img.draggable = false
      img.onload = function () {
        if (img.naturalWidth > 1) {
          icon.classList.add('has-icon')
        }
      }
      icon.appendChild(img)
      const shine = document.createElement('div')
      shine.className = 'ntp-shortcut-shine'
      icon.appendChild(shine)
      a.appendChild(icon)
      if (c.shortcutLabels) {
        const label = document.createElement('span')
        label.className = 'ntp-shortcut-label'
        label.textContent = sc.title
        a.appendChild(label)
      }
      a.addEventListener('click', function (e) {
        a.classList.add('ntp-pressed')
        setTimeout(() => newTabPage.openURL(sc.url, e.ctrlKey || e.metaKey), 120)
      })
      a.addEventListener('auxclick', function (e) {
        if (e.button === 1) newTabPage.openURL(sc.url, true)
      })
      a.addEventListener('mousemove', function (e) {
        const r = icon.getBoundingClientRect()
        const dx = (e.clientX - (r.left + r.width / 2)) / r.width
        const dy = (e.clientY - (r.top + r.height / 2)) / r.height
        if (c.tilt) {
          icon.style.setProperty('--rx', (-dy * 22).toFixed(1) + 'deg')
          icon.style.setProperty('--ry', (dx * 22).toFixed(1) + 'deg')
        }
        if (c.magnetic) {
          a.style.setProperty('--tx', (dx * 10).toFixed(1) + 'px')
          a.style.setProperty('--ty', (dy * 10).toFixed(1) + 'px')
        }
        icon.style.setProperty('--sx', ((dx + 0.5) * 100).toFixed(0) + '%')
        icon.style.setProperty('--sy', ((dy + 0.5) * 100).toFixed(0) + '%')
      })
      a.addEventListener('mouseleave', function () {
        icon.style.setProperty('--rx', '0deg')
        icon.style.setProperty('--ry', '0deg')
        a.style.setProperty('--tx', '0px')
        a.style.setProperty('--ty', '0px')
      })
      a.style.setProperty('--i', i + 3)
      container.appendChild(a)
    })
  },

  renderBookmarks: async function () {
    const c = newTabPage.config
    const container = newTabPage.els.bookmarks
    container.hidden = !c.showBookmarks
    if (!c.showBookmarks) return
    let items = []
    try {
      items = await require('places/places.js').getBookmarksLight()
    } catch (e) {
      console.warn('could not load bookmarks', e)
    }
    const tag = (c.bookmarksTag || '').trim().toLowerCase()
    if (tag) items = items.filter(i => (i.tags || []).some(t => t.toLowerCase() === tag))
    if (c.bookmarksSort === 'alpha') items.sort((a, b) => (a.title || a.url).localeCompare(b.title || b.url))
    else if (c.bookmarksSort === 'most') items.sort((a, b) => (b.visitCount || 0) - (a.visitCount || 0))
    else items.sort((a, b) => (b.lastVisit || 0) - (a.lastVisit || 0))
    const total = items.length
    items = items.slice(0, c.bookmarksMax)

    const signature = c.bookmarksStyle + JSON.stringify(items.map(i => [i.url, i.title]))
    if (container.dataset.signature === signature) return
    container.dataset.signature = signature
    container.dataset.style = c.bookmarksStyle
    empty(container)

    if (!items.length) {
      const hint = document.createElement('div')
      hint.className = 'ntp-bm-empty ntp-anim'
      hint.textContent = tag ? 'No bookmarks tagged "' + tag + '"' : t('bookmarksHint')
      container.appendChild(hint)
      return
    }

    items.forEach(function (item, i) {
      const el = document.createElement('button')
      el.className = 'ntp-bm ntp-anim'
      el.style.setProperty('--i', 6 + i * 0.35)
      el.title = (item.title ? item.title + '\n' : '') + item.url
      const img = document.createElement('img')
      img.src = newTabPage.faviconFor(item.url)
      img.draggable = false
      img.onerror = function () {
        const letter = document.createElement('i')
        letter.className = 'ntp-bm-letter'
        letter.textContent = (item.title || item.url.replace(/^https?:\/\/(www\.)?/, '')).charAt(0).toUpperCase()
        img.replaceWith(letter)
      }
      const label = document.createElement('span')
      label.textContent = item.title || item.url.replace(/^https?:\/\/(www\.)?/, '')
      el.appendChild(img)
      el.appendChild(label)
      if (c.bookmarksStyle === 'list') {
        const host = document.createElement('small')
        try { host.textContent = new URL(item.url).hostname.replace(/^www\./, '') } catch (e) {}
        el.appendChild(host)
      }
      el.addEventListener('click', e => newTabPage.openURL(item.url, e.ctrlKey || e.metaKey))
      el.addEventListener('auxclick', e => { if (e.button === 1) newTabPage.openURL(item.url, true) })
      container.appendChild(el)
    })

    if (total > items.length) {
      const more = document.createElement('button')
      more.className = 'ntp-bm ntp-bm-more ntp-anim'
      more.style.setProperty('--i', 6 + items.length * 0.35)
      more.textContent = '+' + (total - items.length) + ' ' + t('moreBookmarks')
      more.addEventListener('click', () => require('navbar/tabEditor.js').show(tabs.getSelected(), '!bookmarks '))
      container.appendChild(more)
    }
  },

  /* ---------- apply config to the DOM ---------- */

  apply: function () {
    const c = newTabPage.config
    const root = newTabPage.els.root
    const st = root.style
    st.setProperty('--ntp-text', c.textColor)
    st.setProperty('--ntp-accent', c.accent)
    st.setProperty('--ntp-font', FONTS[c.font] || FONTS.system)
    st.setProperty('--ntp-blur', c.blur + 'px')
    st.setProperty('--ntp-dim', c.dim / 100)
    st.setProperty('--ntp-filter', 'saturate(' + c.saturation + '%) brightness(' + c.brightness + '%)')
    st.setProperty('--ntp-vignette', c.vignette / 100)
    st.setProperty('--ntp-grain', c.grain / 100)
    st.setProperty('--ntp-g1', c.gradient1)
    st.setProperty('--ntp-g2', c.gradient2)
    st.setProperty('--ntp-g3', c.gradient3)
    st.setProperty('--ntp-gangle', c.gradientAngle + 'deg')
    st.setProperty('--ntp-gspeed', c.gradientSpeed + 's')
    st.setProperty('--ntp-clock-size', c.clockSize + 'px')
    st.setProperty('--ntp-clock-weight', c.clockWeight)
    st.setProperty('--ntp-search-width', c.searchWidth + 'px')
    st.setProperty('--ntp-search-radius', c.searchRadius + 'px')
    st.setProperty('--ntp-sc-size', c.shortcutSize + 'px')
    st.setProperty('--ntp-sc-cols', c.shortcutColumns)
    st.setProperty('--ntp-gap', c.gap + 'px')
    st.setProperty('--ntp-offset', c.offsetY + 'vh')
    st.setProperty('--ntp-speed', c.animSpeed)
    st.setProperty('--ntp-stagger', c.stagger + 'ms')
    st.setProperty('--ntp-spot', c.spotlightSize + 'px')

    root.dataset.bg = c.bgType
    root.dataset.valign = c.vAlign
    root.dataset.halign = c.hAlign
    root.dataset.entrance = c.entrance
    root.dataset.scstyle = c.shortcutStyle
    root.classList.toggle('ntp-animated-gradient', !!c.animatedGradient)
    root.classList.toggle('ntp-kenburns', !!c.kenBurns)
    root.classList.toggle('ntp-text-shadow', !!c.textShadow)
    root.classList.toggle('ntp-spotlight', !!c.spotlight)
    root.classList.toggle('ntp-glass-search', !!c.searchGlass)
    root.classList.toggle('ntp-has-filter', c.blur > 0 || c.saturation !== 100 || c.brightness !== 100)
    st.setProperty('--ntp-bleed', c.parallax > 0 ? (c.parallax * 2 + 10) + 'px' : '0px')
    root.classList.toggle('ntp-clock-blink', !!c.clockBlink)

    newTabPage.els.clock.hidden = !c.showClock
    newTabPage.els.date.hidden = !c.showDate
    newTabPage.els.greeting.hidden = !c.showGreeting
    newTabPage.els.search.hidden = !c.showSearch
    newTabPage.els.searchInput.placeholder = c.searchPlaceholder || t('searchPlaceholder')
    newTabPage.els.shortcuts.hidden = !c.showShortcuts
    newTabPage.els.quote.hidden = !c.showQuote
    newTabPage.els.quote.textContent = c.quoteText
    newTabPage.els.customStyle.textContent = c.customCSS || ''

    newTabPage.renderShortcuts()
    newTabPage.renderBookmarks()
    newTabPage.initParticles()
    newTabPage.updateBackgroundState()
    newTabPage.updateClock()
    newTabPage.updatePlayback()
    newTabPage.resetIdle()
  },

  playEntrance: function () {
    const root = newTabPage.els.root
    root.classList.remove('ntp-enter')
    void root.offsetWidth // restart CSS animations
    root.classList.add('ntp-enter')
  },

  /* ---------- customizer panel ---------- */

  renderCustomizer: function () {
    const panel = newTabPage.els.customizerBody
    const c = newTabPage.config
    const scrollTop = panel.scrollTop
    empty(panel)

    SCHEMA.forEach(function ([title, fields, sectionShow]) {
      if (sectionShow && !sectionShow(c)) return
      const section = document.createElement('details')
      section.className = 'ntp-cz-section'
      section.open = newTabPage.openSections[title] !== false
      section.addEventListener('toggle', () => { newTabPage.openSections[title] = section.open })
      const summary = document.createElement('summary')
      summary.textContent = title
      section.appendChild(summary)

      fields.forEach(function (f) {
        if (f.show && !f.show(c)) return
        const row = document.createElement('div')
        row.className = 'ntp-cz-row ntp-cz-' + f.type
        const label = document.createElement('label')
        label.textContent = f.label || ''
        let input

        switch (f.type) {
          case 'toggle':
            input = document.createElement('input')
            input.type = 'checkbox'
            input.className = 'ntp-switch'
            input.checked = !!c[f.key]
            input.addEventListener('change', () => { newTabPage.update(f.key, input.checked, true) })
            row.appendChild(label)
            row.appendChild(input)
            label.addEventListener('click', () => input.click())
            break
          case 'range': {
            input = document.createElement('input')
            input.type = 'range'
            input.min = f.min
            input.max = f.max
            input.step = f.step || 1
            input.value = c[f.key]
            const val = document.createElement('span')
            val.className = 'ntp-cz-value'
            val.textContent = c[f.key] + (f.unit || '')
            input.addEventListener('input', () => {
              const v = parseFloat(input.value)
              val.textContent = v + (f.unit || '')
              newTabPage.update(f.key, v, false)
            })
            const head = document.createElement('div')
            head.className = 'ntp-cz-head'
            head.appendChild(label)
            head.appendChild(val)
            row.appendChild(head)
            row.appendChild(input)
            break
          }
          case 'select':
            input = document.createElement('select')
            f.options.forEach(([value, text]) => {
              const o = document.createElement('option')
              o.value = value
              o.textContent = text
              input.appendChild(o)
            })
            input.value = c[f.key]
            input.addEventListener('change', () => {
              newTabPage.update(f.key, input.value, true)
              if (f.key === 'bgType') newTabPage.loadMedia()
            })
            row.appendChild(label)
            row.appendChild(input)
            break
          case 'color':
            input = document.createElement('input')
            input.type = 'color'
            input.value = c[f.key]
            input.addEventListener('input', () => newTabPage.update(f.key, input.value, false))
            row.appendChild(label)
            row.appendChild(input)
            break
          case 'text':
            input = document.createElement('input')
            input.type = 'text'
            input.value = c[f.key]
            input.addEventListener('input', () => newTabPage.update(f.key, input.value, false))
            row.appendChild(label)
            row.appendChild(input)
            break
          case 'textarea':
            input = document.createElement('textarea')
            input.spellcheck = false
            input.rows = 6
            input.placeholder = '#ntp-clock { letter-spacing: -4px; }'
            input.value = c[f.key]
            input.addEventListener('input', debounce(() => newTabPage.update(f.key, input.value, false), 250))
            row.appendChild(label)
            row.appendChild(input)
            break
          case 'button': {
            const b = document.createElement('button')
            b.className = 'ntp-cz-button'
            b.textContent = f.label
            b.addEventListener('click', () => newTabPage.pickMedia())
            row.appendChild(b)
            break
          }
          case 'shortcuts':
            newTabPage.renderShortcutEditor(row)
            break
          case 'io':
            newTabPage.renderImportExport(row)
            break
        }
        section.appendChild(row)
      })
      panel.appendChild(section)
    })
    panel.scrollTop = scrollTop
  },
  openSections: {},
  update: function (key, value, rerenderPanel) {
    newTabPage.save({ [key]: value })
    newTabPage.apply()
    if (rerenderPanel) newTabPage.renderCustomizer()
  },
  renderShortcutEditor: function (row) {
    const c = newTabPage.config
    const list = document.createElement('div')
    list.className = 'ntp-cz-sclist'
    c.shortcuts.forEach(function (sc, i) {
      const item = document.createElement('div')
      item.className = 'ntp-cz-scitem'
      item.dataset.index = i
      const grip = document.createElement('span')
      grip.className = 'ntp-cz-grip i carbon:draggable'
      const title = document.createElement('input')
      title.value = sc.title
      title.placeholder = 'Name'
      const url = document.createElement('input')
      url.value = sc.url
      url.placeholder = 'https://…'
      const del = document.createElement('button')
      del.className = 'i carbon:close'
      del.title = 'Remove'
      const commit = debounce(function () {
        const shortcuts = newTabPage.config.shortcuts.slice()
        shortcuts[i] = Object.assign({}, shortcuts[i], { title: title.value, url: url.value })
        newTabPage.update('shortcuts', shortcuts, false)
      }, 300)
      title.addEventListener('input', commit)
      url.addEventListener('input', commit)
      del.addEventListener('click', function () {
        item.classList.add('ntp-removing')
        setTimeout(function () {
          const shortcuts = newTabPage.config.shortcuts.slice()
          shortcuts.splice(i, 1)
          newTabPage.update('shortcuts', shortcuts, true)
        }, 180)
      })
      item.appendChild(grip)
      item.appendChild(title)
      item.appendChild(url)
      item.appendChild(del)
      list.appendChild(item)
    })
    row.appendChild(list)
    Sortable.create(list, {
      handle: '.ntp-cz-grip',
      animation: 180,
      easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.2)',
      onEnd: function (e) {
        const shortcuts = newTabPage.config.shortcuts.slice()
        const [moved] = shortcuts.splice(e.oldIndex, 1)
        shortcuts.splice(e.newIndex, 0, moved)
        newTabPage.update('shortcuts', shortcuts, true)
      }
    })
    const add = document.createElement('button')
    add.className = 'ntp-cz-button'
    add.textContent = '+ Add shortcut'
    add.addEventListener('click', function () {
      const shortcuts = newTabPage.config.shortcuts.concat([{ title: 'New', url: 'https://' }])
      newTabPage.update('shortcuts', shortcuts, true)
      const inputs = newTabPage.els.customizerBody.querySelectorAll('.ntp-cz-scitem:last-child input')
      if (inputs[0]) inputs[0].select()
    })
    row.appendChild(add)
  },
  renderImportExport: function (row) {
    const exp = document.createElement('button')
    exp.className = 'ntp-cz-button'
    exp.textContent = 'Copy settings as JSON'
    exp.addEventListener('click', function () {
      electron.clipboard.writeText(JSON.stringify(newTabPage.config, null, 2))
      exp.textContent = 'Copied ✓'
      setTimeout(() => { exp.textContent = 'Copy settings as JSON' }, 1400)
    })
    const imp = document.createElement('button')
    imp.className = 'ntp-cz-button'
    imp.textContent = 'Paste settings from clipboard'
    imp.addEventListener('click', function () {
      try {
        const data = JSON.parse(electron.clipboard.readText())
        newTabPage.config = Object.assign({}, DEFAULTS, data)
        settings.set('plusNtp', newTabPage.config)
        newTabPage.apply()
        newTabPage.loadMedia()
        newTabPage.renderCustomizer()
      } catch (e) {
        imp.textContent = 'Clipboard isn\'t valid JSON'
        setTimeout(() => { imp.textContent = 'Paste settings from clipboard' }, 1600)
      }
    })
    const reset = document.createElement('button')
    reset.className = 'ntp-cz-button ntp-cz-danger'
    reset.textContent = 'Reset everything'
    reset.addEventListener('click', function () {
      if (reset.dataset.armed) {
        newTabPage.config = Object.assign({}, DEFAULTS, { shortcuts: DEFAULTS.shortcuts.slice() })
        settings.set('plusNtp', newTabPage.config)
        newTabPage.apply()
        newTabPage.loadMedia()
        newTabPage.renderCustomizer()
        newTabPage.playEntrance()
      } else {
        reset.dataset.armed = '1'
        reset.textContent = 'Click again to reset'
        setTimeout(() => { delete reset.dataset.armed; reset.textContent = 'Reset everything' }, 2500)
      }
    })
    row.appendChild(exp)
    row.appendChild(imp)
    row.appendChild(reset)
  },
  toggleCustomizer: function (show) {
    const root = newTabPage.els.root
    const open = show !== undefined ? show : !root.classList.contains('ntp-customizing')
    if (open) newTabPage.renderCustomizer()
    root.classList.toggle('ntp-customizing', open)
  },

  /* ---------- the search box (a real input, with history/bookmark suggestions) ---------- */

  suggestions: [],
  suggestIndex: -1,
  suggestToken: 0,

  focusSearch: function () {
    const c = newTabPage.config
    if (!c || !c.showSearch) return false
    const input = newTabPage.els.searchInput
    input.value = ''
    newTabPage.hideSuggestions()
    // wait for the start page to be on screen
    requestAnimationFrame(() => input.focus({ preventScroll: true }))
    return true
  },

  hideSuggestions: function () {
    newTabPage.suggestions = []
    newTabPage.suggestIndex = -1
    newTabPage.els.suggest.hidden = true
    empty(newTabPage.els.suggest)
  },

  go: function (text, event) {
    text = (text || '').trim()
    if (!text) return
    newTabPage.hideSuggestions()
    newTabPage.els.searchInput.blur()
    // same path as the address bar: commands (/…), !bangs, URLs and searches
    require('searchbar/searchbar.js').openURL(text, event)
  },

  renderSuggestions: function (text, results) {
    const box = newTabPage.els.suggest
    empty(box)
    const items = [{ title: text, url: text, search: true }].concat(results.slice(0, 6).map(r => ({ title: r.title || r.url, url: r.url, bookmark: r.isBookmarked })))
    newTabPage.suggestions = items
    newTabPage.suggestIndex = 0
    items.forEach(function (item, i) {
      const row = document.createElement('div')
      row.className = 'ntp-suggest-row' + (i === 0 ? ' selected' : '')
      const icon = document.createElement('i')
      icon.className = 'i ' + (item.search ? 'carbon:search' : item.bookmark ? 'carbon:bookmark' : 'carbon:time')
      const title = document.createElement('span')
      title.className = 'ntp-suggest-title'
      title.textContent = item.title
      row.appendChild(icon)
      row.appendChild(title)
      if (!item.search) {
        const url = document.createElement('span')
        url.className = 'ntp-suggest-url'
        try { url.textContent = new URL(item.url).hostname.replace(/^www\./, '') } catch (e) {}
        row.appendChild(url)
      }
      row.addEventListener('mousedown', function (e) {
        e.preventDefault()
        newTabPage.go(item.url, e)
      })
      row.addEventListener('mousemove', function () {
        if (newTabPage.suggestIndex !== i) newTabPage.selectSuggestion(i)
      })
      box.appendChild(row)
    })
    box.hidden = false
  },

  selectSuggestion: function (i) {
    const rows = newTabPage.els.suggest.children
    if (!rows.length) return
    newTabPage.suggestIndex = (i + rows.length) % rows.length
    Array.from(rows).forEach((r, n) => r.classList.toggle('selected', n === newTabPage.suggestIndex))
  },

  initSearch: function () {
    const input = newTabPage.els.searchInput
    const places = require('places/places.js')

    input.addEventListener('input', async function () {
      const text = input.value.trim()
      const token = ++newTabPage.suggestToken
      if (!text || text.startsWith('/') || text.startsWith('!')) {
        newTabPage.hideSuggestions()
        return
      }
      let results = []
      try {
        results = await places.searchPlaces(text, { limit: 6 })
      } catch (e) {}
      if (token !== newTabPage.suggestToken) return // a newer search already answered
      newTabPage.renderSuggestions(input.value.trim(), results || [])
    })

    input.addEventListener('keydown', function (e) {
      // only keep the keys we handle; Ctrl+T, Ctrl+W etc. still reach Min's shortcuts
      if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) e.stopPropagation()
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        newTabPage.selectSuggestion(newTabPage.suggestIndex + 1)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        newTabPage.selectSuggestion(newTabPage.suggestIndex - 1)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        // the first row is "what you typed": always use the live text (suggestions can lag a keystroke behind)
        const item = newTabPage.suggestIndex > 0 ? newTabPage.suggestions[newTabPage.suggestIndex] : null
        newTabPage.go(item ? item.url : input.value, e)
      } else if (e.key === 'Escape') {
        if (input.value) {
          input.value = ''
          newTabPage.hideSuggestions()
        } else {
          input.blur()
        }
      }
    })
    input.addEventListener('blur', () => setTimeout(newTabPage.hideSuggestions, 120))

    // clicking anywhere on the pill focuses the input
    document.getElementById('ntp-search').addEventListener('mousedown', function (e) {
      if (e.target !== input) {
        e.preventDefault()
        input.focus()
      }
    })

    // start typing anywhere on the start page → it goes into the box
    window.addEventListener('keydown', function (e) {
      if (!document.body.classList.contains('is-ntp') || document.body.classList.contains('is-edit-mode')) return
      if (!newTabPage.config.showSearch || document.activeElement === input) return
      if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return
      input.focus()
    })
  },

  /* ---------- setup ---------- */

  buildDOM: function () {
    const root = $('ntp-content')
    root.innerHTML = `
      <div id="ntp-bg">
        <div id="ntp-bg-gradient"></div>
        <img id="ntp-background" hidden>
        <video id="ntp-video" muted loop playsinline preload="auto" hidden></video>
      </div>
      <canvas id="ntp-particles"></canvas>
      <div id="ntp-overlay"><div id="ntp-spot"></div><div id="ntp-grain"></div></div>
      <div id="ntp-main">
        <div id="ntp-greeting" class="ntp-anim" style="--i:0"></div>
        <div id="ntp-clock" class="ntp-anim" style="--i:1"><div id="ntp-time"></div></div>
        <div id="ntp-date" class="ntp-anim" style="--i:1.5"></div>
        <div id="ntp-search-wrap" class="ntp-anim" style="--i:2">
          <div id="ntp-search">
            <i class="i carbon:search"></i>
            <input id="ntp-search-input" type="text" spellcheck="false" autocomplete="off">
          </div>
          <div id="ntp-suggest" hidden></div>
        </div>
        <div id="ntp-shortcuts"></div>
        <div id="ntp-bookmarks"></div>
        <div id="ntp-quote" class="ntp-anim" style="--i:9"></div>
      </div>
      <div id="ntp-background-controls">
        <button id="ntp-customize-button" title="Customize start page"><i class="i carbon:settings-adjust"></i></button>
      </div>
      <div id="ntp-customizer">
        <div id="ntp-customizer-header">
          <span>${t('customize')}</span>
          <button id="ntp-customizer-close" class="i carbon:close"></button>
        </div>
        <div id="ntp-customizer-body" class="has-thin-scrollbar"></div>
      </div>
      <style id="ntp-custom-style"></style>
    `
    newTabPage.els = {
      root,
      image: $('ntp-background'),
      video: $('ntp-video'),
      canvas: $('ntp-particles'),
      clock: $('ntp-clock'),
      time: $('ntp-time'),
      date: $('ntp-date'),
      greeting: $('ntp-greeting'),
      search: $('ntp-search-wrap'),
      searchInput: $('ntp-search-input'),
      suggest: $('ntp-suggest'),
      shortcuts: $('ntp-shortcuts'),
      bookmarks: $('ntp-bookmarks'),
      quote: $('ntp-quote'),
      customizerBody: $('ntp-customizer-body'),
      customStyle: $('ntp-custom-style')
    }
  },

  initialize: function () {
    newTabPage.buildDOM()
    newTabPage.config = newTabPage.getConfig()
    if (settings.get('plusNtp') && !settings.get('plusNtp').calmDefaults2) {
      settings.set('plusNtp', newTabPage.config)
    }

    // migrate Min's old image background
    if (!settings.get('plusNtp') && fs.existsSync(legacyImagePath)) {
      newTabPage.config.bgType = 'image'
    }

    newTabPage.apply()
    newTabPage.loadMedia()

    newTabPage.initSearch()
    $('ntp-customize-button').addEventListener('click', () => newTabPage.toggleCustomizer())
    $('ntp-customizer-close').addEventListener('click', () => newTabPage.toggleCustomizer(false))

    const root = newTabPage.els.root
    root.addEventListener('mousemove', function (e) {
      const r = root.getBoundingClientRect()
      newTabPage.pointer.tx = (e.clientX - r.left) / r.width
      newTabPage.pointer.ty = (e.clientY - r.top) / r.height
      newTabPage.kick()
      newTabPage.resetIdle()
    })
    root.addEventListener('mouseleave', function () {
      newTabPage.pointer.tx = 0.5
      newTabPage.pointer.ty = 0.5
      newTabPage.kick()
    })
    window.addEventListener('keydown', () => newTabPage.resetIdle(), true)

    // play / pause whenever visibility-related state changes
    const editorInput = document.getElementById('tab-editor-input')
    const updateEmptyQuery = function () {
      document.body.classList.toggle('plus-ntp-empty-query', !editorInput.value)
    }
    editorInput.addEventListener('input', updateEmptyQuery)

    let wasNTP = document.body.classList.contains('is-ntp')
    new MutationObserver(function () {
      const isNTP = document.body.classList.contains('is-ntp')
      if (isNTP && !wasNTP) {
        newTabPage.renderBookmarks()
        newTabPage.playEntrance()
        newTabPage.updateClock()
      }
      if (!isNTP && root.classList.contains('ntp-customizing')) {
        newTabPage.toggleCustomizer(false)
      }
      wasNTP = isNTP
      updateEmptyQuery()
      newTabPage.updatePlayback()
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] })
    document.addEventListener('visibilitychange', newTabPage.updatePlayback)

    window.addEventListener('resize', debounce(newTabPage.initParticles, 200))
    setInterval(newTabPage.updateClock, 1000)

    // keep in sync with other windows
    settings.listen('plusNtp', function (value) {
      const next = value && newTabPage.getConfig()
      if (next && JSON.stringify(next) !== JSON.stringify(newTabPage.config)) {
        const mediaChanged = !newTabPage.config || next.mediaFile !== newTabPage.config.mediaFile || next.bgType !== newTabPage.config.bgType
        newTabPage.config = next
        newTabPage.apply()
        if (mediaChanged) newTabPage.loadMedia()
      }
    })

    if (wasNTP) newTabPage.playEntrance()

    statistics.registerGetter('ntpHasBackground', function () {
      return newTabPage.hasBackground
    })
  }
}

module.exports = newTabPage
