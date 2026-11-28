Min+ is a modded build of [Min](https://github.com/minbrowser/min) 1.35.8 for Windows (x64).

**Download:** `Min-Plus-win64.zip` below → extract → run `Min-Plus\Min.exe`. Windows SmartScreen may warn because it isn't signed (More info → Run anyway). It uses the same data folder as Min, so bookmarks and settings carry over.

### What's new
- **Start page**: video/image/gradient background (video streams from disk and pauses when you're not looking), a real search box with history/bookmark suggestions, shortcuts, bookmarks, clock, and everything customizable (slider button, bottom right).
- **TurboDL built in**: download video (MP4) or audio (MP3) from YouTube, TikTok (including the feed), Instagram, X, Twitch, Reddit and more. Alt+D, the tab-bar button, or right-click. yt-dlp and FFmpeg are fetched on first use.
- **Chrome Web Store**: open an extension's page → "Add to Min".
- **Sync**: everything (bookmarks, history, settings, start page, tabs, download history, extensions) in one `.minsync` file, or a sync folder (OneDrive/Drive) that keeps PCs in sync automatically.
- **Split view**: ⋮ menu → Split view, or Ctrl+Shift+S.
- **Import from your old browser**: bookmarks and history from Chrome, Edge, Brave, Opera, Vivaldi or Firefox (all profiles), offered on first start.
- **Shield button**: see how many ads/trackers were blocked on a page and turn blocking off for just that site.
- **New menu (⋮)**, back/forward/reload buttons, vertical tabs, compact mode, rename bookmarks, JSON viewer, per-site CSS, isolated cookies per task.
- **Optional** (Settings → Min+): tab sleeping + RAM meter, game mode, low memory mode, DPI bypass (ByeDPI), video tools (PiP, speed keys, SponsorBlock), command palette (`/`).
- **Fixes**: tab switches no longer detach/re-attach the page (upstream bug that caused flicker), crash when a window closed while loading, links from other apps (Windows registration), one UI language everywhere.
- **Stability & memory**: errors are logged instead of popping up (Settings → Min+ → Open error log), a crashed browser window reloads itself, pages in unused tasks unload after 30 minutes, closed tabs free their memory right away, lighter start page and sync.

All shortcuts are listed in `MINPLUS.txt` inside the zip.
