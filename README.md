<p align="center">
  <img src="docs/screenshots/banner.jpg" alt="Min+" width="100%">
</p>

<p align="center">
  <a href="https://github.com/cinarsavas/min/releases/latest"><b>⬇ Download for Windows</b></a>
  &nbsp;·&nbsp; <a href="#features">Features</a>
  &nbsp;·&nbsp; <a href="#shortcuts">Shortcuts</a>
  &nbsp;·&nbsp; <a href="#building">Building</a>
</p>

**Min+** is [Min](https://github.com/minbrowser/min) — the fast, minimal, privacy-first browser — with the things people kept missing: a start page you can make your own, a built-in video and audio downloader, Chrome Web Store extensions, one-file sync, split view and a proper menu. Everything Min already does (ad blocking, tasks, reader view, full-text history search) is still here, and the extras stay out of your way until you want them.

---

## Features

### + A start page you can make your own

Clock, greeting, shortcuts and your bookmarks over any image or **video** background. Videos pause when the tab isn't visible, so they cost nothing in the background.

<img src="docs/screenshots/start-page.jpg" alt="Min+ start page" width="100%">

The search box works right on the start page, with suggestions from your history and bookmarks.

<img src="docs/screenshots/search.jpg" alt="Start page search suggestions" width="100%">

Every part of it is adjustable from the **Customize** panel — background, blur, dim, slow zoom, parallax, particles, vignette, clock style, greeting, shortcuts, bookmarks and more.

<img src="docs/screenshots/customize.jpg" alt="Customize panel" width="100%">

### + TurboDL — download video and audio

A built-in downloader for YouTube, TikTok, Instagram, X, Twitch, Reddit and [many more sites](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md). Pick a quality or grab just the audio as MP3. Uses yt-dlp and FFmpeg, which Min+ fetches on first use. Open it with **Alt+D**, the button in the tab bar, or right-click a page.

<img src="docs/screenshots/turbodl.jpg" alt="TurboDL popover" width="100%">

Downloads run in a slim tray at the bottom, with progress, speed and time left.

<img src="docs/screenshots/turbodl-progress.jpg" alt="TurboDL downloads in progress" width="100%">

### + Split view

Two tabs side by side in one window. Start it from the ⋮ menu or **Ctrl+Shift+S**, drag the divider to resize, double-click it to reset.

<img src="docs/screenshots/split-view.jpg" alt="Split view" width="100%">

### + Per-site ad-block shield

Min's blocker, with a shield in the tab bar that shows how much it blocked on the page. One click turns blocking off for a site that breaks, and back on again.

<img src="docs/screenshots/shield.jpg" alt="Ad-block shield" width="100%">

### + A menu that's actually usable

New tab, private tab, task and window up top, zoom, bookmarks, history, downloads, TurboDL, extensions, quick toggles for split view / vertical tabs / compact mode, and sync. **Alt+M** opens it from the keyboard.

<img src="docs/screenshots/menu.jpg" alt="Min+ menu" width="100%">

### + Import from your old browser

Min+ finds Chrome, Edge, Brave, Vivaldi, Opera, Opera GX and Firefox profiles on your PC and brings over bookmarks and history in one click. (Passwords can't be imported — those browsers encrypt them.)

<img src="docs/screenshots/import.jpg" alt="Import from another browser" width="100%">

### + One-file sync

Export **everything** — bookmarks, history, settings, start page (with its video), open tabs, download history, userscripts and extensions — into a single `.minsync` file, and import it on another PC. Or point Min+ at a folder in OneDrive / Google Drive / Dropbox and every PC using it stays in sync by itself. All of it lives in the normal Preferences page, styled like the rest of Min.

<img src="docs/screenshots/settings.jpg" alt="Sync settings" width="100%">

### + And more

- **Chrome Web Store** — open an extension's store page and press *Add to Min*.
- **Memory saving** — tab sleep (on by default), a memory limit that puts the oldest tabs to sleep, unload tasks you haven't used in a while, free closed tabs' memory right away, an optional low-memory mode, and a RAM meter in the tab bar.
- **Crash recovery** — if the browser UI crashes it reloads itself, and errors are logged so they can be reported.
- **Video tools** — picture-in-picture, playback speed, SponsorBlock-style skipping.
- **Command palette** — **Ctrl+/** (or type `/` in the address bar) to run anything.
- **Workspaces** — tasks that can keep their own cookies and logins.
- **Layout** — vertical tabs, compact mode, back/forward and reload buttons, smooth animations.
- **Game mode** — lowers Min+'s priority and sleeps background tabs while you play.
- **Open links from other apps** — Min+ registers itself with Windows, and can be made the default browser from Preferences.
- **English and Turkish** interface for everything Min+ adds.

Most extras are **off by default** — turn on what you want in **Preferences**.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt+D` | TurboDL — download the video or audio on this page |
| `Alt+M` | Open the ⋮ menu |
| `Ctrl+Shift+S` | Split view with the previous tab |
| `Ctrl+/` | Command palette |
| `Ctrl+Shift+G` | Game mode |
| `Shift+Delete` | Remove the highlighted address-bar suggestion from history |
| `Alt+P` | Picture-in-picture |
| `Alt+.` / `Alt+,` | Play faster / slower |
| `Alt+/` | Toggle 1× / 2× speed |

All of Min's own shortcuts still work — see the [Min wiki](https://github.com/minbrowser/min/wiki).

## Installing

Download `Min-Plus-win64.zip` from the [latest release](https://github.com/cinarsavas/min/releases/latest), unzip it anywhere and run `Min.exe`. To open links from other apps in Min+, go to **Preferences → Default browser**.

## Building

- Install [Node](https://nodejs.org) and run `npm install`.
- `npm run start` runs Min+ in development mode (`Alt+Ctrl+R` reloads the UI).
- `npm run buildWindows` builds the Windows package.

The Min+ code lives mostly in `js/plus/`, `main/plusMain.js`, `css/plus.css` and `pages/settings/plus.js`.

## Credits

Min+ is built on [Min](https://github.com/minbrowser/min) by [@PalmerAL](https://github.com/PalmerAL) and contributors — go give it a star, and consider [sponsoring Min](https://github.com/sponsors/PalmerAL). Downloads are powered by [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [FFmpeg](https://ffmpeg.org). Licensed under Apache-2.0, like Min.
