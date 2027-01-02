# Release notes

What is new for people using the apps, per app and version line (MAJOR.MINOR, D-070). Every build published to the `tv-apk` and `desktop` releases carries its version line's section under "What's new" (D-143). What each feature does and how it is reached: [FEATURES.md](FEATURES.md).

## Keeping it current (D-143)

- A pull request that adds or changes something people see or use adds a line under **Latest** of the app's current version line, newest first, with the date and its decision (D-…) or issue. It goes to every app it reaches (the apps on its feature's **Apps:** line in [FEATURES.md](FEATURES.md)).
- Raising MAJOR.MINOR in `apps/tv-app/package.json` or `apps/desktop/package.json` adds a new `### MAJOR.MINOR` section on top of that app's part, saying what is new in it; a version line without notes is not released.
- CI checks it (`npm run lint:release-notes`, in *Lint and format*): each app has a non-empty section for the MAJOR.MINOR in its `package.json`. `tv-apk.yml` and `desktop.yml` stop before building without it, and add the section to the release's notes after the line the apps read their version from (D-062, D-073).

## TV and phone app

### 3.1

A new version line from 2026-10-31 (3.1.0, 3.1.1, …): guide reminders open the TV app, phones sync with the computer, sync finds the TV on its new address, titles you merged by hand stay merged, and Categories shown lists your categories again on TV.

#### Latest

- **Trailer close button higher on a phone held sideways** (2027-01-02, D-278): ✕ now sits at the top of the screen.
- **Trailer screen on phones** (2027-01-01, D-278): the close button is no longer under the status bar or on another icon. The status bar is hidden, YouTube's controls stay on the video, and turning the phone keeps the trailer playing.
- **One line of buttons in the details** (2026-12-28, D-279): where the round buttons do not fit (a phone held upright, a series on the TV), **…** beside Play and Trailer lists them: My List, Watched, Download and the rest. The title is easier to read on bright pictures, and a long one is no longer cut.
- **Home during playback updates the TV home screen** (2026-12-28, D-147, issue #423): pressing Home while something played left the Android TV "Play Next" row as it was until the app was opened again. It now updates at once.
- **Watch from the start is back** (2026-12-28, D-032, issue #413): on channels with recordings, the programme on now can be started from the beginning again. TV: hold OK on it, on Live TV or in the channel list over the video. Phone: **From the start** under it. A channel's programme list over the video opens at what is on now again.
- **Trailer button** (2026-12-28, D-278): a movie's or series' details show **Trailer** beside Play when there is one. It plays full screen with sound; Back closes it. On the TV, OK pauses and plays.
- **Guide reminders are back** (2026-12-28, D-184, issue #408): since the new TV guide nothing could set one. TV: hold OK on a programme that has not started; phone: choose it and press **Remind me** under it.
- **Trailers on Home** (2026-12-28, D-277): when the featured movie has a trailer, it plays muted over its picture, 3 seconds after Home shows, once. It stops when you move down to the rows, open details or leave the app. Phones play it on Wi-Fi only.
- **No more "0% rating"** (2026-12-25, D-049): a movie's details showed 0 % when the provider sent no score for the version opened, even for titles in Top rated. They now show the title's rating from the list, or nothing.
- **Lighter My Downloads** (2026-12-24, D-275, issue #230): on the TV, My Downloads now draws only the downloads near the focus, so a long list stays quick. The focused download stays in the middle, and holding ↑ or ↓ moves one download at a time without jumping to the top bar.
- **Home, My List and My Downloads leave the focus on the top bar** (2026-12-23, D-271): on the TV, picking them there no longer jumps to the first button or cover; press ↓ to go in. Starting the app still lands on Play.
- **Buttons stay inside their box** (2026-12-23, D-274): a box with little text, such as **Back up data** on a Chromecast, had its Cancel button hanging below it, and a long button label was cut off.
- **Long seasons open at once** (2026-12-23, D-273): a season with hundreds of episodes is drawn a part at a time, on the series page and in the player's episode list. The player's list starts at the episode playing.
- **A series opens one version at a time** (2026-12-23, D-272): a series with many versions, such as One Piece, no longer freezes the app when opened. It loads the version and season you are watching; pick another version and it loads then, with its own episodes. Progress from the other versions still counts, and Next stays in the version playing.
- **Movies and Series leave the focus on the top bar** (2026-12-23, D-271): on the TV, opening either page no longer jumps to the first cover; press ↓ to go in. The focused cover in the first row is no longer cut off at the top.
- **Backup on Chromecast** (2026-12-23, D-270): on a TV that cannot save or open files, **Back up data** now offers **Sync with another device**, so you can back up on your phone. The backup boxes' buttons stand beside the text, so the focused one is no longer cut off.
- **Favorite channels without colour keys** (2026-12-23, D-268): on the TV, hold **OK** on a channel, on Live TV or in the channel list over the video, to add it to Favorites or remove it. Favorite channels show ♥.
- **Held ↓ stays in the channel list** (2026-12-23, D-269, issue #386): on the TV, holding ↓ or ↑ in Live TV's channel list no longer moves to the programme guide or skips to the first channel. The focused channel now stays in the middle of the list.
- **Holding ↑ or ↓ no longer jumps** (2026-12-23, D-266): on the TV, holding ↑ or ↓ on Movies, Series or the search results could throw the focus far up the list or back to the first row. It now moves row by row, at most about 7 rows a second so you can follow it, waiting a moment when it is faster than the covers (D-267).
- **Top bar shade reaches the right edge** (2026-12-23): on the TV and on phones, the dark shade behind the top bar over Home now also covers the area behind the profile picture.
- **Shorter library updates** (2026-12-23, D-265): on TV and phones the app now remembers what it compares, so an update no longer reads the whole saved library first. The first update of a library is as before.
- **Refresh library downloads and saves at the same time** (2026-12-23, D-264): on TV and phones each list is now saved while the next part of it downloads, so an update should take less time.
- **Faster backup, no password** (2026-12-23, D-263): backing up no longer asks for a password or takes a long wait. Press **Save backup file**. The file is not encrypted and contains your IPTV sign-in, so keep it private. Older, password-protected backups still restore. Apps from before this change cannot restore the new files; update them first.
- **Faster library updates** (2026-12-23, D-262): when the provider's lists change a little, only the new and changed movies and series are now saved and worked on, instead of the whole library again.
- **Lighter start** (2026-12-23, D-261): the check for new seasons of your series now waits until Home shows its first rows and asks the provider for one series at a time, so it no longer competes with Home or gets refused. The "New seasons" popup can appear a bit later.
- **Home stays fast after the daily update** (2026-12-23, D-260): lists no longer work everything out again after an update that changed nothing, and after one that did it happens during the update. The daily update also shows its progress now, and new titles appear without reopening the app.
- **Load times in the Log** (2026-12-23, D-259): the Log now says where loading time goes: waiting for the provider, parsing and saving each list, reading new names, database calls that had to wait, and how long Home took to show its first row.
- **Picture in picture on phones** (2026-12-23, D-256, issue #335): leaving the app while a video plays now keeps it playing in a small window with a play / pause button. Turn it off under the account menu → Library & devices → Playback. Not on the TV.
- **Next episode on the Android TV home screen** (2026-12-23, D-258, issue #350): after you finish an episode, the Play Next row offers the next one and plays it from the start. It used to drop the series. The Google TV home screen does not show this row.
- **Favorite channels in every app** (2026-12-23, D-257, issue #337): on Live TV, choose a channel and use **♡ Favorite** under the preview (phones) to add it to Favorites, or again to remove it. In the channel overlay, every channel has a ♡ button (phones); on TV the Red key now works in the overlay too, and favorite channels carry ♥. The overlay's categories include Favorites once there are some. A favorite removed on one device no longer comes back after a sync.
- **Playback stops when the TV goes to standby** (2026-12-23, D-255, issue #336): on the TV and on phones, turning the screen off or leaving the app now stops the video and closes its connection to your provider. Back in the app, a movie or episode waits paused where you were, Live TV reconnects when you press Play, and the Live TV preview asks for OK again. Downloads carry on.
- **Profile pictures for kids** (2026-12-13, D-254): a profile can now have a picture instead of its coloured letter: a fox, panda, cat, frog, lion, owl, robot or dinosaur. Pick one under **Picture** when you edit or add a profile (Manage Profiles); **No picture** keeps the letter. The picture shows on "Who's watching?", in the top bar and in the account menu, and syncs to your other devices with the profile.
- **Channel overlay: OK plays, → shows the programme, ← the categories** (2026-12-13, D-253): in the channel overlay over Live TV, OK on a channel plays it again, also channels without a guide, which could not be started before. → opens the channel's programme beside the list, and ← lists the categories, so you can switch to a channel of another category. Back closes them, then the overlay.
- **Channel overlay in two levels** (2026-12-13, D-252): ↑ while watching Live TV now opens a slimmer channel list, a quarter of the screen wide, with what is on now. OK on a channel opens its programme beside the list; from there OK on the live programme switches channel, and on channels with recordings, past programmes play again. Back goes back to the list, then closes. The playing channel now has the focus when the list opens, even far down a long list (issue #339), and only the channels around it load, so the list opens quickly on older TVs.
- **Live TV opens quickly and scrolls all its channels** (2026-12-13): Live TV opened on every channel the provider has and downloaded the guide of 150 channels before it showed anything. It now opens on Favorites (or the first category when there are none), loads only that category, and downloads the guide of the selected channel only, so channels past the 150th have their guide too, and so does Favorites. On the TV, channel names show again, and the list keeps loading channels as you move down instead of stopping after about a page. Every category shows its channel count when the screen opens, instead of 0 until opened, and switching category shows a spinner instead of the previous category's channels.
- **Live TV loads channels lazily** (2026-12-10): on the TV and on phones, Live TV no longer loads all channels on startup. Categories now show their channel count, and channels load only when you open a category. Favorites load when you first open the Favorites category. The app starts faster and uses less memory with large channel lists.
- **A broken app can still update** (2026-11-26, D-251): if the app ever fails to start (an error before or while the first screen shows), it now shows "The app could not start" with the error and an **Update now** button that downloads and installs the newest version, instead of closing.
- **Watch recording before the preview loads** (2026-11-24, issue #358): in Live TV, choosing an ended programme on a channel with recordings showed no Watch recording button until you had loaded the channel's preview with OK. The button now shows straight away, without loading the live stream.
- **Back goes to Home first** (2026-11-22, D-248): on the TV and on phones, Back on Live TV, Movies, Series, Search, My List or My Downloads used to close the app. It now goes to Home, and only Back on Home closes the app.
- **D-pad between the tabs and Save** (2026-11-22, D-247): in Categories shown and Kids categories, Right from the last tab (Live TV) now goes to Save, and Left from Save comes back to the tab you were on, also after moving down to the filter. In the other settings boxes, Right from the end of a row of buttons goes to Save too, instead of doing nothing.
- **One Continue Watching card per series** (2026-11-22, D-246): a series watched in two versions (two languages, say) showed two cards in Home's Continue Watching row, each with a different next episode. It now shows one card, from the episode you watched last, and skips episodes you finished in the other version.
- **Next episode in Continue Watching** (2026-11-21, D-245): when you finish an episode, its series now stays in Home's Continue Watching row as "Next S1:E5" and plays that episode; after the last episode the series leaves the row. Opening the next episode for a few seconds (the countdown starting it, say) no longer hides the series either. Removing a next-episode card keeps it away until you watch the series again. The Android TV home screen's Play Next row still shows titles in progress only (issue #350).
- **EPG stays on the current channel** (2026-11-20, issue #339): when opening the guide during live TV (Up button on the remote), the EPG now scrolls to keep the currently playing channel in view instead of jumping to the top.
- **Season and version boxes show their choice again** (2026-11-19): in a series' details, the Season box next to Episodes and each episode's version box showed only an arrow, with no text, on the TV and on phones. They show the season and the version again.
- **Home's rows load quickly on the TV** (2026-11-15, D-243): Home's rows still took 10 to 20 seconds on TVs with a large library, because each row read the whole library from the TV's storage. Rows now read only small lookups, and the app works out once which titles your profile shows (hidden categories, content languages) and remembers it, with how many titles each row has, until the library changes. The first start after updating prepares them once.
- **Home opens faster** (2026-11-15, D-242): with a large library and many hidden categories or content languages, Home's rows took up to half a minute on the TV. They now load in a few seconds, and the daily library update waits until Home has its titles.
- **Sync with the computer, the TV off** (2026-10-31, D-240, issue #268): a phone or tablet that scans the desktop app's code (account menu → Sync with another device) now keeps in step with that computer on its own, like with the TV, so profiles, progress and My List match even when the TV is off.
- **Sync finds the TV on its new address** (2026-10-31, D-239, issue #268): when your router gives the TV another address, your phone, tablet and computer now find it again on the home network and keep syncing, and Play on TV keeps working, without scanning the TV's code again.
- **Reminders open the app on the TV** (2026-10-31, D-238, issue #309): when a programme you set a reminder for starts, the TV now opens the app with its reminder, even from another app or the home screen. Live TV asks once to allow "Display over other apps", which Android needs for it; Open settings takes you there.
- **Merged titles stay merged** (2026-10-31, D-185, issue #311): a title you merged by hand no longer comes apart again when the provider later gives it a TMDB id or another year. The merge follows it, on this device and your others.
- **Categories shown lists your categories again** (2026-10-31, issue #330): on the TV, Account menu → Profiles → Categories shown showed only the section tabs and Save and Cancel, with no categories. The list is back and scrolls inside the box.

### 3.0

A new version line from 2026-10-24 (3.0.0, 3.0.1, …): guide reminders reach the phone with the app closed, and settings and title splits now sync between your devices.

#### Latest

- **Close button on every box** (2026-10-28, D-237): on phones and tablets, every box and popup now has an X at its top right that closes it, besides the Back button. The TV keeps closing them with Back.
- **Quality tags and upgrades follow your languages** (2026-10-27, D-235): with languages chosen for a profile, the 4K or TS tag on covers and the "Better quality on My List" popup look only at the versions in those languages. A French copy getting better no longer announces a movie whose English and Portuguese copies are still TS.
- **New season of a series you watch** (2026-10-27, D-234): when a series you watched, or marked watched, gets a new season, Home shows a popup with its cover and "Season 3 is out"; More Info opens the series. It shows once per new season and profile, after any "Better quality" popup, and only counts seasons in your profile's content languages.
- **Save and Cancel on the right** (2026-10-27, D-233): in the settings boxes, Save and Cancel now stand in a column on the right of the box instead of under it. On TV, press Right from any row of a list (languages, categories) to reach Save, with no scrolling down; Left goes back to the row you were on. Phones held upright keep them at the bottom.
- **Real language names for subtitles and audio** (2026-10-27, D-090): the player's Audio and Subtitles lists showed codes such as "cs", "sv", "zh" or "hbs-hrv" for many tracks. They now show the language's name (Czech, Swedish, Chinese, Croatian…) in the app language, and a track whose file does not say its language reads "Unknown language" instead of "und".
- **Save and Cancel in every box** (2026-10-26, D-232): every box that changes a setting now ends with Save and Cancel at its bottom right, always in view. The content language filter no longer has Done: its choice applies on Save, and Cancel leaves it as it was.
- **Category lists fit their box** (2026-10-26, D-231): in Categories shown and a Kids profile's categories, a long list of categories now scrolls inside the box instead of running past its bottom, and Save and Cancel stay in view at the bottom right, so you no longer scroll to the end to reach them.
- **Why the provider is not answering** (2026-10-25, D-230): when your provider is down or offline, a warning with an icon now shows on every page except the player, My Downloads included. If the provider sent an error page, the warning quotes what it says, so you can tell a server that is down from one that moved, and points to the account menu → IPTV account to enter a new address.
- **Sync keeps your latest change everywhere** (2026-10-25, D-229): marking a series not watched, cancelling a guide reminder or setting, changing or removing the parental PIN now reaches your other devices instead of being undone by them, and recently watched channels show the one you watched last first, on any device.
- **Edit your IPTV account** (2026-10-25, D-228): the account menu now has IPTV account, showing your provider's server, username and password (hidden until you press Show). Change them there when your provider moves or your password changes, without signing out: profiles, My List and progress stay, and your other devices get the change with the next sync.
- **"Provider unavailable" instead of "offline"** (2026-10-25, D-227): when your provider is down but your internet works, the banner now says your IPTV provider is unavailable instead of "You're offline". Downloads still play from My Downloads.
- **Guide reminders with the app closed** (2026-10-24, D-222, issue #263): on the phone and tablet, a reminder now also comes as a notification when the programme starts, even when the app is closed. Tap it to open the app and tune in with Watch. The app asks once to allow notifications.
- **Profile settings sync on their own** (2026-10-24, D-225, issue #268): with a TV paired, a profile's languages, subtitle and audio choices, hidden categories and other settings now follow along like My List, keeping whatever was changed last on any device.
- **Splits and merges on every device** (2026-10-24, D-223, issue #267): titles you split or merged by hand now reach your other devices with the next sync, and are kept in backups.

### 2.0

From 2026-10-12.

- **Catch-up TV** (D-032): play ended programmes on channels with recordings, or start the current one over. The guide covers two days with descriptions, and search finds programmes.
- **Guide reminders** (D-184): be told when a programme starts, and tune in with one press.
- **Sync** (D-178, D-186): every device shows a sync code, phones and tablets sync with each other, and devices that scanned the TV keep up with it by themselves.
- **My List** (D-176, D-133): a popup when a better copy than a cinema copy arrives; renamed titles stay on your lists.
- **Split or merge titles** by hand (D-185); fewer doubled titles (D-133).
- **Player**: a progress bar you can focus on TV, with preview pictures (D-179, D-180); progress saved from other players (D-057); Dolby and DTS sound fix themselves (D-059); a warning when all your streams are in use (D-175).
- **TV**: rows no longer cut at the screen sides, the remote moves through the guide's hours.
- **Phone and tablet**: full screen without the navigation bar (D-177), clearer player panels.
- **Faster first library build** (D-188).

### 1.0

The first version, 2026-09-27 to 2026-10-11.

- Library on the device: Home, lists, search, details, profiles, progress and My List (D-121); versions of a title grouped (D-133); large libraries work on slow TVs.
- Profiles with "Who's watching?", Kids profiles, parental PIN, hidden categories, content languages (D-151, D-063, D-110).
- Player: previous / next episode, skips that add up, audio, subtitles and versions, automatic subtitles from OpenSubtitles (D-111), phone gestures.
- Watched tags, Continue Watching, card menus, Top rated rows, cinema-copy tags.
- Live TV with a guide, search for programmes, recent channels, colour keys and media keys on TV.
- Continue watching on the Android TV home screen (D-147).
- Sign in and sync by QR code (D-060); the app updates itself.
- English, Português (Brasil), Deutsch and Srpskohrvatski (D-084).

## Desktop app

### 3.1

A new version line from 2026-10-31 (3.1.0, 3.1.1, …): phones sync with this computer, sync finds the TV on its new address, and titles you merged by hand stay merged.

#### Latest

- **One line of buttons in the details** (2026-12-28, D-279): in a narrow window, **…** beside Play lists the buttons that do not fit. The title is easier to read on bright pictures, and a long one is no longer cut.
- **Live TV preview stays in its box** (2026-12-28, issue #414): the preview video no longer covers the Earlier, Favorite and Later buttons or the top of the programme list, and the channel name shows over it.
- **Watch from the start is back** (2026-12-28, D-032, issue #413): on channels with recordings, **From the start** under the programme on now plays it from the beginning, on Live TV and in the channel list over the video. A channel's programme list over the video opens at what is on now again.
- **Trailer button** (2026-12-28, D-278): a movie's or series' details show **Trailer** beside Play when there is one. It plays full screen with sound; Escape closes it.
- **Guide reminders are back** (2026-12-28, D-184, issue #408): since the new TV guide nothing could set one. Choose a programme that has not started and press **Remind me** under it.
- **Home trailers** (2026-12-28, D-277): YouTube's requests are no longer changed like the provider's, which likely made the Home trailer fail; providers that give a whole YouTube link instead of an id now get a trailer too.
- **No more "0% rating"** (2026-12-25, D-049): a movie's details showed 0 % when the provider sent no score for the version opened, even for titles in Top rated. They now show the title's rating from the list, or nothing.
- **The channel guide stays open right after a channel starts** (2026-12-24, issue #392): opened in the first moment, it could close by itself once the stream loaded.
- **Buttons stay inside their box** (2026-12-23, D-274): in a box with little text the buttons beside it no longer hang below it, and a long label takes a second line.
- **Long seasons open at once** (2026-12-23, D-273): a season with hundreds of episodes is drawn a part at a time, on the series page and in the player's episode list. The player's list starts at the episode playing.
- **A series opens one version at a time** (2026-12-23, D-272): a series with many versions, such as One Piece, no longer freezes the app when opened. It loads the version and season you are watching; pick another version and it loads then, with its own episodes. Progress from the other versions still counts, and Next stays in the version playing.
- **Restore box on the sign-in page** (2026-12-23, D-270): its buttons now stand beside the text, as in the other boxes.
- **Faster backup, no password** (2026-12-23, D-263): backing up no longer asks for a password or takes a long wait. Press **Save backup file**. The file is not encrypted and contains your IPTV sign-in, so keep it private. Older, password-protected backups still restore. Apps from before this change cannot restore the new files; update them first.
- **Lighter start** (2026-12-23, D-261): the check for new seasons of your series now waits until Home shows its first rows and asks the provider for one series at a time, so it no longer competes with Home or gets refused. The "New seasons" popup can appear a bit later.
- **Home stays fast after the daily update** (2026-12-23, D-260): lists no longer work everything out again after an update that changed nothing, and after one that did it happens during the update. The daily update also shows its progress now, and new titles appear without reopening the app.
- **Load times in the Log** (2026-12-23, D-259): the Log now says how long reading new names took, part by part, and how long Home took to show its first row.
- **Picture in picture** (2026-12-23, D-256, issue #335): a new button in the player puts the video in a small window that stays on top while you use other programs.
- **Favorite channels in every app** (2026-12-23, D-257, issue #337): on Live TV, choose a channel and use **♡ Favorite** under the preview to add it to Favorites, or again to remove it. In the channel overlay, every channel has a ♡ button, and its categories include Favorites once there are some. A favorite removed on one device no longer comes back after a sync.
- **Profile pictures for kids** (2026-12-13, D-254): a profile can now have a picture instead of its coloured letter: a fox, panda, cat, frog, lion, owl, robot or dinosaur. Pick one under **Picture** when you edit or add a profile (Manage Profiles); **No picture** keeps the letter. The picture shows on "Who's watching?", in the top bar and in the account menu, and syncs to your other devices with the profile.
- **Channel overlay: a click plays, › shows the programme, ☰ the categories** (2026-12-13, D-253): in the channel overlay over Live TV, a click on a channel plays it again, also channels without a guide. The › at the end of a row opens the channel's programme, and the category name above the list lists the categories, so you can switch to a channel of another category. Escape closes them, then the overlay.
- **Channel overlay in two levels** (2026-12-13, D-252): the Guide button (or G) while watching Live TV now opens a slimmer channel list with what is on now. A click on a channel opens its programme beside the list; from there the live programme switches channel, and on channels with recordings, past programmes play again. Escape goes back to the list, then closes. The list opens on the playing channel even far down a long category (issue #339).
- **Live TV opens quickly** (2026-12-13): Live TV opened on every channel the provider has and downloaded the guide of 150 channels before it showed anything. It now opens on Favorites (or the first category when there are none), loads only that category, and downloads the guide of the selected channel only, so channels past the 150th have their guide too, and so does Favorites. Every category shows its channel count when the screen opens, instead of 0 until opened, the channel list no longer jumps or leaves gaps while scrolling, and switching category shows a spinner instead of the previous category's channels.
- **Live TV loads channels lazily** (2026-12-10): in Live TV, categories now show their channel count, and channels load only when you open a category. Favorites load when you first open the Favorites category. The app starts faster and uses less memory with large channel lists.
- **A broken app can still update** (2026-11-26, D-251): if the app ever fails to start (a missing file, an error while starting), it opens a small window with the error and an **Update now** button (and **Download from GitHub**, the only way on macOS and with the .deb) instead of closing, so the fix installs without a reinstall by hand. Without FFmpeg the app still opens, and only videos that need conversion say why they do not play.
- **The app starts again** (2026-11-26): installers built since 2026-11-23 stopped on start with "Cannot find package 'ffmpeg-static'", because the FFmpeg the app plays some videos with was left out of the installer. It is back in, and a test now checks that everything the app needs goes into the installer.
- **Watch recording before the preview loads** (2026-11-24, issue #358): in Live TV, choosing an ended programme on a channel with recordings showed no Watch recording button until you had loaded the channel's preview with OK. The button now shows straight away, without loading the live stream.
- **One Continue Watching card per series** (2026-11-22, D-246): a series watched in two versions (two languages, say) showed two cards in Home's Continue Watching row, each with a different next episode. It now shows one card, from the episode you watched last, and skips episodes you finished in the other version.
- **Next episode in Continue Watching** (2026-11-21, D-245): when you finish an episode, its series now stays in Home's Continue Watching row as "Next S1:E5" and plays that episode; after the last episode the series leaves the row. Opening the next episode for a few seconds (the countdown starting it, say) no longer hides the series either. Removing a next-episode card keeps it away until you watch the series again.
- **Lists read less of the library** (2026-11-15, D-243): Home's rows and the Movies and Series lists read small lookups instead of the whole library, so they load sooner with a large library.
- **Home opens faster** (2026-11-15, D-242): with a large library and many hidden categories or content languages, Home's rows load much sooner, and the daily library update waits until Home has its titles.
- **Trailers without the "Video unavailable" box** (2026-10-31, D-025, issue #222): the muted trailer on Home now fades in only once it really plays. A trailer YouTube removed, or no internet, leaves the movie's backdrop instead of a black YouTube box.
- **Phones sync with the computer** (2026-10-31, D-240, issue #268): the desktop app now listens for the phones and tablets that scanned its code, like the TV, also with its window closed and the app in the tray, so they keep in step with this computer on their own, even when the TV is off. Windows may ask once to allow the app on private networks.
- **Sync finds the TV on its new address** (2026-10-31, D-239, issue #268): when your router gives the TV another address, your phone, tablet and computer now find it again on the home network and keep syncing, without scanning the TV's code again.
- **Merged titles stay merged** (2026-10-31, D-185, issue #311): a title you merged by hand no longer comes apart again when the provider later gives it a TMDB id or another year. The merge follows it, on this device and your others.

### 3.0

A new version line from 2026-10-24 (3.0.0, 3.0.1, …): conversions use the graphics card and keep 4K, and settings and title splits now sync between your devices.

#### Latest

- **Close button on every box** (2026-10-28, D-237): every box and popup now has an X at its top right that closes it, the log included, which had no way to close it other than Escape.
- **Subtitles in converted videos** (2026-10-28, D-236): episodes and movies the app converts (MKV files, Dolby or DTS sound) now keep their subtitles, so a "Multi Sub" episode lists all its languages under Subtitles instead of only Off. MKV files are checked before they play, so sound the computer cannot play is converted from the start, without a few silent seconds and a restart. After the app restarts a conversion part way in, the clock and subtitles now match the picture.
- **Quality tags and upgrades follow your languages** (2026-10-27, D-235): with languages chosen for a profile, the 4K or TS tag on covers and the "Better quality on My List" popup look only at the versions in those languages. A French copy getting better no longer announces a movie whose English and Portuguese copies are still TS.
- **New season of a series you watch** (2026-10-27, D-234): when a series you watched, or marked watched, gets a new season, Home shows a popup with its cover and "Season 3 is out"; More Info opens the series. It shows once per new season and profile, after any "Better quality" popup, and only counts seasons in your profile's content languages.
- **Save and Cancel on the right** (2026-10-27, D-233): in the settings boxes, Save and Cancel now stand in a column on the right of the box instead of under it. On TV, press Right from any row of a list (languages, categories) to reach Save, with no scrolling down; Left goes back to the row you were on. Phones held upright keep them at the bottom.
- **Real language names for subtitles and audio** (2026-10-27, D-090): the player's Audio and Subtitles lists showed codes such as "und", "hbs-hrv" or "ms-ind" for some tracks. They now show the language's name (Croatian, Indonesian…) in the app language, and a track whose file does not say its language reads "Unknown language" instead of "und".
- **Save and Cancel in every box** (2026-10-26, D-232): every box that changes a setting now ends with Save and Cancel at its bottom right, always in view. The content language filter no longer has Done: its choice applies on Save, and Cancel leaves it as it was.
- **Category lists fit their box** (2026-10-26, D-231): in Categories shown and a Kids profile's categories, a long list of categories now scrolls inside the box instead of running past its bottom, and Save and Cancel stay in view at the bottom right, so you no longer scroll to the end to reach them.
- **Why the provider is not answering** (2026-10-25, D-230): when your provider is down or offline, a warning with an icon now shows on every page except the player, My Downloads included. If the provider sent an error page, the warning quotes what it says, so you can tell a server that is down from one that moved, and points to the account menu → IPTV account to enter a new address.
- **Sync keeps your latest change everywhere** (2026-10-25, D-229): marking a series not watched, cancelling a guide reminder or setting, changing or removing the parental PIN now reaches your other devices instead of being undone by them, and recently watched channels show the one you watched last first, on any device.
- **Edit your IPTV account** (2026-10-25, D-228): the account menu now has IPTV account, showing your provider's server, username and password (hidden until you press Show). Change them there when your provider moves or your password changes, without signing out: profiles, My List and progress stay, and your other devices get the change with the next sync.
- **"Provider unavailable" instead of "offline"** (2026-10-25, D-227): when your provider is down but your internet works, the banner now says your IPTV provider is unavailable instead of "You're offline". Downloads still play from My Downloads.
- **Start with the computer** (2026-10-24, D-226, issue #309): account menu → App → Start with the computer. The app then waits in the tray from the moment you sign in to the computer, and closing the window keeps it there, so guide reminders show even when you are not using the app. Quit from the tray icon.
- **Profile settings sync on their own** (2026-10-24, D-225, issue #268): with a TV paired, a profile's languages, subtitle and audio choices, hidden categories and other settings now follow along like My List, keeping whatever was changed last on any device.
- **Splits and merges on every device** (2026-10-24, D-223, issue #267): titles you split or merged by hand now reach your other devices with the next sync, and are kept in backups.
- **Faster conversions in 4K, HDR in true colours** (2026-10-24, D-224, issue #274): videos the app has to convert (HEVC, Dolby sound…) now use your computer's graphics chip (NVIDIA, Intel, AMD or Apple) when it has one, so 4K stays 4K and the processor stays free; without one, nothing changes. HDR videos no longer look grey while converted.

### 2.0

From 2026-10-12.

- **Desktop looks like the TV app** (issue #237): Home, Movies, Series, Search, My List, My Downloads, details, Live TV, sign-in, profiles, menus, dialogs and the player now use the same screens.
- **Plays HEVC, Xvid, Dolby and DTS** (D-189, D-192): the app converts while you watch, keeping every audio track, also for downloads.
- **Downloads go on with the window closed** (D-187), several at once when the account allows.
- **Sync** (D-178, D-186): scan codes with the webcam, keep up with the TV by itself.
- **Catch-up, two-day guide, reminders** (D-032, D-184).
- **Split or merge titles** (D-185); progress from VLC (D-191); a reload keeps your page (D-025).
- **My List** (D-176, D-133): better copies announced; renamed titles stay.
- **Streams**: a warning when all are in use (D-175); live TV on MPEG-TS-only providers (D-023).

### 1.0

The first version, 2026-09-27 to 2026-10-11.

- Library on the computer: Home, lists, search, live TV, details, profiles, progress and My List (D-121); versions of a title grouped (D-133).
- Profiles with "Who's watching?", Kids profiles, parental PIN, hidden categories, content languages.
- Player: previous / next episode, skips that add up, audio, subtitles and versions, automatic subtitles from OpenSubtitles (D-111), Open in VLC.
- Watched tags, Continue Watching, right-click card menus, Top rated rows, cinema-copy tags, details side by side in wide windows.
- Live TV with a guide, programme search and recent channels.
- Sign in and sync with the phone by QR code; updates itself on Windows and AppImage (D-060, D-073).
- English, Português (Brasil), Deutsch and Srpskohrvatski (D-084).
