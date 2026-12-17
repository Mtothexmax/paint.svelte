package dev.paintsvelte.app

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.JavascriptInterface
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * `window.PaintAndroid` in the page: saves finished files where the user
 * finds them (images in the gallery under Pictures/Paint.svelte, other files
 * in Downloads/Paint.svelte) and hands over the images other apps shared
 * with us ("Send to" / "Open with"). The page side is src/lib/platform/android.ts.
 * Methods run on the WebView's JavaBridge thread, not the UI thread.
 */
class PaintBridge(private val activity: Activity) {
  private val pending = ArrayList<Uri>()

  fun enqueue(uris: List<Uri>) {
    synchronized(pending) { pending.addAll(uris) }
  }

  /** Opens a web page in the user's browser. */
  @JavascriptInterface
  fun openLink(url: String) {
    if (!url.startsWith("https://")) return
    try {
      activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: Exception) {
      toast("Could not open $url")
    }
  }

  /** JSON array of `{name, mime, data}` (data = base64) for the queued images; empties the queue. */
  @JavascriptInterface
  fun takeOpenFiles(): String {
    val uris = synchronized(pending) { ArrayList(pending).also { pending.clear() } }
    val out = JSONArray()
    for (uri in uris) {
      try {
        val bytes = activity.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: continue
        out.put(
          JSONObject()
            .put("name", displayName(uri))
            .put("mime", activity.contentResolver.getType(uri) ?: "")
            .put("data", Base64.encodeToString(bytes, Base64.NO_WRAP))
        )
      } catch (e: Exception) {
        out.put(JSONObject().put("name", displayName(uri)).put("error", e.message ?: e.toString()))
      }
    }
    return out.toString()
  }

  /**
   * Writes `base64` as `name`. Returns JSON `{ok, path}` or `{ok:false, error}`;
   * `path` is where the user finds it, e.g. "Pictures/Paint.svelte/cat.png".
   */
  @JavascriptInterface
  fun saveFile(base64: String, name: String, mime: String): String {
    return try {
      val bytes = Base64.decode(base64, Base64.DEFAULT)
      val image = mime.startsWith("image/") && mime != "image/vnd.adobe.photoshop"
      val path = if (Build.VERSION.SDK_INT >= 29) saveMediaStore(bytes, name, mime, image) else saveLegacy(bytes, name, mime, image)
      toast("Saved to $path")
      JSONObject().put("ok", true).put("path", path).toString()
    } catch (e: Exception) {
      val msg = e.message ?: e.toString()
      toast("Could not save: $msg")
      JSONObject().put("ok", false).put("error", msg).toString()
    }
  }

  private fun saveMediaStore(bytes: ByteArray, name: String, mime: String, image: Boolean): String {
    val resolver = activity.contentResolver
    val dir = (if (image) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS) + "/Paint.svelte"
    val collection =
      if (image) MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
      else MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, name)
      put(MediaStore.MediaColumns.MIME_TYPE, mime)
      put(MediaStore.MediaColumns.RELATIVE_PATH, dir)
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val uri = resolver.insert(collection, values) ?: throw IllegalStateException("Could not create the file.")
    try {
      resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: throw IllegalStateException("Could not write the file.")
      values.clear()
      values.put(MediaStore.MediaColumns.IS_PENDING, 0)
      resolver.update(uri, values, null, null)
    } catch (e: Exception) {
      resolver.delete(uri, null, null)
      throw e
    }
    // MediaStore renames on a clash ("cat (1).png"): report the real name.
    return "$dir/${displayName(uri) ?: name}"
  }

  @Suppress("DEPRECATION")
  private fun saveLegacy(bytes: ByteArray, name: String, mime: String, image: Boolean): String {
    val perm = Manifest.permission.WRITE_EXTERNAL_STORAGE
    if (activity.checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) {
      activity.runOnUiThread { activity.requestPermissions(arrayOf(perm), 4711) }
      throw IllegalStateException("Storage permission needed: allow it, then save again.")
    }
    val type = if (image) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS
    val dir = File(Environment.getExternalStoragePublicDirectory(type), "Paint.svelte")
    dir.mkdirs()
    val dot = name.lastIndexOf('.')
    val stem = if (dot > 0) name.substring(0, dot) else name
    val ext = if (dot > 0) name.substring(dot) else ""
    var file = File(dir, name)
    var n = 1
    while (file.exists()) file = File(dir, "$stem ($n)$ext").also { n++ }
    file.writeBytes(bytes)
    MediaScannerConnection.scanFile(activity, arrayOf(file.absolutePath), arrayOf(mime), null)
    return "$type/Paint.svelte/${file.name}"
  }

  /** Android's own pop-up at the bottom of the screen (shown over the app). */
  private fun toast(text: String) {
    activity.runOnUiThread { Toast.makeText(activity, text, Toast.LENGTH_LONG).show() }
  }

  private fun displayName(uri: Uri): String? {
    try {
      activity.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
        if (c.moveToFirst()) {
          val i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          if (i >= 0) c.getString(i)?.let { return it }
        }
      }
    } catch (_: Exception) {
    }
    return uri.lastPathSegment?.substringAfterLast('/')
  }
}
