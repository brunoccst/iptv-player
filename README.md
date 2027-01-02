# iptv-player

[![CI](https://github.com/brunoccst/iptv-player/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/brunoccst/iptv-player/actions/workflows/ci.yml)
[![TV app (emulator)](https://github.com/brunoccst/iptv-player/actions/workflows/tv-app.yml/badge.svg?branch=main)](https://github.com/brunoccst/iptv-player/actions/workflows/tv-app.yml)
[![TV APK](https://github.com/brunoccst/iptv-player/actions/workflows/tv-apk.yml/badge.svg?branch=main)](https://github.com/brunoccst/iptv-player/actions/workflows/tv-apk.yml)
[![Desktop app](https://github.com/brunoccst/iptv-player/actions/workflows/desktop.yml/badge.svg?branch=main)](https://github.com/brunoccst/iptv-player/actions/workflows/desktop.yml)

Monorepo for an IPTV player: an Android TV and phone app and a desktop app (Windows, macOS, Linux). There is no server:
the apps talk to your IPTV provider directly and keep everything on the device ([D-088](./documentation/DECISIONS.md#d-088)).
Everything is TypeScript. The product name is configurable (`APP_NAME` in `.env`).

## Download

[<img src="documentation/buttons/android-tv.png" alt="Download for Android TV" width="168">](https://github.com/brunoccst/iptv-player/releases/download/tv-apk/tv.apk)
[<img src="documentation/buttons/android-phone.png" alt="Download for Android phones" width="168">](https://github.com/brunoccst/iptv-player/releases/download/tv-apk/tv.apk)
[<img src="documentation/buttons/windows.png" alt="Download for Windows" width="168">](https://github.com/brunoccst/iptv-player/releases/download/desktop/iptv-player-setup.exe)
[<img src="documentation/buttons/macos.png" alt="Download for macOS" width="168">](https://github.com/brunoccst/iptv-player/releases/download/desktop/iptv-player.dmg)
[<img src="documentation/buttons/linux.png" alt="Download for Linux" width="168">](https://github.com/brunoccst/iptv-player/releases/download/desktop/iptv-player.AppImage)

Each button always downloads the latest version. Help with the first start: [Install the apps](#install-the-apps).

## See it

Pick a title and watch. All pictures use invented titles and our own music.

![Animation: a movie is skipped ahead and the timeline shows a preview of the moment under the mouse](documentation/media/playback-controls-demo.webp)

[▶ Watch with sound](https://brunoccst.github.io/iptv-player/?v=playback-controls) · what every part does: [FEATURES.md](documentation/FEATURES.md)

## Install the apps

No repository or commands needed. The apps talk to your IPTV provider directly; sign in with its address, username and password.

| Device | Download | First start |
|--------|----------|-------------|
| Windows | [iptv-player-setup.exe](https://github.com/brunoccst/iptv-player/releases/download/desktop/iptv-player-setup.exe) | SmartScreen: **More info → Run anyway** (the installer is not code-signed). The setup asks whether to install for you or for everyone, and in which folder (any drive). |
| macOS (Intel and Apple silicon) | [iptv-player.dmg](https://github.com/brunoccst/iptv-player/releases/download/desktop/iptv-player.dmg) | Drag the app to Applications. If macOS refuses to open it: **System Settings → Privacy & Security → Open Anyway**. |
| Linux | [iptv-player.AppImage](https://github.com/brunoccst/iptv-player/releases/download/desktop/iptv-player.AppImage) or [iptv-player.deb](https://github.com/brunoccst/iptv-player/releases/download/desktop/iptv-player.deb) | AppImage: make it executable (`chmod +x`) and open it. |
| Android TV / phone | [tv.apk](https://github.com/brunoccst/iptv-player/releases/download/tv-apk/tv.apk) | Allow installing from your browser or Downloader once. |

The apps look for new versions themselves (D-062, D-073); on Windows and with the AppImage the desktop app downloads and installs them, without the SmartScreen question. Signed in on the phone? On the computer choose **Sign in with another device** (or account menu → Library & devices → Sync with another device) and scan the code with the phone app → account menu → Library & devices → Sync with another device → Scan a code (D-060). Phones and tablets show the same code, so they sync with each other too (D-178). The desktop app plays what web browsers play; for MKV-only titles and Dolby/DTS audio use the TV app ([#236](https://github.com/brunoccst/iptv-player/issues/236)).

## Legal notes (Germany)

> **Not legal advice.** German law as of September 2026. For your own case, ask a lawyer (Rechtsanwalt for copyright / IT law).

The app is a **player**. It ships no channels, films, series, channel lists or provider accounts, and links to none. Whether using it is legal depends almost entirely on **your provider and what you do with the streams**.

| What you do | Legal? |
|-------------|--------|
| Install and use the app | Yes. A player without content is legal software, like VLC. |
| Watch a licensed, paid provider | Yes, within its terms (number of devices, one household). |
| Watch an **obviously unlawful** provider | **No.** Copyright infringement, also when you only stream. |
| Download from a lawful provider whose terms allow it | Usually yes, as a private copy (§ 53 UrhG). Only for yourself; never pass files or devices on. |
| Download from an obviously unlawful provider | **No** (§ 53 (1) UrhG). |
| Let people outside your household and close circle watch through your account or a relay | **No.** That makes works available to the public (§§ 15 (3), 19a, 20, 20b UrhG) and almost always breaks the provider's terms. |
| Sell or give away devices with this app **plus** access to unlawful streams | **No** (EU Court of Justice C-527/15 "Filmspeler", 2017). |

- **Streaming is not a loophole.** The temporary copies of a stream are allowed only for a lawful use (§ 44a UrhG). C-527/15 (26 April 2017): streaming from a source you know or should know is unlawful is not covered.
- **Signs of an unlawful offer:** thousands of channels with premium sport, pay TV and the newest films for a few euros a month; sold through resellers, Telegram or marketplaces; paid with gift cards or crypto; no Impressum, no company you can identify.
- **Civil claims** (§ 97 UrhG): stop and desist, damages, warning letter (Abmahnung, § 97a). For a private person's first infringement the lawyer fees are calculated on a value of € 1,000 (§ 97a (3)); damages come on top.
- **Criminal law:** up to 3 years or a fine for unlawful copying, attempt included (§ 106 UrhG), usually prosecuted only on complaint (§ 109). Commercial infringement such as reselling access: up to 5 years (§ 108a).
- **Detection:** streaming uploads nothing, but investigators who shut down illegal services can seize customer and payment data.
- **Copy protection** (§ 95a UrhG): the app does not break DRM. It plays only what your account can already access. The TV app sends a common player name (User-Agent, default `VLC/3.0.21`; `APP_PROVIDER_USER_AGENT`), because many providers answer only known players.
- **Downloads** are encrypted, never saved as normal video files, deleted on sign-out, and stop playing when the subscription expires or the app was not online for 30 days (D-050). This supports the private-copy rules; it is no guarantee ([#213](https://github.com/brunoccst/iptv-player/issues/213), [#231](https://github.com/brunoccst/iptv-player/issues/231)).
- **Your data** (DSGVO): provider logins, profiles, progress and logs stay on your devices; for private household use the GDPR does not apply (Art. 2 (2) (c)). No server, tracking or analytics, so no consent banner (§ 25 TDDDG).
- **Passwords** are encrypted by Android or the desktop system. A backup file you save is **not** encrypted and contains the password (D-263): keep it private.
- **Youth protection** (JMStV): Kids profiles filter by category name, because providers send no age ratings (D-053); the parental PIN is optional (D-054). This is not an approved youth protection system. Offering adult content to the public requires age verification.
- **Broadcasting fee** (Rundfunkbeitrag): unchanged, due per household.
- **This code** is [MIT No Attribution](./LICENSE) (`MIT-0`), "as is", without warranty or liability. Third-party libraries keep their licences; distributing an APK should include their notices. Whoever uses, changes or distributes the software is responsible for complying with the law and the provider's terms. Use without the rights holder's permission is not intended or endorsed.
- "Xtream Codes" only names the provider API the app speaks. The app is not affiliated with any provider.

## Architecture

```mermaid
flowchart LR
  TV[apps/tv-app<br/>React Native TV<br/>Android TV and phones]
  WEB[apps/web-player<br/>React + Vite]
  DESK[apps/desktop<br/>Electron around the web player<br/>Windows, macOS, Linux]
  SCREENS[packages/screens<br/>React Native screens]
  SHARED[packages/shared<br/>provider client, title grouping,<br/>stores, rules, translations]
  IPTV[(IPTV provider<br/>Xtream Codes)]

  TV --> SCREENS
  DESK --> WEB
  WEB -->|React Native Web| SCREENS
  SCREENS --> SHARED
  TV --> SHARED
  WEB --> SHARED
  SHARED -->|directly, from each device| IPTV
```

Each app talks to the provider itself, groups the titles into one library on the device and keeps profiles, progress and My List there ([D-088](./documentation/DECISIONS.md#d-088), [D-071](./documentation/DECISIONS.md#d-071)). Devices share sign-in and data by scanning a code (D-060). Screens are written once in React Native and drawn by every app (D-193).

## Code map

`npm run lint` checks that every path in the first column exists. Folders have no READMEs (D-002).

| Path | What is there |
|------|---------------|
| `apps/tv-app` | Android TV and phone app: React Native tvOS fork + Expo. `app.config.ts` reads the root `.env`. |
| `apps/tv-app/src` | `App.tsx` (sign-in → profiles → shell, Back), `appContext.ts` (the shared context, secure storage, file data storage), `screenHost.tsx` (what this app gives the shared screens), backup files, sign-out. |
| `apps/tv-app/src/screens` | TV/phone screens. Most wrap a screen from `packages/screens`; the Log page is here. |
| `apps/tv-app/src/player` | Player screen (download → original file → HLS), remote keys, phone gestures, external player. |
| `apps/tv-app/src/components` | TV-only building blocks and re-exports of shared ones. |
| `apps/tv-app/src/navigation` | Route stack; Back goes Home, then exits (D-248). |
| `apps/tv-app/src/pairing` | Code scanning and showing, Play on TV. |
| `apps/tv-app/src/tv` | Remote key events, guide reminders as alarms, Android TV "Continue watching" row. |
| `apps/tv-app/src/downloads` | Store over the native download manager. |
| `apps/tv-app/src/update` | Self-update from the `tv-apk` release (D-062). |
| `apps/tv-app/src/start` | Start guard: "The app could not start" with Update now (D-251). |
| `apps/tv-app/modules/tv-media` | Local Expo module (Kotlin): Media3 player, encrypted downloads, library database (SQLite), fast list reading, name parser, pairing server, updater. |
| `apps/tv-app/plugins` | Expo config plugins: large heap, picture in picture, release signing. |
| `apps/tv-app/e2e` | [Maestro](https://maestro.mobile.dev) emulator flows; `run.sh` says which runs where. |
| `apps/tv-app/test` | Jest setup and the doubles for the native module and the remote. |
| `apps/web-player` | The desktop app's React screens (Vite, hls.js). Runs in a browser for development and tests only. |
| `apps/web-player/src/features` | One folder per page: sign-in, profiles, home, browse, Live TV, details, downloads, player, pairing, shell (top nav, log). |
| `apps/web-player/src/offline` | Desktop downloads: Service Worker serves AES-GCM encrypted chunks from the Cache API (D-024). |
| `apps/web-player/src/ui` | View store with browser history, play/download targets, error text. |
| `apps/web-player/e2e` | Playwright tests against a production build and the fake panel. |
| `apps/web-player/media` | Takes the features' pictures and animations from the desktop app's screens (`npm run media --workspace=@iptv/web-player`, needs ffmpeg) the videos with sound (`media/record.sh`, Linux with Xvfb) and the Play on TV mock-up (`media/play-on-tv.sh`). |
| `apps/desktop` | Electron app; not an npm workspace (own lock file). `main.mjs` (start guard), `app.mjs` (main process), `preload.cjs` (`window.iptvDesktop`), `rescue.mjs`. |
| `apps/desktop/lib` | Library database, FFmpeg conversion (D-189), VLC, Play on TV server, pure helpers. |
| `packages/shared` | Shared TypeScript, source only. No DOM, no React Native. Import from `@iptv/shared`. |
| `packages/shared/src/direct` | The provider client and the whole `ApiClient` on the device; library database queries. |
| `packages/shared/src/direct/normalizer` | Groups provider listings into titles with versions. Add a case to `cases/` with every rule change. |
| `packages/shared/src/stores` | Zustand stores: session, library, progress, My List, PIN, profile settings, guide. |
| `packages/shared/src/playback` | Player rules: resume, next episode, connection limit, track choices, reminders, watched. |
| `packages/shared/src/pairing` | Phone-to-device sign-in and sync, Play on TV (D-060, D-061). |
| `packages/shared/src/backup` | Backup file (D-056, D-263). |
| `packages/shared/src/profiles` | Kids filter, content languages, hidden categories. |
| `packages/shared/src/epg` | Guide grid math. |
| `packages/shared/src/i18n` | `t` / `tn` and one catalog per language (D-084). Titles and other provider data are never translated. |
| `packages/shared/src/design` | Colours, sizes, icon paths, avatar pictures. |
| `packages/shared/src/testing` | Fake data and fake panel for unit tests. |
| `packages/screens/src` | React Native screens and dialogs shared by every app; each app registers a `ScreenHost` (`host.tsx`). |
| `packages/screens/src/ui` | Shared building blocks. `.web.tsx` files replace their namesake on the desktop. |
| `tools/fake-xtream-server` | Fake Xtream panel with test media (Python standard library). `FAKE_PANEL_DEMO=1` serves invented titles, covers and our own music for demos. |
| `docs` | The GitHub Pages site: one player page for the videos with sound (`docs/video`). |
| `scripts` | Dev start, e2e stack, lint checks, release notes, app versions, icons, README download buttons, signing key. |
| `.github/workflows` | CI, listed below. |
| `documentation/buttons` | The download buttons at the top of this file (`node scripts/render-download-buttons.mjs`). |
| `documentation` | [`FEATURES.md`](./documentation/FEATURES.md) (what the apps do and where each feature lives in the code), [`DECISIONS.md`](./documentation/DECISIONS.md) (why), [`RELEASE-NOTES.md`](./documentation/RELEASE-NOTES.md). Known issues and plans are [GitHub issues](https://github.com/brunoccst/iptv-player/issues) (D-174). |

## Development

Needs Node 22+ (`.nvmrc`), npm 10+, Python 3.11+ (fake panel), and Android SDK + JDK 17 for native TV builds only. Everyday commands and the rules for every change are in [AGENTS.md](./AGENTS.md). More:

```bash
npm run build               # all workspaces
npm run dev:web             # web player only, http://localhost:5173
npm run dev:tv              # Expo dev server
npm run format              # Prettier and Ruff fixes (Ruff: pip install ruff)
git config blame.ignoreRevsFile .git-blame-ignore-revs   # hide bulk-format commits in blame
```

In a browser the web player only reaches the fake panel; real providers work in the desktop, TV and phone apps.

### TV and phone app

```bash
npm run prebuild --workspace=@iptv/tv-app   # generates android/
npm run android --workspace=@iptv/tv-app    # build + install on emulator or device
cd apps/tv-app/android && ./gradlew assembleRelease
```

The APK is signed with the release key when `ANDROID_KEYSTORE_FILE` and `ANDROID_KEYSTORE_PASSWORD` are set (`scripts/create-signing-key.sh`, D-052), else with Expo's public debug key.

Emulator tests (API 31+), locally:

```bash
python tools/fake-xtream-server/generate_media.py --codec h264
scripts/start-e2e-stack.sh
# prebuild and assembleRelease as above; the emulator reaches this computer at 10.0.2.2
apps/tv-app/e2e/install.sh apps/tv-app/android/app/build/outputs/apk/release/app-release.apk
apps/tv-app/e2e/run.sh maestro-output
```

### Desktop app

```bash
npm run build --workspace=@iptv/web-player   # first, from the root
cd apps/desktop && npm ci
npm start
npm test
npm run dist -- --linux                      # installers in release/ (--win, --mac on those systems)
xvfb-run -a node e2e/smoke.mjs               # needs the fake panel on :8090
```

`IPTV_DESKTOP_FORCE_START_ERROR=<text>` makes the start fail on purpose (`e2e/rescue.mjs`). `IPTV_DESKTOP_UPDATE_FEED=<url>` points a packaged app at a local copy of the release. Ctrl+Shift+I (Cmd+Option+I) opens the developer tools.

### Fake panel

`python tools/fake-xtream-server/generate_media.py` once (needs ffmpeg), then `python tools/fake-xtream-server/server.py`, or `npm run dev:all` for panel plus web player. Sign in with `http://localhost:8090`, `demo` / `demo`. `FAKE_PANEL_STRESS=5000` adds huge categories (D-025). `movie-mkv` is HEVC + AC-3 in Matroska: browsers refuse it, the desktop app converts it.

### End-to-end tests (web)

`npm run test:e2e` starts its own panel (`:8091`) and web build (`:4174`). Install Chromium with `npx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM_PATH`.

## CI

| Workflow | Runs |
|----------|------|
| `ci.yml` | Pull requests and pushes to `main`: typecheck, unit tests, builds, lint, Playwright. Markdown-only changes run lint only. |
| `tv-app.yml` | TV-related changes: one x86 APK, then three emulators (TV, TV, phone) with the Maestro flows (D-250). |
| `tv-apk.yml` | Pushes to `main` that change the TV app, and by hand: ARM APK to the `tv-apk` release, with its release notes. `publish: false` makes a test build only. |
| `desktop.yml` | Desktop installers for Windows, macOS and Linux; published from `main` to the `desktop` release. |
| `tv-stress.yml` | TV emulator against the stress panel. |

## Versions and configuration

Each app's `package.json` sets MAJOR.MINOR; PATCH counts the builds on `main` (`scripts/app-version.mjs`, D-070).

| File | Committed | Purpose |
|------|-----------|---------|
| `.env` | Yes | `APP_NAME`, `APP_SLUG`, `APP_ANDROID_PACKAGE`, `APP_PROVIDER_USER_AGENT` (public). |
| `.env.local` | No | Local overrides and secrets. |

`.env`, then `.env.local`, then real environment variables; later wins.
