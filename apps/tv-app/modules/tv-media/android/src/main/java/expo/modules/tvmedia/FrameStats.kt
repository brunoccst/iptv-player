package expo.modules.tvmedia

import android.content.Context
import android.hardware.display.DisplayManager
import android.view.Choreographer
import android.view.Display

/**
 * UI-thread frames for the TV list test (issue #230): counts vsync callbacks between `start` and `stop`. A gap longer
 * than one and a half frames is a slow frame; the frames missed in it are dropped ones. Call on the main thread.
 */
object FrameStats : Choreographer.FrameCallback {
  private var running = false
  private var periodNs = 16_666_667L
  private var last = 0L
  private var total = 0
  private var slow = 0
  private var dropped = 0
  private var longest = 0L

  fun start(context: Context) {
    val display = (context.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager).getDisplay(Display.DEFAULT_DISPLAY)
    val rate = display?.refreshRate ?: 60f
    periodNs = (1_000_000_000.0 / (if (rate > 1f) rate else 60f)).toLong()
    last = 0L
    total = 0
    slow = 0
    dropped = 0
    longest = 0L
    Choreographer.getInstance().removeFrameCallback(this)
    running = true
    Choreographer.getInstance().postFrameCallback(this)
  }

  override fun doFrame(frameTimeNanos: Long) {
    if (!running) return
    if (last != 0L) {
      val gap = frameTimeNanos - last
      total++
      if (gap > periodNs * 3 / 2) {
        slow++
        dropped += (Math.round(gap.toDouble() / periodNs).toInt() - 1).coerceAtLeast(0)
      }
      if (gap > longest) longest = gap
    }
    last = frameTimeNanos
    Choreographer.getInstance().postFrameCallback(this)
  }

  fun stop(): Map<String, Any> {
    running = false
    Choreographer.getInstance().removeFrameCallback(this)
    return mapOf("total" to total, "slow" to slow, "dropped" to dropped, "longestMs" to (longest / 1_000_000).toInt())
  }
}
