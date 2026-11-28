# Min+ (Çınar's Min build)

Start page (new tab): click the slider button bottom-right to customize everything — gradient / image / video
background (video pauses when you leave the tab, unfocus the window, or go idle), particles, parallax, spotlight,
grain, clock, greeting, search box, shortcuts (drag to reorder), bookmarks (chips / tiles / list), fonts, colors,
layout, entrance animations, custom CSS, export/import as JSON.

Settings → Min+ (off by default): tab sleeping + RAM meter, game mode, DPI bypass, video tools, command palette.
On by default: TurboDL, animations, split view, JSON viewer, site CSS, extensions, isolated tasks.

Shortcuts
  Alt+D            TurboDL (download video/MP3 from YouTube, TikTok, Instagram, X, Twitch, Reddit…)
  Ctrl+Shift+S     split view with the previous tab (drag the divider, double-click to reset)
  Ctrl+Shift+G     game mode
  Shift+Delete     remove the highlighted address-bar suggestion from history
  Alt+P            picture-in-picture          (video tools)
  Alt+. / Alt+,    faster / slower             (video tools)
  Alt+/            toggle 1x / 2x              (video tools)
  Ctrl+/           command palette (or type / in the address bar)

Commands: /yt /gh /g /r /wiki /tr /dl /mp3 /pip /speed /sleep /game /dpi /split /vtabs /compact /curl /isolate /css /ext /ntp /settings

TurboDL downloads yt-dlp.exe and FFmpeg into %APPDATA%\Min\turbodl-bin the first time you use it,
and updates yt-dlp once a day.
DPI bypass: point it at ByeDPI's ciadpi.exe (or leave the path empty and run your own SOCKS5 proxy on the port).
Extensions: unpacked folders go in %APPDATA%\Min\extensions (type /ext), then restart.

Sync: Settings → Min+ → Sync → "Export everything" makes one "Min Sync.minsync" file (bookmarks, history, settings,
start page + video, open tabs, download history, userscripts, extensions). On the other PC: "Import a sync file".
Or set a sync folder inside OneDrive/Google Drive and turn on auto: every PC using that folder stays in sync.
Commands: /export /import /downloads

Chrome Web Store: open an extension's store page → "Add to Min" in the tab bar. Installed ones are under the plug button.

Menu (⋮ or Alt+M): new tab/private/task/window, zoom, bookmarks, history, downloads, TurboDL, extensions,
quick toggles (split view, vertical tabs, compact, game mode, DPI). "More" opens Min's original menu.

Layout: left = Tasks, Back, Forward, Reload. Right = page tools (TurboDL, extensions, RAM), New tab, ⋮ menu.
Split view: ⋮ menu → Split view, or Ctrl+Shift+S.
Click either half to use it. Drag the divider; double-click it to reset.
Bookmarks: click the name in the bookmark editor to rename it.
Memory: Settings → Min+ → Low memory mode (restart) + Tab sleeping. Most RAM is the websites themselves.

Import from another browser: ⋮ menu → Import from another browser (Chrome, Edge, Brave, Opera, Vivaldi, Firefox;
bookmarks + history, every profile). Folders become tags. Passwords can't be imported.
Shield button (tab bar): blocked count for the page; turn ad/tracker blocking off for just that site.
Memory: closed tabs' processes are ended right away (Settings → Min+ → Memory to turn off).
