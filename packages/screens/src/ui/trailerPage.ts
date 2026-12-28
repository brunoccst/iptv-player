/**
 * The page the TV and phone trailer's WebView shows (DECISIONS.md#d-277): YouTube's IFrame API playing one video muted,
 * without controls, covering the box like the backdrop (a little larger, so YouTube's title and logo fall outside).
 * It tells the app `playing`, `ended` or `failed`. `videoId` must be a checked id (`youtubeId`).
 */
export function trailerPage(videoId: string): string {
  return `<!doctype html>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
html,body{margin:0;height:100%;overflow:hidden;background:transparent}
iframe{position:absolute;left:50%;top:50%;width:100vw;height:56.25vw;min-width:177.78vh;min-height:100vh;border:0;transform:translate(-50%,-50%) scale(1.35);pointer-events:none}
</style>
<div id="player"></div>
<script>
function tell(state) { TrailerBridge.state(state); }
function onYouTubeIframeAPIReady() {
  new YT.Player('player', {
    host: 'https://www.youtube-nocookie.com',
    videoId: '${videoId}',
    playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: location.origin },
    events: {
      onReady: function (event) { event.target.mute(); event.target.playVideo(); },
      onStateChange: function (event) { if (event.data === 1) tell('playing'); if (event.data === 0) tell('ended'); },
      onError: function () { tell('failed'); }
    }
  });
}
</script>
<script src="https://www.youtube.com/iframe_api" onerror="tell('failed')"></script>`;
}
