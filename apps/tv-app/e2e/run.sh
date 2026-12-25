#!/usr/bin/env bash
# Runs the Maestro flows (main, offline, fresh sign-in, holding Right) against an installed APK. Expects the fake panel
# from scripts/start-e2e-stack.sh.
# Usage: apps/tv-app/e2e/run.sh <output-dir> [tv|tv-1|tv-2|phone|stress]
#   tv (default): every TV flow. CI splits them over two emulators (DECISIONS.md#d-250):
#   tv-1: main flow, offline, fresh sign-in. tv-2: holding Right.
#   phone: only the phone flow. stress: only the large-library flow.
set -euo pipefail
OUT="${1:-maestro-output}"
APP_ID="${APP_ID:-com.iptvplayer.tv}"
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"

# On failure, print what was on screen and the app/player logs, so the CI log alone explains it.
diagnose() {
  local name="$1"
  echo "::group::Failed step (Maestro report)"
  grep -oE '<failure[^>]*>[^<]*' "$OUT/$name.xml" 2>/dev/null | head -20 || true
  find "$OUT/$name" -name 'commands-*.json' -exec grep -hoE '"(status|errorMessage|message)" *: *"[^"]{0,200}"' {} + 2>/dev/null | grep -B2 -A2 -iE 'fail|error' | tail -30 || true
  echo "::endgroup::"
  # A text field may have left the TV keyboard up; close it so the screen dump shows the app.
  adb shell input keyevent 111 >/dev/null 2>&1 || true
  echo "::group::Focused view"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb shell cat /sdcard/ui.xml 2>/dev/null | tr '>' '\n' | grep 'focused="true"' | head -5 || true
  echo "::endgroup::"
  echo "::group::Screen (text and ids)"
  maestro hierarchy 2>/dev/null | grep -oE '"(text|resource-id|accessibilityText)" *: *"[^"]+"' | tail -80 || true
  echo "::endgroup::"
  echo "::group::Crashes (logcat crash buffer)"
  adb logcat -d -b crash | tail -80 || true
  echo "::endgroup::"
  echo "::group::JS log (ReactNativeJS)"
  adb logcat -d -v brief -s ReactNativeJS:V | tail -80 || true
  echo "::endgroup::"
  echo "::group::logcat (app process: JS, player)"
  local pid
  pid="$(adb shell pidof -s "$APP_ID" 2>/dev/null | tr -d '\r' || true)"
  if [ -n "$pid" ]; then adb logcat -d -v brief --pid="$pid" | tail -200 || true; else
    echo "App is not running; JS and player tags only:"
    adb logcat -d -v brief ReactNativeJS:V ExoPlayerImpl:V MediaCodecRenderer:V AndroidRuntime:E '*:S' | tail -200 || true
  fi
  echo "::endgroup::"
}

run_flow() {
  local name="$1"
  shift
  maestro test "$HERE/$name.yaml" -e APP_ID="$APP_ID" "$@" --format junit --output "$OUT/$name.xml" \
    --debug-output "$OUT/$name" --test-output-dir "$OUT/$name" || { diagnose "$name"; return 1; }
}

# Large library (D-093): only the stress flow, against a panel started with FAKE_PANEL_STRESS; always dumps the state.
if [ "${2:-}" = "stress" ]; then
  status=0
  run_flow 07-large-library || status=$?
  echo "::group::App log (diagnostics lines in logcat)"
  adb logcat -d -v time -s ReactNativeJS:V | grep -F '[appLog]' | tail -40 || true
  echo "::endgroup::"
  echo "::group::Layout: grid, header and first cards (uiautomator bounds)"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/ui.xml 2>/dev/null | tr '>' '\n' | grep -E 'resource-id="(browse-|chips|sort|card-|top-nav|nav-movies)' \
    | sed -E 's/.*resource-id="([^"]*)".*focused="([a-z]*)".*bounds="([^"]*)".*/\1 focused=\2 \3/' | head -40 || true
  echo "Windows:"; adb shell dumpsys window windows 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp' | head -5 || true
  echo "::endgroup::"
  echo "::group::Main thread busy? (dumpsys gfxinfo)"
  adb shell dumpsys gfxinfo "$APP_ID" 2>/dev/null | head -30 || true
  echo "::endgroup::"
  [ "$status" -eq 0 ] && diagnose 07-large-library
  echo "::group::ANR traces"
  adb shell ls /data/anr 2>/dev/null || true
  adb shell dumpsys activity processes 2>/dev/null | grep -iE 'not responding|anr' | head -20 || true
  echo "::endgroup::"
  exit "$status"
fi

# Phone emulator (touch and the on-screen keyboard): only the phone flow, against the fake panel.
if [ "${2:-}" = "phone" ]; then
  curl -sf "http://localhost:8091/player_api.php" > /dev/null || "$HERE/../../../scripts/start-e2e-stack.sh"
  # A system dialog ("Pixel Launcher isn't responding") once covered the app on a freshly booted emulator.
  adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
  run_flow 04-phone-search
  exit 0
fi

# Main flow, then offline: stop the provider and relaunch (02 plays what 01 downloaded). Then a fresh sign-in once the
# provider is back (DECISIONS.md#d-088).
tv_1() {
  run_flow 01-online
  # The remote's Red key in the channel overlay (issue #337). Maestro has no colour keys, so adb sends it.
  run_flow 08-favorite-overlay
  adb shell input keyevent 183 # KEYCODE_PROG_RED
  sleep 2
  run_flow 09-favorite-check
  # Remotes without colour keys (D-268): OK held on the same row takes it off again.
  # `input keyevent` cannot hold a key on API 33, `keycombination` can: DPAD_CENTER (23) down for 1.5 s with a Shift
  # key that does nothing here, as it needs two.
  adb shell input keycombination -t 1500 23 59
  sleep 2
  run_flow 12-favorite-held-ok
  "$HERE/../../../scripts/stop-e2e-stack.sh"
  run_flow 02-offline
  sleep 1
  "$HERE/../../../scripts/start-e2e-stack.sh"
  run_flow 03-direct

  # A title more at the provider, then gone again: the native reader saves only what changed (D-262).
  "$HERE/../../../scripts/stop-e2e-stack.sh"
  sleep 1
  FAKE_PANEL_STRESS=1 "$HERE/../../../scripts/start-e2e-stack.sh"
  run_flow 10-refresh -e EXPECT=".*: 1 new, 0 changed and 0 removed.*"
  # A list cut off before its end, then one with an entry that cannot be read: both are refused and nothing is removed,
  # so the refresh after them still finds the one title gone (D-264).
  local broken
  for broken in cut bad; do
    "$HERE/../../../scripts/stop-e2e-stack.sh"
    sleep 1
    FAKE_PANEL_MOVIES=$broken "$HERE/../../../scripts/start-e2e-stack.sh"
    run_flow 10-refresh -e EXPECT=".*library could not be updated.*"
  done
  "$HERE/../../../scripts/stop-e2e-stack.sh"
  sleep 1
  "$HERE/../../../scripts/start-e2e-stack.sh"
  run_flow 10-refresh -e EXPECT=".*: 0 new, 0 changed and 1 removed.*"
  # The lists were paired with the last library, not saved whole.
  adb logcat -d -v brief -s ReactNativeJS:V | grep -E 'entries saved .*, [1-9][0-9]* unchanged' ||
    { diagnose 10-refresh; echo "No list was saved against the last library."; exit 1; }
}

focused_view() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb shell cat /sdcard/ui.xml 2>/dev/null | tr '>' '\n' | grep 'focused="true"' | head -3 || true
}
# A slow emulator may still be handling key presses (and scrolling the row) when the focus is first read (issue #301):
# wait until two reads in a row, 1 s apart, show the same focused view (at most 20 s).
settle_focus() {
  local last="" now i
  for i in $(seq 1 20); do
    now="$(focused_view)"
    [ -n "$now" ] && [ "$now" = "$last" ] && { printf '%s\n' "$now"; return 0; }
    last="$now"
    sleep 1
  done
  echo "(focus still moving after 20 s)"; printf '%s\n' "$now"
}

# Holding Down and Up in Live TV's channel list (issue #386): quick bursts stand in for a held key, as below. After each
# burst the focus must still be on a channel, further along and no more channels away than there were presses.
live_hold() {
  "$HERE/../../../scripts/stop-e2e-stack.sh"
  sleep 1
  FAKE_PANEL_STRESS=2000 "$HERE/../../../scripts/start-e2e-stack.sh"
  run_flow 13-live-hold || return 1
  local key at before round
  at="$(settle_focus | grep -oE 'resource-id="live-channel-[0-9]+"' | grep -oE '[0-9]+' | head -1)"
  for round in 20 20 20 20 19 19; do
    key="$round"
    before="$at"
    adb shell input keyevent $(printf "$key %.0s" $(seq 1 24))
    at="$(settle_focus | grep -oE 'resource-id="live-channel-[0-9]+"' | grep -oE '[0-9]+' | head -1)"
    echo "Focused channel after a burst of key $key: ${at:-none}"
    [ -n "$at" ] || { echo "The focus left Live TV's channel list:"; focused_view; return 1; }
    if [ "$key" = 20 ]; then
      { [ "$at" -gt "$before" ] && [ $((at - before)) -le 30 ]; } || { echo "Down did not walk the list."; return 1; }
    else
      { [ "$at" -lt "$before" ] && [ $((before - at)) -le 30 ]; } || { echo "Up did not walk the list."; return 1; }
    fi
  done
}

# The number of the focused made-up download (1 to 60); empty when the focus is not on one.
focused_download() {
  settle_focus | grep -oE 'resource-id="download-[a-z]+-test-[0-9]+"' | grep -oE '[0-9]+' | head -1 | sed 's/^0*//'
}

# Holding Down and Up in My Downloads, a FlatList on TV (issue #230, DECISIONS.md#d-275): 60 made-up downloads from
# the test build's Log page. Held keys and quick bursts must keep the focus on a download, moving the right way, no more
# downloads than presses, and the Log must not note a skipped download.
downloads_hold() {
  run_flow 14-downloads-hold || return 1
  adb logcat -c
  local at before step
  at="$(focused_download)"
  echo "Focused download at the start: ${at:-none}"
  [ "$at" = 1 ] || { echo "My Downloads did not start on its first download:"; focused_view; return 1; }
  hold_key 108 3000
  at="$(focused_download)"
  echo "After holding Down 3 s: download ${at:-none}"
  # About 20 downloads in 3 s (D-267). Not moving, or leaving the list, fails.
  { [ -n "$at" ] && [ "$at" -gt 5 ] && [ "$at" -lt 45 ]; } || { echo "Holding Down did not walk My Downloads."; return 1; }
  # Three bursts Down: the Ups must end far enough from the first download that holding Up stays in the list.
  for step in "20 24" "20 24" "20 24" "19 15" "19 15" "19 15"; do
    set -- $step
    before="$at"
    adb shell input keyevent $(printf "$1 %.0s" $(seq 1 "$2"))
    at="$(focused_download)"
    echo "After $2 quick presses of key $1: download ${at:-none}"
    [ -n "$at" ] || { echo "The focus left My Downloads:"; focused_view; return 1; }
    if [ "$1" = 20 ]; then
      { { [ "$at" -gt "$before" ] || [ "$at" = 60 ]; } && [ $((at - before)) -le "$2" ]; } || { echo "Down did not walk the list."; return 1; }
    else
      { [ "$at" -lt "$before" ] && [ $((before - at)) -le "$2" ]; } || { echo "Up did not walk the list."; return 1; }
    fi
  done
  before="$at"
  hold_key 103 1500
  at="$(focused_download)"
  echo "After holding Up 1.5 s: download ${at:-none}"
  { [ -n "$at" ] && [ "$at" -lt "$before" ]; } || { echo "Holding Up did not walk My Downloads."; return 1; }
  local jumps
  jumps="$(adb logcat -d -v brief -s ReactNativeJS:V | grep -E '\[appLog\] warn \[focus\] downloads' || true)"
  if [ -n "$jumps" ]; then
    printf '%s\n' "$jumps"
    echo "The focus skipped downloads in My Downloads (see above)."
    return 1
  fi
}

# The number of the focused stress movie; empty when the focus is not on one.
focused_movie() {
  settle_focus | grep -oE 'resource-id="card-Stress Movie [0-9]+"' | grep -oE '[0-9]+' | head -1 | sed 's/^0*//'
}

# A virtual remote holds one key (Linux code $1: 103 Up, 108 Down) for $2 ms, with the system's repeats.
hold_key() {
  adb shell uinput - <<JSON || true
{"id":1,"command":"register","name":"e2e remote","vid":6353,"pid":1,"bus":"usb","configuration":[{"type":100,"data":[1]},{"type":101,"data":[103,108]}]}
{"id":1,"command":"delay","duration":2000}
{"id":1,"command":"inject","events":[1,$1,1,0,0,0]}
{"id":1,"command":"delay","duration":$2}
{"id":1,"command":"inject","events":[1,$1,0,0,0,0]}
{"id":1,"command":"delay","duration":1000}
JSON
}

# The grid slows a held key (D-267). Titles are newest first, 6 a row, from 2000 down.
held_key_check() {
  hold_key 108 3000
  local at
  at="$(focused_movie)"
  echo "After holding Down 3 s: movie ${at:-none}"
  # About 20 rows in 3 s. Not moving, or the remote's full speed (50 rows), fails.
  { [ -n "$at" ] && [ "$at" -lt 1960 ] && [ "$at" -gt 1800 ]; } || { echo "Holding Down did not move at the slowed speed."; return 1; }
  hold_key 103 1000
  echo "After holding Up 1 s: movie $(focused_movie)"
  adb logcat -d -v brief -s HeldKey:I | grep 'dropped' || { echo "No held key was slowed on the grid."; return 1; }
}

# Holding Up and Down on the Movies grid (D-094): quick bursts stand in for a held key, as below. The lines ahead are
# then mounted later than the presses arrive: the focus must wait for them, never skip over the empty ones.
grid_hold() {
  "$HERE/../../../scripts/stop-e2e-stack.sh"
  sleep 1
  FAKE_PANEL_STRESS=2000 "$HERE/../../../scripts/start-e2e-stack.sh"
  run_flow 11-grid-hold
  adb logcat -c
  held_key_check || return 1
  local round
  for round in 1 2 3 4; do
    adb shell input keyevent $(printf '20 %.0s' $(seq 1 24))
    echo "Focused after Down burst $round:"; settle_focus
  done
  local down
  down="$(focused_movie)"
  { [ -n "$down" ] && [ "$down" -lt 1900 ]; } || { echo "Down presses did not move down the Movies grid."; return 1; }
  for round in 1 2 3 4 5 6 7 8; do
    adb shell input keyevent $(printf '19 %.0s' $(seq 1 24))
    echo "Focused after Up burst $round:"; settle_focus
  done
  local jumps
  jumps="$(adb logcat -d -v brief -s ReactNativeJS:V | grep -E '\[appLog\] warn \[focus\]' || true)"
  if [ -n "$jumps" ]; then
    printf '%s\n' "$jumps"
    echo "The focus jumped over lines of the Movies grid (see above)."
    return 1
  fi
}

tv_2() {
  # Holding Right in a Home row (D-069): a stress panel gives a row that ends in "See all". Maestro cannot hold a key and
  # `input keyevent --duration` sends one press without repeats, so quick bursts stand in for a held key (a held key
  # repeats every ~50 ms): 16 presses reach the row's end, 40 keep going past it.
  "$HERE/../../../scripts/stop-e2e-stack.sh"
  sleep 1
  FAKE_PANEL_STRESS=200 "$HERE/../../../scripts/start-e2e-stack.sh"
  local hold_failed="" presses focused
  for presses in 16 40; do
    run_flow 05-hold-right
    echo "Focused before the presses:"; settle_focus
    adb shell input keyevent $(printf '22 %.0s' $(seq 1 "$presses"))
    echo "Focused after $presses quick Right presses:"; focused="$(settle_focus)"; printf '%s\n' "$focused"
    # The emulator drops presses of a burst now and then (issue #301: 8 of 16 moved the focus). Still on a card of the
    # row: more presses, once; a focus that left the row still fails the check below.
    if printf '%s' "$focused" | grep -q 'resource-id="card-Stress Movie '; then
      echo "Presses were dropped: $presses more."
      adb shell input keyevent $(printf '22 %.0s' $(seq 1 "$presses"))
      echo "Focused after $presses more:"; settle_focus
    fi
    run_flow 06-hold-right-check || hold_failed=1
  done

  grid_hold || hold_failed=1
  live_hold || hold_failed=1
  downloads_hold || hold_failed=1

  # Back to the normal panel.
  "$HERE/../../../scripts/stop-e2e-stack.sh"
  sleep 1
  "$HERE/../../../scripts/start-e2e-stack.sh"
  [ -z "$hold_failed" ] || { echo "A held key left its row or list, or skipped (see above)."; exit 1; }
}

case "${2:-tv}" in
  tv) tv_1; tv_2 ;;
  tv-1) tv_1 ;;
  tv-2) tv_2 ;;
  *) echo "Unknown flows: $2 (tv, tv-1, tv-2, phone, stress)"; exit 2 ;;
esac
