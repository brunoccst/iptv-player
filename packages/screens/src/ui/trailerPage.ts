/**
 * The page the TV and phone trailer's WebView shows (DECISIONS.md#d-277): YouTube's IFrame API. On Home: one video
 * muted, without controls, covering the box like the backdrop (a little larger, so YouTube's title and logo fall
 * outside). `full` (the details' Trailer button): the whole video with sound and YouTube's controls, paused and played
 * by `setPaused`. It tells the app `playing`, `ended` or `failed`. `videoId` must be a checked id (`youtubeId`).
 */
export function trailerPage(videoId: string, { full = false } = {}): string {
  const box = full
    ? 'width:100%;height:100%;left:0;top:0;border:0'
    : 'left:50%;top:50%;width:100vw;height:56.25vw;min-width:177.78vh;min-height:100vh;border:0;transform:translate(-50%,-50%) scale(1.35);pointer-events:none';
  const vars = full ? 'autoplay: 1, controls: 1, fs: 0' : 'autoplay: 1, mute: 1, controls: 0, disablekb: 1';
  return `<!doctype html>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
html,body{margin:0;height:100%;overflow:hidden;background:transparent}
iframe{position:absolute;${box}}
</style>
<div id="player"></div>
<script>
var player, ready = false, paused = false;
function tell(state) { TrailerBridge.state(state); }
function setPaused(value) {
  paused = value;
  if (ready) { if (value) player.pauseVideo(); else player.playVideo(); }
}
function onYouTubeIframeAPIReady() {
  player = new YT.Player('player', {
    host: 'https://www.youtube-nocookie.com',
    videoId: '${videoId}',
    playerVars: { ${vars}, playsinline: 1, rel: 0, origin: location.origin },
    events: {
      onReady: function () { ready = true; ${full ? '' : 'player.mute(); '}setPaused(paused); },
      onStateChange: function (event) { if (event.data === 1) tell('playing'); if (event.data === 0) tell('ended'); },
      onError: function () { tell('failed'); }
    }
  });
}
</script>
<script src="https://www.youtube.com/iframe_api" onerror="tell('failed')"></script>`;
}
