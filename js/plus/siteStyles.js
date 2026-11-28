/* Min+ per-site CSS. Rules look like:

  @site youtube.com, music.youtube.com
  ytd-rich-shelf-renderer { display: none !important; }

  @site *
  ::-webkit-scrollbar { width: 8px; }
*/

const webviews = require('webviews.js')
const config = require('plus/config.js')

function parseRules (text) {
  const rules = []
  let current = null
  ;(text || '').split('\n').forEach(function (line) {
    const m = line.match(/^\s*@site\s+(.+)$/)
    if (m) {
      current = { sites: m[1].split(/[\s,]+/).map(s => s.toLowerCase().replace(/^\*\./, '')).filter(Boolean), css: '' }
      rules.push(current)
    } else if (current) {
      current.css += line + '\n'
    }
  })
  return rules
}

function cssFor (url) {
  const cfg = config.get('plusSiteCSS')
  if (!cfg.enabled || !cfg.rules) return ''
  let host
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch (e) {
    return ''
  }
  return parseRules(cfg.rules)
    .filter(r => r.sites.some(s => s === '*' || host === s || host.endsWith('.' + s)))
    .map(r => r.css)
    .join('\n')
}

function apply (tabId) {
  const tab = tabs.get(tabId)
  if (!tab || !/^https?:/.test(tab.url || '')) return
  const css = cssFor(tab.url)
  if (css.trim()) {
    webviews.callAsync(tabId, 'insertCSS', [css, { cssOrigin: 'user' }])
  }
}

module.exports = {
  parseRules,
  initialize: function () {
    webviews.bindEvent('dom-ready', apply)
  }
}
