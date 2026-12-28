#!/usr/bin/env bash
# Films the videos with sound (docs/video) from a virtual screen. Linux only: needs xvfb and ffmpeg.
# Usage, from apps/web-player: media/record.sh [-g <feature>]
set -euo pipefail
DEMO_VIDEO=1 xvfb-run -a -s '-screen 0 1280x720x24' npx playwright test -c playwright.media.config.ts videos "$@"
