Min+ is a modded build of [Min](https://github.com/minbrowser/min) 1.35.8 for Windows (x64).

**Download:** `Min-Plus-win64.zip` below → extract → run `Min-Plus\Min.exe`. Windows SmartScreen may warn because it isn't signed (More info → Run anyway). It uses the same data folder as Min, so bookmarks and settings carry over.

### New in plus.2
- **"Continue with Google" works** (Pinterest, Snapchat and other sites using Google's sign-in button). It used a Chrome login feature Electron doesn't have; Min+ now makes sites use the normal login window.
- **Google sign-in "this browser may not be secure"**: Min sends Google a Firefox user agent, but the page could still see Chrome (headers and JavaScript), and that mismatch got flagged. The sign-in page now sees Firefox consistently.
- **Cloudflare "Verification failed"**: Min sent websites a browser description in its request headers that didn't match what the page's JavaScript saw, which bot checks treat as a bot. Min+ now leaves Chromium's own (matching) headers alone, and the ad blocker never blocks "are you human" checks (Cloudflare, hCaptcha, reCAPTCHA).
- **Key button in password fields** tells you what's going on instead of doing nothing (no saved password for the site yet / no password manager set up).
- **TikTok**: plays with sound right away, and the ad blocker no longer blocks TikTok's own servers (that could make the feed stop with "Something went wrong" after a while).
- **Address bar**: only fills in the site name (chess.com), not a page you visited once. Hover a suggestion and click × (or highlight it and press Shift+Delete) to remove it from history.
- **Less RAM**: tab sleep is on by default (10 minutes), and when Min+ goes over a memory limit (1200 MB by default, Settings → Min+) the oldest background tabs go to sleep right away. Low memory mode is on, and pages you left are no longer kept in memory for the back button.

### Everything in Min+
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
