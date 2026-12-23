package expo.modules.tvmedia

import android.app.PendingIntent
import android.app.PictureInPictureParams
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Rect
import android.graphics.drawable.Icon
import android.os.Build
import android.util.Rational
import android.view.View
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.annotation.RequiresApi
import androidx.core.app.PictureInPictureModeChangedInfo
import androidx.core.content.ContextCompat
import androidx.core.util.Consumer
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.lang.ref.WeakReference

/** Names of the small window's play/pause button, in the app's language. */
class PictureInPictureLabels : Record {
  @Field var play: String = ""
  @Field var pause: String = ""
}

private const val ACTION_TOGGLE = "expo.modules.tvmedia.PIP_TOGGLE"

/**
 * Picture in picture for the phone's full-screen player (DECISIONS.md#d-256): leaving the app while a video plays keeps
 * it playing in a small window. Only the video view goes into that window: it is moved on top of the whole activity,
 * natively, because React Native does not update its screen while the activity is paused.
 */
internal class PictureInPicture(
  private val context: Context,
  private val activityOf: () -> ComponentActivity?,
  private val video: View,
  private val home: ViewGroup,
  private val playing: () -> Boolean,
  private val wantsToPlay: () -> Boolean,
  private val videoSize: () -> Pair<Int, Int>?,
  private val togglePlay: () -> Unit,
  private val onActive: (Boolean) -> Unit,
) {
  /** Null: this view never goes into a small window (setting off, TV, Live TV preview). */
  var labels: PictureInPictureLabels? = null
    set(value) {
      // The prop arrives anew with every render; only a change is worth telling Android.
      if (value?.play == field?.play && value?.pause == field?.pause) return
      field = value
      if (value != null) current = WeakReference(this)
      update()
    }

  private var activity: ComponentActivity? = null
  private var active = false

  private val modeListener = Consumer<PictureInPictureModeChangedInfo> { info -> setActive(info.isInPictureInPictureMode) }

  private val receiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      togglePlay()
    }
  }

  private val supported
    get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
      context.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

  fun attach() {
    activity = activityOf()
    activity?.addOnPictureInPictureModeChangedListener(modeListener)
    if (labels != null) current = WeakReference(this)
    update()
  }

  fun detach() {
    labels = null
    setActive(false)
    activity?.removeOnPictureInPictureModeChangedListener(modeListener)
    activity = null
    if (current?.get() === this) current = null
  }

  /** Tells Android whether leaving now opens the small window, and what its button shows. */
  fun update() {
    if (!supported || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val activity = activity ?: return
    // Nothing was ever set for a view that does not use it, so it must not undo another view's parameters.
    if (current?.get() !== this) return
    runCatching { activity.setPictureInPictureParams(params()) }
  }

  /** Home or recents pressed. Android 12 and later enter by themselves (`setAutoEnterEnabled`). */
  fun userLeaves() {
    if (!supported || Build.VERSION.SDK_INT < Build.VERSION_CODES.O || Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return
    if (labels != null && playing()) runCatching { activity?.enterPictureInPictureMode(params()) }
  }

  @RequiresApi(Build.VERSION_CODES.O)
  private fun params(): PictureInPictureParams {
    val builder = PictureInPictureParams.Builder()
    val (width, height) = videoSize() ?: (16 to 9)
    // Android refuses ratios wider than 2.39:1 or taller than 1:2.39.
    builder.setAspectRatio(Rational((width.toFloat() / height).coerceIn(0.42f, 2.39f).times(1000).toInt(), 1000))
    val rect = Rect()
    if (!active && home.getGlobalVisibleRect(rect)) builder.setSourceRectHint(rect)
    val names = labels
    if (names != null) {
      val play = !wantsToPlay()
      val title = if (play) names.play else names.pause
      val icon = if (play) android.R.drawable.ic_media_play else android.R.drawable.ic_media_pause
      val press = PendingIntent.getBroadcast(
        context,
        0,
        Intent(ACTION_TOGGLE).setPackage(context.packageName),
        PendingIntent.FLAG_IMMUTABLE,
      )
      builder.setActions(listOf(android.app.RemoteAction(Icon.createWithResource(context, icon), title, title, press)))
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) builder.setAutoEnterEnabled(names != null && playing())
    return builder.build()
  }

  private fun setActive(value: Boolean) {
    // Only the player that asked for it; another view (a preview) stays where it is.
    if (value == active || (value && current?.get() !== this)) return
    val content = activity?.findViewById<ViewGroup>(android.R.id.content) ?: return
    active = value
    (video.parent as? ViewGroup)?.removeView(video)
    if (value) {
      content.addView(video, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      ContextCompat.registerReceiver(context, receiver, IntentFilter(ACTION_TOGGLE), ContextCompat.RECEIVER_NOT_EXPORTED)
    } else {
      home.addView(video)
      home.requestLayout()
      runCatching { context.unregisterReceiver(receiver) }
    }
    onActive(value)
  }

  companion object {
    /** The player on screen, for the module's "user leaves the app" event. */
    var current: WeakReference<PictureInPicture>? = null
  }
}
