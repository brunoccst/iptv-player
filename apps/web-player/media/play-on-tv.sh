#!/usr/bin/env bash
# Makes the "filmed by hand" mock of Play on TV (DECISIONS.md#d-276): the picture, animation and video. Linux only:
# needs xvfb, ffmpeg, Electron (`npm install` in apps/desktop) and `npm install` at the root.
# Usage, from apps/web-player: media/play-on-tv.sh
set -euo pipefail
export MOCK_OUT="$(mktemp -d)"
npm run build
npx playwright test -c playwright.media.config.ts play-on-tv.scenes
xvfb-run -a npx playwright test -c playwright.media.config.ts desktop.scenes -g 'play-on-tv tv'
node media/play-on-tv.mjs "$MOCK_OUT"
rm -rf "$MOCK_OUT"
