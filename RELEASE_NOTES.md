Min+ is a modded build of [Min](https://github.com/minbrowser/min) 1.35.8 for Windows (x64).

**Download:** `Min-Plus-win64.zip` below → extract → run `Min-Plus\Min.exe`. Windows SmartScreen may warn because it isn't signed (More info → Run anyway). It uses the same data folder as Min, so bookmarks and settings carry over.

### New in plus.3
- **Clipboard protection**: websites can no longer silently put text on your clipboard. A fake "verify you're human" page that copies a PowerShell command for you to paste into Win+R now gets stopped: Min+ keeps your clipboard as it was and asks first, with a red warning when the text looks like a command. Copying text you selected yourself is never asked about. You can always allow a site (Preferences → Min+ → Site permissions).
- **Notifications work**: sites get an "Allow / Block" bar under the toolbar, and your answer is remembered (Min used to forget it every time the page reloaded). On Windows, Min+ adds itself to the Start menu so Windows actually shows its notifications. Clicking a notification takes you to its tab. Camera/microphone requests use the same bar.
- **Fixed sites crashing at random**: freeing a closed tab's memory killed its process, but Chromium shares processes between tabs (embedded videos, captchas, sign-in buttons, background workers), so other sites crashed. That's gone. The memory limit also never puts a tab you used in the last 5 minutes to sleep.
- **Google sign-in "not secure"**: the Firefox disguise on Google's sign-in page now applies before any of Google's own code runs. Before, it sometimes came too late, which is why it only failed some of the time.

### New in plus.2
- **"Continue with Google" works** (Pinterest, Snapchat and other sites using Google's sign-in button). It used a Chrome login feature Electron doesn't have; Min+ now makes sites use the normal login window.
- **Google sign-in "this browser may not be secure"**: Min sends Google a Firefox user agent, but the page could still see Chrome (headers and JavaScript), and that mismatch got flagged. The sign-in page now sees Firefox consistently.
- **Cloudflare "Verification failed"**: Min sent websites a browser description in its request headers that didn't match what the page's JavaScript saw, which bot checks treat as a bot. Min+ now leaves Chromium's own (matching) headers alone, the ad blocker never blocks "are you human" checks (Cloudflare, hCaptcha, reCAPTCHA, Arkose/Roblox), and Min+ doesn't touch anything inside those check frames.
- **TikTok**: plays with sound right away, and the ad blocker no longer blocks TikTok's own servers (that could make the feed stop with "Something went wrong" after a while).
- **Address bar works like Brave's**: it only ever fills in the site name (chess.com), never a page you visited once, and stops filling in as soon as you type a "/". Hover a suggestion and click × (or highlight it with the arrow keys and press Shift+Delete) to remove it from history.
- **Saved passwords, Brave-style**: click a login field and a list of the logins saved for that site drops down under it; pick one to fill it in. The old key button is gone.
- **No more Windows "choose a passkey" pop-up** every time a login form gets filled (Roblox and others).
- **Snappier**: interface animations are about 40% shorter, and the back button is instant again (pages you just left stay ready, like in Chrome).
- **Less RAM**: tab sleep is on by default (10 minutes), and when Min+ goes over a memory limit (1200 MB by default, Settings → Min+) the oldest background tabs go to sleep right away. (Low memory mode stays off: it saved almost nothing in testing and made sites feel slower.)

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
