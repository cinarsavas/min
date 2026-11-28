/* Min+ dev helpers: copy as curl (the JSON viewer lives in the page preload) */

const ui = require('plus/ui.js')

function shellQuote (s) {
  return "'" + String(s).replace(/'/g, "'\\''") + "'"
}

const devHelpers = {
  copyAsCurl: async function (url, withCookies = true) {
    if (!url || !/^https?:/.test(url)) {
      ui.toast('Not a web page', 'carbon:terminal')
      return
    }
    const task = tasks.getSelected()
    const partition = require('plus/workspaces.js').partitionFor(task)
    const parts = ['curl ' + shellQuote(url), '-H ' + shellQuote('User-Agent: ' + navigator.userAgent), '-H ' + shellQuote('Accept-Language: ' + navigator.languages.join(','))]
    if (withCookies) {
      const cookie = await ipc.invoke('plusGetCookieHeader', url, partition)
      if (cookie) parts.push('-H ' + shellQuote('Cookie: ' + cookie))
    }
    parts.push('--compressed')
    electron.clipboard.writeText(parts.join(' \\\n  '))
    ui.toast('Copied as curl' + (withCookies ? ' (with cookies)' : ''), 'carbon:terminal')
  }
}

module.exports = devHelpers
