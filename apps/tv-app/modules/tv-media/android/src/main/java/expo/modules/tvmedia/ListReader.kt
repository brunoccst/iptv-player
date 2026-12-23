package expo.modules.tvmedia

import android.content.Context
import expo.modules.kotlin.Promise
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Provider lists (movies, series, channels) downloaded and cut into batches of whole entries on a background thread
 * (D-115). JavaScript only parses each batch: turning 200 MB of bytes into text and finding the entries in JavaScript
 * kept the one JavaScript thread busy for about two minutes on a Chromecast. At most [READY] batches wait, so memory
 * stays at a few MB whatever the list's size.
 *
 * A movie or series list can instead be saved here (D-135): each batch is read by [ListItems] and written straight into
 * a library items table on this thread, while the next part downloads, and only the counts go to JavaScript. Each list
 * has its own thread, so the lists (and the cores) work side by side.
 */
internal object ListReader {
  private val lists = ConcurrentHashMap<Int, Reading>()
  private val ids = AtomicInteger(1)

  /** Where a list is saved (D-135): `kind` is "movie" or "series", `table` a library items table (`lib…_r`). */
  class Save(val context: Context, val kind: String, val table: String)

  /** `"movie:lib123_r"` from JavaScript; empty for a list read in JavaScript. */
  fun save(context: Context, text: String): Save? {
    if (text.isEmpty()) return null
    val kind = text.substringBefore(':')
    val table = text.substringAfter(':')
    require(kind == "movie" || kind == "series") { "unknown list kind $kind" }
    require(TABLE.matches(table)) { "not a library items table: $table" }
    return Save(context, kind, table)
  }

  private val TABLE = Regex("lib[0-9]+_r")

  /**
   * Resolves with `{ id, status }` once the reply's status is known; rejects when the provider cannot be reached.
   * [guideFromMs] > 0: the reply is an XMLTV guide; batches hold the programmes that overlap [guideFromMs, guideToMs)
   * (issue #119, D-130). [save]: the list is saved, and the one piece is its end with the counts (D-135).
   */
  fun open(
    url: String,
    headers: Map<String, String>,
    timeoutMs: Int,
    batchChars: Int,
    guideFromMs: Long,
    guideToMs: Long,
    save: Save?,
    promise: Promise,
  ) {
    val id = ids.getAndIncrement()
    val reading = Reading(id, url, headers, timeoutMs, batchChars, guideFromMs, guideToMs, save, promise)
    lists[id] = reading
    reading.start()
  }

  /**
   * The next piece: `{ kind: "batch", text }`, then one of `{ kind: "end", chars }` (saved: also `saved`, `tmdb`),
   * `{ kind: "whole", text, chars }`
   * (not an array), `{ kind: "incomplete", text }` (stopped before its "]") or `{ kind: "error", message }`.
   */
  fun next(id: Int, promise: Promise) {
    val reading = lists[id]
    if (reading == null) promise.resolve(mapOf("kind" to "error", "message" to "closed"))
    else reading.next(promise)
  }

  fun close(id: Int) {
    lists.remove(id)?.close()
  }

  private const val READY = 2
  /** Bytes that end a field, or stand for a missing one, in a list's fingerprint (D-135). */
  private const val FIELD_END: Byte = 1
  private const val MISSING: Byte = 2
  /** Characters of a batch that is not JSON shown in the message. */
  private const val PREVIEW_CHARS = 200
  private const val MAX_REDIRECTS = 5

  private class Reading(
    private val id: Int,
    private val url: String,
    private val headers: Map<String, String>,
    private val timeoutMs: Int,
    private val batchChars: Int,
    private val guideFromMs: Long,
    private val guideToMs: Long,
    private val save: Save?,
    private val opened: Promise,
  ) : Thread("list-reader-$id") {
    private val lock = Object()
    private val ready = ArrayDeque<Map<String, Any?>>()
    private var waiting: Promise? = null
    private var ended = false

    @Volatile private var closed = false

    @Volatile private var connection: HttpURLConnection? = null

    override fun run() {
      var answered = false
      try {
        val response = connect()
        val status = response.responseCode
        opened.resolve(mapOf("id" to id, "status" to status))
        answered = true
        if (status !in 200..299) return
        if (guideFromMs > 0) {
          readGuide(response)
          return
        }
        if (save != null) {
          saveList(response, save)
          return
        }
        val splitter = JsonArraySplitter(batchChars) { deliver(mapOf("kind" to "batch", "text" to it)) }
        InputStreamReader(response.inputStream, Charsets.UTF_8).use { reader ->
          val buffer = CharArray(64 * 1024)
          while (!closed) {
            val count = reader.read(buffer)
            if (count < 0 || !splitter.feed(buffer, count)) break
          }
        }
        val chars = splitter.chars.toDouble()
        deliver(
          when (val end = splitter.finish()) {
            is JsonArraySplitter.End.Complete -> mapOf("kind" to "end", "chars" to chars)
            is JsonArraySplitter.End.Whole -> mapOf("kind" to "whole", "text" to end.text, "chars" to chars)
            is JsonArraySplitter.End.Incomplete -> mapOf("kind" to "incomplete", "text" to end.preview, "chars" to chars)
          },
        )
      } catch (error: Exception) {
        if (!answered) {
          val code = if (error is SocketTimeoutException) "ERR_LIST_TIMEOUT" else "ERR_LIST_CONNECT"
          opened.reject(code, error.message ?: error.javaClass.simpleName, error)
        } else {
          deliver(mapOf("kind" to "error", "message" to (error.message ?: error.javaClass.simpleName)))
        }
      } finally {
        connection?.disconnect()
      }
    }

    /**
     * A movie or series list saved batch by batch into [Save.table], then `{ kind: "end", chars, saved, tmdb,
     * fingerprint }`; a reply that is not an array ends as when it is read in JavaScript. The fingerprint is a SHA-1 of
     * every saved field in the list's order: the same list as last time needs no comparing (D-135).
     */
    private fun saveList(response: HttpURLConnection, save: Save) {
      var saved = 0
      var tmdb = 0
      val digest = MessageDigest.getInstance("SHA-1")
      // Where the time goes, summed per batch, for the Log (DECISIONS.md#d-259).
      var readNanos = 0L
      var parseNanos = 0L
      var writeNanos = 0L
      var broken: String? = null
      val entries = ArrayList<SavedEntry>()
      val splitter = JsonArraySplitter(batchChars) { batch ->
        if (broken != null || closed) return@JsonArraySplitter
        entries.clear()
        val parsing = System.nanoTime()
        try {
          ListItems.read(batch, save.kind) { entries.add(it) }
        } catch (error: IllegalArgumentException) {
          broken = batch.take(PREVIEW_CHARS)
          return@JsonArraySplitter
        }
        val writing = System.nanoTime()
        parseNanos += writing - parsing
        LibraryDb.saveItems(save.context, save.table, entries)
        writeNanos += System.nanoTime() - writing
        for (entry in entries) fingerprint(digest, entry)
        saved += entries.size
        tmdb += entries.count { it.tmdbId != null }
      }
      InputStreamReader(response.inputStream, Charsets.UTF_8).use { reader ->
        val buffer = CharArray(64 * 1024)
        while (!closed && broken == null) {
          val waiting = System.nanoTime()
          val count = reader.read(buffer)
          readNanos += System.nanoTime() - waiting
          if (count < 0 || !splitter.feed(buffer, count)) break
        }
      }
      val chars = splitter.chars.toDouble()
      val text = broken
      if (text != null) {
        deliver(mapOf("kind" to "incomplete", "text" to text, "chars" to chars))
        return
      }
      deliver(
        when (val end = splitter.finish()) {
          is JsonArraySplitter.End.Complete ->
            mapOf(
              "kind" to "end",
              "chars" to chars,
              "saved" to saved.toDouble(),
              "tmdb" to tmdb.toDouble(),
              "readMs" to (readNanos / 1_000_000).toDouble(),
              "parseMs" to (parseNanos / 1_000_000).toDouble(),
              "writeMs" to (writeNanos / 1_000_000).toDouble(),
              "fingerprint" to "n1:" + digest.digest().joinToString("") { "%02x".format(it) },
            )
          is JsonArraySplitter.End.Whole -> mapOf("kind" to "whole", "text" to end.text, "chars" to chars)
          is JsonArraySplitter.End.Incomplete -> mapOf("kind" to "incomplete", "text" to end.preview, "chars" to chars)
        },
      )
    }

    /** Adds an entry's saved fields to [digest]; a field ends with 1, a missing one is 2 (D-135). */
    private fun fingerprint(digest: MessageDigest, entry: SavedEntry) {
      val fields = listOf(
        entry.streamId,
        entry.name,
        entry.categoryId,
        entry.posterUrl,
        entry.rating?.toString(),
        entry.addedAt?.toString(),
        entry.released?.toString(),
        entry.containerExtension,
        entry.tmdbId,
        entry.releaseYear?.toString(),
      )
      for (field in fields) {
        if (field == null) {
          digest.update(MISSING)
        } else {
          digest.update(field.toByteArray(Charsets.UTF_8))
          digest.update(FIELD_END)
        }
      }
    }

    /** XMLTV: whole programmes in the window, in batches, then `{ kind: "end", chars }`. */
    private fun readGuide(response: HttpURLConnection) {
      val filter = XmltvFilter(batchChars, guideFromMs, guideToMs) { deliver(mapOf("kind" to "batch", "text" to it)) }
      InputStreamReader(response.inputStream, Charsets.UTF_8).use { reader ->
        val buffer = CharArray(64 * 1024)
        while (!closed) {
          val count = reader.read(buffer)
          if (count < 0) break
          filter.feed(buffer, count)
        }
      }
      filter.finish()
      deliver(mapOf("kind" to "end", "chars" to filter.chars.toDouble(), "seen" to filter.seen.toDouble()))
    }

    /** Follows redirects, also between http and https (HttpURLConnection alone does not). */
    private fun connect(): HttpURLConnection {
      var target = URL(url)
      repeat(MAX_REDIRECTS + 1) {
        val next = target.openConnection() as HttpURLConnection
        connection = next
        next.connectTimeout = timeoutMs
        next.readTimeout = timeoutMs
        next.instanceFollowRedirects = false
        headers.forEach { (name, value) -> next.setRequestProperty(name, value) }
        val status = next.responseCode
        val location = next.getHeaderField("Location")
        if (status !in 300..399 || location == null) return next
        next.disconnect()
        target = URL(target, location)
      }
      return connection!!
    }

    /** Hands a piece to the waiting read, or keeps it; waits while [READY] pieces are unread. */
    private fun deliver(piece: Map<String, Any?>) {
      val reader: Promise?
      synchronized(lock) {
        while (!closed && waiting == null && ready.size >= READY) lock.wait()
        if (closed) return
        reader = waiting
        waiting = null
        if (reader == null) ready.addLast(piece)
        if (piece["kind"] != "batch") ended = true
      }
      reader?.resolve(piece)
    }

    fun next(promise: Promise) {
      val piece: Map<String, Any?>?
      synchronized(lock) {
        piece = ready.removeFirstOrNull()
        if (piece != null) lock.notifyAll()
        else if (closed || (ended && ready.isEmpty())) {
          // Nothing more will come.
        } else {
          waiting = promise
          return
        }
      }
      promise.resolve(piece ?: mapOf("kind" to "error", "message" to "closed"))
    }

    fun close() {
      val reader: Promise?
      synchronized(lock) {
        closed = true
        reader = waiting
        waiting = null
        ready.clear()
        lock.notifyAll()
      }
      reader?.resolve(mapOf("kind" to "error", "message" to "closed"))
      // Stops a download in progress: the thread's read fails and it ends.
      Thread { connection?.disconnect() }.start()
    }
  }
}
