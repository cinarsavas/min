/* Min+ extra right-click menu items */

const turbodl = require('plus/turbodl.js')
const splitView = require('plus/splitView.js')
const devHelpers = require('plus/devHelpers.js')

function getSections (data, extraData) {
  const sections = []
  const pageURL = tabs.get(tabs.getSelected()).url
  const link = data.linkURL
  const media = (data.mediaType === 'video' || data.mediaType === 'audio') ? data.srcURL : null

  const dl = []
  // prefer the post under the cursor (feeds), then a supported link, then the page itself
  let target = extraData.mediaURL || null
  if (!target && link && turbodl.isSupported(link)) target = link
  if (!target && turbodl.isSupported(pageURL)) target = pageURL
  if (!target && (extraData.hasVideo || media)) target = pageURL
  if (!target && link) target = link
  if (target && /^https?:/.test(target)) {
    dl.push({
      label: 'TurboDL: download video (MP4)',
      click: () => turbodl.start(target, 'mp4')
    })
    dl.push({
      label: 'TurboDL: download audio (MP3)',
      click: () => turbodl.start(target, 'mp3')
    })
  }
  if (dl.length) sections.push(dl)

  const extra = []
  if (link && /^https?:/.test(link)) {
    extra.push({ label: 'Open link in split view', click: () => splitView.openLinkInSplit(link) })
    extra.push({ label: 'Copy link as curl', click: () => devHelpers.copyAsCurl(link) })
  }
  if (extra.length) sections.push(extra)
  return sections
}

module.exports = { getSections }
