#!/usr/bin/env bash
# Takes the pictures and animations of documentation/FEATURES.md that need Android (DECISIONS.md#d-276): run by the
# "TV and phone demos" workflow on an emulator with the APK installed and the demo panel on :8091.
# Usage: apps/tv-app/media/record.sh tv|phone <log-dir>
set -uo pipefail
KIND="$1"
LOG="$2"
APP_ID="${APP_ID:-com.iptvplayer.tv}"
MEDIA=documentation/media
mkdir -p "$LOG" "$MEDIA"

# One or more Maestro commands, as YAML, against the running app.
m() {
  printf 'appId: %s\n---\n%s\n' "$APP_ID" "$1" > /tmp/step.yaml
  maestro test /tmp/step.yaml >> "$LOG/maestro.log" 2>&1 || { echo "step failed: $1"; adb exec-out screencap -p > "$LOG/failed-$SCENE.png"; return 1; }
}
tap() { m "- tapOn:
    id: \"$1\""; }
wait_for() { m "- extendedWaitUntil:
    visible:
      id: \"$1\"
    timeout: 90000"; }
key() { for k in "$@"; do adb shell input keyevent "$k"; sleep 0.6; done; }
UP=19 DOWN=20 LEFT=21 RIGHT=22 OK=23 BACK=4 HOME=3 SLEEP=223 WAKE=224 RED=183 YELLOW=185 BLUE=186

convert() { # input, output, limit in KB, then ffmpeg options
  local in="$1" out="$2" max="$3" q
  shift 3
  for q in 75 60 45 35 25 15; do
    ffmpeg -y -loglevel error -i "$in" "$@" -q:v "$q" "$out" || return 1
    [ "$(stat -c %s "$out")" -le $((max * 1024)) ] && return 0
  done
  echo "$out is over $max KB"
  rm -f "$out"
  return 1
}

# 960 px wide; a portrait screen in the middle of it, 960 px high.
fit() {
  if [ "${SIZE%x*}" -gt "${SIZE#*x}" ]; then echo scale=960:-2:flags=lanczos; else echo "scale=-2:960:flags=lanczos,pad=960:960:(ow-iw)/2:0:color=black"; fi
}

# What is on screen now.
picture() {
  adb exec-out screencap -p > /tmp/shot.png
  convert /tmp/shot.png "$MEDIA/$SCENE.webp" 150 -vf "$(fit)" -c:v libwebp
}

record_start() {
  adb shell screenrecord --bit-rate 6000000 --size "$SIZE" /sdcard/demo.mp4 &
  RECORDER=$!
  sleep 1.5
}
# Still stretches (Maestro starting, loading) are cut to a quarter of their length.
record_stop() {
  sleep 1.5
  adb shell pkill -INT screenrecord
  wait "$RECORDER" 2>/dev/null
  sleep 1
  adb pull /sdcard/demo.mp4 /tmp/demo.mp4 > /dev/null
  cp /tmp/demo.mp4 "$LOG/$SCENE.mp4"
  convert /tmp/demo.mp4 "$MEDIA/$SCENE-demo.webp" 500 \
    -vf "fps=8,mpdecimate=max=3,setpts=N/8/TB,$(fit)" -c:v libwebp_anim -loop 0 -an
}

sign_in() {
  m "- launchApp:
    clearState: true
- tapOn:
    text: \"Wait\"
    optional: true
- extendedWaitUntil:
    visible:
      id: \"login-server\"
    timeout: 120000
- tapOn:
    id: \"login-server\"
- inputText: \"http://10.0.2.2:8091\"
- pressKey: Enter
- inputText: \"demo\"
- pressKey: Enter
- inputText: \"demo\"
- pressKey: Enter
- extendedWaitUntil:
    visible:
      id: \"home-screen\"
    timeout: 90000"
  sleep 15
}
# A fresh start of the app on Home, still signed in.
restart() {
  adb shell am force-stop "$APP_ID"
  m "- launchApp:
    stopApp: false
- extendedWaitUntil:
    visible:
      id: \"home-screen\"
    timeout: 90000"
  sleep 5
}
play_first_movie() {
  tap nav-movies && wait_for "card-Night Freight" && tap "card-Night Freight" && wait_for details-play &&
    tap details-play && wait_for player-screen
  sleep "${1:-8}"
}

scene() {
  # ONLY: film just these (the workflow's "only" input).
  [ -z "${ONLY:-}" ] || [[ " $ONLY " == *" $1 "* ]] || return 0
  SCENE="$1"
  echo "::group::$SCENE"
  restart && "${SCENE//-/_}" || echo "FAILED $SCENE"
  echo "::endgroup::"
}

focus_in_the_middle_tv() {
  tap nav-movies && wait_for "card-Night Freight" || return 1
  sleep 3
  record_start
  key $DOWN $DOWN $RIGHT $RIGHT $DOWN
  picture
  key $DOWN $LEFT $UP $UP
  record_stop
}
back_to_home_tv_and_phone() {
  tap nav-movies && wait_for "card-Night Freight" || return 1
  record_start
  sleep 1
  picture
  key $BACK
  sleep 3
  key $BACK
  sleep 3
  record_stop
}
colour_keys_tv() {
  tap nav-movies && wait_for "card-Night Freight" || return 1
  sleep 3
  record_start
  key $DOWN $DOWN $RED
  sleep 2
  picture
  key $YELLOW
  sleep 3
  key $BACK $BLUE
  sleep 3
  record_stop
}
continue_watching_on_the_tv_home_screen() {
  # A movie no earlier scene played, so its row entry can only come from this Home press (issue #423).
  tap nav-movies && wait_for "card-The Paper Planet" && tap "card-The Paper Planet" && wait_for details-play &&
    tap details-play && wait_for player-screen || return 1
  sleep 45
  record_start
  sleep 2
  # Home while it plays: the row is written as the app leaves the screen.
  adb shell input keyevent $HOME
  sleep 6
  key $UP $UP $UP $UP $UP
  key $DOWN $DOWN
  sleep 2
  picture
  key $OK
  sleep 8
  record_stop
}
stop_on_standby() {
  play_first_movie || return 1
  record_start
  sleep 3
  adb shell input keyevent $SLEEP
  sleep 4
  adb shell input keyevent $WAKE
  sleep 4
  picture
  record_stop
}
audio_decoder_tv_and_phone() {
  record_start
  tap nav-account && m '- tapOn: "Library & devices"' && tap menu-playback || { record_stop; return 1; }
  sleep 2
  picture
  record_stop
}
close_the_app_tv_and_phone() {
  record_start
  tap nav-account && wait_for menu-close-app || { record_stop; return 1; }
  sleep 1
  picture
  tap menu-close-app
  sleep 2
  picture
  m '- tapOn: "CLOSE THE APP"'
  sleep 3
  record_stop
}
full_screen_phone_and_tablet() {
  SIZE=1080x2280
  record_start
  adb shell input swipe 540 1600 540 800 400
  sleep 1
  adb shell input swipe 540 800 540 1600 400
  sleep 1
  picture
  # A swipe up from the bottom edge shows the navigation bar for a moment.
  adb shell input swipe 540 2276 540 1700 200
  sleep 5
  record_stop
}
pause_when_the_headphones_go_away() {
  play_first_movie || return 1
  SIZE=2280x1080 # the player turns the phone on its side
  record_start
  sleep 4
  adb shell am broadcast -a android.media.AUDIO_BECOMING_NOISY
  sleep 3
  picture
  record_stop
}

buttons_in_the_details() {
  SIZE=1080x2280
  tap nav-movies && wait_for "card-Night Freight" || return 1
  tap "card-Night Freight" && wait_for details-more || return 1
  sleep 3
  picture
  record_start
  tap details-more && wait_for details-menu || { record_stop; return 1; }
  sleep 2
  adb exec-out screencap -p > "$LOG/menu.png"
  tap details-menu-mylist
  sleep 1
  tap details-more
  sleep 2
  record_stop
}
# The same menu where a series' buttons have the narrow left column; for the pull request only.
buttons_in_the_details_tv() {
  tap nav-series && wait_for "card-Signal North" && tap "card-Signal North" && wait_for details-more || return 1
  sleep 3
  adb exec-out screencap -p > "$LOG/series.png"
  # Right from Play passes Trailer to "…".
  key $RIGHT $RIGHT $OK
  sleep 2
  adb exec-out screencap -p > "$LOG/series-menu.png"
}

# Upright, turned on its side while it plays, upright again; the time in the video runs on.
trailer_button_phone() {
  SIZE=1080x2280
  adb shell settings put system user_rotation 0
  tap nav-movies && wait_for "card-Night Freight" || return 1
  tap "card-Night Freight" && wait_for details-trailer && tap details-trailer && wait_for trailer-close || return 1
  sleep 4
  picture
  record_start
  sleep 2
  adb shell settings put system user_rotation 1
  sleep 4
  adb exec-out screencap -p > /tmp/side.png
  convert /tmp/side.png "$MEDIA/$SCENE-sideways.webp" 150 -vf scale=960:-2:flags=lanczos -c:v libwebp
  adb shell settings put system user_rotation 0
  sleep 3
  record_stop
  tap trailer-close
}

if [ "$KIND" = tv ]; then
  SIZE=1920x1080
else
  adb shell settings put system accelerometer_rotation 0
  adb root && adb wait-for-device
  SIZE=2280x1080
fi
SCENE=sign-in
sign_in || { echo "FAILED to sign in"; exit 1; }
if [ "$KIND" = tv ]; then
  for name in focus-in-the-middle-tv back-to-home-tv-and-phone colour-keys-tv stop-on-standby \
    continue-watching-on-the-tv-home-screen audio-decoder-tv-and-phone close-the-app-tv-and-phone buttons-in-the-details-tv; do
    scene "$name"
  done
else
  scene buttons-in-the-details
  scene trailer-button-phone
  scene full-screen-phone-and-tablet
  scene pause-when-the-headphones-go-away
fi
