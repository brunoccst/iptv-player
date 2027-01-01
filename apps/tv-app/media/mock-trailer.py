#!/usr/bin/env python3
"""For the "TV and phone demos" build only (DECISIONS.md#d-276): the details' Trailer button plays a drawing of our
own with controls like YouTube's, as YouTube cannot be reached there and its films are not ours to show. Rewrites
packages/screens/src/ui/trailerPage.ts in the checkout; never commit the result."""

from pathlib import Path

PAGE = Path(__file__).resolve().parents[3] / "packages/screens/src/ui/trailerPage.ts"
API = """<script src="https://www.youtube.com/iframe_api" onerror="tell('failed')"></script>"""

# No backticks, dollar braces or backslashes: it goes inside a TypeScript template string.
MOCK = """<script>
window.YT = { Player: function (id, options) {
  var seconds = 0, playing = true;
  document.getElementById(id).innerHTML =
    '<svg viewBox="0 0 640 360" preserveAspectRatio="none" style="position:fixed;left:0;top:0;width:100%;height:100%;font-family:sans-serif">' +
    '<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d2530"/><stop offset="1" stop-color="#8a6a2c"/></linearGradient></defs>' +
    '<rect width="640" height="360" fill="url(#sky)"/><circle cx="430" cy="120" r="42" fill="#c8b589"/>' +
    '<path d="M0 240Q160 280 320 220T640 240V360H0Z" fill="#3b3b22"/><path d="M0 290Q200 240 400 300T640 280V360H0Z" fill="#0b1c20"/>' +
    '<g id="train"></g>' +
    '<circle cx="36" cy="40" r="20" fill="#2a6e7c"/><text x="66" y="37" fill="#fff" font-size="19" font-weight="bold">Night Freight | Trailer</text>' +
    '<text x="66" y="57" fill="#fff" font-size="13">Mock Studio</text>' +
    '<g stroke="#fff" stroke-width="3" fill="none"><path d="M490 36h7l10-9v26l-10-9h-7zM514 33q7 7 0 14"/><rect x="546" y="30" width="28" height="21" rx="3"/><circle cx="607" cy="40" r="10" stroke-dasharray="5 3"/></g>' +
    '<g id="pause" fill="#fff"><rect x="305" y="160" width="10" height="38" rx="2"/><rect x="325" y="160" width="10" height="38" rx="2"/></g>' +
    '<text id="time" x="20" y="308" fill="#fff" font-size="15">0:00 / 2:30</text>' +
    '<rect x="20" y="318" width="600" height="4" fill="#888"/><rect id="bar" x="20" y="318" width="0" height="4" fill="#f03"/>' +
    '<text x="620" y="346" fill="#fff" font-size="18" font-weight="bold" text-anchor="end">YouTube</text></svg>';
  var cars = '';
  for (var i = 0; i < 12; i++) {
    cars += '<rect x="' + (i * 92) + '" y="232" width="86" height="34" fill="#0a0a0a"/>';
    for (var w = 0; w < 4; w++) cars += '<rect x="' + (i * 92 + 10 + w * 19) + '" y="241" width="10" height="10" fill="#c99a4b"/>';
  }
  document.getElementById('train').innerHTML = cars;
  setInterval(function () {
    if (!playing) return;
    seconds += 0.1;
    var whole = Math.floor(seconds);
    document.getElementById('time').textContent = Math.floor(whole / 60) + ':' + ('0' + (whole % 60)).slice(-2) + ' / 2:30';
    document.getElementById('bar').setAttribute('width', seconds * 4);
    document.getElementById('train').setAttribute('transform', 'translate(' + (-(seconds * 40) % 460) + ',0)');
  }, 100);
  this.playVideo = function () { playing = true; };
  this.pauseVideo = function () { playing = false; };
  setTimeout(function () { options.events.onReady(); options.events.onStateChange({ data: 1 }); }, 0);
} };
onYouTubeIframeAPIReady();
</script>"""

source = PAGE.read_text()
assert source.count(API) == 1, "the YouTube script tag moved; update this script"
PAGE.write_text(source.replace(API, "${full ? `" + MOCK + "` : `" + API + "`}"))
