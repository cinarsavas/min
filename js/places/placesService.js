/* global db performance searchPlaces fullTextPlacesSearch */

const { ipcRenderer } = require('electron')

const spacesRegex = /[+\s._/-]+/g // things that could be considered spaces

function calculateHistoryScore (item) { // item.boost - how much the score should be multiplied by. Example - 0.05
  let fs = item.lastVisit * (1 + 0.036 * Math.sqrt(item.visitCount))

  // bonus for short url's
  if (item.url.length < 20) {
    fs += (30 - item.url.length) * 2500
  }

  if (item.boost) {
    fs += fs * item.boost
  }

  return fs
}

const oneDayInMS = 24 * 60 * 60 * 1000 // one day in milliseconds

// the oldest an item can be to remain in the database
const maxItemAge = oneDayInMS * 42

function cleanupHistoryDatabase () { // removes old history entries
  db.places.where('lastVisit').below(Date.now() - maxItemAge).and(function (item) {
    return item.isBookmarked === false
  }).delete()
}

setTimeout(cleanupHistoryDatabase, 20000) // don't run immediately on startup, since is might slow down searchbar search.
setInterval(cleanupHistoryDatabase, 60 * 60 * 1000)

// cache history in memory for faster searching. This actually takes up very little space, so we can cache everything.

let historyInMemoryCache = []
let doneLoadingHistoryCache = false

function addToHistoryCache (item) {
  if (item.isBookmarked) {
    tagIndex.addPage(item)
  }
  delete item.pageHTML
  delete item.searchIndex

  item.searchTextCache = getSearchTextCache(item)

  historyInMemoryCache.push(item)
}

function addOrUpdateHistoryCache (item) {
  delete item.pageHTML
  delete item.searchIndex

  item.searchTextCache = getSearchTextCache(item)

  let oldItem

  for (let i = 0; i < historyInMemoryCache.length; i++) {
    if (historyInMemoryCache[i].url === item.url) {
      oldItem = historyInMemoryCache[i]
      historyInMemoryCache[i] = item
      break
    }
  }

  if (!oldItem) {
    historyInMemoryCache.push(item)
  }

  if (oldItem) {
    tagIndex.onChange(oldItem, item)
  }
}

function removeFromHistoryCache (url) {
  for (let i = 0; i < historyInMemoryCache.length; i++) {
    if (historyInMemoryCache[i].url === url) {
      tagIndex.removePage(historyInMemoryCache[i])
      historyInMemoryCache.splice(i, 1)
    }
  }
}

function loadHistoryInMemory () {
  historyInMemoryCache = []

  db.places.orderBy('visitCount').reverse().each(function (item) {
    addToHistoryCache(item)
  }).then(function () {
    // if we have enough matches during the search, we exit. In order for this to work, frequently visited sites have to come first in the cache.
    historyInMemoryCache.sort(function (a, b) {
      return calculateHistoryScore(b) - calculateHistoryScore(a)
    })

    doneLoadingHistoryCache = true
  })
}

loadHistoryInMemory()

function handleRequest (data, cb) {
  const action = data.action
  const pageData = data.pageData
  const flags = data.flags || {}
  const searchText = data.text && data.text.toLowerCase()
  const callbackId = data.callbackId
  const options = data.options

  if (action === 'getPlace') {
    let found = false
    for (let i = 0; i < historyInMemoryCache.length; i++) {
      if (historyInMemoryCache[i].url === pageData.url) {
        cb({
          result: historyInMemoryCache[i],
          callbackId: callbackId
        })
        found = true
        break
      }
    }
    if (!found) {
      cb({
        result: null,
        callbackId: callbackId
      })
    }
  }

  // Min+: import many bookmarks/history entries in one transaction (from another browser or a sync file).
  // Merges with what's there: bookmarks stay bookmarks, visit counts and dates keep the higher value.
  if (action === 'importPlaces') {
    const incoming = (pageData && pageData.items) || []
    const urls = incoming.map(i => i.url)
    let added = 0
    let updated = 0
    db.transaction('rw', db.places, function () {
      return db.places.where('url').anyOf(urls).toArray().then(function (existingItems) {
        const existing = new Map(existingItems.map(it => [it.url, it]))
        const toPut = []
        incoming.forEach(function (inc) {
          if (!inc.url) return
          const old = existing.get(inc.url)
          const item = old || {
            url: inc.url,
            title: inc.title || inc.url,
            color: null,
            visitCount: 0,
            lastVisit: inc.lastVisit || Date.now(),
            pageHTML: '',
            extractedText: '',
            searchIndex: [],
            isBookmarked: false,
            tags: [],
            metadata: {}
          }
          if (old) {
            // keep a renamed/real title; only fill in when it's just the url
            if (!old.customTitle && inc.title && (!old.title || old.title === old.url)) item.title = inc.title
            updated++
          } else {
            added++
          }
          item.isBookmarked = !!(item.isBookmarked || inc.isBookmarked)
          item.tags = Array.from(new Set((item.tags || []).concat((inc.tags || []).map(t => t.replace(/\s/g, '-')))))
          item.visitCount = Math.max(item.visitCount || 0, inc.visitCount || 0)
          item.lastVisit = Math.max(item.lastVisit || 0, inc.lastVisit || 0)
          existing.set(inc.url, item)
          toPut.push(item)
        })
        return db.places.bulkPut(toPut).then(() => toPut)
      })
    }).then(function (toPut) {
      const cached = new Set(historyInMemoryCache.map(it => it.url))
      toPut.forEach(function (item) {
        const copy = Object.assign({}, item)
        if (cached.has(copy.url)) addOrUpdateHistoryCache(copy)
        else addToHistoryCache(copy)
      })
      cb({ result: { added, updated }, callbackId: callbackId })
    }).catch(function (err) {
      console.error(err)
      cb({ result: { added: 0, updated: 0, error: String(err) }, callbackId: callbackId })
    })
  }

  // Min+: lightweight lists without the stored page text (the full cache can be hundreds of MB)
  if (action === 'getBookmarksLight' || action === 'getAllPlacesLight') {
    const onlyBookmarks = action === 'getBookmarksLight'
    const out = []
    for (let i = 0; i < historyInMemoryCache.length; i++) {
      const item = historyInMemoryCache[i]
      if (onlyBookmarks && !item.isBookmarked) continue
      out.push({ url: item.url, title: item.title, visitCount: item.visitCount, lastVisit: item.lastVisit, isBookmarked: item.isBookmarked, tags: item.tags, metadata: item.metadata, customTitle: item.customTitle })
    }
    cb({
      result: out,
      callbackId: callbackId
    })
  }

  if (action === 'getAllPlaces') {
    cb({
      result: historyInMemoryCache,
      callbackId: callbackId
    })
  }

  if (action === 'updatePlace') {
    db.transaction('rw', db.places, function () {
      db.places.where('url').equals(pageData.url).first(function (item) {
        var isNewItem = false
        if (!item) {
          isNewItem = true
          item = {
            url: pageData.url,
            title: pageData.url,
            color: null,
            visitCount: 0,
            lastVisit: Date.now(),
            pageHTML: '',
            extractedText: pageData.extractedText,
            searchIndex: [],
            isBookmarked: false,
            tags: [],
            metadata: {}
          }
        }
        for (const key in pageData) {
          // Min+: a bookmark the user renamed keeps its name when the page is visited again
          if (key === 'renamed') {
            continue
          }
          if (key === 'title' && item.customTitle && !pageData.renamed) {
            continue
          }
          if (key === 'extractedText') {
            item.searchIndex = tokenize(pageData.extractedText)
            item.extractedText = pageData.extractedText
          } else if (key === 'tags') {
          // ensure tags are never saved with spaces in them
            item.tags = pageData.tags.map(t => t.replace(/\s/g, '-'))
          } else {
            item[key] = pageData[key]
          }
        }

        if (flags.isNewVisit) {
          item.visitCount++
          item.lastVisit = Date.now()
        }

        db.places.put(item)
        if (isNewItem) {
          addToHistoryCache(item)
        } else {
          addOrUpdateHistoryCache(item)
        }
        cb({
          result: null,
          callbackId: callbackId
        })
      }).catch(function (err) {
        console.warn('failed to update history.')
        console.warn('page url was: ' + pageData.url)
        console.error(err)
      })
    })
  }

  if (action === 'deleteHistory') {
    db.places.where('url').equals(pageData.url).delete()

    removeFromHistoryCache(pageData.url)
  }

  if (action === 'deleteAllHistory') {
    db.places.filter(function (item) {
      return item.isBookmarked === false
    }).delete().then(function () {
      loadHistoryInMemory()
    })
  }

  if (action === 'getSuggestedTags') {
    cb({
      result: tagIndex.getSuggestedTags(historyInMemoryCache.find(i => i.url === pageData.url)),
      callbackId: callbackId
    })
  }

  if (action === 'getAllTagsRanked') {
    cb({
      result: tagIndex.getAllTagsRanked(historyInMemoryCache.find(i => i.url === pageData.url)),
      callbackId: callbackId
    })
  }

  if (action === 'getSuggestedItemsForTags') {
    cb({
      result: tagIndex.getSuggestedItemsForTags(pageData.tags),
      callbackId: callbackId
    })
  }

  if (action === 'autocompleteTags') {
    cb({
      result: tagIndex.autocompleteTags(pageData.tags),
      callbackId: callbackId
    })
  }

  if (action === 'searchPlaces') { // do a history search
    searchPlaces(searchText, function (matches) {
      cb({
        result: matches,
        callbackId: callbackId
      })
    }, options)
  }

  if (action === 'searchPlacesFullText') {
    fullTextPlacesSearch(searchText, function (matches) {
      matches.sort(function (a, b) {
        return calculateHistoryScore(b) - calculateHistoryScore(a)
      })

      cb({
        result: matches.slice(0, 100),
        callbackId: callbackId
      })
    })
  }

  if (action === 'getPlaceSuggestions') {
    function returnSuggestionResults () {
      const cTime = Date.now()

      let results = historyInMemoryCache.slice().filter(i => cTime - i.lastVisit < 604800000)

      for (let i = 0; i < results.length; i++) {
        results[i].hScore = calculateHistoryScore(results[i])
      }

      results = results.sort(function (a, b) {
        return b.hScore - a.hScore
      })

      cb({
        result: results.slice(0, 100),
        callbackId: callbackId
      })
    }
    if (historyInMemoryCache.length > 10 || doneLoadingHistoryCache) {
      returnSuggestionResults()
    } else {
      setTimeout(returnSuggestionResults, 100)
    }
  }
}

ipcRenderer.on('places-connect', function (e) {
  e.ports[0].addEventListener('message', function (e2) {
    const data = e2.data

    handleRequest(data, function (res) {
      e.ports[0].postMessage(res)
    })
  })
  e.ports[0].start()
})
