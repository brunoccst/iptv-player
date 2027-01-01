# Features

What the apps do, one section per feature: the Android TV app (remote), the same app on phones (touch) and the desktop app for Windows, macOS and Linux (mouse and keyboard; the web player in Electron, D-071). What changed lately is in [RELEASE-NOTES.md](RELEASE-NOTES.md). Each section ends with the files to read first (**Code:**, from the repository root): TV and phone are `apps/tv-app`, desktop is `apps/web-player` inside `apps/desktop`, shared logic is `packages/shared` and `packages/screens`. The decisions (D-…) and the [known issues](https://github.com/brunoccst/iptv-player/issues?q=is%3Aissue+label%3A%22known+issue%22) hold the details.

Every app gets every feature unless it does not apply to the device (D-079). Each section ends with an **Apps:** line: ✅ has it · ➖ does not apply to this device · ⏳ missing, with the GitHub issue that adds it. All apps share one look: the focused or hovered card grows 8 % with a light ring and a soft glow, rows leave room so it is not cut, and dialogs sit in the middle (Escape or a click outside closes them on desktop).

A change that adds or changes a feature updates its section here and the release notes in the same pull request (D-143). Each section also shows the feature: a screenshot and a short animation of the running app, with invented titles, and a video with sound where there is something to hear (D-276). `npm run lint:features` checks the **Apps:** and **Code:** lines and the pictures.

- [Sign-in and accounts](#sign-in-and-accounts)
- [Library](#library)
- [Browsing](#browsing)
- [Covers and cards](#covers-and-cards)
- [Details](#details)
- [Player](#player)
- [Live TV](#live-tv)
- [Search](#search)
- [My List](#my-list)
- [Downloads](#downloads)
- [Profiles](#profiles)
- [Devices](#devices)
- [App](#app)

## Sign-in and accounts

### Sign-in

Sign in with the IPTV provider's address, username and password (Xtream Codes). There is no server: each app talks to the provider directly and keeps everything on the device (D-088). The password is encrypted by the system (Android Keystore; the operating system in the desktop app). The sign-in page also offers the app language, a QR code for [signing in from another device](#sign-in-and-sync-by-qr-code) and [restoring a backup](#backup-and-restore). Signing out deletes the downloads on the device.

![The sign-in page with server, username and password](media/sign-in.webp)

![Animation: the three fields are filled in and Home opens](media/sign-in-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/stores/sessionStore.ts`, `packages/shared/src/direct/directApiClient.ts`, `packages/shared/src/direct/xtream.ts`, `packages/shared/src/stores/downloadsOwner.ts`, `apps/desktop/app.mjs`, `packages/screens/src/LoginScreen.tsx`, `apps/tv-app/src/screens/LoginScreen.tsx`, `apps/web-player/src/features/auth/LoginPage.tsx`

### IPTV account

The account menu → IPTV account shows the provider's server, username and password, with the password hidden until Show. A new address, username or password is checked with the provider and saved without signing out, so profiles, My List, progress, downloads and the saved library stay (D-228). The change then reaches the account's other devices with the next sync, as [sync with another device](#sign-in-and-sync-by-qr-code) or the automatic sync with the TV. For a provider that moved to a new address, or a changed password.

![The IPTV account box with server, username and password](media/iptv-account.webp)

![Animation: the account box opens from the menu and the password is shown](media/iptv-account-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/screens/src/ProviderAccount.tsx`, `packages/screens/src/AccountMenu.tsx`, `packages/shared/src/stores/sessionStore.ts`, `packages/shared/src/direct/directApiClient.ts`, `packages/shared/src/pairing/pairing.ts`, `packages/shared/src/pairing/autoSync.ts`

### Backup and restore

A file with the sign-in, profiles, parental PIN, watch progress, My List and playback settings. Made in the account menu → Library & devices; restored there or from the sign-in page, after a reinstall or on another device (D-056). No password: the file is not encrypted and contains the IPTV sign-in, so keep it private (D-263). A file made by an older version is encrypted and still restores; only for it does the box ask for its password. A TV without a file picker (Chromecast) cannot save or open files: there **Back up data** offers **Sync with another device**, so the backup is made on the phone, and the sign-in page offers no restore (D-270).

![The Back up and restore box](media/backup-and-restore.webp)

![Animation: a backup file is saved from the account menu](media/backup-and-restore-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/backup/userData.ts`, `packages/screens/src/BackupDialog.tsx`, `apps/tv-app/src/backupFiles.ts`, `apps/web-player/src/features/backup/backupFiles.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/TvMediaModule.kt`

## Library

### Title grouping

The provider lists each language, quality and copy of a title separately. The apps group them into one title with several versions: by the cleaned name and year, or by the TMDB id and year (D-133). The cleaned name leaves out a leading article in English, French, Spanish, Italian, German and Dutch ("The", "Le", "La", "El", "Il", "Der", "Das", "Het"…), and a trailing one moves to the front ("Casa de Papel, La" shows as "La Casa de Papel"); "Die", "O" and "As" stay, since English titles start with them (issue #217). Two films of one name and year with different TMDB ids ("The Odyssey" 2026 by Christopher Nolan and by Marcel Walz) stay two titles; a copy without a TMDB id then stays apart from both, since the provider's lists do not say who directed it (issue #187, D-133). Language prefixes such as "EN - ", "|DE| ", "PL = " or "GR - " are read as the version's language, also ones not registered yet (D-090, D-017, D-047). A series opens one of its versions at a time (D-272). The grouping runs in a database on the device (SQLite on TV, phone and desktop, D-121). When the provider renames a title so that it gets a new id, its place on My List and its progress follow it (issue #216).

![A movie with a choice of its versions](media/title-grouping.webp)

![Animation: one title is opened and its versions are listed](media/title-grouping-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/direct/normalizer/parser.ts`, `packages/shared/src/direct/normalizer/matching.ts`, `packages/shared/src/direct/normalizer/pipeline.ts`, `packages/shared/src/direct/sqlLibrary.ts`, `packages/shared/src/direct/reattach.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/LibraryDb.kt`, `apps/desktop/lib/libraryDb.mjs`

### Split or merge titles

When the grouping gets a title wrong, a title's details have a Split or merge button beside My List (issue #243, D-185). **Split off this version** makes the version shown in the version picker a title of its own. **Merge with another title…** asks for the other title by its name (the list starts with this title's name) and puts it, with all its versions, into this one. A merged title offers **Separate the merged titles**, a split-off one **Put back with its title**. The change is applied to every library update, and reaches your other devices with the next sync and goes into backups (D-223); My List and progress follow the titles they were on. A merge stays when the provider later changes either title's year or TMDB id (issue #311).

![The Split or merge choices over the details of a movie](media/split-or-merge-titles.webp)

![Splitting one version off a movie, which then has its own card](media/split-or-merge-titles-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. Not in the plain web player, which keeps its library in memory (D-185).

**Code:** `packages/shared/src/direct/sqlLibrary.ts`, `packages/shared/src/direct/titleRules.ts`, `packages/shared/src/pairing/pairing.ts`, `packages/shared/src/direct/directApiClient.ts`, `packages/shared/src/hooks.ts`, `packages/screens/src/ui/RegroupButton.tsx`

### Version choice and "(best)"

A title with several versions marks the highest quality "(best)"; versions of equal quality are ordered by the profile's or the app's language (D-087). A title starts with its best version in the profile's languages (Account menu → Language), even when another language has a better quality (D-087, issue #163); the version last picked sets the quality in that language and, for titles with no version in the profile's languages, the language too (D-087). A version picked for a title stays its choice.

An "EAR" version (English audio with Arabic subtitles in the picture, D-017) is labelled "ENG (EAR)" and the plain English one "ENG". When English is one of the profile's languages, a title with both starts with the plain English one, whatever their quality; of equally good versions, the plain one is "(best)" (D-087).

![The version picker with the best version marked](media/version-choice-and-best.webp)

![Animation: another version is chosen and then the best one again](media/version-choice-and-best-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/playback/playbackChoices.ts`, `packages/shared/src/stores/libraryStore.ts`, `packages/shared/src/direct/normalizer/pipeline.ts`, `packages/screens/src/DetailsScreen.tsx`

### Library updates

The library is built on the first sign-in and kept on the device; the app starts from it at once (D-121). The account menu → Library & devices → Refresh library downloads the provider's lists again and changes only what changed; a list identical to the last one is not compared at all (D-135, D-119). On TV and phone, only the new and changed entries of a list are saved and worked on; a download that stops early removes nothing (D-262). Each list is saved on a second thread while it downloads (D-264), and compared with stored hashes of the last library’s items (D-265). A message then says how many titles were added, changed and removed. Live channels and the TV guide are downloaded daily and after an update (D-121, D-130).

The library updates itself in the background once a day. When the app opens with a saved library, Home's rows load first and the update starts after them, at most 20 seconds later; hidden categories and content languages don't slow the lists down, however many there are (DECISIONS.md#d-242): lists read small lookups, not the whole library (DECISIONS.md#d-243). That daily update shows its progress too, and when it changed no title the rows on screen stay as they are. What the lists work out from the library (their totals, the profile's titles) is kept until titles change, and worked out again at the end of the update (D-260).

On the TV and phone, new title names are read in the system WebView, outside the app's JavaScript thread, so the app stays responsive while a large library is built; if the WebView is missing or fails, the app reads them itself as before (D-188).

![Home with the message saying what the update changed](media/library-updates.webp)

![Animation: the library is refreshed and a message says how many titles are new](media/library-updates-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/direct/directApiClient.ts`, `packages/shared/src/direct/sqlLibrary.ts`, `packages/shared/src/stores/libraryStore.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/ListReader.kt`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/SecondThread.kt`, `packages/shared/src/direct/nameRow.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/NameParser.kt`, `apps/tv-app/scripts/build-name-parser.mjs`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/LibraryDb.kt`

### Library banner

While the library is being organized, a banner floats at the bottom over Home, Movies and Series, with the progress of movies and of series (D-121, D-119).

Offline, a warning with an icon floats at the bottom of every page but the player, My Downloads included. When the provider answers with an error page instead of its data, it says the provider is unavailable instead of offline (D-227), quotes what the provider's page says, and points to the account menu → IPTV account in case the provider moved (D-230).

![A banner saying the provider is unavailable](media/library-banner.webp)

![Animation: the provider stops answering and the banner stays on every page](media/library-banner-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/stores/libraryStore.ts`, `packages/shared/src/stores/sessionStore.ts`, `packages/shared/src/direct/xtream.ts`, `packages/screens/src/LibraryBanner.tsx`, `apps/tv-app/src/App.tsx`, `apps/web-player/src/features/shell/Shell.tsx`, `apps/tv-app/src/useLibraryWatcher.ts`, `apps/tv-app/src/components/LibraryBanner.tsx`, `apps/web-player/src/features/shell/LibraryBanner.tsx`

## Browsing

### Home

A featured title at the top, then rows: Continue Watching, My List, the [channels watched last](#channels-watched-last), "Top rated of the 100 newest movies" and "Top rated of the 100 newest series" (the 25 best rated, by the provider's ratings, among the 100 titles added last, leaving out a perfect 100 % score, usually a niche title with one review; the app's own rows, so no "See all"; D-040, issue #188) and the provider's categories. On TV and phone a row shows 10 titles and a "See all" card that opens the category's page (D-040); on desktop a row loads 30 titles at a time, more as you scroll it, and its title opens the category's page. On TV the rows are built as the focus moves down, and the focused row is kept in the middle (D-069, D-094, D-040). On desktop, hovering over a row shows ‹ and › arrows that scroll it; the ‹ arrow is hidden while the row is at its beginning and the › arrow at its end, so a row that fits has neither (D-040).

![Home with a featured title and rows of covers](media/home.webp)

![Animation: Home is scrolled down through its rows](media/home-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. Row arrows (‹ ›) are desktop only; TV and phone scroll rows with the remote or a swipe.

**Code:** `packages/shared/src/hooks.ts`, `packages/shared/src/stores/libraryStore.ts`, `packages/screens/src/HomeScreen.tsx`, `packages/screens/src/ui/Row.tsx`, `apps/tv-app/src/screens/HomeScreen.tsx`, `apps/web-player/src/features/home/HomePage.tsx`

### Home trailer

When the featured movie has a trailer on YouTube (from the provider), it plays muted over the picture, 3 seconds after Home shows, and fades in once it really plays; a removed or blocked one leaves the picture. On TV and phone it plays once, and stops when you move down to the rows, scroll away, open details or the account menu, or leave the app; it starts over when you are back. Phones play it on Wi-Fi only. On desktop it loops (D-025, D-277).

![The desktop Home with a muted trailer playing over the featured movie](media/home-trailer.webp)

![Home shows the movie's picture, then the muted trailer fades in over it](media/home-trailer-demo.webp)

The trailer in the pictures is a drawing that stands in for YouTube.

**Apps:** TV ✅ · Phone ✅ · Desktop ✅.

**Code:** `packages/screens/src/ui/Trailer.tsx`, `packages/screens/src/ui/Trailer.web.tsx`, `packages/screens/src/ui/trailerPage.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/TrailerView.kt`, `packages/shared/src/direct/youtube.ts`, `apps/desktop/lib/helpers.mjs`

### Continue Watching

Home's first row: movies and episodes started but not finished, with how far you got. A card plays from where you stopped, over the title's details page, so Back from the player shows the movie's or the series' details rather than Home (issue #166).

A series is shown by the episode watched last. Once that episode is finished, the card says "Next S1:E5" and plays the next episode not watched yet; after the last episode the series leaves the row, like a finished movie. An episode opened for under 30 seconds (the next-episode countdown starting it, say) does not count, so the series keeps its card. Removing a next-episode card keeps it off the row until another episode of the series is watched; "Mark episode as watched" on it marks the next episode (D-245). A title watched in several versions (languages, qualities) has one card, from the version watched last; an episode finished in any version counts as watched (D-246).

![The Continue Watching row with a started movie and its progress](media/continue-watching.webp)

![Animation: the card is clicked and the movie plays from where it stopped](media/continue-watching-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅.

**Code:** `packages/shared/src/playback/rules.ts`, `packages/shared/src/hooks.ts`, `packages/shared/src/playback/watched.ts`, `packages/screens/src/HomeScreen.tsx`, `packages/shared/src/stores/progressStore.ts`, `packages/shared/src/playback/targets.ts`, `apps/tv-app/src/navigation/navStore.ts`, `apps/web-player/src/ui/targets.ts`

### Continue watching on the TV home screen

The Android TV home screen shows the active profile's Continue Watching in its "Play Next" row (Watch Next), up to 10 titles, newest first, with the provider's cover (else the app icon) and how far you got. Once a series' last watched episode is finished, the row offers the next one instead, like Home's "Next S1:E5" card; it needs the series' episode list to be on the device already, which Home and the series' page keep there. Choosing one opens the app and plays from where you stopped (a next episode from its start), over the title's details page, like the card on Home. The row follows a few seconds after playback stops, or at once when you press Home; a finished movie, a series after its last episode, or a title removed from Continue Watching leaves it. The row is not per profile: switching profiles replaces the titles, the profile picker and signing out empty it. A title of another profile, or one no longer in Continue Watching, opens Home. A title removed in the home screen's own menu stays away until it is watched again. Live channels are not added. The Google TV home screen (Chromecast with Google TV, Google TV TVs) does not show the row: its "Continue watching" takes only apps Google onboards to its Engage SDK (issue #320). Google's "For you" and "Top picks" rows and the hero carousel are filled by Google from its catalog partners; apps cannot add to them (issue #165, D-147).

![The Play Next row of the Android TV home screen with a movie to resume](media/continue-watching-on-the-tv-home-screen.webp)

![The Play Next row on the Android TV home screen with the movie that was stopped](media/continue-watching-on-the-tv-home-screen-demo.webp)

**Apps:** TV ✅ · Phone ➖ · Desktop ➖ (Android TV home screen; not Google TV, issue #320; phones and computers have no such row).

**Code:** `apps/tv-app/src/tv/watchNext.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/WatchNext.kt`, `apps/tv-app/src/App.tsx`, `packages/shared/src/playback/watched.ts`

### Back to Home (TV and phone)

Back on a page from the top nav (Live TV, Movies, Series, Search, My List, My Downloads) goes to Home; only Back on Home closes the app. Menus, boxes, details and the player still close first, so Back from a playing channel shows Live TV, and the next Back Home (D-248).

![The Movies page before Back is pressed](media/back-to-home-tv-and-phone.webp)

![Back going from Movies to Home, and Back on Home closing the app](media/back-to-home-tv-and-phone-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ➖ (Back walks the window's history and never closes the app, D-025).

**Code:** `apps/tv-app/src/navigation/navStore.ts`, `apps/tv-app/src/App.tsx`

### Movies and Series

A grid of titles, loaded as you scroll (D-040), sorted by date added (newest first, the default), name or release date, each either way (D-049), or highest rated first (the provider's rating, D-040).

On the TV, opening any page from the top bar (these two, Home, My List, My Downloads, Live TV) leaves the focus there; ↓ goes into the page. Choosing a category or an order moves it to the first title (D-271).

![The Movies grid with its sort order](media/movies-and-series.webp)

![Animation: the movies are sorted by rating and then Series is opened](media/movies-and-series-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/hooks.ts`, `packages/shared/src/stores/libraryStore.ts`, `packages/shared/src/direct/sqlLibrary.ts`, `packages/screens/src/BrowseScreen.tsx`, `packages/screens/src/TitleGrid.tsx`, `apps/tv-app/src/screens/BrowseScreen.tsx`, `apps/web-player/src/features/browse/BrowsePage.tsx`, `apps/web-player/src/features/browse/screenHost.tsx`

### Category chips

Above the grid, the categories sit on one line with "Show all" / "Show less"; expanded, they fill a full-width box that scrolls on its own (D-047). On TV the bar shows "All", the categories that fit, ‹ › and "Show all"; pressing "Show all" or "Show less" keeps the focus on the button and the page where it is (D-047).

![Category chips on one line above the grid](media/category-chips.webp)

![Animation: all categories are shown and one is picked](media/category-chips-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. TV: ↓ to Show all · phone: tap · desktop: click; the wheel scrolls the line.

**Code:** `packages/shared/src/stores/catalogStore.ts`, `packages/screens/src/ui/ChipBar.tsx`

### Focus in the middle (TV)

On TV the focused title is kept in the middle of the screen on every page, so you always see where you are (D-094). Holding ↑ or ↓ on Movies, Series and the search results moves row by row, at most about 7 rows a second (D-267); when the key is faster than the covers, the focus waits for them instead of skipping (D-266). Phones and computers scroll by touch, wheel or keyboard instead.

In a row of covers, the focused cover always stays a little away from the screen sides, the first and last ones included, so it and its glow are never cut (D-181).

On TV, ← and → only move along the row you are in (a row of cards, the Home banner's Play and More Info, a row of buttons or chips) and stop at its ends; ↑ and ↓ change rows (D-069). On Live TV, ← from a channel still goes to the category list beside the guide.

![A grid of movies with the focused cover in the middle of the screen](media/focus-in-the-middle-tv.webp)

![The arrows moving through the grid while the focused cover stays in the middle](media/focus-in-the-middle-tv-demo.webp)

**Apps:** TV ✅ · Phone ➖ · Desktop ➖ (no D-pad).

**Code:** `apps/tv-app/src/components/CenterScroll.tsx`, `apps/tv-app/src/components/FocusRow.tsx`, `apps/tv-app/src/components/Row.tsx`, `apps/tv-app/src/components/rowReveal.ts`, `apps/tv-app/src/screens/titles.tsx`, `packages/screens/src/TitleGrid.tsx` (held ↑ / ↓ in the grid, D-266)

### Colour keys (TV)

Remotes with red, green, yellow and blue keys: **Red** adds the focused title (a cover, the details page, the movie or series playing) to My List or takes it off; **Green** opens audio and subtitles in the player, elsewhere it plays the first title of Continue Watching; **Yellow** starts a search from anywhere; **Blue** opens the guide over a live channel, elsewhere Live TV. A small dot in the key's colour marks the button it also presses (My List in details, the player's Audio and Guide, the search box, Live TV in the nav). Remotes without colour keys reach all of this the usual way (D-154, issue #180).

![A movie added to My List with the Red key](media/colour-keys-tv.webp)

![The Red, Yellow and Blue keys adding to My List, searching and opening Live TV](media/colour-keys-tv-demo.webp)

**Apps:** TV ✅ · Phone ➖ · Desktop ➖ (no colour keys).

**Code:** `apps/tv-app/src/tv/colourKeys.tsx`, `apps/tv-app/src/tv/remote.ts`, `apps/tv-app/src/tv/remoteEvents.ts`, `apps/tv-app/src/player/PlayerScreen.tsx`

### Page address (desktop)

The page you are on, its category, the search and the open details are part of the address (`#/movies?category=12&details=movies:…`), so a reload brings you back to them instead of Home, and Back from details opened that way shows the page under them. The player is not part of it: a reload during playback comes back to the details behind it (D-025, issue #221).

![A movie details page that survived a reload](media/page-address-desktop.webp)

![Animation: a movie is opened, the page is reloaded and the details are still there](media/page-address-desktop-demo.webp)

**Apps:** TV ➖ · Phone ➖ (pages have no address; Watch Next opens titles there) · Desktop ✅

**Code:** `apps/web-player/src/ui/uiStore.ts`

## Covers and cards

### Card menu

A title card's menu: Go to details, Mark as watched / not watched (movies and series), Add to / Remove from My List; on Continue Watching also Remove (D-078, D-081). Each option, Cancel included, shows its icon after the text, the same on every app (D-182). TV: hold OK; phone: long touch; desktop: right-click, the menu key or Shift+F10. It opens as a panel in the middle of the screen on every app; Back or Escape closes it (D-221).

![The menu of a title card](media/card-menu.webp)

![Animation: a card is right-clicked and added to My List](media/card-menu-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. TV: hold OK · phone: long touch · desktop: right-click, the menu key or Shift+F10.

**Code:** `packages/shared/src/playback/watched.ts`, `packages/shared/src/hooks.ts`, `packages/screens/src/CardMenu.tsx`

### Watched tag

An eye at the bottom right of the cover, and in details, for watched movies and episodes and fully watched series (D-081).

![A cover with the watched eye](media/watched-tag.webp)

![Animation: a movie is marked as watched from its card menu](media/watched-tag-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/playback/watched.ts`, `packages/shared/src/playback/rules.ts`, `apps/tv-app/src/components/WatchedTag.tsx`

### Quality tag

At the top left of the cover: "4K" when a version is 4K, or "CAM", "TS", "TC" or "SCR" when every version is a cinema copy, so you know before opening it (D-141). With languages chosen for the profile (Account menu → Language), the tag looks only at the versions in those languages: a title whose English and Portuguese versions are TS still says TS when a French 4K arrives. A title with no version in them is tagged from all its versions (DECISIONS.md#d-235).

Titles on My List (its Home row and its page) carry the same tag: it is read from the library when the list loads.

![Covers tagged 4K and CAM](media/quality-tag.webp)

![Animation: a movie tagged CAM is opened and closed](media/quality-tag-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/hooks.ts`, `packages/shared/src/direct/normalizer/pipeline.ts`, `packages/shared/src/direct/normalizer/tags.ts`, `packages/shared/src/stores/watchlistStore.ts`, `packages/shared/src/profiles/contentLanguages.ts`, `packages/shared/src/direct/sqlLibrary.ts`

## Details

### Movie and series details

Poster, description, versions, Play, My List and a Watched toggle for the movie or the whole series (D-081). A movie's rating is the provider's score for the open version, else the title's from the list (the highest of its versions, as Top rated ranks it); a provider's 0 means no rating and is not shown (D-049). A series' Play button continues where you are: the episode in progress, or the next one not watched yet ("Play S1:E5") (D-131). Movies have Download and [Open in another player](#open-in-another-player) next to Play. The buttons beside Play are described under [Buttons in the details](#buttons-in-the-details).

On a landscape screen (TV, a phone on its side, a desktop window wider than tall and at least 700 px wide) the details fill the screen in two columns (issue #186, D-158): the title, the buttons right under it, the facts, description and version stay on the left; a series' episodes scroll on the right, under the season choice, which stays put. A movie has one column, 2/3 of the screen wide: its cast, genres, director and source follow under the version and the backdrop fills the rest, so everything fits without scrolling (D-158). The episodes there look like on the phone: a smaller still, the title on two lines at most, the buttons under the text (D-158). TV: → from a series' last button goes to the episodes, ← from an episode comes back. Portrait screens and narrower windows keep the panel that scrolls as a whole; resizing the desktop window switches between the two.

TV: while the details are open the focus stays in them; nothing on the page behind can take it, even when that page changes (D-069). Closing them puts the focus back on the cover or button that opened them, or, when it is gone, on the first cover or button on screen.

![The details of a movie](media/movie-and-series-details.webp)

![Animation: a movie is opened and marked as watched](media/movie-and-series-details-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. Two columns on TV, phones on their side and desktop windows wider than tall and at least 700 px wide. The focus rules are TV only.

**Code:** `packages/shared/src/hooks.ts`, `packages/shared/src/playback/watched.ts`, `packages/screens/src/DetailsScreen.tsx`, `apps/tv-app/src/components/pageFocus.ts`, `apps/tv-app/src/App.tsx`, `apps/web-player/src/features/details/DetailsModal.tsx`

### Buttons in the details

Play/Resume, Trailer and the small round buttons stay on one line. Where the round buttons would not all fit (always on a phone held upright; a series on the TV or a phone on its side; a narrow desktop window), **…** takes their place and opens the same kind of list as the version picker, with what applies to the title: My List, Watched, Download, Play on TV, Open in another player and Split or merge. A ring around **…** shows a download's progress. If Play's text is long, Trailer is the first line of that list. The title stays readable on bright pictures, and a long one makes the picture higher instead of being cut (D-279).

![A movie's details on a phone: Play, Trailer and the … button on one line](media/buttons-in-the-details.webp)

![Animation: … opens the list and the movie is added to My List](media/buttons-in-the-details-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/screens/src/TitleActions.tsx`, `packages/screens/src/ui/OptionList.tsx`, `packages/shared/src/playback/watched.ts`, `packages/screens/src/DetailsScreen.tsx`

### Trailer button

A movie or series with a trailer on YouTube (from the provider) has **Trailer** beside Play in its details. It plays full screen with sound and YouTube's controls; Back (desktop: Escape or ✕) closes it, and on the TV OK pauses and plays. A removed or blocked trailer says it is not available and returns to the details (D-278). On phones and tablets the trailer fills a 16:9 box with the status bar hidden, YouTube's controls stay on the video, and ✕ sits above it (phone upright, tablet) or beside it (phone sideways). On the [Home trailer](#home-trailer) there is no sound.

![The details of a movie with the Trailer button beside Play](media/trailer-button.webp)

![Animation: the Trailer button is pressed, the trailer plays full screen and is closed](media/trailer-button-demo.webp)

![The trailer on a phone held upright, with ✕ above the video](media/trailer-button-phone.webp)

![The trailer on a phone held sideways, with ✕ beside the video](media/trailer-button-phone-sideways.webp)

![Animation: the phone is turned while the trailer plays on](media/trailer-button-phone-demo.webp)

[Watch it with sound](https://brunoccst.github.io/iptv-player/?v=trailer-button)

The trailer in them is our own drawing and tune, standing in for YouTube.

**Apps:** TV ✅ · Phone ✅ · Desktop ✅.

**Code:** `packages/screens/src/ui/TrailerButton.tsx`, `packages/screens/src/ui/TrailerPlayer.tsx`, `packages/screens/src/ui/TrailerPlayer.web.tsx`, `packages/screens/src/ui/trailerPage.ts`, `packages/screens/src/DetailsScreen.tsx`

### Seasons and episodes

Only one version of the series is loaded and only one season is shown (DECISIONS.md#d-272): the version picked for this title since the app started, else the one you are watching, else the usual starting version; the season is the one Play starts. Another version loads when you pick it and keeps the season if it has it; it lists only its own episodes. Progress and watched marks made in another version count here, matched by season and episode number. A very long season draws only what is near: on TV the episodes around the focus, on phones and desktop 50 at a time as you scroll (DECISIONS.md#d-273). A season choice with a "Watched" button on its left that marks the whole season watched or not (D-081, issue #159). Each episode row shows Play, "…" and, for an episode listed twice, its version; an episode the provider lists twice in one version (same title, or the same "S01E03" in it) is one row, the copy a choice in its version picker labelled "ENG #2"; its length and description stop after two lines with "…", and a touch or click on them shows the whole description, another folds it again (phone and desktop); on TV, once the focus has stayed on one of the episode's buttons for 1.5 s, the description rolls up a line at a time inside its two lines, rests at the end, then starts over; the description keeps its full length while it rolls, so nothing is cut off (issue #160); "…" (TV: hold OK on Play; phone: long touch; desktop: right-click) offers Mark as watched / not watched, Download, Play on TV and Open in another player (D-081, D-078). On TV, ↑/↓ move to the same button of the episode above or below (Play to Play, "…" to "…", version to version; to "…" when that episode has no version choice), and ←/→ move between the buttons of one episode (D-069).

![A series with its season choice and episodes](media/seasons-and-episodes.webp)

![Animation: the season is changed and an episode menu is opened](media/seasons-and-episodes-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. ↑/↓ to the same button of the next episode is TV only.

**Code:** `packages/shared/src/playback/seriesVersions.ts`, `packages/shared/src/playback/watched.ts`, `packages/screens/src/ui/focusGrid.ts`, `packages/screens/src/ui/moreRows.tsx`, `packages/screens/src/TitleGrid.tsx`, `packages/screens/src/DetailsScreen.tsx`

## Player

### Playback controls

Play / pause, ±10 s, from the beginning, previous / next episode (D-077), and "Skip ahead" by 30 s to 3 min instead of Skip Intro (D-042). At the end of an episode, the next one is offered (next-up). Presses in a row skip further each time: 10 s, 30 s, 1 min, 2 min, then 5 min; the other way or a pause of a second starts again at 10 s (D-128). TV: ←/→ and holding to scrub; with ←/→ the presses after the first move a preview on the progress bar and the video jumps once they stop (D-128); the on-screen ±10 s buttons skip at once; ↑/↓ open the buttons (D-077), and ↑ from them focuses the progress bar, where ←/→ move a preview with a picture of that moment, further with each press in a row, a held key keeps going, and the video jumps there a second after the last press or on OK (D-179, D-180); the remote's media keys (Play/Pause, Play, Pause, ⏪/⏩, Stop to close) work whatever is on screen (issue #178). Phone: full-screen landscape, a big play / pause in the middle of the screen while the controls are up (the same as the one at the bottom left, like Netflix and YouTube), double tap to skip and more quick taps to skip further, drag the timeline with a picture of that moment over it (D-180), the screen stays on (D-046); slide up or down on the left third of the video for brightness and on the right third for volume, with a bar that shows the level while sliding and a second after; both bars also show whenever the controls are up (issue #184, D-046). Desktop: keyboard (←/→, space, ↑/↓ volume; a held arrow repeats 10 s steps), media keys (play, pause, stop, back, forward; issue #178) and mouse; hovering over the timeline shows preview frames when the account allows a second stream, and for downloads (D-023, D-175, D-192). Desktop keys: Space or K play / pause, ←/→ ±10 s, ↑/↓ volume, M mute, F full screen, G guide on live TV, Esc closes the panel, then the player.

![The player with its control bar](media/playback-controls.webp)

![Animation: a movie is skipped ahead and the timeline shows a preview of the moment under the mouse](media/playback-controls-demo.webp)

[▶ Watch with sound](https://brunoccst.github.io/iptv-player/?v=playback-controls)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. Sliding for brightness and volume is phone only (TV: the remote's volume keys; desktop: ↑/↓). Preview pictures on the timeline need a second stream from the account (all apps) and are not shown for downloads on TV and phone, nor for HLS streams there. Focusing the progress bar is TV only (phone: drag it; desktop: click or drag it). The play / pause in the middle is phone only (TV: OK or the remote's Play/Pause; desktop: a click on the video or space).

**Code:** `packages/shared/src/playback/remoteSeek.ts`, `packages/shared/src/playback/rules.ts`, `apps/tv-app/src/player/PlayerScreen.tsx`, `apps/tv-app/src/player/TouchLevels.tsx`, `apps/tv-app/src/player/framePreview.ts`, `packages/screens/src/NextUp.tsx`, `packages/screens/src/SkipAhead.tsx`, `packages/screens/src/PlayerHeader.tsx`, `packages/screens/src/PlayerControls.tsx`, `packages/screens/src/TimelineRail.tsx`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/FramePreview.kt`, `apps/web-player/src/features/player/PlayerOverlay.tsx`, `apps/web-player/src/features/player/frameGrabber.ts`

### Audio, subtitles, versions and episodes

Buttons on the player bar open the audio tracks, subtitles, the title's versions and the series' episodes (D-077). Tracks without a name, or named only by a language code ("cs", "tgl", "hbs-hrv"), show their language's name in the app language, "Unknown language" for a track whose file does not say ("und"), or "Default" for a lone unnamed track (D-090). The audio, subtitles and version last picked are every title's default, per profile (D-087). The episodes are the playing version's (D-272), one season at a time with a season choice on top, opened on the season playing and at the episode playing (phones and desktop: "Earlier episodes" shows the ones before, D-273); the episode playing is marked (▶ and highlighted) and cannot be picked again. Every app shows the same panel with Audio, Subtitles, Versions and Episodes tabs (D-210). Phone and desktop: the panel has a back arrow, and a tap or click beside it closes it too (D-046); desktop: Escape too; TV: the remote's Back.

![The player panel listing the episodes](media/audio-subtitles-versions-and-episodes.webp)

![Animation: the panel is opened during an episode](media/audio-subtitles-versions-and-episodes-demo.webp)

[▶ Watch with sound](https://brunoccst.github.io/iptv-player/?v=audio-subtitles-versions-and-episodes)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/playback/playbackChoices.ts`, `packages/shared/src/playback/trackLanguages.ts`, `packages/screens/src/QuickDrawer.tsx`, `apps/tv-app/src/player/PlayerScreen.tsx`, `apps/web-player/src/features/player/tracks.ts`, `apps/desktop/lib/transcoder.mjs`

### Automatic subtitles

With your own OpenSubtitles.com API key, a movie or episode without subtitles in one of the languages chosen there gets one downloaded and turned on. Set up under the account menu → App → Automatic subtitles (D-111).

![The Automatic subtitles box with its API key and languages](media/automatic-subtitles.webp)

![Animation: the box is opened, switched on, given a key and saved](media/automatic-subtitles-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/subtitles/openSubtitles.ts`, `packages/screens/src/SubtitleSettings.tsx`, `apps/tv-app/src/player/PlayerScreen.tsx`, `apps/web-player/src/features/player/PlayerOverlay.tsx`

### Pause when the headphones go away

Unplugging headphones or losing a Bluetooth headset pauses playback instead of carrying on through the speaker; on desktop, when the output device is removed (D-092).

![The player on a phone, paused after the headphones went away](media/pause-when-the-headphones-go-away.webp)

![A movie playing on a phone and pausing when the headphones go away](media/pause-when-the-headphones-go-away-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. TV: Bluetooth headphones · phone: wired or Bluetooth · desktop: an output device removed.

**Code:** `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/TvPlayerView.kt`, `apps/web-player/src/features/player/audioOutput.ts`

### Stop on standby

When the TV goes to standby, the phone's screen is locked or you leave the app, playback stops and the connection to the provider is closed. Back in the app, a movie or episode is paused where you were and Play carries on; Live TV reconnects on Play; the Live TV preview asks for OK again. Nothing resumes by itself. Downloads carry on (D-255).

![The player paused after the TV woke from standby](media/stop-on-standby.webp)

![A movie playing, the TV going to standby and coming back paused](media/stop-on-standby-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ➖. A computer that sleeps stops by itself; a minimised window keeps playing.

**Code:** `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/TvPlayerView.kt`, `apps/tv-app/src/player/PlayerScreen.tsx`, `packages/screens/src/VideoPreview.tsx`

### Picture in picture

The video carries on in a small window while you do something else. On a phone or tablet it starts by itself when you leave the app (Home or recent apps) while a video plays: only the video shows, with a play / pause button, and closing the window stops playback. It can be turned off under the account menu → Library & devices → Playback; the setting stays on this device. In the small window the next episode does not start by itself. On the desktop app the player has a Picture in picture button (D-256).

![The player with its picture in picture button](media/picture-in-picture.webp)

![Animation: the pointer moves to the picture in picture button](media/picture-in-picture-demo.webp)

[▶ Watch with sound](https://brunoccst.github.io/iptv-player/?v=picture-in-picture)

**Apps:** TV ➖ (the remote has no easy way back to a small window) · Phone ✅ · Desktop ✅

**Code:** `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/PictureInPicture.kt`, `apps/tv-app/plugins/withPictureInPicture.js`, `apps/tv-app/src/player/pictureInPicture.ts`, `apps/tv-app/src/playbackSettings.ts`, `apps/tv-app/src/components/PlaybackSettings.tsx`, `apps/tv-app/src/player/PlayerScreen.tsx`, `apps/web-player/src/features/player/PlayerOverlay.tsx`

### Playback errors

When a stream does not play, the error and the Log say why: the provider's answer (max connections, not found, expired, …), or a video the device cannot decode (D-074). The apps try the provider's stream server when the portal fails (D-088). When the provider's server stops answering in the middle of a video, the TV and phone app say so on screen ("The provider stopped sending the video. Reconnecting…") and carry on from the same point on the stream server, then the HLS copy; when nothing answers, the message says it is a problem on the provider's side and offers Try again, which starts again from where the video stopped. The desktop app gives the same message and Try again (D-074). What Chromium cannot decode (HEVC without a decoder, Xvid, MPEG-2, AVI; Dolby Digital, DTS or TrueHD sound) the desktop app converts while it plays, with the FFmpeg it brings along: a video that does not load, or plays without sound, starts again converted from the same point, and seeking past the converted part converts from there (D-189). With an NVIDIA, Intel, AMD or Apple graphics chip the conversion runs on it and keeps 4K; otherwise it runs on the processor at up to 1080p (D-224). Every audio track is converted, so the audio menu still offers them all, and the profile's language plays first; hovering over the timeline shows pictures the app takes with FFmpeg; downloads the computer cannot decode are converted the same way (D-192, issue #270). Text subtitles are kept too, so the Subtitles menu lists them all, and an MKV is read before it plays: sound to convert, several audio tracks or subtitles start converted, with the picture copied when the computer decodes it (D-236). Only when that fails too does the error offer Open in VLC.

![A message saying the provider does not have the video file](media/playback-errors.webp)

![Animation: Play is clicked and the player says why it cannot play](media/playback-errors-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/playback/sources.ts`, `packages/shared/src/playback/probe.ts`, `apps/web-player/src/features/player/playbackEngine.ts`, `apps/tv-app/src/player/PlayerScreen.tsx`, `apps/desktop/lib/transcoder.mjs`

### Connection limit

Before a stream starts, the apps ask the provider how many of the account's streams are in use. When all are, they say so and offer Play anyway or Go back, instead of a stream the provider refuses. They do not ask while switching channels or going on to the next episode, since the provider still counts the app's own stream then (D-175).

![A message saying all streams of the account are in use](media/connection-limit.webp)

![Animation: Play is clicked and the app offers Play anyway or Go back](media/connection-limit-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/playback/connectionLimit.ts`, `packages/shared/src/direct/xtream.ts`, `apps/tv-app/src/player/PlayerScreen.tsx`, `apps/web-player/src/features/player/PlayerOverlay.tsx`

### Audio decoder (TV and phone)

FFmpeg decoders for Dolby Digital / Plus and DTS are built in; the account menu → Library & devices → Playback chooses them or the device's decoders first. When the device's decoder fails on a title, the player switches to FFmpeg on its own, from the same point, and keeps that choice for the next titles (D-059).

![The Audio decoder dialog with the device or FFmpeg first](media/audio-decoder-tv-and-phone.webp)

![Opening the Audio decoder dialog from the account menu](media/audio-decoder-tv-and-phone-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ➖ (Chromium decodes itself).

**Code:** `apps/tv-app/modules/tv-media/android/build.gradle`, `apps/tv-app/src/playbackSettings.ts`, `apps/tv-app/src/components/PlaybackSettings.tsx`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/TvPlayerView.kt`

### Open in another player

Hands a movie or episode to another player app with the provider's User-Agent: VLC, MX Player, Just Player and others on TV and phone, VLC in the desktop app (D-057, D-081). From movie details and the episode "…" menu. Not for Kids profiles. On TV and phone, MX Player and Just Player start where you left off, and where any of these players stops is saved as the title's progress when you come back (issue #234). On the computer, VLC starts where you left off, and where it is is saved every minute while it plays and when it closes (D-191, issue #265).

![Movie details with the Open in VLC button](media/open-in-another-player.webp)

![Opening a movie in VLC from its details](media/open-in-another-player-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. TV and phone: any player app · desktop: VLC.

**Code:** `apps/tv-app/src/player/externalPlayer.ts`, `apps/tv-app/src/player/useExternalPlayer.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/TvMediaModule.kt`, `apps/web-player/src/components/vlc.ts`, `apps/desktop/app.mjs`, `apps/desktop/lib/vlc.mjs`

## Live TV

### TV guide

The Live TV page: categories on the left, a guide grid of channels and programmes (now and the next hours) on the right, with Earlier / Now / Later. The hours start on the local :00 or :30, also in zones such as UTC+5:45 (issue #225). Each channel's own short guide (its next 12 programmes) is filled in from the provider's full TV guide for the next two days, so hours further ahead are not empty (issue #229, issue #248); their descriptions come from the provider's guide for that channel when the programme is opened (issue #248). The categories and the guide each scroll on their own; the time header and channel column stay put (D-088, D-032). Selecting a channel plays it; the desktop app plays providers' HLS or, when they have none, MPEG-TS live streams (issue #220). TV: ↑/↓ in the categories move one category at a time and keep the focused one in the middle of the list; Channel +/− move a page up or down (issue #179). TV: → on a row's last programme shows the next hour; once the guide is ahead of now, ← on the first programme goes back an hour (issue #240). Live TV opens on Favorites, or on the first category when there are none; there is no list of every channel, which providers make tens of thousands long. Each category shows how many channels it holds, and only the selected channel's guide is downloaded.

![The Live TV page with categories, channels and programmes](media/tv-guide.webp)

![Animation: a category is chosen and the guide moves to later hours](media/tv-guide-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. ↑/↓ through the categories, Channel +/− and moving the hours with ←/→ are TV only (phone and desktop: Earlier / Later).

**Code:** `packages/shared/src/epg/guide.ts`, `packages/shared/src/direct/directApiClient.ts`, `packages/shared/src/stores/epgStore.ts`, `packages/shared/src/react.ts`, `packages/screens/src/LiveScreen.tsx`, `apps/web-player/src/features/live/LiveTvPage.tsx`

### Favorite channels

Each profile can keep up to 100 channels in **Favorites**, the first category on Live TV, newest first. TV: hold OK on a channel, on the Live TV page or in the channel overlay, adds or removes it (the Red key too, on remotes that send it; D-268). Favorite channels carry ♥ in both. Phone and desktop: **♡ Favorite** under the preview of the chosen channel, or the ♡ button on its row in the overlay. In the overlay, Favorites is among the categories once there are some (TV: favorite channels carry ♥); a channel removed while that list is open stays in it until the category is chosen again, so it can be added back. Kids profiles see only the channels they are allowed. Favorites are part of sync and backups; on sync, the later add or removal of each channel wins (D-257, issue #337). They appear on Live TV only, not in My List or on Home.

![A favorite channel in the Favorites category](media/favorite-channels.webp)

![Animation: a channel is added to favorites and found there](media/favorite-channels-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. TV: hold OK or the Red key · phone and desktop: ♡ buttons.

**Code:** `packages/shared/src/playback/favoriteChannels.ts`, `packages/shared/src/hooks.ts`, `packages/screens/src/LiveScreen.tsx`, `packages/screens/src/GuideOverlay.tsx`, `apps/tv-app/src/tv/colourKeys.tsx`, `packages/shared/src/profiles/listDates.ts`

### Catch-up

On channels whose provider keeps recordings, past programmes can be watched from the recording, and the programme on now from its start. Recorded programmes carry ↺ in the guide, which goes back up to a day; programmes older than the provider says it keeps them (`tv_archive_duration`) are not offered (issue #247). TV: OK on an ended programme plays it, holding OK on the programme on now starts it from the beginning. Phone and desktop: **From the start** is under the programme on now; choose an ended one and press Watch recording. Both the Live TV guide and the channel list over the video offer it (issue #413). In Live TV, choosing an ended recorded programme shows Watch recording on the preview, also before the channel's preview is loaded (issue #358). A recording plays like a video: pause, seek and skip work, there is no LIVE tag, and no progress is kept (D-032, issue #226).

![Live TV with a From the start button under the programme on now](media/catch-up.webp)

![Animation: From the start is pressed and the programme on now plays from its beginning](media/catch-up-demo.webp)

[▶ Watch with sound](https://brunoccst.github.io/iptv-player/?v=catch-up)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/playback/catchup.ts`, `packages/shared/src/direct/xtream.ts`, `packages/shared/src/direct/directApiClient.ts`, `packages/screens/src/LiveScreen.tsx`, `apps/web-player/src/features/live/LiveTvPage.tsx`, `apps/web-player/src/features/player/playbackEngine.ts`, `packages/shared/src/direct/sqlLibrary.ts`

### Guide reminders

A programme that has not started can get a reminder. When it starts, the app says so over whatever is on screen, the player included: "Starting now" with the programme and channel, **Watch** tunes to the channel, **Dismiss** closes it. Programmes with a reminder carry 🔔 in the Live TV guide. TV: hold OK on the programme (again to cancel); the chosen programme says so. Phone and desktop: choose the programme, then **Remind me** under it (**Cancel reminder** to take it off). The desktop app also shows a system notification when its window is in the background. Reminders belong to the profile and are carried over when pairing devices. On the phone and tablet a notification says so too, even with the app closed; tapping it opens the app with Watch. The desktop app shows them with its window closed too when **Start with the computer** is on (D-226). On the TV, a reminder opens the app when its programme starts, even from another app or the home screen, once "Display over other apps" is allowed: Live TV asks for it once while there are reminders, with **Open settings** (D-238, issue #309). Without it, the TV shows them only while the app is open. Every app still shows a reminder up to 10 minutes after the start (D-222, issue #263, D-184, issue #239).

![Live TV with a chosen upcoming programme marked with a bell and a Cancel reminder button under it](media/guide-reminders.webp)

![Animation: an upcoming programme is chosen on Live TV and Remind me puts a bell on it](media/guide-reminders-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. TV: hold OK · phone and desktop: Remind me.

**Code:** `packages/shared/src/playback/reminders.ts`, `packages/shared/src/hooks.ts`, `packages/screens/src/LiveScreen.tsx`, `packages/screens/src/ReminderDialog.tsx`, `apps/tv-app/src/components/ReminderDialog.tsx`, `apps/tv-app/src/tv/reminderAlarms.ts`, `apps/tv-app/src/components/OpenOnReminderPrompt.tsx`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/ReminderAlarms.kt`, `apps/web-player/src/features/live/LiveTvPage.tsx`, `apps/web-player/src/features/live/Reminder.tsx`

### Guide over the playing channel

A see-through overlay over the playing video, in two levels, to switch channel or watch a past programme without leaving it (D-252). TV: ↑; phone: swipe up in the middle of the video (the sides set brightness and volume, D-046) or the Guide button; desktop: the Guide button or G (D-058, D-081).

- **Channel list:** a quarter of the screen wide, the category's channels with their number, logo and what is on now. It opens on the playing channel, wherever it is in the list (issue #339). Only about 40 channels around it load at first; more load as you move towards either end, so long lists stay quick on old TVs. OK (a tap or click) on a channel plays it, also when it has no guide (D-253).
- **The channel's programme:** → on a channel (phones and desktop: its › button) opens its programme beside the list (half the screen together; phones: in place of the list). It runs from a day back on channels with recordings (3 hours back on others) to about a day ahead, with day headings. The programme on now is marked LIVE and switches to the channel; past programmes marked ↺ Replay play from the provider's recordings (issue #226). The focused programme's time and description show below the list.
- **Categories:** ← on a channel (phones and desktop: the category name above the list) lists the live categories to the left of the list. Choosing one shows its channels, so you can switch to a channel of another category without leaving the video (D-253).
- **Back:** ← from a programme, → from the categories, or Back (desktop: Escape) goes back to the channel list, then closes. TV and phones close it by themselves after a few seconds without input.

![The guide over a playing channel](media/guide-over-the-playing-channel.webp)

![Animation: the guide is opened and then a channel's programme](media/guide-over-the-playing-channel-demo.webp)

[▶ Watch with sound](https://brunoccst.github.io/iptv-player/?v=guide-over-the-playing-channel)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. TV: ↑ · phone and desktop: Guide button · desktop: also G.

**Code:** `packages/screens/src/GuideOverlay.tsx`, `packages/shared/src/epg/overlay.ts`, `apps/tv-app/src/player/PlayerScreen.tsx`, `apps/web-player/src/features/player/PlayerOverlay.tsx`

### Channels watched last

Each profile keeps its last 20 channels. Home's live row lists them; on TV, ↓ in a live channel shows the last 10 in a strip to switch to (D-129).

![Home with the recently watched channels](media/channels-watched-last.webp)

![Animation: two channels were watched and Home lists them](media/channels-watched-last-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. The strip under a live channel is TV only.

**Code:** `packages/shared/src/playback/recentChannels.ts`, `packages/shared/src/hooks.ts`, `apps/tv-app/src/player/RecentChannelsOverlay.tsx`

## Search

### Titles, channels and programmes

Finds movies, series, live channels and programmes of the TV guide on now or in the next two days, also from guides that leave out when a programme ends (issue #241); a programme plays the channel that shows it (D-130). Hidden categories are still searched (D-110). Movies and series load in pages as you move down; channels and programmes show the first 30 each. Every app filters them by All, Movies, Series or Live TV (D-094, D-047).

![Search results with live channels](media/titles-channels-and-programmes.webp)

![Animation: a word is typed and the results are filtered to Live TV](media/titles-channels-and-programmes-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/screens/src/TopNav.tsx`, `packages/shared/src/search/useSearchQuery.ts`, `packages/shared/src/search/searchDelay.ts`, `packages/shared/src/direct/directApiClient.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/XmltvFilter.kt`, `packages/screens/src/SearchScreen.tsx`, `apps/tv-app/src/screens/SearchScreen.tsx`, `apps/web-player/src/features/browse/SearchPage.tsx`

## My List

### Watchlist

A watchlist per profile: add from details or the card menu; it has a Home row and its own page (D-055).

A title on My List carries a bookmark at the top right of its cover. The details button is the same bookmark: outlined when the title is not on My List, filled when it is (issue #157). On TV the focus stays on it after pressing it: while details are open, nothing on the page behind them can take the focus (D-069).

![My List page with one saved movie, a bookmark on its cover](media/watchlist.webp)

![Animation: a movie is opened, added with the bookmark button, and shown on the My List page](media/watchlist-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/stores/watchlistStore.ts`, `packages/screens/src/MyListScreen.tsx`, `packages/screens/src/TitleCard.tsx`, `packages/screens/src/ui/pageFocus.ts`, `apps/tv-app/src/screenHost.tsx`, `apps/web-player/src/features/browse/MyListPage.tsx`

### Better quality on My List

When a movie on My List was only available as a cinema copy (CAM, TS, TC or SCR, the tag on its cover) and a better copy arrives, Home shows a popup: "Better quality on My List" with the movie's cover and a line such as "Now 1080p, was TS". **Play** starts the best of the better copies, **More Info** opens its details, **OK** or Back closes it. Several movies that got better are listed in one popup. Each upgrade is shown once to the profile whose list has the movie; a movie that turns into a cinema copy again is announced again when it gets better. Any copy without a cinema tag counts as better, as for the cover's tag. With languages chosen for the profile, only copies in those languages count: a better French copy is not announced while the English and Portuguese ones are still TS, and a title with no copy in them is not announced at all (DECISIONS.md#d-235). The check runs when the app opens and after each library update (the app updates the library in the background once a day). The popup never shows during playback or over details (DECISIONS.md#d-176). A series is announced the same way when every version of it was a cinema copy and a better version arrives; it has **More Info** only, which opens it on the better version (issue #251). A single episode that gets better is not announced: the provider's lists tag versions, not episodes.

![The Better quality on My List popup](media/better-quality-on-my-list.webp)

![Animation: the library is refreshed, the popup appears and the movie is opened](media/better-quality-on-my-list-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/stores/watchlistStore.ts`, `packages/shared/src/profiles/contentLanguages.ts`, `packages/shared/src/hooks.ts`, `packages/shared/src/direct/directApiClient.ts`, `packages/screens/src/QualityUpgradeDialog.tsx`

### New seasons of watched series

When a series the profile watched (any episode played, or the series marked watched) gets a new season, Home shows a popup: "New seasons" with the series' cover and a line such as "Season 3 is out" ("Seasons 3 to 4 are out" when more came). **More Info** opens the series, **OK** or Back closes it. Several series are listed in one popup. Each new season is shown once per profile, and a season already dismissed on a synced device is not shown again. Only versions in the profile's content languages count, so a new season that exists only in another language is not announced. A series is first noted without a popup, and a profile already watching the newest season is not told about it. The check runs when the app opens or the profile changes and after each library update; it starts once Home shows its first rows and reads one series at a time, so the popup can appear a little later; the provider's season lists are read again at most every 12 hours. The popup shows on Home only, after the "Better quality on My List" one, never during playback or over details (DECISIONS.md#d-234).

![The New seasons popup on Home with a series and More Info](media/new-seasons-of-watched-series.webp)

![The popup opening on Home and More Info going to the series](media/new-seasons-of-watched-series-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/stores/newSeasonsStore.ts`, `packages/shared/src/stores/homeGate.ts`, `packages/shared/src/appContext.ts`, `packages/shared/src/hooks.ts`, `packages/shared/src/pairing/settings.ts`, `packages/screens/src/NewSeasonsDialog.tsx`

## Downloads

### Offline downloads

Download movies and episodes to watch without a connection; My Downloads lists them. Downloads are encrypted, play only in the app, are deleted on sign-out and need the app online every 30 days (D-024, D-029, D-050). In the desktop app, a download the computer cannot decode (HEVC, Dolby sound…) is converted while it plays, like a stream (D-192).

In the desktop app, closing the window while something downloads hides the window instead, and the downloads go on; a tray icon opens the app again or quits it, and the app closes by itself when they are done (issue #219, D-187). Accounts with more than one stream download up to three titles at once, keeping one stream free for watching.

On the TV, My Downloads draws only the downloads near the focus, keeps the focused one in the middle of the screen and moves at most about 7 downloads a second while ↑ or ↓ is held, without skipping any (D-275).

![My Downloads with one movie](media/offline-downloads.webp)

![Animation: a movie is downloaded and listed in My Downloads](media/offline-downloads-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/screens/src/DownloadsScreen.tsx`, `apps/tv-app/src/downloads/downloadsStore.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/DownloadCenter.kt`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/OfflineKey.kt`, `apps/web-player/src/offline/downloadManager.ts`, `apps/web-player/src/offline/offlineResponder.ts`, `apps/web-player/src/offline/desktopReads.ts`, `apps/web-player/src/features/downloads/backgroundDownloads.ts`, `apps/desktop/app.mjs`, `packages/shared/src/playback/offlineAccess.ts`

## Profiles

### Profiles and Kids

Several profiles per account, each with its own progress, My List, settings and languages. A Kids profile only shows children's categories (from their names, or the ones a parent picks) and has a smaller account menu (D-053).

Every time the app opens it asks "Who's watching?"; an account with a single profile opens it directly (D-151).

Each profile shows a coloured square with its first letter, or a picture picked in the profile editor under **Picture**: a fox, panda, cat, frog, lion, owl, robot or dinosaur, made for kids. **No picture** goes back to the letter, and picking a colour does too. The picture shows on "Who's watching?", in the top bar and in the account menu, and is saved with the profile, so it syncs and is kept in backups like its colour (D-254).

![The profile editor with colors, pictures and the Kids box](media/profiles-and-kids.webp)

![Animation: a picture is picked for a profile](media/profiles-and-kids-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/profiles/kidsFilter.ts`, `packages/shared/src/appContext.ts`, `packages/shared/src/stores/sessionStore.ts`, `packages/screens/src/ProfilesScreen.tsx`, `packages/screens/src/ui/ProfileAvatar.tsx`, `packages/shared/src/design/avatar.ts`, `packages/shared/src/design/avatarPictures.ts`, `packages/screens/src/KidsCategories.tsx`, `apps/tv-app/src/screens/ProfilesScreen.tsx`, `apps/web-player/src/features/profiles/ProfilePicker.tsx`

### Parental PIN

An optional PIN locks leaving a Kids profile and managing profiles (D-054).

![The keypad to choose a parental PIN](media/parental-pin.webp)

![Animation: a PIN is typed twice and saved](media/parental-pin-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/stores/pinStore.ts`, `packages/screens/src/PinPad.tsx`, `packages/screens/src/PinSettings.tsx`

### Content language filter

Per profile: only titles with audio or subtitles in the chosen languages, read from the titles' and categories' names (D-063). The choice applies on **Save**; **Cancel** leaves the filter as it was (D-232). The order the languages are ticked in is their priority, shown as a number next to each ("1. English", "2. German"); unticking one moves the later ones up. A title starts with its version in the first of them it has, and the order decides which of equally good versions is "(best)" (D-063, D-087).

![The language filter with two languages numbered](media/content-language-filter.webp)

![Animation: languages are ticked in order and saved](media/content-language-filter-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/profiles/contentLanguages.ts`, `packages/shared/src/stores/profilePrefsStore.ts`, `packages/shared/src/hooks.ts`, `packages/shared/src/appContext.ts`, `packages/shared/src/direct/sqlLibrary.ts`, `packages/shared/src/playback/playbackChoices.ts`, `packages/screens/src/LanguageSettings.tsx`

### Categories shown

Per profile, hide categories from browsing (bars, lists, Home, Live TV, guide); search still finds them. "Select all" unchecks or checks a whole section (D-110).

![The list of categories with one unticked](media/categories-shown.webp)

![Animation: a category is hidden and leaves the Movies page](media/categories-shown-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/profiles/hiddenCategories.ts`, `packages/shared/src/hooks.ts`, `packages/shared/src/direct/sqlLibrary.ts`, `packages/screens/src/HiddenCategories.tsx`

### App language

English, Português (Brasil), Deutsch and Srpskohrvatski (BiH), per profile: account menu → App → App language, or on the sign-in page. A first start follows the device's language (D-084).

![The app language box](media/app-language.webp)

![Animation: Deutsch is picked and the app switches to German](media/app-language-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/shared/src/i18n/i18n.ts`, `packages/shared/src/i18n/uiLanguage.ts`, `packages/shared/src/i18n/catalogs`, `packages/screens/src/AppLanguageDialog.tsx`

## Devices

### Sign in and sync by QR code

Every app shows a QR code: on the sign-in page, and under account menu → Library & devices → Sync with another device. Phones and tablets with a camera can also scan one: Scan a code in that dialog, or on the sign-in page (D-178). The desktop app scans with the computer's webcam the same way: Scan a code instead in that dialog, or Scan a code on the sign-in page (issue #254). The sign-in is passed on, and profiles, My List and progress are merged on both devices (D-060). Whichever device is signed in passes its sign-in on: a signed-in phone that scans a signed-out device's code signs that device in; a signed-out phone or tablet that scans a signed-in device's code signs itself in (D-178). Both signed in to different accounts are refused.

Each profile's settings go along and end up the same on both devices (D-060): content languages, app language, the subtitles, audio and version last picked, hidden categories, a kids profile's categories, watched series and recently watched channels, plus the automatic-subtitles settings. Where both devices had a different choice, the one made last wins (the scanning device's for choices from before dates were kept). Watched series, guide reminders and recent channels go entry by entry: marking a series not watched or cancelling a reminder stays that way, and recent channels list the last watched first, whichever device watched them (D-229). The parental PIN goes along the same way: setting, changing or removing it reaches the other device (D-229). What belongs to the device stays on it: the TV's audio decoder, the language the device shows before a profile is picked, downloads, and update choices.

![The sign-in page with a QR code and the Scan a code button](media/sign-in-and-sync-by-qr-code.webp)

![A computer scanning the code of a signed-in device and signing itself in](media/sign-in-and-sync-by-qr-code-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. Every app shows the code; phones, tablets and computers with a camera also scan one.

**Code:** `packages/shared/src/pairing/pairing.ts`, `packages/shared/src/pairing/settings.ts`, `packages/shared/src/pairing/sealed.ts`, `packages/shared/src/pairing/usePairingServer.ts`, `apps/tv-app/src/pairing/pairing.ts`, `apps/tv-app/src/pairing/PairingDialogs.tsx`, `apps/tv-app/src/screens/LoginScreen.tsx`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/PairingServer.kt`, `apps/web-player/src/features/pairing/SyncWithPhone.tsx`, `apps/web-player/src/features/pairing/WebcamScanner.tsx`, `apps/web-player/src/features/pairing/pairing.ts`, `apps/desktop/app.mjs`, `apps/desktop/lib/remoteServer.mjs`

### Staying in sync with the TV

After a phone, tablet or computer has scanned the TV's code once, it keeps its profiles, progress and My List in step with that TV on its own (issue #227, D-186): when the app opens, when it comes back to the front, and every 10 minutes while it is open, as long as the TV app is open on the same home network. The TV merges and answers with the merged lists, so two phones paired with the same TV also end up the same through it. Per title the newest progress wins. Removing a title from My List or Continue watching, or deleting a profile, carries over too; adding the title again later brings it back. A renamed profile keeps the name it was given last. Profile settings (languages, subtitles, hidden categories and the like) sync too, each keeping the choice made last (D-225), and so do watched series, guide reminders, recent channels and the parental PIN (D-229). When the router gives the TV a new address, the other devices find it again on the home network on their own (D-239). The computer works the same way (D-240): a phone or tablet that scans the desktop app's code keeps in step with that computer too, while the app is open or waits in the tray, so phone and computer stay the same with the TV off. A phone paired with both syncs with each, so the three end up the same. Two phones that share no TV or computer don't sync on their own (issue #268).

![My List on a computer with a title added on the other device](media/staying-in-sync-with-the-tv.webp)

![A title added on the other device appearing in My List when the window comes back](media/staying-in-sync-with-the-tv-demo.webp)

**Apps:** TV ✅ (the other devices sync with it) · Phone ✅ · Desktop ✅ (syncs with the TV, and phones sync with it)

**Code:** `packages/shared/src/pairing/autoSync.ts`, `packages/shared/src/pairing/remote.ts`, `packages/shared/src/pairing/pairing.ts`, `packages/shared/src/pairing/settings.ts`, `packages/shared/src/profiles/listDates.ts`, `packages/shared/src/stores/pinStore.ts`, `packages/shared/src/direct/removals.ts`, `apps/tv-app/src/pairing/remote.ts`, `apps/web-player/src/features/pairing/pairing.ts`, `apps/desktop/app.mjs`

### Play on TV

After pairing, the phone app starts a title on the TV (D-061). When the TV got a new address from the router, the phone finds it again on the home network (D-239).

![Mock-up, filmed as by hand: a phone beside a TV says "Playing on Living room TV" while the TV plays the film](media/play-on-tv.webp)

![Animation, a mock-up: a phone scans the TV's QR code, its TV button is tapped and the film starts on the TV](media/play-on-tv-demo.webp)

[▶ Watch with sound](https://brunoccst.github.io/iptv-player/?v=play-on-tv) (a mock-up around the app's screens, not a recording of a real TV).

**Apps:** TV ✅ receives · Phone ✅ sends · Desktop ➖

**Code:** `packages/shared/src/pairing/remote.ts`, `apps/tv-app/src/pairing/remote.ts`, `apps/tv-app/src/pairing/usePlayOnTv.ts`, `apps/tv-app/src/App.tsx`

## App

### Account menu

The avatar at the top right opens it: other profiles, then the groups Profiles, Library & devices and App, each opening in place with a back arrow, and Sign out (D-079). On desktop it stays open while the mouse moves off it; a click elsewhere, the avatar again or Escape closes it (issue #155).

![The account menu with a group open](media/account-menu.webp)

![Animation: the menu is opened and its groups are visited](media/account-menu-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/screens/src/AccountMenu.tsx`, `packages/screens/src/TopNav.tsx`, `apps/tv-app/src/components/AccountMenu.tsx`, `apps/tv-app/src/navigation/navStore.ts`, `apps/web-player/src/features/shell/TopNav.tsx`

### Save and Cancel in dialogs

Every box that changes a setting has the same two buttons: **Save** keeps the changes, **Cancel** closes without them, and so do Back and Escape. They stand in a column on the right of the box, Save on top, always in view beside a long list that scrolls on its own. On TV, Right from any row of the list goes to Save, and Left goes back to the row you came from (D-233). Right from the last tab of a box with tabs (Movies, Series, Live TV) goes to Save too, and Left from Save comes back to that tab, also after moving down to the filter under the tabs (D-247). On a narrow window (a phone held upright), and in the profile editor and the backup box, they sit at the bottom right instead. Some boxes add their own button (Delete Profile, Automatic). Boxes that apply a choice when it is picked (App language, Merge with another title) have only Cancel there (D-232).

![A settings box with Save and Cancel in a column on the right](media/save-and-cancel-in-dialogs.webp)

![Animation: a change is made and dropped with Cancel](media/save-and-cancel-in-dialogs-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/screens/src/ui/DialogActions.tsx`, `packages/screens/src/ui/Dialog.tsx`, `packages/screens/src/ui/dialogFocus.ts` (TV: tabs and Save, D-247)

### Close button in dialogs

Every box and popup on the desktop and phone has an **X** at its top right that closes it, the same as Cancel, Close, Back or Escape: the log, About, settings boxes, the profile editor, the Home popups and the long-press menu included (D-237). The TV shows no X: its remote's Back closes every box, and focus stays on the box's own buttons.

![A box with an X at its top right](media/close-button-in-dialogs.webp)

![Animation: the box is closed with the X](media/close-button-in-dialogs-demo.webp)

**Apps:** TV ➖ · Phone ✅ · Desktop ✅

**Code:** `packages/screens/src/ui/Dialog.tsx`, `packages/screens/src/ProfilesScreen.tsx`, `apps/web-player/src/components/Modal.tsx`

### About

The installed version (MAJOR.MINOR.PATCH, D-070) and the commit and date it was built from; TV and phone also show whether Dolby / DTS audio is included and the Android version, the desktop app which system it is built for. Account menu → App → About.

![The About box](media/about.webp)

![Animation: About is opened from the account menu](media/about-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `packages/screens/src/AboutDialog.tsx`, `apps/tv-app/src/about.ts`, `apps/tv-app/app.config.ts`, `apps/web-player/src/features/shell/about.ts`, `apps/web-player/src/buildInfo.ts`, `apps/web-player/vite.config.ts`

### Diagnostics log

What the app did, with the provider's answers, timings and native crashes, to share (TV, phone) or save and copy (desktop). Account menu → App → Log (D-039, D-074, D-115).

To see why loading is slow, it says how long a library update took, step by step, and how long Home took to show its first row; TV and phone also split each list into waiting for the provider, parsing and saving, and say when database calls had to wait for others (D-259).

The log never shows the provider's server address, usernames, passwords, keys or tokens, e-mail or IP addresses; public services (TMDB, OpenSubtitles, GitHub) keep their address (D-039).

On a phone paired with a TV, Log → **Get TV log** fetches the TV's log over the home network and opens the phone's share sheet with it, so it can be sent from the phone (D-039). The TV app must be running and signed in, on any page; the phone app is the one in use. The TV's Log page says how.

![The diagnostics log](media/diagnostics-log.webp)

![Animation: the log is opened and scrolled](media/diagnostics-log-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅. TV: share · phone: share, get the TV's log · desktop: save or copy.

**Code:** `packages/shared/src/utils/logger.ts`, `packages/screens/src/LogView.tsx`, `packages/shared/src/pairing/remote.ts`, `apps/tv-app/src/diagnostics/logReport.ts`, `apps/tv-app/src/pairing/remote.ts`, `apps/tv-app/src/startupLog.ts`, `apps/tv-app/src/screens/LogScreen.tsx`, `apps/tv-app/src/diagnostics/stallWatch.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/CrashLog.kt`, `apps/web-player/src/features/shell/LogDialog.tsx`; load timings: `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/ListReader.kt`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/LibraryDb.kt`, `packages/shared/src/direct/sqlLibrary.ts`, `packages/screens/src/HomeScreen.tsx`

### App updates

The apps look for new versions in this repository's releases (D-062, D-073): TV and phone download the APK, check it and open the Android installer; the desktop app installs updates itself on Windows and with the AppImage, and points to the download on macOS and with the .deb. While an accepted update downloads, the TV and phone show its percentage in the update dialog, and the desktop app at the top right of the window and on its taskbar icon, until it asks to restart (D-073). Account menu → App → Check for updates. Each release says what is new (D-143). If an installed app cannot start at all (a broken build), it shows "The app could not start" with the error and an Update now button (the desktop app also has Download from GitHub), so the fixed version installs without reinstalling by hand (D-251). The web player in a browser has no installed copy to update.

![The download percentage of an update at the top right of the window](media/app-updates.webp)

![Checking for updates and the new version downloading](media/app-updates-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ✅

**Code:** `apps/tv-app/src/update/updates.ts`, `apps/tv-app/src/update/UpdateDialog.tsx`, `apps/tv-app/src/start/guardedRoot.tsx`, `apps/tv-app/src/start/StartFailedScreen.tsx`, `apps/tv-app/index.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/AppUpdater.kt`, `apps/desktop/main.mjs`, `apps/desktop/app.mjs`, `apps/desktop/rescue.mjs`, `apps/desktop/rescue-preload.cjs`, `apps/desktop/preload.cjs`, `apps/web-player/src/features/shell/UpdateProgress.tsx`, `scripts/release-notes.mjs`

### Full screen (phone and tablet)

The app hides Android's navigation bar, and the taskbar on tablets, on every page (D-177). Swipe up from the bottom edge to show it for a moment. The status bar stays outside the player.

![Home on a phone without the navigation bar](media/full-screen-phone-and-tablet.webp)

![Scrolling on a phone and swiping up to show the navigation bar for a moment](media/full-screen-phone-and-tablet-demo.webp)

**Apps:** TV ➖ (no navigation bar) · Phone ✅ · Desktop ➖ (a window; the player has its own full screen)

**Code:** `apps/tv-app/src/App.tsx`, `apps/tv-app/app.config.ts`

### Close the app (TV and phone)

Account menu → Close the app ends the app completely, like "Force stop" in the system settings.

![The Close the app question on the TV](media/close-the-app-tv-and-phone.webp)

![Choosing Close the app in the account menu and confirming](media/close-the-app-tv-and-phone-demo.webp)

**Apps:** TV ✅ · Phone ✅ · Desktop ➖ (closing the window does it).

**Code:** `apps/tv-app/src/signOut.ts`, `apps/tv-app/modules/tv-media/android/src/main/java/expo/modules/tvmedia/TvMediaModule.kt`

### Start with the computer (desktop)

Account menu → App → **Start with the computer** turns it on or off with **Save** (D-232). When on, the app opens in the tray (the menu bar on macOS) when you sign in to the computer, without a window, and closing the window keeps it there instead of quitting. Guide reminders then still show, as a system notification and the dialog, and downloads go on; clicking the notification or the tray icon opens the window, and **Quit** in the tray icon's menu ends the app (issue #309, D-226).

![The Start with the computer dialog with its box ticked](media/start-with-the-computer-desktop.webp)

![Ticking Start with the computer and saving](media/start-with-the-computer-desktop-demo.webp)

**Apps:** TV ➖ (the TV app runs while the TV is on; Android TV shows notifications poorly) · Phone ➖ (Android alarms show reminders with the app closed, D-222) · Desktop ✅

**Code:** `packages/screens/src/StartupDialog.tsx`, `apps/desktop/app.mjs`, `apps/desktop/lib/helpers.mjs`, `apps/web-player/src/features/live/Reminder.tsx`
