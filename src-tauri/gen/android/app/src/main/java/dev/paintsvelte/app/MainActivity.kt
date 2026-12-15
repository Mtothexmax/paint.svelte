package dev.paintsvelte.app

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var webView: WebView? = null
  private lateinit var bridge: PaintBridge

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    bridge = PaintBridge(this)
    super.onCreate(savedInstanceState)
    // A recreated activity (rotation, process restore) would hand the same
    // shared image over a second time.
    if (savedInstanceState == null) collect(intent)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    this.webView = webView
    // `window.PaintAndroid` in the page (src/lib/platform/android.ts).
    webView.addJavascriptInterface(bridge, "PaintAndroid")
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    // Shared / "Open with" while the app runs: tell the page to fetch them.
    if (collect(intent)) {
      webView?.post {
        webView?.evaluateJavascript("window.__paintOpenPaths && window.__paintOpenPaths()", null)
      }
    }
  }

  /** Queues the images of a share ("Send") or "Open with" intent. */
  private fun collect(intent: Intent?): Boolean {
    if (intent == null) return false
    val uris = ArrayList<Uri>()
    when (intent.action) {
      Intent.ACTION_VIEW, Intent.ACTION_EDIT -> intent.data?.let { uris.add(it) }
      Intent.ACTION_SEND -> streamExtra(intent)?.let { uris.add(it) }
      Intent.ACTION_SEND_MULTIPLE -> streamListExtra(intent)?.let { uris.addAll(it) }
    }
    if (uris.isEmpty()) {
      // Some apps share only through clipData.
      val clip = intent.clipData
      if (clip != null && intent.action != Intent.ACTION_MAIN) {
        for (i in 0 until clip.itemCount) clip.getItemAt(i).uri?.let { uris.add(it) }
      }
    }
    if (uris.isEmpty()) return false
    bridge.enqueue(uris)
    return true
  }

  @Suppress("DEPRECATION")
  private fun streamExtra(intent: Intent): Uri? =
    if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    else intent.getParcelableExtra(Intent.EXTRA_STREAM)

  @Suppress("DEPRECATION")
  private fun streamListExtra(intent: Intent): List<Uri>? =
    if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
    else intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
}
