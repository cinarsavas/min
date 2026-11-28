/* Min+ shared UI helpers: navbar toasts and popovers that sit above web pages */

const webviews = require('webviews.js')

let toastEl = null
let toastTimer = null

function ensureToast () {
  if (!toastEl) {
    toastEl = document.createElement('div')
    toastEl.id = 'plus-toast'
    toastEl.innerHTML = '<i></i><span></span>'
    document.body.appendChild(toastEl)
  }
  return toastEl
}

/* shows a short message pill that drops down from the tab bar */
function toast (message, icon = 'carbon:information', duration = 2200) {
  const el = ensureToast()
  el.querySelector('i').className = 'i ' + icon
  el.querySelector('span').textContent = message
  el.classList.remove('shown')
  void el.offsetWidth
  el.classList.add('shown')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.remove('shown'), duration)
}

/*
  Web pages are native views drawn above the browser UI, so anything that overlaps the page
  needs Min's placeholder screenshot while it's open (the same trick the searchbar uses).
*/
let openPopover = null

function showPopover (el, anchor, reason = 'plusPopover') {
  if (openPopover && openPopover.el !== el) {
    hidePopover()
  }
  webviews.requestPlaceholder(reason)
  document.body.appendChild(el)
  el.classList.add('plus-popover')
  el.hidden = false

  if (anchor) {
    const r = anchor.getBoundingClientRect()
    const width = el.offsetWidth || 320
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, r.left + r.width / 2 - width / 2))
    el.style.left = left + 'px'
    el.style.top = (r.bottom + 8) + 'px'
    el.style.setProperty('--origin-x', (r.left + r.width / 2 - left) + 'px')
  } else {
    const width = el.offsetWidth || 320
    el.style.left = Math.round(window.innerWidth / 2 - width / 2) + 'px'
    el.style.top = '56px'
    el.style.setProperty('--origin-x', '50%')
  }

  requestAnimationFrame(() => el.classList.add('open'))

  const onDown = function (e) {
    if (!el.contains(e.target) && (!anchor || !anchor.contains(e.target))) {
      hidePopover()
    }
  }
  const onKey = function (e) {
    if (e.key === 'Escape') hidePopover()
  }
  setTimeout(() => document.addEventListener('mousedown', onDown, true), 0)
  document.addEventListener('keydown', onKey, true)
  openPopover = { el, reason, onDown, onKey }
}

function hidePopover () {
  if (!openPopover) return
  const { el, reason, onDown, onKey } = openPopover
  openPopover = null
  document.removeEventListener('mousedown', onDown, true)
  document.removeEventListener('keydown', onKey, true)
  el.classList.remove('open')
  setTimeout(function () {
    if (!el.classList.contains('open')) el.hidden = true
  }, 260)
  webviews.hidePlaceholder(reason)
}

function isPopoverOpen () {
  return !!openPopover
}

module.exports = { toast, showPopover, hidePopover, isPopoverOpen }
