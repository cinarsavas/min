/* Min+ setting defaults. The first group of features is off by default. */

const settings = require('util/settings/settings.js')

const DEFAULTS = {
  plusDpi: {
    enabled: false,
    exePath: '',
    args: '',
    port: 1080,
    mode: 'list',
    sites: 'discord.com\ndiscord.gg\ndiscordapp.com\ndiscordapp.net\ndiscord.media\ndiscordcdn.com'
  },
  plusMemory: { lowMemory: false, freeClosedTabs: true, unloadOtherTasks: true, otherTasksMinutes: 15 },
  plusTabSleep: { enabled: true, minutes: 10, keepAudible: true, ramMeter: false, limitMB: 1200 },
  plusGameMode: { enabled: false, sleepTabs: true, keepAudible: true },
  plusVideo: { enabled: false, sponsorBlock: true, sponsorCategories: 'sponsor,selfpromo,interaction,intro,outro', speedStep: 0.25 },
  plusPalette: { enabled: false },
  plusLayout: { verticalTabs: false, verticalWidth: 240, compact: false },
  plusSplit: { enabled: true },
  plusSiteCSS: { enabled: true, rules: '' },
  plusExtensions: { enabled: true },
  plusAnimations: { enabled: true, speed: 1 },
  plusWorkspaces: { enabled: true }
}

function get (key) {
  return Object.assign({}, DEFAULTS[key] || {}, settings.get(key) || {})
}

function set (key, changes) {
  settings.set(key, Object.assign(get(key), changes))
}

function listen (key, cb) {
  settings.listen(key, () => cb(get(key)))
}

module.exports = { DEFAULTS, get, set, listen }
