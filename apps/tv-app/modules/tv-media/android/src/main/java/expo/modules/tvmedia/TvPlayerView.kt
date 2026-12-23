package expo.modules.tvmedia

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import androidx.activity.ComponentActivity
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.HttpDataSource
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.offline.Download
import androidx.media3.exoplayer.offline.DownloadHelper
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File

/** What to play. Either `offlineId` (completed download) or `uri` (backend relay URL). */
class PlayerSource : Record {
  @Field var uri: String? = null
  @Field var offlineId: String? = null
  @Field var isHls: Boolean = false
  @Field var startPositionMs: Double = 0.0
  /** "device" (default) or "ffmpeg": which audio decoders come first, the user's choice (D-059). */
  @Field var audioDecoder: String? = null
}

/**
 * ExoPlayer surface without built-in controls; React Native draws the UI and drives it via props and view
 * functions. Emits status, progress (every 500 ms), tracks, end, error, standby and picture-in-picture events.
 *
 * Standby or leaving the app (screen off, activity stopped) stops the player, which closes the stream's connection;
 * playing again reconnects. See DECISIONS.md#d-255.
 */
@androidx.annotation.OptIn(UnstableApi::class)
class TvPlayerView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true

  private val onStatus by EventDispatcher()
  private val onProgress by EventDispatcher()
  private val onTracks by EventDispatcher()
  private val onEnd by EventDispatcher()
  private val onError by EventDispatcher()
  private val onStandby by EventDispatcher()
  private val onPictureInPicture by EventDispatcher()

  private val handler = Handler(Looper.getMainLooper())
  private var player: ExoPlayer? = null
  private var paused = false
  /** Stopped (or never prepared) because the app is out of sight: playing again has to prepare first. */
  private var standby = false
  private var loadedKey: String? = null
  /** The streamed item (not a download), so a subtitle file can be added to it later (D-111). */
  private var streamItem: MediaItem? = null

  private val playerView = PlayerView(context).apply {
    useController = false
    resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
    isFocusable = false
    layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
  }

  private val pictureInPicture = PictureInPicture(
    context = context,
    activityOf = { appContext.currentActivity as? ComponentActivity },
    video = playerView,
    home = this,
    playing = {
      player?.let { it.playWhenReady && (it.playbackState == Player.STATE_READY || it.playbackState == Player.STATE_BUFFERING) } == true
    },
    wantsToPlay = { player?.playWhenReady == true },
    videoSize = { player?.videoSize?.takeIf { it.width > 0 && it.height > 0 }?.let { it.width to it.height } },
    togglePlay = {
      // The small window's button: the screen is told, so its own play/pause button agrees.
      val pause = player?.playWhenReady == true
      setPaused(pause)
      onPictureInPicture(mapOf("paused" to pause))
    },
    onActive = { active -> onPictureInPicture(mapOf("active" to active)) },
  )

  private val ticker = object : Runnable {
    override fun run() {
      emitProgress()
      handler.postDelayed(this, 500)
    }
  }

  private val listener = object : Player.Listener {
    override fun onPlaybackStateChanged(state: Int) {
      onStatus(mapOf("state" to stateName(state), "isPlaying" to (player?.isPlaying == true)))
      if (state == Player.STATE_ENDED) onEnd(mapOf<String, Any>())
      pictureInPicture.update()
    }

    override fun onIsPlayingChanged(isPlaying: Boolean) {
      // No screen timeout or TV screensaver while video plays; paused or stopped, the device may sleep again.
      this@TvPlayerView.keepScreenOn = isPlaying
      onStatus(mapOf("state" to stateName(player?.playbackState ?: Player.STATE_IDLE), "isPlaying" to isPlaying))
    }

    override fun onVideoSizeChanged(videoSize: VideoSize) = pictureInPicture.update()

    override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
      pictureInPicture.update()
      // Headphones unplugged or Bluetooth headset gone: ExoPlayer paused rather than play on the speaker (#83).
      // Tell the screen, so its play/pause button shows the pause and Play resumes.
      if (!playWhenReady && reason == Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_BECOMING_NOISY) {
        paused = true
        onStatus(
          mapOf(
            "state" to stateName(player?.playbackState ?: Player.STATE_IDLE),
            "isPlaying" to false,
            "pausedByAudioOutput" to true,
          ),
        )
      }
    }

    override fun onPlayerError(error: PlaybackException) {
      onError(mapOf("message" to (error.message ?: "Playback error"), "code" to error.errorCodeName, "detail" to causeOf(error)))
    }

    override fun onTracksChanged(tracks: Tracks) = emitTracks(tracks)
  }

  /** The activity whose stop we watch; null while the view is not in a window. */
  private var owner: LifecycleOwner? = null

  private val stopObserver = object : DefaultLifecycleObserver {
    override fun onStop(owner: LifecycleOwner) = enterStandby()
  }

  // Some TV boxes turn the screen off without stopping the activity.
  private val screenOffReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = enterStandby()
  }

  init {
    addView(playerView)
  }

  /** The screen is off or the app is not on it. Android's pause does not count: the app is still visible then. */
  private fun hidden(): Boolean {
    val interactive = (context.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive
    return !interactive || owner?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.STARTED) == false
  }

  private fun enterStandby() {
    val exoPlayer = player ?: return
    if (standby) return
    standby = true
    paused = true
    exoPlayer.playWhenReady = false
    emitProgress()
    exoPlayer.stop()
    onStandby(mapOf<String, Any>())
  }

  private fun leaveStandby() {
    val exoPlayer = player ?: return
    if (!standby || hidden()) return
    standby = false
    // A live stream carries on from now, not from where it was left.
    if (exoPlayer.isCurrentMediaItemLive) exoPlayer.seekToDefaultPosition()
    exoPlayer.prepare()
  }

  fun load(source: PlayerSource?) {
    val key = source?.let { "${it.offlineId}|${it.uri}|${it.audioDecoder}" }
    if (key == loadedKey) return
    loadedKey = key
    releasePlayer()
    if (source == null || (source.uri == null && source.offlineId == null)) return

    DownloadCenter.init(context)
    // Decoder fallback: if the preferred (often hardware) decoder fails to init, try the next one.
    // FFmpeg audio (when bundled, D-059): by default the device's own decoders come first and FFmpeg only covers formats
    // they cannot play; the user can choose "FFmpeg first" (Playback settings) for devices whose decoder claims support
    // and then fails mid-stream (issue #235). Without the extension this is a no-op.
    val extensionMode =
      if (source.audioDecoder == "ffmpeg") DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER
      else DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON
    val renderers = DefaultRenderersFactory(context)
      .setEnableDecoderFallback(true)
      .setExtensionRendererMode(extensionMode)
    // HTTP for the stream; files too, for subtitles added from OpenSubtitles (D-111).
    val exoPlayer = ExoPlayer.Builder(context, renderers)
      .setMediaSourceFactory(DefaultMediaSourceFactory(DefaultDataSource.Factory(context, DownloadCenter.httpDataSourceFactory)))
      // Pause when the audio output goes away (headphones, Bluetooth) instead of carrying on through the speaker.
      .setHandleAudioBecomingNoisy(true)
      .build()
    exoPlayer.addListener(listener)
    playerView.player = exoPlayer
    player = exoPlayer

    val offline = source.offlineId?.let { DownloadCenter.find(it) }
    if (offline != null && offline.state == Download.STATE_COMPLETED) {
      // Plays the exact request that was downloaded, reading only from the private cache.
      exoPlayer.setMediaSource(DownloadHelper.createMediaSource(offline.request, DownloadCenter.cacheDataSourceFactory))
      exoPlayer.seekTo(source.startPositionMs.toLong())
    } else if (source.uri != null) {
      val item = MediaItem.Builder()
        .setUri(source.uri)
        .apply { if (source.isHls) setMimeType(MimeTypes.APPLICATION_M3U8) }
        .build()
      streamItem = item
      exoPlayer.setMediaItem(item, source.startPositionMs.toLong())
    } else {
      onError(mapOf("message" to "Download not found on this device.", "code" to "OFFLINE_MISSING"))
      return
    }

    exoPlayer.playWhenReady = !paused
    // A source that arrives while the app is out of sight waits for Play instead of opening a connection.
    standby = hidden()
    if (!standby) exoPlayer.prepare()
    handler.post(ticker)
  }

  fun setPaused(value: Boolean) {
    paused = value
    player?.playWhenReady = !value
    if (!value) leaveStandby()
  }

  fun setPictureInPicture(labels: PictureInPictureLabels?) {
    pictureInPicture.labels = labels
  }

  fun seekTo(positionMs: Double) {
    player?.seekTo(positionMs.toLong().coerceAtLeast(0))
    emitProgress()
  }

  /**
   * Adds a SubRip subtitle (from OpenSubtitles, D-111) to the streamed item and turns it on: the item is set again
   * with the subtitle, from the current position. Downloads are not changed. False when there is nothing to add it to.
   */
  fun addSubtitle(text: String, language: String, label: String): Boolean {
    val exoPlayer = player ?: return false
    val item = streamItem ?: return false
    val dir = File(context.cacheDir, "subtitles").apply { mkdirs() }
    dir.listFiles()?.forEach { it.delete() }
    val file = File(dir, "${System.currentTimeMillis()}.srt").apply { writeText(text) }
    val subtitle = MediaItem.SubtitleConfiguration.Builder(Uri.fromFile(file))
      .setMimeType(MimeTypes.APPLICATION_SUBRIP)
      .setLanguage(language)
      .setLabel(label)
      .setSelectionFlags(C.SELECTION_FLAG_DEFAULT)
      .build()
    val withSubtitle = item.buildUpon().setSubtitleConfigurations(listOf(subtitle)).build()
    streamItem = withSubtitle
    exoPlayer.setMediaItem(withSubtitle, exoPlayer.currentPosition)
    exoPlayer.trackSelectionParameters = exoPlayer.trackSelectionParameters.buildUpon()
      .clearOverridesOfType(C.TRACK_TYPE_TEXT)
      .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
      .setPreferredTextLanguage(language)
      .build()
    if (!standby) exoPlayer.prepare()
    return true
  }

  /** `type` is "audio" or "text". `groupIndex` -1 disables text tracks. */
  fun selectTrack(type: String, groupIndex: Int, trackIndex: Int) {
    val exoPlayer = player ?: return
    val trackType = if (type == "audio") C.TRACK_TYPE_AUDIO else C.TRACK_TYPE_TEXT
    val builder = exoPlayer.trackSelectionParameters.buildUpon()
    if (groupIndex < 0) {
      builder.setTrackTypeDisabled(trackType, true)
    } else {
      val group = exoPlayer.currentTracks.groups.getOrNull(groupIndex) ?: return
      builder.setTrackTypeDisabled(trackType, false)
      builder.setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, trackIndex))
    }
    exoPlayer.trackSelectionParameters = builder.build()
  }

  private fun emitProgress() {
    val exoPlayer = player ?: return
    val duration = if (exoPlayer.duration == C.TIME_UNSET) 0L else exoPlayer.duration
    onProgress(mapOf(
      "positionMs" to exoPlayer.currentPosition.toDouble(),
      "durationMs" to duration.toDouble(),
      "bufferedMs" to exoPlayer.bufferedPosition.toDouble(),
      "isLive" to exoPlayer.isCurrentMediaItemLive,
    ))
  }

  private fun emitTracks(tracks: Tracks) {
    val list = mutableListOf<Map<String, Any?>>()
    tracks.groups.forEachIndexed { groupIndex, group ->
      val type = when (group.type) {
        C.TRACK_TYPE_AUDIO -> "audio"
        C.TRACK_TYPE_TEXT -> "text"
        else -> return@forEachIndexed
      }
      for (trackIndex in 0 until group.length) {
        val format = group.getTrackFormat(trackIndex)
        list.add(mapOf(
          "type" to type,
          "groupIndex" to groupIndex,
          "trackIndex" to trackIndex,
          "label" to (format.label ?: format.language ?: "Track ${list.size + 1}"),
          "language" to format.language,
          "selected" to group.isTrackSelected(trackIndex),
        ))
      }
    }
    onTracks(mapOf("tracks" to list))
  }

  private fun stateName(state: Int) = when (state) {
    Player.STATE_BUFFERING -> "buffering"
    Player.STATE_READY -> "ready"
    Player.STATE_ENDED -> "ended"
    else -> "idle"
  }

  private fun releasePlayer() {
    handler.removeCallbacks(ticker)
    player?.removeListener(listener)
    player?.release()
    player = null
    streamItem = null
    standby = false
    playerView.player = null
    keepScreenOn = false
    pictureInPicture.update()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    owner = appContext.currentActivity as? LifecycleOwner
    owner?.lifecycle?.addObserver(stopObserver)
    context.registerReceiver(screenOffReceiver, IntentFilter(Intent.ACTION_SCREEN_OFF))
    pictureInPicture.attach()
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    pictureInPicture.detach()
    owner?.lifecycle?.removeObserver(stopObserver)
    owner = null
    runCatching { context.unregisterReceiver(screenOffReceiver) }
    releasePlayer()
    loadedKey = null
  }
}

/** The underlying reason ("HTTP 403", "Failed to connect to …") that ExoPlayer's "Source error" hides. For the in-app log. */
@androidx.annotation.OptIn(UnstableApi::class)
private fun causeOf(error: Throwable): String {
  val parts = mutableListOf<String>()
  var cause: Throwable? = error.cause
  while (cause != null && parts.size < 4) {
    parts += when (cause) {
      is HttpDataSource.InvalidResponseCodeException -> "HTTP ${cause.responseCode} ${cause.responseMessage ?: ""}".trim() + " from ${cause.dataSpec.uri.host}"
      else -> "${cause.javaClass.simpleName}: ${cause.message ?: ""}".trim()
    }
    cause = cause.cause
  }
  return parts.joinToString(" <- ")
}

