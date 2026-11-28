/* Min+ strings. Min's own strings come from l(); these are only for the new features. */

const STRINGS = {
  en: {
    zoom: 'Zoom',
    downloads: 'Downloads',
    extensions: 'Extensions',
    find: 'Find in page',
    print: 'Print…',
    savePage: 'Save page as…',
    quickToggles: 'Quick toggles',
    splitView: 'Split view',
    verticalTabs: 'Vertical tabs',
    compactMode: 'Compact mode',
    gameMode: 'Game mode',
    dpiBypass: 'DPI bypass',
    customizeStart: 'Customize start page',
    exportSync: 'Export sync file…',
    importSync: 'Import sync file…',
    more: 'More (Edit, Developer, Help)',
    fullscreen: 'Full screen',
    newTab: 'Tab',
    privateTab: 'Private',
    newTask: 'Task',
    newWindow: 'Window',
    turbodl: 'Download video or audio',
    devtools: 'Developer tools',
    focusMode: 'Focus mode',
    goodNight: 'Good night',
    goodMorning: 'Good morning',
    goodAfternoon: 'Good afternoon',
    goodEvening: 'Good evening',
    searchPlaceholder: 'Search or type a URL',
    bookmarksHint: 'Bookmarks you add (Ctrl+D) show up here',
    moreBookmarks: 'more',
    customize: 'Customize'
  },
  tr: {
    zoom: 'Yakınlaştır',
    downloads: 'İndirmeler',
    extensions: 'Uzantılar',
    find: 'Sayfada bul',
    print: 'Yazdır…',
    savePage: 'Sayfayı farklı kaydet…',
    quickToggles: 'Hızlı ayarlar',
    splitView: 'Bölünmüş görünüm',
    verticalTabs: 'Dikey sekmeler',
    compactMode: 'Kompakt mod',
    gameMode: 'Oyun modu',
    dpiBypass: 'DPI atlatma',
    customizeStart: 'Başlangıç sayfasını düzenle',
    exportSync: 'Senkron dosyası dışa aktar…',
    importSync: 'Senkron dosyası içe aktar…',
    more: 'Diğer (Düzenle, Geliştirici, Yardım)',
    fullscreen: 'Tam ekran',
    newTab: 'Sekme',
    privateTab: 'Gizli',
    newTask: 'Görev',
    newWindow: 'Pencere',
    turbodl: 'Video veya ses indir',
    devtools: 'Geliştirici araçları',
    focusMode: 'Odak modu',
    goodNight: 'İyi geceler',
    goodMorning: 'Günaydın',
    goodAfternoon: 'İyi günler',
    goodEvening: 'İyi akşamlar',
    searchPlaceholder: 'Arayın veya adres girin',
    bookmarksHint: 'Eklediğin yer imleri (Ctrl+D) burada görünür',
    moreBookmarks: 'daha',
    customize: 'Özelleştir'
  }
}

function t (key) {
  let lang = 'en'
  try {
    lang = (window.getCurrentLanguage ? window.getCurrentLanguage() : navigator.language).split('-')[0]
  } catch (e) {}
  return (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key] || key
}

// keep the native menus in the same language as the UI
try { ipc.send('plusUILanguage', window.getCurrentLanguage ? window.getCurrentLanguage() : navigator.language) } catch (e) {}

module.exports = { t }
