# e2e

[Maestro](https://maestro.mobile.dev) flows for the Android TV app. They run in CI (`.github/workflows/tv-app.yml`) on two Android TV emulators and a phone emulator at the same time (D-250); locally they need an emulator or TV device reachable by `adb`.

| File | Purpose |
|------|---------|
| `01-online.yaml` | Login to the fake panel at `10.0.2.2:8091`, library grouped on the device, details + version picker, playback, D-pad skip, quick drawer (↑), player buttons (↓), focus kept in the details panel, download, Live TV guide (XMLTV + short-EPG channel) → play → ↑ guide overlay → Back. |
| `02-offline.yaml` | With the provider stopped: cached session → My Downloads → offline playback. |
| `03-direct.yaml` | A fresh sign-in once the provider is back, on-device library, playback from the provider, short-EPG guide, then Account menu → Categories shown lists the categories (issue #330) and the D-pad moves between its tabs and Save (D-247). |
| `04-phone-search.yaml` | Phone emulator (touch, on-screen keyboard): direct sign-in, then tap the search box and type; the text must stay in the box and find titles. |
| `05-hold-right.yaml`, `06-hold-right-check.yaml` | Holding Right in a Home row (D-069): against a stress panel, focus the first card of a row that ends in "See all"; `run.sh` sends 16, then 40, quick Right presses (a held key repeats about every 50 ms; `input keyevent --duration` sends no repeats), then checks that "See all" has the focus. |
| `08-favorite-overlay.yaml`, `09-favorite-check.yaml` | Red in the channel overlay (issue #337): open the overlay over a live channel, `run.sh` sends the Red key, then the channel's row must say it is a favorite. |
| `12-favorite-held-ok.yaml` | Hold OK in the channel overlay (D-268): `run.sh` holds OK on that favorite, then the row must not say so any more. |
| `14-downloads-hold.yaml` | Holding Down and Up in My Downloads, a FlatList on TV (issue #230, D-275): the CI build's Log page adds 60 made-up downloads; `run.sh` holds the keys and sends bursts, then checks that the focus stays on a download, moves the right way and never skips one. |
| `10-refresh.yaml` | Refresh library after the panel gained a movie, then lost it: the notice counts it, and only changed entries are saved (D-262). In between, a movie list cut off before its end and one with an unreadable entry are refused and remove nothing (D-264). |
| `install.sh <apk>` | Waits for the emulator's package manager, then installs the APK (3 attempts). |
| `run.sh <out-dir> [tv\|tv-1\|tv-2\|phone\|stress]` | `tv` (default) runs every TV flow (stops the fake panel before 02, a stress panel for 05/06); CI splits them into `tv-1` (01, 02, 03, 10) and `tv-2` (05/06, 11, 13, 14). `phone` runs only the phone flow. On failure prints the focused view, on-screen text/ids and filtered logcat. |

## Run locally

```bash
python tools/fake-xtream-server/generate_media.py --codec h264
scripts/start-e2e-stack.sh
npm run prebuild --workspace=@iptv/tv-app   # flows type the addresses; the emulator reaches the host at 10.0.2.2
(cd apps/tv-app/android && ./gradlew assembleRelease)
apps/tv-app/e2e/install.sh apps/tv-app/android/app/build/outputs/apk/release/app-release.apk
apps/tv-app/e2e/run.sh maestro-output
```

Hold-to-scrub is not scripted (Maestro sends single key presses; only the Home hold-Right check holds a key, from `run.sh`); it is covered by unit tests (`remoteSeek.test.ts`, `PlayerScreen.test.tsx`).
