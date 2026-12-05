/* Min+ performance: tab sleeping, RAM meter and game mode (all off by default) */

const webviews = require('webviews.js')
const config = require('plus/config.js')
const ui = require('plus/ui.js')
const keybindings = require('keybindings.js')

function tabElement (id) {
  return document.querySelector('.tab-item[data-tab="' + id + '"]')
}

const perf = {
  meter: null,
  meterTimer: null,
  sleepTimer: null,
  gameMode: false,

  /* ---------- tab sleeping ---------- */

  sleepTab: function (tabId) {
    const task = tasks.getTaskContainingTab(tabId)
    if (!task || tabId === tabs.getSelected() || tabId === webviews.selectedId) return false
    const tab = task.tabs.get(tabId)
    if (!tab || !tab.hasWebContents || !tab.url) return false
    if (require('plus/splitView.js').isSplitTab(tabId)) return false
    webviews.destroy(tabId)
    task.tabs.update(tabId, { plusAsleep: true })
    const el = tabElement(tabId)
    if (el) el.classList.add('plus-asleep')
    return true
  },

  sleepInactive: function (force, opts = {}) {
    const cfg = config.get('plusTabSleep')
    const limit = force ? 0 : cfg.minutes * 60 * 1000
    const keepAudible = opts.keepAudible !== undefined ? opts.keepAudible : cfg.keepAudible
    let count = 0
    tasks.forEach(function (task) {
      task.tabs.forEach(function (tab) {
        if (!tab.hasWebContents || tab.id === tabs.getSelected()) return
        if (keepAudible && tab.hasAudio && !tab.muted) return
        if (Date.now() - (tab.lastActivity || 0) >= limit) {
          if (perf.sleepTab(tab.id)) count++
        }
      })
    })
    return count
  },

  /* over the memory limit: sleep the background tabs you looked at longest ago, a few at a time */
  enforceLimit: async function () {
    const cfg = config.get('plusTabSleep')
    if (!cfg.enabled || !(cfg.limitMB > 0)) return
    let data
    try { data = await ipc.invoke('plusGetMemory') } catch (e) { return }
    let over = data.totalKB / 1024 - cfg.limitMB
    if (over <= 0) return
    const candidates = []
    tasks.forEach(function (task) {
      task.tabs.forEach(function (tab) {
        if (!tab.hasWebContents || !tab.url || tab.id === tabs.getSelected()) return
        if (cfg.keepAudible && tab.hasAudio && !tab.muted) return
        // never a tab you were just looking at: reloading it a minute later feels like a crash
        if (Date.now() - (tab.lastActivity || 0) < 5 * 60 * 1000) return
        candidates.push(tab)
      })
    })
    candidates.sort((a, b) => (a.lastActivity || 0) - (b.lastActivity || 0))
    for (const tab of candidates.slice(0, 3)) {
      const kb = (data.perTab && data.perTab[tab.id]) || 0
      if (perf.sleepTab(tab.id)) over -= kb / 1024
      if (over <= 0) break
    }
  },

  setupSleeping: function (cfg) {
    clearInterval(perf.sleepTimer)
    if (cfg.enabled) {
      perf.sleepTimer = setInterval(() => {
        perf.sleepInactive(false)
        perf.enforceLimit()
      }, 30 * 1000)
    }
  },

  /* ---------- RAM meter ---------- */

  formatMB: function (kb) {
    const mb = kb / 1024
    return mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : Math.round(mb) + ' MB'
  },

  refreshMeter: async function () {
    if (!perf.meter || document.visibilityState !== 'visible') return
    const data = await ipc.invoke('plusGetMemory')
    const total = data.totalKB
    const text = perf.formatMB(total)
    const label = perf.meter.querySelector('span')
    if (label.textContent !== text) {
      label.textContent = text
      perf.meter.classList.remove('tick')
      void perf.meter.offsetWidth
      perf.meter.classList.add('tick')
    }
    const mb = total / 1024
    perf.meter.dataset.level = mb > 3000 ? 'high' : mb > 1500 ? 'mid' : 'low'
    perf.lastMemory = data
  },

  showMemoryPopover: function () {
    const data = perf.lastMemory || { perTab: {}, totalKB: 0 }
    const el = document.createElement('div')
    el.id = 'plus-mem-popover'
    // pages (several tabs of one site can share a process, so each process is only counted once)
    const rows = Object.keys(data.perTab).map(id => ({ id, kb: data.perTab[id], tab: tasks.getTaskContainingTab(id) && tasks.getTaskContainingTab(id).tabs.get(id) }))
      .filter(r => r.tab && r.tab.url)
      .sort((a, b) => b.kb - a.kb)
      .slice(0, 12)
    const system = [
      { label: 'Min itself (window, network, extensions)', kb: data.otherKB || 0, icon: 'carbon:application' },
      { label: 'Graphics (GPU process)', kb: data.gpuKB || 0, icon: 'carbon:chip' }
    ]
    const max = Math.max(1, ...rows.map(r => r.kb), ...system.map(s => s.kb))
    el.innerHTML = '<div class="mem-title">Memory · ' + perf.formatMB(data.totalKB) + ' total</div><div class="mem-sub">Same number Task Manager shows for Min</div>'
    let index = 0
    const addRow = function (labelText, kb, opts = {}) {
      const row = document.createElement('div')
      row.className = 'mem-row' + (opts.system ? ' system' : '')
      row.style.setProperty('--i', index++)
      row.style.setProperty('--w', (kb / max * 100).toFixed(1) + '%')
      const name = document.createElement('span')
      name.className = 'mem-name'
      name.textContent = labelText
      const val = document.createElement('span')
      val.className = 'mem-val'
      val.textContent = perf.formatMB(kb)
      row.appendChild(name)
      row.appendChild(val)
      if (opts.tabId) {
        const sleep = document.createElement('button')
        sleep.className = 'i carbon:moon'
        sleep.title = 'Sleep this tab'
        sleep.disabled = opts.tabId === tabs.getSelected()
        sleep.addEventListener('click', function () {
          if (perf.sleepTab(opts.tabId)) {
            row.classList.add('gone')
            setTimeout(perf.refreshMeter, 800)
          }
        })
        row.appendChild(sleep)
      } else {
        const spacer = document.createElement('span')
        spacer.className = 'mem-spacer'
        row.appendChild(spacer)
      }
      el.appendChild(row)
    }
    rows.forEach(r => addRow(r.tab.title || r.tab.url || 'New tab', r.kb, { tabId: r.id }))
    system.forEach(s => addRow(s.label, s.kb, { system: true }))
    let asleep = 0
    tasks.forEach(t => t.tabs.forEach(tab => { if (!tab.hasWebContents && tab.url) asleep++ }))
    if (asleep) {
      const note = document.createElement('div')
      note.className = 'mem-sub'
      note.textContent = asleep + ' tab' + (asleep === 1 ? ' isn\'t' : 's aren\'t') + ' loaded right now (using no memory)'
      el.appendChild(note)
    }
    const all = document.createElement('button')
    all.className = 'mem-all'
    all.textContent = 'Sleep all background tabs'
    all.addEventListener('click', function () {
      const n = perf.sleepInactive(true)
      ui.hidePopover()
      ui.toast(n + ' tab' + (n === 1 ? '' : 's') + ' put to sleep', 'carbon:moon')
      setTimeout(perf.refreshMeter, 800)
    })
    el.appendChild(all)
    ui.showPopover(el, perf.meter, 'plusMemory')
  },

  setupMeter: function (cfg) {
    clearInterval(perf.meterTimer)
    if (cfg.enabled && cfg.ramMeter) {
      if (!perf.meter) {
        const m = document.createElement('button')
        m.id = 'plus-ram-meter'
        m.tabIndex = -1
        m.title = 'Memory used by Min'
        m.innerHTML = '<i class="i carbon:chip"></i><span>…</span>'
        m.addEventListener('click', function (e) {
          e.stopPropagation()
          perf.refreshMeter().then(perf.showMemoryPopover)
        })
        const right = document.querySelector('.navbar-right-actions')
        right.insertBefore(m, right.firstChild)
        perf.meter = m
      }
      perf.meter.hidden = false
      perf.refreshMeter()
      perf.meterTimer = setInterval(perf.refreshMeter, 3000)
    } else if (perf.meter) {
      perf.meter.hidden = true
    }
  },

  /* ---------- game mode ---------- */

  setGameMode: function (on) {
    const cfg = config.get('plusGameMode')
    if (on && !cfg.enabled) {
      ui.toast('Game mode is off in Settings → Min+', 'carbon:game-console')
      return
    }
    perf.gameMode = on
    document.body.classList.toggle('plus-game-mode', on)
    ipc.send('plusGameMode', on)
    if (on) {
      const n = cfg.sleepTabs ? perf.sleepInactive(true, { keepAudible: cfg.keepAudible }) : 0
      ui.toast('Game mode on' + (n ? ' · ' + n + ' tabs asleep' : ''), 'carbon:game-console', 2600)
    } else {
      ui.toast('Game mode off', 'carbon:game-console')
    }
  },

  /* pages in other tasks you haven't looked at for a while (Min kept them all loaded forever) */
  unloadOtherTasks: function () {
    const mem = config.get('plusMemory')
    if (mem.unloadOtherTasks === false) return
    const limit = (mem.otherTasksMinutes || 30) * 60 * 1000
    const current = tasks.getSelected()
    tasks.forEach(function (task) {
      if (task === current) return
      task.tabs.forEach(function (tab) {
        if (!tab.hasWebContents || (tab.hasAudio && !tab.muted)) return
        if (Date.now() - (tab.lastActivity || 0) >= limit) {
          require('webviews.js').destroy(tab.id)
          task.tabs.update(tab.id, { plusAsleep: true })
        }
      })
    })
  },

  initialize: function () {
    setInterval(perf.unloadOtherTasks, 2 * 60 * 1000)

    config.listen('plusTabSleep', function (cfg) {
      perf.setupSleeping(cfg)
      perf.setupMeter(cfg)
    })

    // wake-up: when a sleeping tab is selected it is recreated automatically; clear the marker
    tasks.on('tab-selected', function (id) {
      const task = tasks.getTaskContainingTab(id)
      if (task && task.tabs.get(id) && task.tabs.get(id).plusAsleep) {
        task.tabs.update(id, { plusAsleep: false })
        const el = tabElement(id)
        if (el) {
          el.classList.remove('plus-asleep')
          el.classList.add('plus-waking')
          setTimeout(() => el.classList.remove('plus-waking'), 700)
        }
      }
    })

    // keep the "asleep" look when the tab bar is rebuilt
    tasks.on('tab-updated', function (id, key) {
      const el = tabElement(id)
      const task = tasks.getTaskContainingTab(id)
      if (el && task && task.tabs.get(id)) el.classList.toggle('plus-asleep', !!task.tabs.get(id).plusAsleep && !task.tabs.get(id).hasWebContents)
    })
    new MutationObserver(function () {
      document.querySelectorAll('.tab-item').forEach(function (el) {
        const id = el.getAttribute('data-tab')
        const task = tasks.getTaskContainingTab(id)
        el.classList.toggle('plus-asleep', !!(task && task.tabs.get(id) && task.tabs.get(id).plusAsleep && !task.tabs.get(id).hasWebContents))
      })
    }).observe(document.getElementById('tabs-inner'), { childList: true })

    keybindings.defineShortcut({ keys: 'shift+mod+g' }, function () {
      perf.setGameMode(!perf.gameMode)
    })
  }
}

module.exports = perf
