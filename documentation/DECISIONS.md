# Decisions

Why the code is the way it is. Each entry states what holds today; git history has how it got there. Code comments cite entries as `DECISIONS.md#d-XXX`.

A new decision gets the next free number at the bottom and a row in the index. When a decision replaces or extends an older one, update the older entry instead of adding history to it, or merge the two and list the merged ID under the survivor.

| ID | Title |
|----|-------|
| [D-001](#d-001) | Monorepo: npm workspaces + Turborepo |
| [D-002](#d-002) | No folder READMEs: one code map |
| [D-003](#d-003) | Central config in the root `.env` |
| [D-004](#d-004) | Frontend toolchain versions |
| [D-005](#d-005) | TV app: Expo + react-native-tvos |
| [D-007](#d-007) | The shared package ships TypeScript source |
| [D-011](#d-011) | Xtream client: lenient parsing |
| [D-017](#d-017) | Name parsing: rules, tags, languages and prefixes |
| [D-021](#d-021) | One app context with vanilla Zustand stores |
| [D-022](#d-022) | Session persistence per platform |
| [D-023](#d-023) | Web playback engine |
| [D-024](#d-024) | Web offline downloads: Service Worker + AES-GCM chunks |
| [D-025](#d-025) | Web UI architecture |
| [D-027](#d-027) | Fake Xtream panel + end-to-end tests |
| [D-028](#d-028) | TV app architecture: native focus, store navigation, remote events |
| [D-029](#d-029) | TV playback and downloads: local Expo module over Media3 |
| [D-030](#d-030) | TV tests and CI |
| [D-032](#d-032) | Live TV page and guide |
| [D-033](#d-033) | Linters, formatters and the dev stack |
| [D-039](#d-039) | Diagnostics log: on the device, masked, shared by hand |
| [D-040](#d-040) | Home rows, category pages and the app icon |
| [D-042](#d-042) | "Skip ahead" with fixed choices instead of Skip Intro |
| [D-045](#d-045) | Smaller APK |
| [D-046](#d-046) | Phone player gestures |
| [D-047](#d-047) | Category chips |
| [D-049](#d-049) | Library sort orders |
| [D-050](#d-050) | Download protection |
| [D-052](#d-052) | APK releases and release signing |
| [D-053](#d-053) | Kids profiles |
| [D-054](#d-054) | Optional parental PIN |
| [D-055](#d-055) | My List per profile |
| [D-056](#d-056) | Password-protected backup and restore |
| [D-057](#d-057) | Open in another player |
| [D-058](#d-058) | Guide over the playing channel |
| [D-059](#d-059) | Bundled FFmpeg audio decoders |
| [D-060](#d-060) | Sign in and sync by QR code |
| [D-061](#d-061) | Play on TV from the phone |
| [D-062](#d-062) | TV/phone self-update from the GitHub release |
| [D-063](#d-063) | Content language filter |
| [D-066](#d-066) | One episode list per series, across its versions (replaced by D-272) |
| [D-069](#d-069) | TV focus rules |
| [D-070](#d-070) | App versions MAJOR.MINOR.PATCH |
| [D-071](#d-071) | Desktop app: the web player in Electron |
| [D-073](#d-073) | Desktop in-app updates |
| [D-074](#d-074) | Playback errors: ask the provider, say whose problem it is |
| [D-077](#d-077) | Player buttons and remote keys |
| [D-078](#d-078) | Card and episode menus |
| [D-079](#d-079) | Parity: one look and one feature set in every app |
| [D-081](#d-081) | Watched movies, episodes, seasons and series |
| [D-084](#d-084) | The app in four languages |
| [D-087](#d-087) | The version, audio and subtitles a title starts with |
| [D-088](#d-088) | No server: the apps talk to the provider directly |
| [D-090](#d-090) | Track names |
| [D-092](#d-092) | Pause when the headphones go away |
| [D-093](#d-093) | Large libraries on slow TVs |
| [D-094](#d-094) | TV pages: the focus in the middle, light grids |
| [D-110](#d-110) | Categories shown |
| [D-111](#d-111) | Automatic subtitles from OpenSubtitles.com |
| [D-115](#d-115) | Provider lists are streamed, natively on TV and phone |
| [D-119](#d-119) | Library progress and feedback |
| [D-121](#d-121) | Everything on the device in SQLite |
| [D-128](#d-128) | Seeking: presses in a row skip further |
| [D-129](#d-129) | Channels watched last |
| [D-130](#d-130) | Search |
| [D-131](#d-131) | A series' Play goes on to the next unwatched episode |
| [D-133](#d-133) | Title grouping in the database |
| [D-135](#d-135) | Library updates: only what changed |
| [D-141](#d-141) | Cinema-copy tag on covers |
| [D-143](#d-143) | Docs every change keeps current |
| [D-147](#d-147) | Continue watching on the TV home screen (Watch Next) |
| [D-151](#d-151) | "Who's watching?" every time; no TV sleep mode |
| [D-154](#d-154) | TV colour keys |
| [D-158](#d-158) | Details in columns on landscape screens |
| [D-174](#d-174) | Known issues and planned work are GitHub issues |
| [D-175](#d-175) | Connection limit: ask the provider before playing |
| [D-176](#d-176) | Better copies on My List |
| [D-177](#d-177) | No navigation bar on phones and tablets |
| [D-178](#d-178) | Every device shows a sync code; camera devices scan |
| [D-179](#d-179) | TV: the progress bar takes the focus |
| [D-180](#d-180) | TV and phone: preview frames on the progress bar |
| [D-181](#d-181) | TV rows keep the end cards clear of the screen sides |
| [D-182](#d-182) | Every card menu option has an icon |
| [D-183](#d-183) | Details: the icon buttons wrap beside Play |
| [D-184](#d-184) | Guide reminders |
| [D-185](#d-185) | Split and merge titles by hand |
| [D-186](#d-186) | Automatic sync through the paired TV |
| [D-187](#d-187) | Desktop: downloads go on with the window closed |
| [D-188](#d-188) | TV and phone: names read in the system WebView |
| [D-189](#d-189) | Desktop: FFmpeg converts what Chromium cannot decode |
| [D-190](#d-190) | Phones show no focus look |
| [D-191](#d-191) | Desktop: progress from VLC through its web interface |
| [D-192](#d-192) | Desktop conversion: every audio track, timeline pictures, downloads |
| [D-193](#d-193) | Shared screens with React Native Web: the My List trial |
| [D-194](#d-194) | Shared screens: one card for every app, the app brings a host |
| [D-195](#d-195) | Shared Movies and Series: one grid, three ways to scroll |
| [D-196](#d-196) | Shared Search |
| [D-197](#d-197) | Shared Home |
| [D-198](#d-198) | Shared My Downloads |
| [D-199](#d-199) | Shared sign-in |
| [D-200](#d-200) | Shared profiles |
| [D-201](#d-201) | Shared Live TV |
| [D-202](#d-202) | Shared details |
| [D-203](#d-203) | Shared details buttons |
| [D-204](#d-204) | Shared dialogs |
| [D-205](#d-205) | Shared language and subtitle settings |
| [D-206](#d-206) | Shared About and app language |
| [D-207](#d-207) | Shared account menu |
| [D-208](#d-208) | Shared top nav |
| [D-209](#d-209) | Shared guide over the playing channel |
| [D-210](#d-210) | Shared player panel (audio, subtitles, versions, episodes) |
| [D-211](#d-211) | Shared next-episode card |
| [D-212](#d-212) | Shared Skip ahead button |
| [D-213](#d-213) | Shared player top bar |
| [D-214](#d-214) | Shared guide reminder dialog |
| [D-215](#d-215) | Shared library banner and refresh notice |
| [D-216](#d-216) | Shared backup dialog |
| [D-217](#d-217) | Shared player buttons |
| [D-218](#d-218) | Shared progress bar |
| [D-219](#d-219) | Shared parental PIN keypad |
| [D-220](#d-220) | Shared log view |
| [D-221](#d-221) | Shared card menu |
| [D-222](#d-222) | Phone: guide reminders as system alarms |
| [D-223](#d-223) | Title splits and merges sync and back up |
| [D-224](#d-224) | Desktop: hardware H.264 encoders for conversions |
| [D-225](#d-225) | Profile settings carry dates and sync automatically |
| [D-226](#d-226) | Desktop: start with the computer, in the tray |
| [D-227](#d-227) | "Provider unavailable" apart from "offline" |
| [D-228](#d-228) | Changing the provider sign-in keeps the account |
| [D-229](#d-229) | Joined lists and the parental PIN sync by date |
| [D-230](#d-230) | Offline warning on every page, with the provider's own words |
| [D-231](#d-231) | Long dialog lists take the room left, not a shrunk size |
| [D-232](#d-232) | One Save and Cancel footer for every dialog that changes something |
| [D-233](#d-233) | Save and Cancel in a column on the right of the dialog |
| [D-234](#d-234) | New seasons of watched series |
| [D-235](#d-235) | Quality tags and upgrades in the profile's languages |
| [D-236](#d-236) | Desktop conversions keep subtitles; MKV read first |
| [D-237](#d-237) | An X closes every dialog, except on TV |
| [D-238](#d-238) | TV: a reminder opens the app |
| [D-239](#d-239) | Finding a TV that got a new address |
| [D-240](#d-240) | The computer is a sync hub too |
| [D-241](#d-241) | npm overrides for deprecated build packages |
| [D-242](#d-242) | Home first, then the daily library update |
| [D-243](#d-243) | Lists read small lookups, not the whole library |
| [D-244](#d-244) | A profile's titles worked out once |
| [D-245](#d-245) | Continue Watching offers the next episode |
| [D-246](#d-246) | Continue Watching groups a title's versions |
| [D-247](#d-247) | TV: Right from a dialog's tabs reaches Save, Left comes back to them |
| [D-248](#d-248) | Back goes Home before leaving the app |
| [D-249](#d-249) | One rules file for every AI coding tool |
| [D-250](#d-250) | Faster CI: emulator flows side by side, cached downloads |
| [D-251](#d-251) | A broken build can still update itself (rescue window and screen) |
| [D-252](#d-252) | Channel overlay in two levels: slim list, then the channel's programme |
| [D-253](#d-253) | Channel overlay: OK plays, → programme, ← categories |
| [D-254](#d-254) | Profile pictures: original art, kept in `avatarKey` |
| [D-255](#d-255) | Standby or leaving the app stops the player, in the native view |
| [D-256](#d-256) | Picture in picture: the native video view fills the small window |
| [D-257](#d-257) | Favorite channels: one toggle for every app, removals sync |
| [D-258](#d-258) | TV home screen row: next episode after a finished one |
| [D-259](#d-259) | Load timings in the Log |
| [D-260](#d-260) | Home stays fast after a library update |
| [D-261](#d-261) | New-seasons check after Home, one request at a time |
| [D-262](#d-262) | Only changed titles are saved on TV and phone |
| [D-263](#d-263) | Backups are not encrypted |
| [D-264](#d-264) | Each list is downloaded and saved on two threads on TV and phone |
| [D-265](#d-265) | An update reads the last library’s hashes, not its items (TV, phone) |
| [D-266](#d-266) | TV grid: a held Up or Down waits for lines instead of skipping them |
| [D-267](#d-267) | TV grid: a held Up or Down moves about 7 rows a second |
| [D-268](#d-268) | Hold OK makes a channel a favorite on TV |
| [D-269](#d-269) | TV Live TV: a held Up or Down stays in the channel list |
| [D-270](#d-270) | A TV without a file picker syncs with a phone instead of backing up |
| [D-271](#d-271) | A page picked in the top nav leaves the focus there (TV) |
| [D-272](#d-272) | A series opens one version and one season |
| [D-273](#d-273) | A long season is drawn in parts |
| [D-274](#d-274) | A dialog's button column counts in the dialog's height |
| [D-275](#d-275) | TV My Downloads is a FlatList |
| [D-276](#d-276) | Pictures and animations for every feature and change |
| [D-277](#d-277) | Home trailers on TV and phone |
| [D-278](#d-278) | The details' Trailer button |
| [D-279](#d-279) | Details: one line of buttons, else a "…" menu |

## Merged and retired IDs

Old IDs still appear in git history and older notes. Each points to the entry that now holds it.

| Old IDs | Now |
|---------|-----|
| <a id="d-006"></a><a id="d-008"></a><a id="d-009"></a><a id="d-010"></a><a id="d-012"></a><a id="d-013"></a><a id="d-014"></a><a id="d-015"></a><a id="d-016"></a><a id="d-018"></a><a id="d-019"></a><a id="d-020"></a><a id="d-026"></a><a id="d-031"></a><a id="d-035"></a><a id="d-036"></a><a id="d-051"></a>D-006, D-008 – D-010, D-012 – D-016, D-018 – D-020, D-026, D-031, D-035, D-036, D-051 | Retired with the server, the Python normalizer and the Codespaces setup: [D-088](#d-088) |
| D-037 | [D-052](#d-052) |
| D-038 | [D-088](#d-088) |
| D-041, D-080, D-124 | [D-079](#d-079) |
| D-043, D-122, D-153, D-157, D-159, D-160, D-161 | [D-040](#d-040) |
| D-044 | [D-030](#d-030) |
| D-048 | [D-025](#d-025) |
| D-064 | [D-053](#d-053) |
| D-065, D-156 | [D-133](#d-133) |
| D-067, D-086, D-145 | [D-063](#d-063) |
| D-068 | [D-151](#d-151) |
| D-072, D-162 | [D-060](#d-060) (D-072's installer and size: [D-071](#d-071)) |
| D-075, D-076, D-149, D-152, D-171 | [D-069](#d-069) (D-075's player buttons: [D-077](#d-077)) |
| D-082, D-104, D-132 | [D-081](#d-081) (D-104's menu items: [D-078](#d-078)) |
| D-083 | [D-078](#d-078) |
| D-085, D-091, D-105, D-108, D-112, D-114, D-170 | [D-047](#d-047) (D-108's search filter: [D-130](#d-130); D-112's prefixes: [D-017](#d-017), its menu trap: [D-069](#d-069)) |
| D-089 | [D-090](#d-090) (its languages: [D-017](#d-017); its episodes button: [D-077](#d-077)) |
| D-095, D-096, D-098, D-099 | [D-094](#d-094) |
| D-097, D-155 | [D-046](#d-046) |
| D-100 | [D-042](#d-042) (its focus glow: [D-069](#d-069)) |
| D-101, D-102 | [D-077](#d-077) |
| D-103, D-139, D-140 | [D-032](#d-032) |
| D-106 | [D-071](#d-071) |
| D-107, D-134, D-167 | [D-017](#d-017) |
| D-109, D-137, D-138 | [D-135](#d-135) |
| D-113 | [D-115](#d-115) (its saved parts: [D-121](#d-121); its crash log: [D-039](#d-039)) |
| D-116, D-118 | [D-093](#d-093) |
| D-117, D-142 | [D-119](#d-119) (D-117's saved file: [D-121](#d-121)) |
| D-120, D-123, D-125, D-126 | [D-121](#d-121) |
| D-127 | [D-110](#d-110) |
| D-136, D-144, D-148 | [D-087](#d-087) |
| D-146 | [D-066](#d-066) |
| D-150 | [D-128](#d-128) |
| D-163 | [D-143](#d-143) |
| D-164, D-165, D-168, D-169 | [D-158](#d-158) |
| D-166 | [D-073](#d-073) |
| D-172 | [D-074](#d-074) |
| D-173 | [D-039](#d-039) |

---

## D-001

**Monorepo: npm workspaces + Turborepo** — 2026-09-23

- Workspaces: `apps/web-player`, `apps/tv-app`, `packages/*`. Turborepo runs `build`, `typecheck`, `test`, `dev`.
- `apps/desktop` is not a workspace (own lock file), so other pipelines never download Electron.
- Why: npm ships with Node; Expo configures Metro for npm workspaces itself (pnpm needs extra config).

## D-002

**No folder READMEs: one code map** — 2026-12-25 (Bruno: as few documents as possible; 64 folder READMEs had gone stale)

- Folders have no `README.md`. The code map in the root `README.md` says what each folder that matters holds.
- `npm run lint:codemap` fails when a path in the code map is gone.

## D-003

**Central config in the root `.env`** — 2026-09-23

- The committed `.env` holds public settings (`APP_NAME`, `APP_SLUG`, `APP_ANDROID_PACKAGE`, `APP_PROVIDER_USER_AGENT`). `.env.local` (git-ignored) overrides it; real environment variables override both.
- No fallback app name: every consumer fails fast when a key is missing.
- Read by Vite `envDir` (only `APP_*` reaches the bundle, where it is public), `app.config.ts` (TV) and `scripts/prepare.mjs` (desktop).
- Why: the product name is undecided, and fresh clones and CI build with no setup. Never put secrets under `APP_`.

## D-004

**Frontend toolchain versions** — 2026-09-23

- React `19.3.0` pinned exactly in every app, so npm hoists one copy (two break hooks); Expo SDK 58 requires it (D-241).
- TypeScript `~5.9.3`: Expo and editor tooling use the 5.x compiler API.
- Vite 8 with `@vitejs/plugin-react` 6; Vitest 5 for `packages/shared` and the web player.

## D-005

**TV app: Expo + react-native-tvos** — 2026-09-23

- Expo SDK 58 (D-241), `react-native` aliased to `react-native-tvos@0.88.2-0` (minor must match the SDK's React Native). `@react-native-tvos/config-tv` `isTV: true` adds the TV manifest. Android only.
- Root `overrides.react-native` forces the fork; `expo.install.exclude: ["react-native"]` stops `expo install` undoing it.
- `.npmrc` `legacy-peer-deps=true`: the fork's pre-release versions never satisfy peer ranges, so peers npm would add (`@testing-library/dom`, `@react-native/jest-preset`, `test-renderer`) are explicit devDependencies.
- Why: core React Native dropped TV support; Expo gives config plugins and native-module tooling.

## D-007

**The shared package ships TypeScript source** — 2026-09-23

`@iptv/shared` exports `src/index.ts`: Vite and Metro compile it, so no watch process or stale `dist`. No DOM or React Native imports.

## D-011

**Xtream client: lenient parsing** — 2026-09-23

- JSON is read with lenient readers (`direct/looseJson.ts`): panels send one field as `"55"`, `55`, `null` or `""`, `info` as `{}` or `[]`, `episodes` as object or arrays. Strict parsing would take a whole catalog down.
- The server address accepts `host:port`, strips `player_api.php` / `get.php`, keeps any sub-path.
- Container extensions are sanitized (letters and digits, 8 at most) before they go into URLs.
- Live streams prefer `m3u8`, `ts` when `allowed_output_formats` excludes HLS.

## D-017

<a id="d-086"></a><a id="d-089"></a><a id="d-107"></a><a id="d-112"></a><a id="d-134"></a><a id="d-167"></a>

**Name parsing: rules, tags, languages and prefixes** — 2026-09-23, updated 2026-10-08

- Regexes and vocabularies (`direct/normalizer/tags.ts`), no ML: names follow few conventions, rules are fast and deterministic, each failure becomes a JSON case in `normalizer/cases/`.
- `parseTitle` order: fold phrases (`WEB-DL`, `Dual Audio`), strip leading prefix groups, brackets (years and tag-only groups removed), scene names (dots and underscores), cut at the first year or strong tag after word 1, strip trailing tag words, tidy ("Matrix, The" → "The Matrix"), key (accents, case, punctuation, roman numerals, leading "the/a/an").
- Guards: two-letter language codes count only in a prefix, brackets or capitals ("It (2017)" stays a title); `US`/`UK` are not languages. The first word is never cut ("1917"); years outside 1900..next year are title words. A short strong tag ("TS", "TC", "CAM", "WEB", "NF") ends the title only when only tags follow. Numbers in words keep titles apart ("EP197" ≠ "EP196"); leading zeros do not count.
- A leading prefix group (up to 8 capitals, every part a known tag) before " - ", ":", "=" or between pipes sets the version's language.
- An unknown group of 2–3 capitals before " - " or between pipes is dropped with no language; not before ":" or "=", not mixed case, not 4+ letters. Acronyms that start names stay (`KEPT_PREFIX`: UFC, WWE, NBA, BBC, HBO, CSI, …). "BL - " (Bollywood) is dropped.
- Languages include `ALB`/`SQ`, `KUR`/`KU`, `GRE`/`GR`, `PAN`/`PA` (not "pan"), `EXYU` (Serbian, Croatian, Bosnian) and `PL`. "EAR" (capitals) is English audio with burned-in Arabic subtitles. Only known prefixes set a language, so register new ones in `tags.ts`.
- Subtitles come from a language next to a subtitle word ("SUB ITA", "[ENG SUB]") and from "VOSTFR", "VOSE", "Legendado", "Multi-Sub"; such a language is not audio.
- The library database keeps what was read from each name under `NAME_RULES` (`sqlLibrary.ts`): raise it only when `parseTitle` changes. `NORMALIZER_RULES` (D-133) regroups without reading names again.

## D-021

**One app context with vanilla Zustand stores** — 2026-09-23

- `createAppContext` builds the provider client and all stores. React reads them with `useAppStore(store, selector)`, wrapped in `useShallow` (Zustand 5 loops on a selector returning a new array).
- `storage`, `fetch` and the API are injected, so tests run the real stores against `testing/fakeBackend.ts`.
- Remote data is `Resource<T>` records keyed by query: one request shared between callers; a generation counter stops a request in flight across `reset()` writing stale data. Errors are stored, not thrown.
- An account change resets the account-scoped stores.

## D-022

**Session persistence per platform** — 2026-09-23

The session store writes one snapshot through a `KeyValueStorage` adapter after each change: `expo-secure-store` (Keystore) on TV and phone, `safeStorage` on desktop, `localStorage` in a browser (development only, D-088).

## D-023

**Web playback engine** — 2026-09-23

- `PlaybackEngine` stops at the first source that loads (`webPlaybackAttempts`): completed download; VOD: panel HLS (plays MKV anywhere), then original file; live: HLS, then MPEG-TS through `mpegts.js` (issue #220). Formats without HLS go straight to MPEG-TS; a dropped MPEG-TS connection is reopened 3 times.
- hls.js fatal errors after start: network → `startLoad()`, media → `recoverMediaError()` (twice), then an error message (D-074).
- Timeline previews: `frameGrabber.ts` draws a hidden muted second video (lowest rendition) into a canvas, from the first hover, only with a spare connection (D-175).
- Player and hls.js are a lazy chunk; `mpegts.js` loads only when needed.

## D-024

**Web offline downloads: Service Worker + AES-GCM chunks** — 2026-09-23

- `DownloadManager` encrypts each segment or 4 MiB chunk with a non-extractable AES-GCM key (IndexedDB), stores it in the Cache API; the Service Worker serves it under `/__offline__/`, `Range` one chunk at a time.
- HLS keeps every playlist resource and a rewritten local playlist.
- At once: one per provider stream beyond the first, at most 3 (D-187). Resumable from the last chunk; interrupted ones come back paused.
- The SW also precaches the app shell (small Vite plugin with esbuild, no Workbox).
- Why: no `.mp4`/`.mkv` reaches the user's files and copied cache files are ciphertext. Not DRM: scripts on the origin can read decrypted bytes ([#213](https://github.com/brunoccst/iptv-player/issues/213)).

## D-025

<a id="d-048"></a>

**Web UI architecture** — 2026-09-23

- Navigation: a Zustand `uiStore` mirrored into `history.pushState`, no router. Back closes player, modal, then the previous view. The page is in the address hash (not the player, so a reload never starts playback); details opened from an address get their page under them (issue #221). A hash, because the desktop serves one `index.html`.
- Rows load within 400 px of the viewport. Grid cards are memoized and use `content-visibility: auto` (stress: `FAKE_PANEL_STRESS`, `scripts/stress-web.mjs`).
- Hero trailer: a muted `youtube-nocookie.com` embed after 3 s, faded in only once the player reports playing (IFrame API); a removed or blocked video, or none within 15 s, leaves the backdrop (issue #222).
- When a library update ends, `LibraryBanner` invalidates the library and bumps `libraryRevision`; views reload.
- Plain CSS with tokens, no framework.

## D-027

**Fake Xtream panel + end-to-end tests** — 2026-09-23

- `tools/fake-xtream-server` (Python stdlib) emulates a panel: duplicates, sequels, MKV-only titles, series, live, XMLTV, 302 media redirects, Range, sliding live window, SVG art, CORS. `generate_media.py` builds VP9/Opus media (plays in Playwright's Chromium).
- Playwright, TV emulator flows and the desktop smoke test use it; `FAKE_PANEL_STRESS` serves huge libraries.
- Why: the provider → library → UI → player chain fails mostly in integration; it is also a demo without a subscription.

## D-028

**TV app architecture: native focus, store navigation, remote events** — 2026-09-23

- Focus: Android's native focus search between `Pressable`s, no JS spatial navigation. `hasTVPreferredFocus` sets the first focus; `TVFocusGuideView` traps or remembers it. Rules: D-069.
- Navigation: a Zustand stack (`navStore`), no React Navigation. Back pops; at the root it goes Home, on Home Android exits (D-248).
- `useRemote` wraps `useTVEventHandler`. `select` and `playPause` report on release only; some remotes send arrows as release only, so `createRemoteNormalizer` adds the press. `APP_TV_DEBUG_REMOTE=1` logs events.
- The player keeps a focused transparent full-screen `Pressable` when no buttons or panels are up: keys only arrive while a view in the React root has focus.

## D-029

**TV playback and downloads: local Expo module over Media3** — 2026-09-23

- `apps/tv-app/modules/tv-media` (Kotlin) provides `TvPlayerView`, downloads and native calls. `expo-video` exposes neither its data source nor a download API.
- `DownloadCenter` owns the private cache (`filesDir/offline-media`), the `DownloadManager` (1 at a time) and data sources; offline playback uses the exact downloaded request. `TvDownloadService` runs in the background. Metadata is JSON in `DownloadRequest.data`.
- The view has no controller; React Native draws the UI.
- Order (`tvPlaybackAttempts`): download, original file, panel HLS. Live: HLS, then TS.

## D-030

<a id="d-044"></a>

**TV tests and CI** — 2026-09-23

- Jest (`jest-expo/android`, Testing Library) runs anywhere, with mocks of the native module and remote (`pressRemote`).
- The cloud container has no `/dev/kvm` or Android SDK ([#224](https://github.com/brunoccst/iptv-player/issues/224)), so APK and emulator runs are in GitHub Actions: `tv-app.yml` (x86 APK, Android TV emulator, fake panel, Maestro); `tv-stress.yml` by hand or on `*stress*` branches.
- Emulator quirks: it needs a sound device (ExoPlayer's clock follows audio); pause before reading the clock; close the keyboard with Enter (`hideKeyboard` sends Back). `e2e/run.sh` prints screen text and logcat.
- Gradle cache: written by `main`, read by pull requests. Markdown-only or `LICENSE` changes skip builds.
- Held keys cannot be scripted by Maestro: quick bursts stand in, the rest is unit-tested.

## D-032

<a id="d-103"></a><a id="d-139"></a><a id="d-140"></a>

**Live TV page and guide** — 2026-09-23, updated 2026-10-04

- Shared layout (`layoutGuideRow`: clip, trim overlaps, fill gaps) and paging (`useEpgGuide`). Cells carry fractions.
- Source: each channel's short EPG (12 programmes). Gaps come from the XMLTV guide saved for search (D-130, 2 days, no descriptions) by guide id; the short EPG wins over overlaps (issue #229). The grid only uses a guide already downloaded, and starts the download otherwise. Windows start on local half hours, also with 15/45-minute zone offsets (issue #225). A filled programme's description is fetched on opening (`get_simple_data_table`, cached 30 min): saving them would multiply the TV guide's size (issue #248).
- Catch-up (issue #226): channels with `tv_archive` play ended programmes from `timeshift/<user>/<password>/<minutes>/<YYYY-MM-DD:HH-MM>/<id>.<m3u8|ts>`, start in `server_info.timezone` (else UTC). Where the short EPG starts after the window, `get_simple_data_table` is read (a day back). Guides go back a day. A recording (`PlayTarget.catchup`) seeks like a video, saves no progress and is not "watched last". TV: OK plays an ended programme, holding OK plays the current one from its start; elsewhere buttons in the details. `tv_archive_duration` is not checked (issue #247).
- Web/desktop: 3-hour window, Earlier / Now / Later move 1 h, sticky channel column and time header, red now line; categories and guide scroll on their own. 720 px or less: a scrolling page with chips.
- TV: 2-hour window, fixed row height; the focused programme is described above; Select plays. Categories and channels scroll on their own. Down at the last channel stays (`trapFocusDown`); Up from Earlier / Now / Later goes to "Live TV" in the nav. Left from a channel goes to categories (the D-069 exception). Right on a row's last programme moves the window 1 h later; while ahead of now the channel cell is not focusable and Left on the first programme moves 1 h earlier (issue #240).
- TV categories: ↑/↓ move one and keep it centred; Channel +/− move a page.
- The chosen category is `navStore.categoryId`, so it survives the player. Rows are memoized with only their own selection.

## D-033

<a id="d-034"></a>

**Linters, formatters and the dev stack** — 2026-09-23

- ESLint (`js` + `typescript-eslint` recommended, only `react-hooks` `rules-of-hooks` and `exhaustive-deps`, as errors: the Compiler rules flag intended patterns) and Prettier (140 columns, single quotes).
- Python: Ruff (`ruff.toml`). Markdown, YAML and JSON are not formatted.
- Bulk format commits are in `.git-blame-ignore-revs`.
- `npm run dev:all` (`scripts/dev.mjs`) starts panel and web server without extra dependencies, also on Windows; all stop when one exits.

## D-039

<a id="d-173"></a>

**Diagnostics log: on the device, masked, shared by hand** — 2026-09-24, updated 2026-10-11

- `appLog`: 600 lines, older than 3 days dropped, saved across restarts. Records provider requests, library steps, player sources and errors. Nothing leaves the device unless shared (share sheet on TV/phone, save or copy on desktop). No crash or analytics service.
- Masking (`logger.ts`): `appLog.hide()` masks values everywhere (server URL, host, username, password, OpenSubtitles key/account/token). `redact()` also masks every URL host (not localhost, TMDB, OpenSubtitles, GitHub), `key`/`token`/`auth`-like query values, Bearer tokens, e-mail and IPv4 addresses, bare host names. Saved lines are masked again at start and when a value is hidden. Titles and stream ids stay.
- Phone **Get TV log**: a sealed `{ type: 'log' }` remote command over Play on TV (D-061), then shared from the phone.
- Native crashes: `CrashLog.kt` writes them for the next start; each start logs Java heap limit and RAM (`startupLog.ts`).

## D-040

<a id="d-043"></a><a id="d-122"></a><a id="d-153"></a><a id="d-157"></a><a id="d-159"></a><a id="d-160"></a><a id="d-161"></a>

**Home rows, category pages and the app icon** — 2026-09-24, updated 2026-10-07

- Row titles open the category (TV/phone: a category page; web: Movies/Series with that chip).
- TV/phone rows show 10 items plus "See all" when there is more: loading while scrolling stuttered on phones.
- TV Home builds 4 rows, then 2 below the focused row; a row fetches when built.
- Desktop rows load as they scroll; ‹ › hide at the ends; `scroll-padding-inline` makes position 0 the start.
- Top rated rows (after Live TV): of the `TOP_RATED_POOL` (100) newest, the `TOP_RATED_COUNT` (25) best by provider rating, without unrated and 9.95+ (usually one review). No "See all". No trending row: IMDb has no free API, TMDB needs the user's key.
- One icon design (`scripts/render-icons.mjs`) renders every committed PNG; no text, as `APP_NAME` is configurable.

## D-042

<a id="d-100"></a>

**"Skip ahead" with fixed choices instead of Skip Intro** — 2026-09-24, updated 2026-09-28

No intro detection (no provider markers, detection needs a server). Episodes of 10 min or more show **Skip ahead** from 5 to 15 s in (it stays while open) with 30 s, 1, 2, 3 min; pressing again, Back or Esc closes. Same on every app (`SKIP_AHEAD_*`).

## D-045

**Smaller APK** — 2026-09-24

`useLegacyPackaging: true` (compressed native libraries), R8 and resource shrinking: 42.5 MB → about 16 MB. `tv-apk.yml` prints the size breakdown. No per-ABI APKs (many TVs are 32-bit, users would pick a file) and no app bundle (only for Google Play).

## D-046

<a id="d-097"></a><a id="d-155"></a>

**Phone player gestures** — 2026-09-24, updated 2026-10-19

- The player locks to landscape; the navigation bar stays hidden everywhere (D-177); the screen stays on while playing (also TV).
- Tap shows/hides controls; a second tap within 300 ms on the left or right third skips (D-128). The skip circle takes no touches.
- The timeline drags and seeks once on release.
- Vertical slide: left third brightness (window's own, min 1 %, restored on close, kept for the run), right third media volume without the system panel; the middle is for the guide swipe (D-058). 60 % of the height is 0–100 %; top and bottom 8 % are the system's.
- Level bars show with the controls (not with a panel or guide), else while sliding and 1 s after.
- The Audio/Subtitles/Episodes panel has a back arrow and closes on a tap beside it (no Back key on screen). The status bar shows outside the player.

## D-047

<a id="d-085"></a><a id="d-091"></a><a id="d-105"></a><a id="d-108"></a><a id="d-114"></a><a id="d-170"></a>

**Category chips** — 2026-09-24, updated 2026-10-11

- One line on Movies and Series (and narrow Live TV). Overflow: **Show all** opens a full-width box, at most half the screen, scrolling on its own, with **Show less**; picking returns to the line with the chip in view (`ChipBar.tsx`).
- Phones render a page of chips at a time (40 line, 150 box): thousands stalled a Chromecast.
- TV bar: "All", as many as fit (1–3, measured off screen), pinned ‹ › paging, then Show all. ‹ › stay enabled at the ends (a disabled view loses focus).
- TV focus: line and box are one tree, so Show all / less stays mounted and focused. A chip in the box centres the whole box.
- Web: the wheel scrolls the line; row titles sit above the track (`z-index: 1`) so hover room does not take clicks.

## D-049

**Library sort orders** — 2026-09-25, updated 2026-12-25

- Date added (default, newest first), name, release date (each either way), highest rated. Missing values last; ties by title, then year. Only orders the data supports; kept per section until sign-out. Home rows use the default; search is A–Z.
- Date added: newest time among versions (`added`, series `last_modified`). Release: provider date, else year in name. Rating: highest among versions; 0 counts as missing. Movie details show the open version's rating, else the title's; 0 is not shown.
- In SQLite newest first is row order; other orders are row-number tables made on first use (D-135).

## D-050

**Download protection** — 2026-09-25

- Android: AES-encrypted Media3 cache, random key wrapped by a non-exportable Keystore key. Web: AES-GCM chunks (D-024).
- Tied to the account: sign-out deletes downloads (the menu warns), as does another account signing in.
- Play only while the subscription has not expired and the provider was reached within 30 days; a clock set back blocks. At start the account status is asked (10 s): unreachable is offline, rejected signs out.
- Limits: rules run inside the apps ([#231](https://github.com/brunoccst/iptv-player/issues/231)); real protection needs DRM, which Xtream providers do not offer.

## D-052

<a id="d-037"></a>

**APK releases and release signing** — 2026-09-24, updated 2026-09-25

- `tv-apk.yml`: ARM APK (`armeabi-v7a`, `arm64-v8a`) after each push to `main` that changes the app (not Markdown or emulator flows), published as `tv.apk` to `tv-apk`; a newer merge cancels a running build. Version code = run number.
- `scripts/create-signing-key.sh` makes the release key in git-ignored `.signing/` and saves `ANDROID_KEYSTORE_BASE64` / `ANDROID_KEYSTORE_PASSWORD` (`--replace`, `--delete` ask first). `plugins/withReleaseSigning.js` uses it when `ANDROID_KEYSTORE_FILE` is set, else the workflow warns and uses the debug key. Emulator CI uses a throwaway key.
- Back up `.signing/`: a lost key means one uninstall on every device.
- Why: Expo's debug key is public, so anyone could replace the app and read its data.

## D-053

<a id="d-064"></a>

**Kids profiles** — 2026-09-25, updated 2026-09-26

- No age ratings from providers. A Kids profile sees only categories named for kids in several languages (Kids, Kinder, Cartoons, Family, Disney, … unless also Adult, XXX, 18+; `kidsFilter.ts`), or the ones a parent ticked per section (behind the PIN). An untouched section keeps the name rule; an empty choice shows nothing, as does a provider with no kids categories.
- `withKidsFilter` covers categories, channels, guide, lists and search; switching kind drops cached lists.
- Kids account menu only switches profile and closes the app; no "Open in another player".
- Limit: a category filter, not a lock ([#232](https://github.com/brunoccst/iptv-player/issues/232)).

## D-054

**Optional parental PIN** — 2026-09-25

- Account menu → Parental PIN: 4 digits, typed twice, off until set; change or removal needs the current one.
- Asked to open a regular profile from Kids or "Who's watching?" and to manage profiles. Never for opening a Kids profile or switching between regular ones.
- Stored per account, salted and repeatedly hashed; 5 wrong tries lock for a minute. Sign-out removes it (a forgotten PIN costs one sign-in).

## D-055

**My List per profile** — 2026-09-25

A round button in details saves a title; saved ones are a Home row and a page. An entry keeps section, master id, title, year and poster, so it shows without the library. Per profile (500 at most), on the device, in backups; changes show at once and are undone if saving fails.

## D-056

**Backup and restore** — 2026-09-25

- One `.iptvbackup` file: saved sign-in, PIN, per profile progress and My List, and the settings each app lists in `BackupStorages.settingsKeys`. Not library, downloads or log.
- No password, no encryption (D-263). Older encrypted files (PBKDF2-SHA256 100,000 rounds, then XChaCha20-Poly1305) still restore; a wrong password or changed file writes nothing. Files from a newer app version are refused.
- Restore signs in without restarting (`AppContext.reload()`). TV/phone use system pickers; a TV without a file manager cannot ([#233](https://github.com/brunoccst/iptv-player/issues/233)).

## D-057

**Open in another player** — 2026-09-25, updated 2026-09-27

- TV/phone: a button next to Play and in the episode menu sends the original file (else HLS) with `ACTION_VIEW` (`video/*`, title, User-Agent in `headers`, read by MX Player and Just Player). `<queries>` lists players on Android 11+.
- Desktop: **Open in VLC** (found in usual folders and PATH), http(s) only; also offered on a player error.
- Not in a browser, on Kids profiles, or for downloads (encrypted, D-050).
- Progress (issue #234): started for result with `return_result`; MX/Just Player send `position`/`duration` (int ms) and `end_by`, VLC `extra_position`/`extra_duration` (long). Saved like ours. Saved progress is passed as an int `position` (VLC expects long, so starts at 0). Works through the chooser. Desktop VLC resumes and reports over its web interface (D-191).

## D-058

**Guide over the playing channel** — 2026-09-25, updated 2026-09-27

- While live plays, a see-through panel lists the category's channels (first 50, next 3 h) with now and next; video keeps playing. `PlayTarget.categoryId` carries the category from Home or Search.
- TV: ↑ opens, Select switches, Back closes, 6 s idle closes. Phone: swipe up in the middle or Guide button; tap beside it closes. Web/desktop: Guide button or G; a click switches; Escape, click beside or the button close; no auto-hide.

## D-059

**Bundled FFmpeg audio decoders** — 2026-09-26

- Jellyfin's prebuilt `org.jellyfin.media3:media3-ffmpeg-decoder` adds Dolby Digital (Plus), DTS, TrueHD and more; no native build here.
- Device decoders come first (Dolby can reach a soundbar). Account menu → Library & devices → Playback can put FFmpeg first; per device, in backups, not in pairing.
- When the device decoder fails on a title, the player restarts from the same point with FFmpeg first and saves that choice (issue #235).
- Added by `build.gradle` unless `iptvFfmpegAudio=false` or `IPTV_FFMPEG_AUDIO=0`; `tv-apk.yml` has an `ffmpeg_audio` input. The log's start line says if bundled.

## D-060

<a id="d-072"></a><a id="d-162"></a>

**Sign in and sync by QR code** — 2026-09-26, updated 2026-10-07

- TV and desktop show a QR code (sign-in page and Sync with phone); phones scan it with Google's code scanner (no camera permission). Every device shows the code and a signed-out scanner gets the other's sign-in (D-178).
- A signed-out device is signed in with the other's account; same account syncs; another account is refused.
- Merge both ways: profiles by id, else name (phone ids kept); newest progress per title; My List union (removals not recorded). Profile preferences and subtitle settings merge too, in their own `settings` field so an older phone never overwrites other accounts'; the phone wins, watched series and recent channels join by date (D-229).
- Stay local: audio decoder, device language, downloads, Play on TV keys, update choices. Parental PIN: later set or removal wins (D-229).
- Transport, no server: the showing side listens on the home network on a random port; the code holds address, port and a one-time 32-byte key; both ways sealed with XChaCha20-Poly1305, so plain HTTP is fine. Stops after one pairing or when the code closes. Desktop takes the first private IPv4, skipping virtual adapters.
- Limits: same network; the phone needs Play services; no sync after pairing ([#227](https://github.com/brunoccst/iptv-player/issues/227)).

## D-061

**Play on TV from the phone** — 2026-09-26

- After pairing, a TV button sits next to Play (movies, series, each episode menu); the TV plays on its active profile, movies at the same position.
- Each phone gets a random 32-byte key; the TV keeps the last 5 phones, the phone its TV; Keystore storage, outside backups.
- The signed-in TV app listens on the first free port 38127–38131 (`/remote`); the phone tries the saved port, then the range. A changed TV address is found again (D-239).
- Commands are sealed, carry send time; refused: unknown phone, other key, older than 5 min, other account. The TV asks for a profile when none is active. The log command (D-039) uses this.
- Limit: the TV app must be open. No Google Cast (needs a registered receiver and this app anyway).

## D-062

**TV/phone self-update from the GitHub release** — 2026-09-26

- 15 s after start the app reads the `tv-apk` release (GitHub API, no login); `version N` in the notes is the version code (D-052). Newer: "Update now" or "Later" (silences it); account menu → Check for updates always shows it.
- It downloads `tv.apk`, checks GitHub's SHA-256, package, newer version code and same signing key, then opens the Android installer. A different key explains back up → uninstall → install → restore.
- The workflow uploads the APK before the notes. `APP_UPDATE_REPO` is set only by `tv-apk.yml`.

## D-063

<a id="d-067"></a><a id="d-145"></a>

**Content language filter** — 2026-09-26, updated 2026-10-05

- Per profile: any number of languages; a title shows when a version has audio or subtitles in one. None ticked is off. Live TV is not filtered.
- Languages come from names (D-017): providers list no tracks, and per-title `get_vod_info` is impossible at 100,000+ titles.
- A version without a language in its name takes its category's ("SRS | DEUTSCH"); with neither, it always passes (`contentLanguages.ts`, `languageCategoryIds`).
- Tick order is priority (shown as numbers); it decides the starting version and "(best)" (D-087), not which titles show. An older saved single `language` counts until changed.

## D-066

<a id="d-146"></a>

**One episode list per series, across its versions** — 2026-09-26. See D-272, which replaced it.

## D-069

<a id="d-075"></a><a id="d-076"></a><a id="d-149"></a><a id="d-152"></a><a id="d-171"></a>

**TV focus rules** — 2026-09-26, updated 2026-10-11

The owner's rules for the TV app (phones and computers have no D-pad):
- **Left/Right never leave the row** and stop at its ends; only Up/Down change rows. Every horizontal group is a `FocusRow` (trapping `TVFocusGuideView`). `leftOpen` / `rightOpen` let focus out to a column beside it (Live TV guide → categories; series details buttons → episodes).
- **A modal keeps the focus** (details and account menu trap all directions). While details are open, `usePageFocusable` keeps the page behind from taking focus.
- **Closing details returns focus to the opener**, else the registered view highest up, then furthest left. The opener is remembered even when its ref detaches (animated cards re-attach it on style changes). Focus is asked a frame after closing; without a focus event in 250 ms, the first view on screen.
- **Episodes:** Up/Down go to the same button of the episode above or below (`useFocusGrid`); one without a version picker takes them from "…".
- **Focus styles change only drawing** (colour, border, shadow, transform, opacity), never `zIndex` or anything that adds, removes or reorders native views: Fabric re-adds a reordered view, which loses focus to the first focusable (held Right fell to the nav; the phone search box lost its text field). Glow: `boxShadow 0 0 16px 2px` white 50 %; a transparent `elevation` keeps the card above neighbours.

## D-070

**App versions MAJOR.MINOR.PATCH** — 2026-09-26

- MAJOR.MINOR by hand in each app's `package.json` (`X.Y.0`): MAJOR when the user must act (reinstall, sign-in), MINOR for features. PATCH counts builds on `main` (`scripts/app-version.mjs`), so PRs never conflict.
- Android's version code stays the build number the update compares. Release notes start "TV app X.Y.Z" and keep "version N" for older apps. About shows "1.2.3 (build 57)".

## D-071

<a id="d-106"></a>

**Desktop app: the web player in Electron** — 2026-09-26, updated 2026-09-29

- `apps/desktop` shows the bundled web player, with installers: Windows setup wizard (this or all users, any folder), macOS DMG (universal), Linux AppImage and deb. `desktop.yml` publishes fixed names to the `desktop` prerelease after `main` changes.
- Served from `http://127.0.0.1:47831` (secure context for Service Worker and Web Crypto; fixed so storage keeps its origin). The app adds CORS (`*`, no credentials) and the player User-Agent to provider traffic. The player detects it by `window.iptvDesktop`.
- Secrets are encrypted by the system (`safeStorage`), the library is SQLite (D-121).
- English Chromium texts only, strongest compression (~200 MB installed). Tauri is not planned (issue #238, closed: a rewrite, per-system playback, a CORS proxy).
- In a plain browser the web player is for development and tests (D-088). `ci.yml` runs unit and smoke tests.
- Limits: plays what Chromium plays ([#236](https://github.com/brunoccst/iptv-player/issues/236)); not code-signed, so SmartScreen and Gatekeeper ask once.

## D-073

<a id="d-166"></a>

**Desktop in-app updates** — 2026-09-26, updated 2026-10-08

- Windows and AppImage: `electron-updater` with a generic feed on the `desktop` release (installers uploaded before feeds). 15 s after start and from the account menu: "Install now" downloads, checks SHA-512, asks "Restart now" or "When I close". Windows installs silently into the same folder. Progress shows at the top right and in the taskbar.
- macOS (unsigned apps cannot replace themselves) and deb open the download page.
- Why: SmartScreen only asks about files marked as downloaded from the internet; the app's own downloads carry no mark.

## D-074

<a id="d-172"></a>

**Playback errors: ask the provider, say whose problem it is** — 2026-09-27, updated 2026-10-11

- When a stream is not a video or answers an HTTP error, `playback/probe.ts` fetches its first bytes with the player's User-Agent and logs status, type, length, host and start (masked). A recognised answer replaces the message: connections used up, not found, expired or blocked, refused, empty. Desktop reads 64 KB and names codecs it cannot decode.
- Every app falls back to the `server_info` stream server when the portal fails.
- A network error mid-video keeps the position and tries the stream server and HLS with "Reconnecting…"; then a message naming the provider's host, with Try again (focused) and Go back. Desktop: `MEDIA_ERR_NETWORK` gives the same. No automatic retry of the same host (timed-out CDN hosts stay down a while).

## D-077

<a id="d-101"></a><a id="d-102"></a>

**Player buttons and remote keys** — 2026-09-27, updated 2026-10-07

- Bottom row (TV/phone): play/pause, from the beginning (not live), previous episode, −10 s, +10 s, next episode, time; Audio, Subtitles, Episodes on the right open the drawer on their tab (tabs: Audio, Subtitles, Versions, Episodes). Previous/next follow the episode order and save progress. Web/desktop: same buttons, one "Audio, subtitles and version" panel.
- TV: ↓ opens buttons on Play/Pause, ↑ on Back; on live ↑ opens the guide (D-058), ↓ recent channels (D-129). Back or 8 s without a key returns to the video, where ←/→ seek.
- While Skip ahead choices or next-up buttons are up, ←/→ move between them. Media keys (Play/Pause, Play, Pause, ⏪/⏩, Stop to close) always work.

## D-078

<a id="d-083"></a>

**Card and episode menus** — 2026-09-27, updated 2026-09-28

- Hold OK (TV), long touch (phone), right-click / menu key / Shift+F10 (web): Go to details, Mark as (not) watched, Add to / Remove from My List; Continue Watching adds Remove (a movie's progress, or a series' unfinished episodes; finished keep their tag).
- Episode rows show Play, "…" and the version choice. "…" (or the same gestures): watched, Download (or state), Play on <TV>, Open in another player, Cancel.
- Items and labels come from `cardMenuItems` / `episodeMenuItems` (`playback/watched.ts`); each app draws the menu. Web menus open at the pointer and close on Escape, click elsewhere, wheel or resize.

## D-079

<a id="d-041"></a><a id="d-080"></a><a id="d-124"></a>

**Parity: one look and one feature set in every app** — 2026-09-27, updated 2026-10-11

- Every app has every feature unless it does not apply to the device, reached that device's way. Each FEATURES.md section ends with an **Apps:** line; `npm run lint:features` enforces it (⏳ needs an issue). It cannot see features missing from FEATURES.md.
- One look: native screens mirror the web design (no WebView: it would lose native playback and the remote). Colours, fluid sizes and icons are in `shared/design` (a test checks them against web CSS). Focused or hovered cards grow 8 % with ring and glow; rows leave room. Cards keep one size (`min-width: 0`).
- One logic: `createAppHooks` gives both apps the same hooks; each keeps its drawing. Screens are shared through React Native Web (D-193).

## D-081

<a id="d-082"></a><a id="d-104"></a><a id="d-132"></a>

**Watched movies, episodes, seasons and series** — 2026-09-27, updated 2026-10-03

- Watched: any version finished (95 % played, or ≤2 min left on titles over 10 min). The list keeps 1000 entries per profile.
- Tag: an eye at the bottom right of the cover, by the title and on episode stills (a check looked like My List's).
- Marking saves finished progress on the chosen version (1 of 1 s when unknown); unmarking removes every version's progress. Details, season header and episode menu have toggles.
- A card cannot count episodes, so `ProfilePrefs.watchedSeries` notes fully watched series; per device ([#227](https://github.com/brunoccst/iptv-player/issues/227)).

## D-084

**The app in four languages** — 2026-09-27

- English (source, default, dates `en-GB`), `pt-BR`, `de`, `sh-BA` (Serbo-Croatian as in Bosnia: Latin, ijekavian; `bs-Latn-BA`).
- One text set in `shared/i18n`: the English text is the key (`t`, `tn`), so a missing translation shows English. Plural rules are in code (not every TV engine has `Intl.PluralRules`).
- Chosen per profile (account menu → App language, sign-in page, profile picker), saved as device default; before that the device's language. A change redraws the app.
- Not translated: provider data, the log, Android choosers. Desktop main-process dialogs get texts from the page (`setTexts`).
- `lint:i18n` fails on missing, unused or mismatched texts or non-literal or module-load `t`. Translations are not by native speakers.

## D-087

<a id="d-136"></a><a id="d-144"></a><a id="d-148"></a>

**The version, audio and subtitles a title starts with** — 2026-09-27, updated 2026-10-06

- Per profile, subtitles (or Off), audio and version last picked (`ProfilePrefs.playback`). Tracks match per title by language and name, then language, then name; else the player's default. Live keeps what the stream sends.
- Start version (`startingVariant`): the one picked for the title; else one in the profile's first language, in its last-picked quality or highest; else the last version choice (language, then quality); else best; else first.
- "(best)" (`bestVariant`) marks the single top quality (quality, source, HDR); ties: the profile's languages, then app language (ENG, POR, GER, EXYU), else no tag.
- EAR versions show as "ENG (EAR)"; in the profile's languages they are skipped while a plain version in that language exists, and the plain one wins ties.

## D-088

<a id="d-038"></a>

**No server: the apps talk to the provider directly** — 2026-09-24, updated 2026-09-28

- TV, phone and desktop use `createDirectApiClient` (`shared/direct`), always. Types are hand-written (`api/`).
- Everything stays on the device: credentials in secure storage, library and user data in SQLite (D-121). Playback goes to the provider with `APP_PROVIDER_USER_AGENT`, kept by player and downloads.
- Title rules exist once, in TypeScript (D-017, D-133). Tests use a fake with routes (`testing/fakeBackend.ts`, `appContext.replaceApi`); e2e and emulator use the fake panel.
- A plain browser only works with the fake panel (real providers send no CORS headers).
- Why: the owner uses only native and desktop apps; a server doubled every library rule. It was removed (backend, Python normalizer, relay, "My server").
- Consequence: no sync besides pairing ([#227](https://github.com/brunoccst/iptv-player/issues/227)).

## D-090

<a id="d-089"></a>

**Track names** — 2026-09-28, updated 2026-10-27

- A track without a name shows its language in the app language; stream names ("English 5.1", "Forced") stay.
- Hermes has no `Intl.DisplayNames`: `trackLanguages.ts` has about 60 languages (ISO 639-1/2); desktop uses `Intl` for the rest. Code-only names are named too; in "hbs-hrv"/"ms-ind" the second part is more precise. "und" reads "Unknown language".
- A lone unnamed track (empty, code or "Track 1") reads "Default" (restreams often tag "en" whatever is spoken).

## D-092

**Pause when the headphones go away** — 2026-09-28 (issue #83)

- TV/phone: ExoPlayer `setHandleAudioBecomingNoisy`, reported as `pausedByAudioOutput`.
- Desktop: pause when a visible audio output disappears (`devicechange`, `audioOutput.ts`), never on adding one.

## D-093

<a id="d-116"></a><a id="d-118"></a>

**Large libraries on slow TVs** — 2026-09-28, updated 2026-09-29

Hermes has no JIT and a Chromecast is ~9× slower than a PC, so code over every provider name:
- substring check before regex; numbered groups only (Babel slows named ones); split with a character loop; fold and look up each token once; skip `normalize` for ASCII; no array destructuring in hot code.
- Read each distinct name once per update. Title ids (SHA-1) are hashed natively in batches (`Sha1Batch.kt`; non-ASCII in JS, Kotlin gets modified UTF-8). Ids never change (My List and progress use them).
- Yield every 250 ms; log time per step, JS stalls ≥2 s and pages opened (`stallWatch.ts`). `tv-stress` (160k titles) reproduces large providers.

## D-094

<a id="d-095"></a><a id="d-096"></a><a id="d-098"></a><a id="d-099"></a>

**TV pages: the focus in the middle, light grids** — 2026-09-28

- Every TV page keeps the focus in the middle: Home and details scroll to the row; `CenteringScrollView` for grids, Search, My List; My Downloads is a FlatList with `scrollToIndex` (D-275).
- Positions come from layout, not screen measuring (stale during a scroll: two-step scrolls). `TvLines` computes each line's position and scrolls on the key press.
- With `onlyCentering` the view's own D-pad scrolling is off (Android scrolled first, then centred).
- The grid is a ScrollView, not a FlatList (which got a 2 px viewport and froze): 100 more titles within 1.5 screens of the end; only lines within 8 of the focus are mounted, the rest equal-height spacers; lines memoized, window moved in `startTransition`. While lines remain above or below, focus stays in the grid (D-266).
- TV search shows 36 per section and loads more near the end.

## D-110

<a id="d-127"></a>

**Categories shown** — 2026-09-29 (issue #104)

- Avatar menu → Profiles: per section, all checked at first, with "Select all"; per profile, applied on Save.
- Hidden from category bars, lists (a title goes when all versions are hidden), Home rows, Live TV and guide. Not from search, My List or Continue Watching.
- On top of the Kids filter; not offered to Kids profiles.

## D-111

**Automatic subtitles from OpenSubtitles.com** — 2026-09-29 (issue #103)

- Avatar menu → App: on/off, the user's own API key (none built in), optional account, languages in order; secure storage.
- For streamed movies and episodes without subtitles in a preferred language, search by title/year or series/season/episode. First language with a result: human before machine, trusted uploaders, most downloads. Added, turned on, named in a notice; last 40 kept.
- Quota: 5 a day per IP without an account. The notice says quota used, key refused or nothing found.
- TV/phone reload the item with SubRip at the position; desktop converts to WebVTT `<track>`.

## D-115

<a id="d-113"></a>

**Provider lists are streamed, natively on TV and phone** — 2026-09-29, updated 2026-10-04

- Movie, series and channel lists (100+ MB JSON) are never one text: that crashed TVs with `OutOfMemoryError` (issue #109).
- TV/phone: a native thread per list (`ListReader.kt`, `JsonArraySplitter.kt`), following redirects, hands JS batches of whole entries (~500k characters, two waiting at most); non-BMP characters as JSON escapes. Movie and series lists go straight to the database natively (D-135).
- Desktop/browser: `direct/jsonStream.ts`, batches cut at `},{`, yields every 50 ms.
- A non-array reply is read whole; cut-off or HTML gets "not JSON". The TV app asks for the large heap.

## D-119

<a id="d-117"></a><a id="d-142"></a>

**Library progress and feedback** — 2026-09-29, updated 2026-10-05

- While building, updating or offline, a banner floats over Home and Movies/Series with a progress line per kind, covering every step.
- TV/phone Home shows a spinner and "Loading your library…" until the first list answers (Android's spinner keeps moving while JS is busy).
- `library.sync()` answers once "processing" shows, so the first "Refresh library" press shows it.
- A user-started refresh ends with an 8 s message (up to date, N new/changed/removed, or failed); the daily one is silent.

## D-121

<a id="d-120"></a><a id="d-123"></a><a id="d-125"></a><a id="d-126"></a>

**Everything on the device in SQLite** — 2026-09-29, updated 2026-10-03

- TV/phone use Android's SQLite via two generic calls (`LibraryDb.kt`); desktop `node:sqlite` in the main process (`library.db`). No library added. Logic is shared (`sqlLibrary.ts`), tested on Node's SQLite; SQLite 3.9 features only (Android 7).
- Library: per account and kind, a table set per build and a `library` table pointing at the current one; switched in one step, unfinished builds dropped at start. Filtering, search and sort use a narrow table. Start reads only the table of contents.
- Live channels (20,000+) are the same (kind "live"): daily, on "Refresh library" or first use.
- One-off answers are cached as rows (`sqlCatalogCache.ts`): categories 1 day, movie info 7 days, episodes 12 h, programmes 30 min; old copies answer offline; unused 30 days are removed; 15-min memory cache in front.
- User data (profiles, progress, My List, settings, PIN hash) is in `user_data` behind the existing storages, so backup and pairing are unchanged. Sign-in stays in system encrypted storage.
- Without a database (browser, or open fails): the library is a file, newest first, read 2,000 titles a line, with a snapshot of Home's first lists (`listSnapshot.ts`). On TV, values over 4M characters are split under a `#parts:` index (never NUL: Expo passes C strings).

## D-128

<a id="d-150"></a>

**Seeking: presses in a row skip further** — 2026-09-23, updated 2026-10-06

- Presses in one direction under 1 s apart skip 10 s, 30 s, 1, 2, then 5 min (`tapStep`, `SkipStreak`, `remoteSeek.ts`); reverse or a pause restarts at 10 s. The flash shows the total ("+30").
- TV ←/→, ⏪/⏩ (`RemoteSeekController`): first press seeks at once; more move a preview and the video jumps 1 s after the last; a reverse press fine-tunes by 10 s. Holding scrubs faster where the remote reports holds, one seek on release.
- ±10 s buttons, phone double taps, desktop ←/→ skip at once; a held desktop key repeats 10 s.

## D-129

**Channels watched last** — 2026-10-03 (issue #122)

- Per profile, last 20 channels (`recentChannels.ts`), every app; Home's live row lists them, else the first live category.
- TV live: ↓ opens a strip of the last 10, previous focused (one Select goes back); ↑/Back closes, 6 s idle closes, ↓ again reaches the buttons.

## D-130

<a id="d-108"></a>

**Search** — 2026-10-03 (issue #119)

- Movies, series, live channels and not-yet-ended programmes of the next 2 days (issue #248), on now first, 30 at most. Hidden categories are searched (D-110); Kids see only their channels' programmes.
- `xmltv.php` (hundreds of MB) is streamed and filtered to 2 days (`xmltv.ts`, native `XmltvFilter` on TV/phone), saved (kind "guide") after the channel list, daily and when 12 h old. A programme without `stop` ends at the next one's start; a last one is dropped (issue #241).
- The All/Movies/Series/Live TV filter and "Results for …" stay above results on TV and phone.

## D-131

**A series' Play goes on to the next unwatched episode** — 2026-10-03 (issue #133)

`seriesStart`: in progress → "Resume S1:E2"; last-with-progress finished → next unwatched ("Play S1:E5"), else "Resume" the last; none → "Play" the first. The list opens on that season.

## D-133

<a id="d-065"></a><a id="d-156"></a>

**Title grouping in the database** — 2026-10-03, updated 2026-10-07 (issue #134)

- Items go into the database as they arrive; SQL groups them; only unseen names are parsed (D-017). The same rules run in memory (`matching.ts`) for a plain browser.
- Same compact key (no spaces or leading zeros, no prefixes) and year; a year-less item takes its key's year when there is exactly one. An item with a TMDB id groups by id and year (translated titles join only in the same year); one without takes its key's id when there is exactly one, else stands alone. Same name and year with different ids stay apart.
- Similar spellings do not join ([#217](https://github.com/brunoccst/iptv-player/issues/217)).
- A title shows the common spelling and year, best version's poster and quality, highest rating, newest date; versions are read on opening.
- Id: SHA-1 of account, kind, key, year, so My List and progress follow. Several TMDB ids on one key and year: the smallest keeps that id, others add theirs ("-" for none).
- A rename that changes key or year gives a new id (issue #216): saved entries keep their provider stream ids, and after a library change missing ids move to the title holding most of them (`reattach.ts`). Stream ids, not TMDB ids: every item has one and Xtream keeps it across renames.
- `NORMALIZER_RULES` (`libraryCodec.ts`): raising it rebuilds every library once. `NAME_RULES` (`sqlLibrary.ts`): raising it keeps names whose reading cannot differ, so TVs do not reparse all (issue #228).

## D-135

<a id="d-109"></a><a id="d-137"></a><a id="d-138"></a>

**Library updates: only what changed** — 2026-10-04

- No "changes since" at providers: an update (sign-in, library over 24 h old, "Refresh library") downloads both whole lists.
- Fingerprint while saving (native SHA-1 `n1:`, desktop 64-bit `j1:`): equal stops at once.
- Else new items pair with the old; only keys with unpaired items are regrouped, only changed titles rebuilt. ≤20 % changed: swapped into the current library in one transaction (newest first becomes order table `_on1`); more, old format or first build: a new library beside it.
- Other orders are row-number tables made on first use.
- Both kinds build together, taking turns on database steps. Without a database the smaller goes first. Channel list and guide wait; "Refresh library" stops a running guide download and refetches it.
- Leftovers drop in the background, one table per call, never during a build. Names are marked seen daily (`names_seen`).
- SQLite: WAL, `synchronous = NORMAL`, 16 MB cache, helper threads; ids hashed on every core.

## D-141

**Cinema-copy tag on covers** — 2026-10-05 (issue #151)

A title whose versions all have a cinema tag (`LOW_SOURCES`: SCR, TC, TS, CAM; HDTS→TS, HDCAM→CAM) shows the least bad where "4K" goes, before "4K". One better or untagged version: no tag. `MasterCard.lowSource`, computed per page, no rebuild.

## D-143

<a id="d-163"></a>

**Docs every change keeps current** — 2026-10-05, updated 2026-12-25

- [RELEASE-NOTES.md](RELEASE-NOTES.md): a part per app, a `### MAJOR.MINOR` section per version line with **Latest** (one line per noticeable change, newest first, date and decision or issue). PATCH builds share it. `tv-apk.yml` and `desktop.yml` add it under "What's new in X.Y" after the generated first line (the apps read their version from it) and stop without it; `lint:release-notes` checks each app's section.
- [FEATURES.md](FEATURES.md) describes each feature, its **Apps:** line (D-079) and a **Code:** line with the files to read first; `lint:features` checks them.
- A change people see or use updates these in the same PR; tooling, tests and refactors need no note.

## D-147

**Continue watching on the TV home screen (Watch Next)** — 2026-10-06 (issue #165)

- The profile's Continue Watching (up to 10, with position and cover) goes to Android's `WatchNextPrograms` (works with an APK from GitHub). Android TV home shows it ("Play Next"); Google TV does not (only Engage SDK partners, issue #320). "For you" and "Top picks" are catalog partners only.
- JS plans (`tv/watchNext.ts`), native touches only the app's rows (`WatchNext.kt`), without a selection (the provider refuses one without `ACCESS_ALL_EPG_DATA`).
- Synced 10 s after progress changes. The row is not per profile: another profile replaces it, picker and sign-out empty it; a row removed there stays away until watched again.
- Choosing an entry plays the title over its details once that profile is picked; another profile's or a stale one opens Home.

## D-151

<a id="d-068"></a>

**"Who's watching?" every time; no TV sleep mode** — 2026-10-06

- Opening the app asks "Who's watching?" (also after Android closed it); a single profile opens directly. Reloads within a session keep it (`restore({ keepProfile: true })`).
- No sleep mode: TV screensaver and power settings apply; the player keeps the screen on. Don't re-add without asking the owner.

## D-154

**TV colour keys** — 2026-10-07 (issue #180)

Many remotes lack them, so each is a shortcut (`colourKeys.tsx`; the player handles Red, Green, Blue itself). A dot marks the button a key also presses.
- Red: My List for the focused cover or details title, or what is playing.
- Green: player: audio and subtitles; else play the first Continue Watching title over its details.
- Yellow: the nav search box. Blue: on live the guide, else Live TV.

## D-158

<a id="d-164"></a><a id="d-165"></a><a id="d-168"></a><a id="d-169"></a>

**Details in columns on landscape screens** — 2026-10-07, updated 2026-10-08 (issue #186)

- Wider than tall and ≥700 dp/px (TVs, phone sideways, desktop windows live): full screen with the backdrop shaded from the left; else the 850-wide scrolling panel.
- Movie: one column, 2/3 wide: title, Watched tag, buttons, facts, description, version, cast, genres, director, source.
- Series: left 42 % (desktop ≤720 px) with title, buttons, facts, description, version, cast, genres; right: episodes, only the list scrolls under the header and season choice. Rows use the phone layout.
- TV: → from series buttons to episodes, ← back (D-069). `EpisodeRow` is memoized with stable callbacks and `useFocusGrid` refs: keep row props stable.
- Desktop: close button over the right column, Escape closes; under 520 px no episode numbers.

## D-174

**Known issues and planned work are GitHub issues** — 2026-10-11

- Limitations, risks, bugs and tech debt are open issues labelled `known issue`; plans and ideas `enhancement`. Cite as `issue #N`. No list files.
- The former `KNOWN-ISSUES.md` entries are #213–#236 (each names its `KI-…` id).

## D-175

**Connection limit: ask the provider before playing** — 2026-10-12 (issues #242, #218)

- Streams beyond `max_connections` often look like broken video. Before opening a stream (not a download) the player asks `active_cons` and, if full, offers Play anyway (focused) / Go back (`connectionLimit.ts`). Waits 3 s at most; unknown plays.
- Not asked while the app streams and 60 s after (the provider still counts its own stream).
- The desktop preview's second connection runs only when two or more are allowed and the last check left room (unknown keeps it on).

## D-176

**Better copies on My List** — 2026-10-12, series 2026-10-17

- A My List title whose copies are all cinema copies is remembered (`lowSourceSeen`, D-141); once it has a copy without the tag it is an upgrade until the popup closes. Stored, so it survives the app being closed.
- Checked on My List load and after library updates (`recheckQuality`). Titles added already good are never announced; gone titles keep the mark.
- One popup on Home only, with nothing over it. Play starts the preferred non-cinema copy and selects it.
- Series too, by version tags (issue #251): More info only, selecting the better version. Per-episode copies are not tracked (would read every saved series' episodes).

## D-177

**No navigation bar on phones and tablets** — 2026-10-12

- Hidden on every page (tablet taskbars covered covers), with `expo-navigation-bar` (plugin `hidden`, `<NavigationBar hidden />`); a swipe shows it briefly.
- The status bar stays outside the player, content below it.

## D-178

**Every device shows a sync code; camera devices scan** — 2026-10-12

- Phones and tablets run the TV's pairing server, so every app shows a code (sign-in page, beside the form from 760 dp; Sync with another device).
- Scanning is offered when `hasCamera()`, not by device type. The dialog opens on the own code with Scan a code. Only the TV gives a Play on TV key.
- The scanning device's data wins conflicts (D-060). A signed-out scanner gets the showing device's session, credentials, PIN, media, settings and subtitles ('share' mode); older apps answer "not signed in".
- Desktop scans with the webcam (issue #254): `getUserMedia` + jsQR (no BarcodeDetector on Windows), 4 fps. It sends through the main process (no CORS on device servers) only to private IPv4 (`pairingUrl`).

## D-179

**TV: the progress bar takes the focus** — 2026-10-15

- With the buttons open, ↑ reaches the bar (its own `FocusRow`), ↑ again Back, ↓ buttons. Focused it grows, turns white, shows the time; Select plays/pauses.
- ←/→ move a preview (D-180) by `SkipStreak` steps, not `RemoteSeekController` (its scrub bar would unmount the focused bar). A held key repeats every 300 ms (`BAR_REPEAT_MS`).

## D-180

**TV and phone: preview frames on the progress bar** — 2026-10-15

- `FramePreview.kt`: one `MediaMetadataRetriever` on the stream (app User-Agent) returns the key frame near the time, 320 px JPEG. Key frames only: exact frames decode seconds of video.
- It is a second connection: only with one to spare (D-175), released when the preview ends. Not for downloads, HLS or live.
- One request decodes and only the latest waits; late frames are dropped.
- TV: the video jumps `TAP_CHAIN_MS` after the last press, on Select or on blur, so it rebuffers once. Phone: frame follows the finger.

## D-181

**TV rows keep the end cards clear of the screen sides** — 2026-10-15

- Android scrolled just enough to show a card: growth, glow and overscan cut it. TV rows use `scrollsChildToFocus={false}` and `RowReveal` (`rowReveal.ts`), keeping `tvRowInset` (gutter + 24) on both sides, from the last requested offset (the screen one is stale mid-animation). Cards and row titles start at the inset. Phones keep native scrolling.

## D-182

**Every card menu option has an icon** — 2026-10-16

`cardMenuItems` supplies icons on every app: `info`, `eye` / `eyeOff`, `bookmark` / `bookmarkOutline`, `trash`, `close`.

## D-183

**Details: the icon buttons wrap beside Play** — 2026-10-16

Play/Resume stands alone; the icon buttons are a group taking the rest of the width and wrapping inside it (so no icon drops under Play). The outer row does not wrap and top-aligns; both 40 px high.

## D-184

**Guide reminders** — 2026-10-17 (issue #239)

- Saved per profile on the device (`reminders`): channel, title, times; pairing joins lists; ended dropped; 50 at most.
- The running app checks the next one (and every 30 s) and shows it from its start for 10 min; Dismiss or Watch removes it. Popup over any page and the player (focus inside; desktop: the same dialog, D-214, plus a system notification in the background).
- TV: hold OK on a future programme; OK on it tunes, hold OK on the current one starts it over.
- App closed: phone/tablet set a system alarm (D-222), desktop that starts with the computer waits in the tray (D-226), TV shows none.

## D-185

**Split and merge titles by hand** — 2026-10-17 (issue #243)

- Database rules (`title_rules`, per account and kind) after automatic grouping (D-133): `split` gives a stream id its own group (`'s' || sid`, also in its id); `merge` sends every item of a group key (`gk`: name+year or TMDB id+year) to another. Rules never chain (merging moves earlier merges along).
- Keyed by group, so later versions join too. When the provider changes a merged title's key, an update follows the key most of its items have (issue #311, `renamedKeys`); merges that now share a key are dropped; rules are redated and sync (D-223).
- A change regroups only the involved keys without downloading; `rsig` fingerprints the rules. My List and progress follow via item lookup.
- Only with a database. Rules sync and go into backups (D-223).

## D-186

**Automatic sync through the paired TV** — 2026-10-17 (issue #227)

- No sync service (it would need hosting, against D-088): a device that scanned the TV sends a `sync` remote command with media entries at app open, on return, every 10 min (`createAutoSync`, ≤1/min). The TV merges and answers; the sender merges again. TV is the hub (it listens all the time); desktop sends through the main process (`/remote` only).
- Removals are recorded (`direct.removed.<account>`, 180 days) and beat older entries. Profiles keep the latest edit (`updatedAt`). Profile settings sync since each carries a date (D-225).
- Changes refresh screens in place (`refreshMedia`), not `reload()` (closes the player).
- Limits (issue #268): devices sharing no TV/computer don't sync; the hub app must be open on the network. A new TV address is found (D-239); a computer can be a hub (D-240).

## D-187

**Desktop: downloads go on with the window closed** — 2026-10-17 (issue #219)

- Closing with a download running or waiting hides the window (player closed, no background throttling) with a tray icon; the app quits when they end. Quitting leaves them paused.
- The page's downloader stays (no second download/encryption path in the main process).
- N provider streams run N−1 downloads, ≤3, so one stream stays free.
- Storage is the page's; Chromium allows an origin 60 % of the disk; a full disk stops with an error.

## D-188

**TV and phone: names read in the system WebView** — 2026-10-17 (issue #228)

- Reading names on Hermes froze the app for minutes at 100k+, so a hidden WebView (`NameParser.kt`) runs the same code from `assets/name-parser.js` in batches of 2000 (V8 ~70k names/s on desktop).
- Chosen over `javascriptengine` (not on Android 7/8, new dependency) and a Kotlin port (two rule sets). The bundle is checked in; a test fails when stale: rebuild with `build:name-parser` when `parseTitle` changes (with `NAME_RULES`).
- Any failure (30 s, wrong count, …) reads that batch in JS. The WebView goes after a minute idle. Desktop keeps reading in its page.

## D-189

**Desktop: FFmpeg converts what Chromium cannot decode** — 2026-10-17 (issue #236)

- `ffmpeg-static` converts to HLS on the app server (`transcoder.mjs`, `/transcode/`): 4 s fMP4, H.264 (software, ≤1080p, HDR mapped with zscale), stereo AAC. Decodable video and sound are copied.
- Over libmpv (rewrite of player and downloads) and VLC only; cost ~80 MB and a GPL binary (licence shipped), CPU for HEVC.
- When the stream does not load, plays with no decoded sound, or fails with a media error; FFmpeg probes first and converts only what Chromium lacks. Playback stops before FFmpeg opens (one-stream accounts); on failure the original error with Open in VLC (D-074).
- Seeking past the converted part restarts there. One conversion at a time.
- A relay on 127.0.0.1 feeds FFmpeg (the static Linux build crashes on DNS) and adds the User-Agent.
- Tracks, timeline pictures, downloads: D-192; hardware and 4K: D-224. macOS is one universal build (`universal-ffmpeg.mjs`).

## D-190

**Phones show no focus look** — 2026-10-19

`FocusButton`/`IconButton` light up only on TV. On phones Android leaves focus on a button and a touch never moves it, so it would stay lit; phones show the choice with the button variant.

## D-191

**Desktop: progress from VLC through its web interface** — 2026-10-20 (issue #265)

- VLC starts with `--start-time` and its web interface on 127.0.0.1 (free port, random password, `vlc.mjs`); the app reads `status.json` every 3 s.
- The page saves the time after the first answer, each further minute and on close, to the profile that opened it (none if another is active).
- Over VLC's recent-files history (format differs, only written on clean close). VLC without Lua interface changes nothing.

## D-192

**Desktop conversion: every audio track, timeline pictures, downloads** — 2026-10-20 (issue #270)

- Up to 8 audio tracks, each an HLS rendition (`-var_stream_map`); the app writes the main playlist naming languages. One track keeps a plain playlist. Starts with the profile's audio (D-087); a pick survives a re-conversion. Switching is instant at little cost.
- Timeline pictures: one FFmpeg JPEG frame at a time, latest next (`transcoder.frame`); a second connection (needs a spare one, issue #218); downloads need none.
- Downloads: FFmpeg reads them from the page, which decrypts from the Service Worker a chunk at a time (`desktopReads.ts`, `/__offline__/` only) through the relay on 127.0.0.1 behind a random path (issue #213).

## D-193

**Shared screens with React Native Web** — 2026-10-20 (issue #237)

`packages/screens` holds screens written once in React Native; the web player maps `react-native` to `react-native-web`. Started as a My List trial, then the owner chose to share as much as possible (D-194). Cost measured: a 95 kB chunk and a slower cold open (430–480 vs 110–150 ms).

## D-194

**Shared screens: one card for every app, the app brings a host** — 2026-10-23 (issue #237)

- Screens move to `packages/screens` one at a time; the TV's building blocks (theme, icons, focus, rows, centring scroll view, cover card) live in `screens/src/ui`, re-exported at old TV paths.
- Each app gives a `ScreenHost` (`setScreenHost`, `ScreenHostProvider` in tests): stores, how details open, the scrolling page, title menus, TV colour keys. `TitleCard` is every app's cover.
- Desktop: `X.web.tsx` replaces `X.tsx` (`resolve.extensions`), so no react-native-svg. Vite defines `global` as `globalThis` (React Native Web animations need it).

## D-195

**Shared Movies and Series: one grid, three ways to scroll** — 2026-10-23 (issue #237)

`BrowseScreen` and `TitleGrid`: TV mounts lines near the focus (D-094), phone a list, desktop every line in the window's scroll, loading at the host's `EndSensor` (a React Native Web list would scroll in its own box). Host gives the chosen category and stores; desktop Movies, Series, My List load as their own chunk.

## D-196

**Shared Search** — 2026-10-23 (issue #237)

`SearchScreen`; host gives the nav's text (TV: Enter), channel and programme search, `play`. TV/phone keep title and filter above scrolling results; desktop scrolls the whole page. Grids load more per platform (TV near the end, desktop `EndSensor`, phone "More results").

## D-197

**Shared Home** — 2026-10-23 (issue #237)

- `HomeScreen`, with `Row` and `Gradient`; desktop has CSS `Gradient.web.tsx` and the hero trailer (`Trailer.web.tsx`, D-025).
- Rows end in "See all"; desktop shows 30 titles (TV/phone 10) and keeps arrows on hover (D-040).
- Rows build a few at a time (TV near the focus, desktop `EndSensor`, phone list). Host gives `openSection` and `setScrolled`. Desktop Home ships with the app (first page).

## D-198

**Shared My Downloads** — 2026-10-23 (issue #237)

`DownloadsScreen`; each app keeps its downloader, the host maps records to `DownloadEntry`. Desktop shows the saved poster first (offline) and passes notes. `IconButton` and `ColourDot` are shared.

## D-199

**Shared sign-in** — 2026-10-23 (issue #237)

`LoginScreen` with `Field`; host `signIn` gives app name, password note, language choice, restore, and where pairing works the code and camera scan. A plain browser gets neither note nor device card.

## D-200

**Shared profiles** — 2026-10-23 (issue #237)

`ProfilesScreen` (picker and editor); host `profiles` gives PIN prompt, Kids categories, language dialogs, sign out (asks with downloads). Desktop Escape closes the RN `Modal` from a capture-phase window listener (text fields keep key presses from bubbling).

## D-201

**Shared Live TV** — 2026-10-23 (issue #237)

`LiveScreen` with `focusGrid`; host adds `stores.epg`, reminders, descriptions, TV remote keys and Up-to-nav target; desktop `allowReminders` asks for notifications once. Desktop page is window height; narrow gets the phone layout.

## D-202

**Shared details** — 2026-10-23 (issue #237)

`DetailsScreen`; host `details` gives close, the reload revision and app-only buttons (D-203). Desktop: in its own dialog (Escape, click beside, close button), two columns by D-158's rule, native drop-downs (`Select.web.tsx`).

## D-203

**Shared details buttons** — 2026-10-23 (issue #237)

- Download, Play on TV, another player and Split or merge are drawn by the shared screen; the host gives hooks (`useDownload`, `usePlayOnTv`, `useExternalPlayer`, `replace`), also used by the episode "…" menu.
- Split or merge: host's `Menu` then a RN `Modal` picker; desktop Escape closes only the picker.
- The progress ring has a `.web.tsx` SVG twin.

## D-204

**Shared dialogs** — 2026-10-23 (issue #237)

- Better quality, Kids categories and Categories shown share one `Dialog` frame (RN `Modal`); hosts add hooks; TV hides the quality dialog during an update prompt (`visible`).
- Desktop Escape closes only the top dialog (stack, capture phase). Category rows are `CheckRow` with both `aria-checked` and `accessibilityState` (RN Web reads the former).

## D-205

**Shared language and subtitle settings** — 2026-10-23 (issue #237)

Content language (D-063) and subtitles (D-111) are shared dialogs, TV look everywhere (ordered "✓ 1." buttons, On/Off button). Host: `useLanguageSettings`, `subtitles`.

## D-206

**Shared About and app language** — 2026-10-23 (issue #237)

Shared dialogs; host `about` gives each app's rows and `checkForUpdates`; language uses `signIn.chooseLanguage`. About's title is the app name, labelled "About" for screen readers.

## D-207

**Shared account menu** — 2026-10-24 (issue #237)

`AccountMenu` opens the shared dialogs; the app keeps open/group state (TV: nav store so Back leaves a group first) and gives only what differs in `account` (PIN, backup, sync, Playback, Log, Close the app). Desktop: a see-through layer closes it on any click beside, Escape too, focus back to the avatar.

## D-208

**Shared top nav** — 2026-10-24 (issue #237)

`TopNav`; the app passes page, search text, solid bar and menu state. Desktop: `position: fixed`, `banner` with `navigation` "Main" (a `header` role would make it a heading), `aria-current`, `aria-expanded`. `--nav-height` in CSS matches the bar (68, or 104 at ≤720 px).

## D-209

**Shared guide over the playing channel** — 2026-10-24 (issue #237)

`GuideOverlay` (D-058); the player stays per app (ExoPlayer vs `<video>`), shared parts move around it. TV/phone auto-close after 6 s; desktop only on Escape, click beside or button; a `complementary` region "Guide" with the playing channel focused.

## D-210

**Shared player panel** — 2026-10-24 (issue #237)

`QuickDrawer` replaces the desktop's tracks menu and episode drawer. Apps list tracks as `TrackOption` (ExoPlayer; hls.js and video element); picks save as the profile's choice (D-087). Desktop: dialog with back arrow, click beside or Escape closes.

## D-211

**Shared next-episode card** — 2026-10-24 (issue #237)

`NextUp`; apps keep the countdown and Play Now. Desktop: polite status (announced without focus).

## D-212

**Shared Skip ahead button** — 2026-10-24 (issue #237)

`SkipAhead`; apps keep when it shows, seek and closing. `FocusButton` has `expanded` for the desktop.

## D-213

**Shared player top bar** — 2026-10-24 (issue #237)

`PlayerHeader` (back, title, subtitle with "Downloaded", LIVE). TV back arrow focusable only while buttons are open; desktop title is a level-2 heading; e2e uses `player-title`, `player-subtitle`, `player-live`.

## D-214

**Shared guide reminder dialog** — 2026-10-24 (issue #237)

The TV's `ReminderDialog` on every app, Escape dismisses. Watch: TV replaces an open player (Back returns to the page), desktop plays over the page; desktop keeps its background system notification.

## D-215

**Shared library banner and refresh notice** — 2026-10-24 (issue #237)

`LibraryBanner`; each app watches the library itself and passes `processing`. Desktop only passes `onRefresh` (empty-library hint), floats them `fixed` and keeps the notice's Close button.

## D-216

**Shared backup dialog** — 2026-10-24 (issue #237)

`BackupDialog`: `backup` (TV menu), `restore` (sign-in), `both` (desktop menu). `ScreenHost.backup` places files: TV system pickers and data reload, desktop download and file chooser and page reload; each app writes what a backup holds.

## D-217

**Shared player buttons** — 2026-10-24 (issue #237)

`PlayerControls`; desktop adds mute/volume (`volume`) and fullscreen (`trailing`), and its Audio and Subtitles buttons open their own tab. TV: focusable only while open, Play focused first.

## D-218

**Shared progress bar** — 2026-10-24 (issue #237)

`TimelineRail` draws rail, parts, thumb, time and preview (kept inside the bar). Input stays per app (TV keys, phone drag, desktop mouse with its own frame grabber).

## D-219

**Shared parental PIN keypad** — 2026-10-24 (issue #237)

`PinPad` / `usePinGate` / `PinSettings` (current first, new typed twice) on every app. Desktop keyboard digits and Backspace work; 4 digits submit.

## D-220

**Shared log view** — 2026-10-24 (issue #237)

`LogView`: notes, send buttons, Clear log, last 150 lines coloured by level. Sending stays per device (share sheet and Get TV log; desktop save or copy).

## D-221

**Shared card menu** — 2026-10-24 (issue #237)

The TV's centred panel on every app (`CardMenu`, owner's choice). Apps only say how a card opens it (`MenuTrigger`: hold OK, long touch, right-click). Escape closes.

## D-222

**Phone: guide reminders as system alarms** — 2026-10-24 (issue #263)

- Every profile's reminders go to Android (`ReminderAlarms.kt`, `reminderAlarms.ts`) on every change: one alarm per programme, notification "Starting now: …" (with profiles when several), words translated beforehand (no JS at alarm time).
- Exact when allowed, else within a minute; kept natively, reset after restart or update; removal cancels. Notification permission is asked once per run while reminders exist.
- In the foreground the popup shows instead; tapping opens the app. Not on TV (alarm opens the app, D-238) or desktop (tray, D-226).

## D-223

**Title splits and merges sync and back up** — 2026-10-24 (issue #267)

- A record beside `title_rules` (`direct.titleRules.<account>`) dates each rule; undone ones stay 180 days. Pairing, auto sync and backups carry it (keys are identical across devices); per rule the later wins.
- A differing record is applied on list read (≤ every 10 s, not during updates): `replaceRules`, regrouping only touched titles; merges oldest first, so no chains. Pre-record rules seed it; a followed key (D-185) is redated.

## D-224

**Desktop: hardware H.264 encoders for conversions** — 2026-10-24 (issue #274)

- NVIDIA `h264_nvenc`, Intel `h264_qsv`, AMD `h264_amf`, Apple `h264_videotoolbox` up to 2160 lines; else libx264 ≤1080.
- Picked once per run by converting a 1 s test picture (≤10 s each). One that fails a real video is dropped and restarted in software. The log names it.
- IDR at every 4 s segment; 8-bit `nv12`, HDR mapped first. FFmpeg's `-filters`/`-encoders` print on stdout: read both outputs.
- Hardware encoders are untested here (no GPU).

## D-225

**Profile settings carry dates and sync automatically** — 2026-10-24 (issue #268)

- `changedAt` per preference; auto sync (D-186) carries them, the later wins; kids and hidden categories per section; lists join.
- Undated values: the sender wins (D-060), dated beats undated; pairing uses the same merge. Device settings stay local.

## D-226

**Desktop: start with the computer, in the tray** — 2026-10-24 (issue #309)

- Account menu → App (off by default): the system starts it `--hidden` with the tray icon (D-187), so reminders notify. Closing goes to the tray; Quit ends it.
- Windows/macOS login items; Linux XDG autostart (the AppImage if present); choice in `start-with-system.txt`.
- Over a separate process: the hidden page already runs reminders and downloads (cost: its memory; it stops playing). Clicking a notification shows the window (`iptv:show`).
- Login items are untested on real Windows/macOS.

## D-227

**"Provider unavailable" apart from "offline"** — 2026-10-25

A down provider often still answers (HTML error page or HTTP error): that is `ApiError` status 502; no answer at all is status 0; both code `provider_unavailable`. An unconfirmed account is offline, with `providerDown` when it answered ("Your IPTV provider is unavailable right now"). The system's network state is not asked.

## D-228

**Changing the provider sign-in keeps the account** — 2026-10-25

- Account menu → IPTV account changes server, username or password (`updateCredentials`, checked first) keeping the account id, so data stays and the library syncs from the new address. Signing out and in makes another account.
- Password hidden until Show; read from encrypted storage only while open. Not for Kids.
- The change reaches other devices: the sign-in has `changedAt`; pairing and auto sync send it sealed; the later wins, undated never replaces; the receiver reloads.

## D-229

**Joined lists and the parental PIN sync by date** — 2026-10-25

- Undated joined lists undid removals. Each profile keeps `listChangedAt` (watched-series mark, reminder: when set or removed; recent channel: last watched; `listDates.ts`). On merge the later change wins per entry; undated counts as earliest; neither dated joins as before. Recent channels: newest first, 20 at most. Dates live: removals 180 days, reminders a day past start, channels while listed.
- PIN has `changedAt`; removal keeps only the date. Auto sync and pairing use `newerPin`: the later wins; an undated PIN only goes to a device that never had one. Only the salted hash travels; `pin.refresh` rereads it after sync.
- Subtitle settings are still undated (move only by scan). Dates are each device's clock.

## D-230

**Offline warning on every page, with the provider's own words** — 2026-10-25

- `ConnectionBanner` at the bottom of every page but the player and TV details (alert icon for the provider, offline icon for no network); the library banner hides while it shows.
- A provider's short HTML error page (stripped, ≤300 chars, `pageText`) travels on the `ApiError` and shows as "Your provider says: …" with a pointer to IPTV account (D-228); the log shows the words. Not interpreted: panels use one page for blocked, moved or off.

## D-231

**Long dialog lists take the room left, not a shrunk size** — 2026-10-26

- A list sized to content did not shrink on Android TV and pushed Save off screen. Such dialogs pass `tall` to `Dialog` (fixed 92 % height, list `flex: 1`).
- They are ScrollViews: a FlatList with `flex: 1` got no height on Android TV (issue #330).

## D-232

**One Save and Cancel footer for every dialog that changes something** — 2026-10-26

- `DialogActions`: Save (primary), Cancel (ghost); extra buttons before Save. Save keeps the draft; Cancel, Back, Escape drop it (content language and Start with the computer too).
- Instant picks (App language, merge picker) have only Cancel; view-only dialogs keep Close. Placement: D-233.

## D-233

**Save and Cancel in a column on the right of the dialog** — 2026-10-27

- On TV Right reaches Save without walking the list. From 600 px wide a 180 px column holds Save, Cancel, extras; narrower keeps the bottom row, as do the profile editor and backup box.
- TV: the column is a full-height `TVFocusGuideView` (`autoFocus`), Save first; the content has one too, so Left returns to the last row. This is where Right leaves a row on purpose.

## D-234

**New seasons of watched series** — 2026-10-27

- Watched: an episode has progress or it is marked (not My List). `seasonsSeen` keeps the newest season per series; the first read only notes it; a later higher number is announced until the popup closes. A profile with progress in it is not told; sync keeps the higher.
- Newest = highest season with episodes among versions in the profile's content languages (D-063).
- Read on profile open and after library updates, one series at a time through saved details (12 h). The list's last-changed date changes on any edit, so it cannot detect seasons.
- Popup on Home, after D-176's, More info only.

## D-235

**Quality tags and upgrades in the profile's languages** — 2026-10-27

- With languages chosen, cover tags (4K, cinema tags) and the better-copy popup use only versions in them (audio/subtitles, or no language in a category of one). A title with none is tagged from all on covers.
- Lists compute tags per `language`/`languageCategoryIds` (`coverQuality`); stored `best` stays all-versions; details show every tag.
- My List: `quality.inLanguages` null when none, then never announced; a language change rereads.

## D-236

**Desktop conversions keep subtitles; MKV read first** — 2026-10-28

- Text subtitles (SRT, ASS, WebVTT, MP4 text; ≤16) are written by the same FFmpeg as one growing WebVTT (its HLS writer cannot: refuses subtitle-only, crashes with fMP4). PGS/DVD stay out.
- The app writes the main playlist whenever there are subtitles or several audio tracks; subtitle playlists mirror video segments, one behind until the end, cut by cue start (`transcoder.mjs`). Negative cues are dropped.
- A copied video starts at the key frame (`-noaccurate_seek -copyts`), reported by a one-frame `framecrc` as `startTime` (fMP4 cannot tell).
- Desktop probes every MKV before playing (~1 s): audio to convert, several tracks or text subtitles convert from the start, copying video when decodable (`conversionNeeded`).

## D-237

**An X closes every dialog, except on TV** — 2026-10-28

`Dialog` draws `DialogClose` (same `onClose` as Cancel/Back/Escape) on desktop and phone; buttons stay. Not on TV: Back closes, and an X would be an extra D-pad stop above the content.

## D-238

**TV: a reminder opens the app** — 2026-10-31 (issue #309)

- TV launchers hide notifications, so a TV alarm (same as D-222) starts the app, which shows the popup; needs "Display over other apps", else it notifies.
- Asked on Live TV once per run while reminders exist (`OpenOnReminderPrompt.tsx`, **Open settings**); not on Home. A TV without that screen logs it.
- "Who's watching?" first; the popup shows after, within 10 min.

## D-239

**Finding a TV that got a new address** — 2026-10-31 (issue #268)

When the saved address does not answer, `sendRemoteCommand` tries the other addresses of its /24 (private IPv4, nearest first, saved port and range start, 32 at a time, 1 s each); only the paired TV can open the sealed command. A failed search is not repeated for 30 min. No mDNS (native code, permissions; routers keep the /24); another /24 needs a new scan.

## D-240

**The computer is a sync hub too** — 2026-10-31 (issue #268)

- The signed-in desktop listens on `/remote` (`remoteServer.mjs`), also in the tray; answers `sync` only (not play or log), keeps 5 phone keys. A scan of it gives a `kind: 'computer'` key; phones keep one TV and one computer and sync both. Play on TV and TV log go to the TV.
- A signed-out computer gives no key until scanned again. Risk: phone apps older than 3.1 take a 3.1 computer for their TV (they update themselves).

## D-241

**npm overrides for deprecated build packages; Expo 58 and Jest 30** — 2026-10-31, updated 2026-12-23 (issue #215)

- `overrides`: `@react-native-tvos/config-tv` glob 13, uuid 11 (flat, npm drops nested), `test-exclude` 8, jsdom 30 under `jest-environment-jsdom`. One notice remains: glob 13 is itself deprecated.
- Expo 58 made `File.write` async; the TV uses `writeSync` (values must be on disk when `setItem` returns).
- Strict RN types (`ViewInstance`, …) keep tvOS additions; `nextFocusUp` is typed number, so views go through `nextFocus()`.

## D-242

**Home first, then the daily library update** — 2026-11-15

- With 170 hidden and 80 hinted categories and 98,000 titles, counts took 12–26 s as text searches. Lists look long category lists up in `_c` (hidden: as many rows as `ncat`) and `_i` (hints), read once into a set (860 → 60 ms). Pre-D-133 libraries keep the text search.
- A library over 24 h old updates only after the first list answered, at most 20 s (`LIBRARY_UPDATE_DELAY_MS`); no library or Refresh library starts at once.
- The TV database reads on two threads (`LibraryDb.kt`). The update still downloads both full lists (no "what changed").

## D-243

**Lists read small lookups, not the whole library** — 2026-11-15

- Lists read whole tables (~100 MB from TV storage each). Added `_h` (title by categories of its language-less versions), an index on `_c(m)` and on titles' `langs`; counts read the index. Built with `_c`; older libraries make them once (`filtersOf`); updates keep them.
- A count is computed once per library state and filter, shared by concurrent lists, kept in `list_counts` across starts.
- The Log reports lookup build time and slow lists' page and count times.

## D-244

**A profile's titles worked out once** — 2026-11-15

- The titles a profile's hidden, hinted and language filters leave are worked out once into `_v` (slot `f`); lists read one row per title (`EXISTS`, so a page stops early). `list_visible` names each slot by library state and filter.
- Four slots per library (Home/Movies share, search, two profiles), oldest replaced; gone libraries' data deleted on open. First-eight-lists: 660 → 24 ms. Pre-D-133 libraries filter per list.

## D-245

**Continue Watching offers the next episode** — 2026-11-21

- One card per series, from the last watched episode. Entries under 30 s are passed over; a finished episode holds the place as `upNext` and the first unfinished later episode shows (`upNextEpisode`, from saved `seriesDetails`, the finished episode's own version); none: the series leaves.
- Removing such a card puts the finished id in `upNextHidden` (≤50, synced); another episode brings the series back. Marking watched (D-081) also makes the card.
- TV Play Next (D-147) keeps in-progress titles only (issue #350).

## D-246

**Continue Watching groups a title's versions** — 2026-11-22

The row groups by library title (`masterId`, else provider id; `continueTitleKey`): the last watched version holds the place, removing clears all versions. Next episode from that version, but episodes finished in another version count (season and episode number).

## D-247

**TV: Right from a dialog's tabs reaches Save, Left comes back to them** — 2026-11-22

- Beside the Save column, a dialog's `FocusRow`s let Right leave their end (tabs, subtitle languages, password row); Left still stops.
- Left from the column returns to the tab if a tab (`Chip`) was focused since a list row or button (`CheckRow`, `FocusButton`), else to the last row; text fields do not change it. TV side-column layout only (`dialogFocus.ts`); destinations sent only on change.

## D-248

**Back goes Home before leaving the app** — 2026-11-22

- TV/phone: Back on a nav page goes Home (`goSection('home')`, category and search cleared); only on Home does Android exit. Menus, dialogs, details and player close first. Home's Play takes TV focus.
- Desktop Back walks window history (D-025) and never closes the app.

## D-249

**One rules file for every AI coding tool** — 2026-11-24

`AGENTS.md` at the root (read by convention by Codex, Cursor, Copilot, …). `CLAUDE.md` imports it; `.github/copilot-instructions.md` and `.cursor/rules/agents.mdc` point to it, so there is one copy. It also records what was only in chat (PRs only, Bruno merges, settled product rules, TV focus rules).

## D-250

**Faster CI: emulator flows side by side, cached downloads** — 2026-11-24 (issue #360)

- `tv-app.yml`: one `build` job, then three `maestro` jobs with own emulators: `tv-1` (01, offline, fresh sign-in; 02 plays what 01 downloaded), `tv-2` (hold Right), `phone` (`e2e/run.sh` takes the names).
- TV unit tests run in `ci.yml` only; unit-test-only and unused-script changes skip the workflow. Emulator jobs skip disk clean-up (D-030).
- `ci.yml` caches Chromium per Playwright version (no `--with-deps`, 5 min saved); the fake panel's videos until `generate_media.py` changes. No test was removed.

## D-251

**A broken build can still update itself** — 2026-11-26

- Desktop: `main.mjs` imports only Electron and `import()`s `app.mjs`; on failure `rescue.mjs` offers **Update now** (Windows, AppImage), **Download from GitHub**, **Close**, in the language saved in `rescue-texts.json`.
- FFmpeg loads on demand. `test/packaging.test.mjs` checks every imported file is packaged. CI starts the packaged Linux app (`smoke.mjs`, `rescue.mjs` with `IPTV_DESKTOP_FORCE_START_ERROR`).
- TV/phone: guarded `require` and root boundary show `StartFailedScreen` (only TvMedia, `fetch`, `t()`); crashes before JavaScript cannot show it (known issue).

## D-252

**Channel overlay in two levels: slim list, then the channel's programme** — 2026-12-13

- Level 1: a quarter-width list (number, logo, name, on now, progress). OK (TV →) opens level 2 beside it: the channel's programme from a day back (with recordings, issue #226) or 3 h, to about a day ahead, with day headings.
- OK on the current programme switches; on a past recorded one plays it (`catchupTarget`). ← / Back / Escape return to the list on that channel; again closes. Under 720 px level 2 replaces the list with a back arrow.
- Only channels around the playing one are drawn and loaded: blocks of 20 (`OVERLAY_CHUNK`), 20 each side; more within 5 rows of an end. Names come from the whole category list, so a far-down playing channel is focused (issue #339); undrawn rows are fixed-height space.

## D-253

**Channel overlay: OK plays, → programme, ← categories** — 2026-12-13

- OK (tap, click) on a channel plays it, guide or not. → (TV) or a › button (phone, desktop) opens or closes its programme.
- ← on a channel (TV) or the category name ☰ opens the live categories; OK shows that category, focus on its first (or the playing) channel.
- ← on a programme or → on a category returns to the list; Back/Escape close programme or categories first. The remote's ←/→ do this only while a channel row has focus.

## D-254

**Profile pictures: original art, kept in `avatarKey`** — 2026-12-13

- Eight flat-shape pictures (fox, panda, cat, frog, lion, owl, robot, dinosaur), own art, data in `avatarPictures.ts`, drawn by `PictureArt` inside `ProfileAvatar`.
- The id is saved in `avatarKey` (no change to sync or backups). A colour or unknown value shows colour and initial; picking a colour clears the picture; **No picture** keeps the colour.

## D-255

**Standby or leaving the app stops the player, in the native view** — 2026-12-23 (issue #336)

- `TvPlayerView` watches `onStop` and `ACTION_SCREEN_OFF` (not `onPause` or JS background state: those fire while still on screen).
- `ExoPlayer.stop()`, so no buffering holds a provider connection; native because React may not apply props when stopped. Playing again re-prepares.
- `onStandby`: player paused and place saved; Live preview shows "Press OK". No auto-resume, no idle timer; downloads untouched.

## D-256

**Picture in picture: the native video view fills the small window** — 2026-12-23 (issue #335)

- Phones only (TV launchers handle it poorly), on leaving while full-screen playing; on by default, per device. Desktop has a button.
- React Native stops drawing while paused, so `PictureInPicture.kt` moves the video view on top of the activity while in the window.
- Android 12+ `setAutoEnterEnabled`; 8–11 `OnUserLeavesActivity`. Play/pause handled natively; closing stops the player (D-255).
- JS timers stand still: progress is saved from player events; next episode does not start.

## D-257

**Favorite channels: one toggle for every app, removals sync** — 2026-12-23 (issue #337)

- `toggleFavoriteLiveChannel`; TV Red key, other apps ♡ (TV gets no new D-pad stop; the overlay handles Red itself).
- The overlay reads favorite ids when Favorites is chosen (a removed row would take focus) and offers it only when not empty.
- Sync merges per channel with dates (D-229).

## D-258

**TV home screen row: next episode after a finished one** — 2026-12-23 (issue #350)

- Play Next (D-147) shows next-episode places like Home (D-245), as Android's "next" type, from saved episode lists only (no provider requests).
- Row id: profile, kind, finished item, episode; three-part ids still open. A chosen next episode plays what Home would offer, from the start.

## D-259

**Load timings in the Log** — 2026-12-23

Logged: a saved list's provider, parse and write time (`ListReader.kt`); "read N new names" split into find, read, mark; database calls that waited ≥10 ms (`dbWaits`, around updates; not SQLite lock waits); Home once per opening when its first row has titles.

## D-260

**Home stays fast after a library update** — 2026-12-23

- Counts and visible titles go by a content version (`library.ver`), new only when titles change.
- An update that changed titles recomputes the filtered lists asked for since start (≤16 a section) before saying done.
- The API reports update start (`onUpdateStarted`) so the delayed daily update (D-242) is watched; an unchanged update says `unchanged` and rows stay (quality and seasons still checked).

## D-261

**The new-seasons check waits for Home and asks one series at a time** — 2026-12-23

It started with the profile and hit HTTP 503 (45 requests in 4 s). Now it starts when the first list answers (`homeGate.ts`, ≤20 s) and asks one version at a time. Details and player keep three, Continue Watching all at once (D-245).

## D-262

**An update saves only the changed entries (TV, phone)** — 2026-12-23

- `ListReader.kt` reads the last items' 64-bit hashes; unchanged entries are only paired (`_x`), others saved (`_r`), gone rows noted (`_n`). `sqlLibrary` restores unchanged entries of changed titles, so grouping is identical; a mostly new library restores all first.
- Removals only when the list ended properly; a failed download keeps the library. Pairs against a changed library (`library.ver`) are refused.
- No Kotlin unit test (`10-refresh.yaml`); desktop saves whole lists.

## D-263

**Backups are not encrypted** — 2026-12-23 (Bruno: it took too long and needs no password)

- PBKDF2 took ~80 s on the TV. Same contents, IPTV sign-in included (Bruno's choice), in plain text; the box says keep it private.
- Version 2: `data` is the JSON as a string (so version 1 apps report "newer version"); damaged contents are refused before writing. Version 1 files still restore (password, slow). QR sync stays encrypted (D-060).

## D-264

**Each list is downloaded and saved on two threads (TV, phone)** — 2026-12-23

- One thread reads and batches, `SecondThread.kt` parses, compares, writes in order; ≤2 batches wait; the saved library is read meanwhile. An error on either fails the list; only a whole list gets "end" (D-262). Background priority.
- One hash per entry (compare and fingerprint "n2:"). `_x` pairs are still written. The Log times splitting, waiting, reading and hashing.

## D-265

**An update reads the last library's hashes, not its items (TV, phone)** — 2026-12-23

- Keys are in `_sum2` (row id + 64-bit key), filled before the first paired update; native fills missing ones in one transaction. Triggers on `_i` remove a key with its item (SQLite reuses row ids; also for older builds).
- A new library fills it on the next refresh. Another hash or field list needs another table name (`sqlLibrary.ts`, `LibraryDb.kt`).

## D-266

**TV grid: a held key waits for lines instead of skipping them** — 2026-12-23

- No line stays mounted far from the focus (the first card asks for focus only until the focus has been on the lines); `trapFocusDown` like `trapFocusUp`. Otherwise held Up jumped to line 0 (a FlatList would do the same).
- A move of more than one line warns in the Log (`focus`). Live TV's list: D-269.

## D-267

**TV grid: a held key moves about 7 rows a second** — 2026-12-23

`HeldKeyView` drops repeated ↑/↓ under 130 ms (native: focus moves before JS), only around `TvLines` (the remote repeats every 50 ms).

## D-268

**Hold OK makes a channel a favorite on TV** — 2026-12-23 (Chromecast has no colour keys)

`Pressable` `onLongPress` (no press on release) on Live TV page and overlay rows; no new D-pad stop; a removed favorite's replacement gets focus; a hint line says so.

## D-269

**TV Live TV: a held key stays in the channel list** — 2026-12-23 (issue #386)

`trapFocusDown` while channels remain below; nothing stays mounted far from focus; `CenteringScrollView onlyCentering` (Android's own D-pad scrolling focused the list itself); window capped to the list length. Lesson: a self-scrolling RN ScrollView can steal focus on Android TV.

## D-270

**A TV without a file picker syncs with a phone instead of backing up** — 2026-12-23 (Chromecast)

- `canPickFiles` false when the system pickers have no real app: Back up data offers **Sync with another device**, sign-in hides Restore. TV playback settings are not synced; nothing is saved to Downloads (unreadable after reinstall).
- Backup/restore buttons are dialog `actions` (inside a ScrollView they were cut).

## D-271

**A page picked in the top nav leaves the focus there** — 2026-12-23

- `openedFromNav` is true after a nav link: Home's Play, grid's first card and My List/Downloads take focus only when false (`useTakesFocus`). A chip or sort change rebuilds and takes focus; My List/Downloads also take it when the first item disappears.
- `HeldKeyView` does not clip children (focused card top).

## D-272

**A series opens one version and one season** — 2026-12-23 (One Piece froze the TV 37 s)

- Replaces D-066. Details and player load only the open version (picked since start, else newest progress's, else D-087); changing season loads nothing.
- Other versions' progress counts by title, season and episode number; within a version by ids only. "Not watched" clears all versions. Next/previous and drawer stay in the version; series watched and cover tag follow it.
- Limit: an episode only another version has shows after picking it; differently numbered seasons do not share progress.

## D-273

**A long season is drawn in parts** — 2026-12-23

TV mounts episodes near the focus (`TvLines`, fixed row height); phone/desktop draw 50, then 50 near the end. The player drawer starts at the episode playing ("Earlier episodes" on phone/desktop). One `series` log line per opened version.

## D-274

**A dialog's button column counts in the dialog's height** — 2026-12-23

The column uses `flexGrow: 1` (`flex: 1` counts as no height in Yoga, so buttons hung out). Save's label may take two lines.

## D-275

**TV My Downloads is a FlatList** — 2026-12-24 (issue #230)

- TV only (`TvDownloads`): `scrollToIndex` centring, own D-pad scrolling off, `HeldKeyView` slows held keys.
- Downloads within 8 of focus stay drawn and the first and last of them trap it, so held keys never skip to the start (D-266); jumps are logged.
- Debug builds' Log page adds 60 fake downloads; `14-downloads-hold.yaml` and `run.sh` use them.

## D-276

**Pictures and animations for every feature and change** — 2026-12-28 (Bruno's rule)

- Real screenshots of the running app with invented titles; drawings only in plans.
- Animated WebP, not GIF: about a quarter of the size (7 s: 90 KB against 373 KB), and the files stay in the repository.
- Files in `documentation/media/`, named after the feature heading; `scripts/check-features.mjs` checks them.
- `scripts/features-without-media.txt` lists the features still to do while they are filled in. It only shrinks, and goes away with the last one.
- Sound: a link to an MP4 in the repository does not play on a phone, so `docs/index.html` on GitHub Pages plays `docs/video`.
- Desktop demos are Playwright scenes (`apps/web-player/media`) against the demo library (`FAKE_PANEL_DEMO=1`: invented titles, drawn covers, music written by `demo_music.py`), not part of CI. A video films a virtual screen; its sound is recorded from the video element, so no sound card is needed.

## D-277

**Home trailers on TV and phone** — 2026-12-28 (trailers in every app)

- YouTube allows only its own player, so TV and phone show it in a WebView (`TrailerView`, no new library), loaded as `https://<application id>`: without a Referer YouTube refuses it (error 153). The page is `trailerPage` in `packages/screens`.
- Muted, after 3 s, faded in once it reports playing, given up after 15 s. It plays once (a loop would hold off the screensaver) and stops when the user moves down from the hero, details or the account menu open, or the app is left. Phones: unmetered networks only.
- Desktop keeps its looping `iframe` (D-025). Requests of YouTube and of its frame pass through untouched; the VLC User-Agent and stripped Referer stay for the provider.
- `youtube_trailer` may be an id or a YouTube link (`youtubeId`).
- YouTube's terms forbid anything drawn over its player; the hero's title and shades are over it, as on the desktop before. Accepted by the maintainer.

## D-278

**The details' Trailer button** — 2026-12-28 (trailers in every app)

- Beside Play, only for a title with a trailer (`TrailerButton`). Full screen with sound and YouTube's controls; nothing is drawn over the player, so the desktop's and phone's close button sits above it.
- TV and phone: the same WebView as Home (D-277) in a `Modal`, so Back closes it and the focus stays on the button. TV: an unseen button over it keeps the focus, and OK pauses or plays (the WebView takes no focus).
- Left the app: paused. Failed, or not started in 15 s: "not available" for 3 s, then the details again.
- Phone and tablet (2027-01-01: the close button was under the status bar, and YouTube spread its controls over the whole screen): status bar hidden, a centred 16:9 box, the button at the top of the strip beside the video (2027-01-02: the status bar's height left it too low sideways), or, where that strip is too narrow, above the video and below the status bar's height (`trailerLayout`). The details page swaps layouts when a phone is turned, which closed the trailer, so the open one is kept above both (`useHeldTrailer`); the player itself only changes styles, so it does not restart.

## D-279

**Details: one line of buttons, else a "…" menu** — 2026-12-28 (replaces D-183; the header was packed once Trailer joined it)

- Play/Resume, Trailer, then the round buttons. Where the round buttons would not all fit (and always on a phone held upright), "…" lists them in the version picker's panel (`OptionList`). The width check assumes a Trailer button, so the layout does not change from title to title.
- Play's text too long for Trailer to stay: Trailer is the list's first line.
- Upright: the picture has a minimum height, not a fixed one, a darker lower part, a shadow on the title and a dark disc behind the close button.
- TV: the Red key still adds to My List while the menu stands in for the button.
