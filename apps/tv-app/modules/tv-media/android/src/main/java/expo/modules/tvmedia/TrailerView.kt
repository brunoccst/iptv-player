package expo.modules.tvmedia

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/** What the page may report; the bridge is also visible to YouTube's frame, so anything else is dropped. */
private val STATES = setOf("playing", "ended", "failed")

/**
 * The Home trailer (DECISIONS.md#d-277): a WebView with YouTube's player, the only player YouTube allows. The page comes
 * from JavaScript (packages/screens) and is loaded as `https://<application id>`, because YouTube refuses a player
 * without a Referer. It takes no focus and no input. A dead renderer (low memory) reports `failed`, never a crash.
 */
class TrailerView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onTrailerState by EventDispatcher()
  private var web: WebView? = null
  private var paused = false

  // React Native does not measure or lay out children it did not create.
  override val shouldUseAndroidLayout = true

  init {
    isFocusable = false
    descendantFocusability = ViewGroup.FOCUS_BLOCK_DESCENDANTS
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
  }

  @SuppressLint("SetJavaScriptEnabled")
  fun load(html: String?) {
    release()
    if (html == null) return
    try {
      val view = WebView(context)
      view.settings.javaScriptEnabled = true
      view.settings.domStorageEnabled = true
      view.settings.mediaPlaybackRequiresUserGesture = false
      view.settings.allowFileAccess = false
      view.isFocusable = false
      view.isFocusableInTouchMode = false
      view.setBackgroundColor(Color.TRANSPARENT)
      view.addJavascriptInterface(Bridge(view), "TrailerBridge")
      view.webViewClient = object : WebViewClient() {
        // Nothing but the page itself: a link in the player never leaves it.
        override fun shouldOverrideUrlLoading(page: WebView, request: WebResourceRequest) = request.isForMainFrame

        override fun onPageFinished(page: WebView, url: String?) {
          if (page === web && paused) setPaused(true)
        }

        override fun onRenderProcessGone(page: WebView, detail: RenderProcessGoneDetail?): Boolean {
          if (page === web) {
            release()
            onTrailerState(mapOf("state" to "failed"))
          }
          return true
        }
      }
      web = view
      addView(view, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
      view.loadDataWithBaseURL("https://${context.packageName}", html, "text/html", "utf-8", null)
    } catch (error: Throwable) {
      // No system WebView: the picture stays.
      release()
      onTrailerState(mapOf("state" to "failed"))
    }
  }

  fun setPaused(value: Boolean) {
    paused = value
    // Before the page's script ran there is no setPaused yet: onPageFinished says it again.
    web?.evaluateJavascript("window.setPaused && setPaused($paused)", null)
  }

  fun release() {
    val view = web ?: return
    web = null
    removeView(view)
    view.destroy()
  }

  private inner class Bridge(private val owner: WebView) {
    @JavascriptInterface
    fun state(value: String) {
      if (value !in STATES) return
      owner.post { if (owner === web) onTrailerState(mapOf("state" to value)) }
    }
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    web?.layout(0, 0, right - left, bottom - top)
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    val width = View.MeasureSpec.getSize(widthMeasureSpec)
    val height = View.MeasureSpec.getSize(heightMeasureSpec)
    web?.measure(
      View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
      View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY),
    )
    setMeasuredDimension(width, height)
  }
}
