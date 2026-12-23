package expo.modules.tvmedia

import android.content.Context
import android.util.Log
import android.view.KeyEvent
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/** At most one step per this long while ↑ or ↓ is held: about 7 rows a second (DECISIONS.md#d-267). */
private const val HELD_STEP_MS = 130L

/**
 * Slows a held ↑ or ↓ for the focus inside it (D-267): the remote repeats about every 50 ms, too fast to follow on the
 * Movies/Series grid. A dropped repeat moves nothing and makes no sound. Single presses pass untouched.
 */
class HeldKeyView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private var lastStep = 0L
  private var dropped = 0

  init {
    // The focused card is drawn larger, with a glow, past this view's edges: `ExpoView` would cut it off at the top.
    clipChildren = false
    clipToPadding = false
  }

  // React Native places the children. `ExpoView` is a LinearLayout, which would lay the grid's lines side by side again.
  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) = Unit

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    if (event.keyCode == KeyEvent.KEYCODE_DPAD_UP || event.keyCode == KeyEvent.KEYCODE_DPAD_DOWN) {
      if (event.action == KeyEvent.ACTION_DOWN) {
        if (event.repeatCount > 0 && event.eventTime - lastStep < HELD_STEP_MS) {
          dropped++
          return true
        }
        lastStep = event.eventTime
      } else if (dropped > 0) {
        Log.i("HeldKey", "held arrow: dropped $dropped repeats")
        dropped = 0
      }
    }
    return super.dispatchKeyEvent(event)
  }
}
