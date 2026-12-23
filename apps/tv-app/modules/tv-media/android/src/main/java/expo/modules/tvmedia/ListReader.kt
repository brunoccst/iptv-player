package expo.modules.tvmedia

import android.content.Context
import android.os.Process
import expo.modules.kotlin.Promise
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.nio.ByteBuffer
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
 * a library items table, and only the counts go to JavaScript. Each list has two threads of its own, one that downloads
 * and one that saves (D-264), so the lists (and the cores) work side by side.
 */
internal object ListReader {
  private val lists = ConcurrentHashMap<Int, Reading>()
  private val ids = AtomicInteger(1)

  /**
   * Where a list is saved (D-135): `kind` is "movie" or "series", `table` a library items table (`lib…_r`). With
   * `base`, the last library (`lib…`), only new and changed entries are saved (D-262).
   */
  class Save(val context: Context, val kind: String, val table: String, val base: String?)

  /** `"movie:lib123_r"` or `"movie:lib123_r:lib100"` from JavaScript; empty for a list read in JavaScript. */
  fun save(context: Context, text: String): Save? {
    if (text.isEmpty()) return null
    val kind = text.substringBefore(':')
    val parts = text.substringAfter(':').split(':')
    val table = parts[0]
    val base = parts.getOrNull(1)
    require(base == null || BASE.matches(base)) { "not a library: $base" }
    require(kind == "movie" || kind == "series") { "unknown list kind $kind" }
    require(TABLE.matches(table)) { "not a library items table: $table" }
    return Save(context, kind, table, base)
  }

  private val TABLE = Regex("lib[0-9]+_r")
  private val BASE = Regex("lib[0-9]+")
  /** Removed items written in one transaction. */
  private const val GONE_BATCH = 5000

  /**
   * The last library's items by a hash of their saved fields (kept in its `_sum2` table, D-265); each is paired with at most one new entry, so repeated
   * entries count (D-262).
   */
  private class OldItems {
    private val first = HashMap<Long, Long>()
    private val more = HashMap<Long, ArrayList<Long>>()

    fun add(key: Long, rowId: Long) {
      if (first.containsKey(key)) more.getOrPut(key) { ArrayList() }.add(rowId) else first[key] = rowId
    }

    /** A row with these fields that no entry took yet, or null. */
    fun take(key: Long): Long? {
      val others = more[key]
      if (others != null) {
        val rowId = others.removeAt(others.size - 1)
        if (others.isEmpty()) more.remove(key)
        return rowId
      }
      return first.remove(key)
    }

    /** The rows no entry took. */
    fun left(): List<Long> = first.values + more.values.flatten()
  }

  /** A batch that is not JSON. */
  private class NotJson(val preview: String) : RuntimeException("not JSON")

  /**
   * What the second thread does with a list's batches (D-135, D-262); the first one reads [result] and calls [saveGone]
   * only after that thread has ended.
   */
  private class Saving(private val save: Save) {
    private var saved = 0
    private var tmdb = 0
    private var kept = 0
    private var old: OldItems? = null
    private val prefix = save.table.removeSuffix("_r")
    private val list = MessageDigest.getInstance("SHA-1")
    private val one = MessageDigest.getInstance("SHA-1")
    // Where the time goes, summed per batch, for the Log (DECISIONS.md#d-259).
    private var oldNanos = 0L
    private var parseNanos = 0L
    private var hashNanos = 0L
    private var writeNanos = 0L

    /** The last library's items, which the entries are compared with as they arrive (D-262), by their hashes (D-265). */
    fun readOld() {
      val base = save.base ?: return
      val started = System.nanoTime()
      val items = OldItems()
      LibraryDb.readKeys(save.context, base, { keyOf(hash(it)) }) { rowId, key -> items.add(key, rowId) }
      old = items
      oldNanos = System.nanoTime() - started
    }

    fun batch(text: String) {
      val parsing = System.nanoTime()
      val entries = ArrayList<SavedEntry>()
      try {
        ListItems.read(text, save.kind) { entries.add(it) }
      } catch (error: IllegalArgumentException) {
        throw NotJson(text.take(PREVIEW_CHARS))
      }
      val hashing = System.nanoTime()
      parseNanos += hashing - parsing
      // Each entry is hashed once, for comparing it and for the list's fingerprint (D-264).
      val hashes = entries.map(::hash)
      hashes.forEach { list.update(it) }
      val writing = System.nanoTime()
      hashNanos += writing - hashing
      val old = old
      if (old == null) {
        LibraryDb.saveItems(save.context, save.table, entries)
      } else {
        val fresh = ArrayList<SavedEntry>()
        val places = ArrayList<Long>()
        val pairs = ArrayList<Pair<Long, Long>>()
        entries.forEachIndexed { index, entry ->
          // The entry's place in the list, the row id it would have if everything were saved.
          val place = (saved + index + 1).toLong()
          val same = old.take(keyOf(hashes[index]))
          if (same != null) {
            pairs.add(place to same)
          } else {
            fresh.add(entry)
            places.add(place)
          }
        }
        LibraryDb.saveItems(save.context, save.table, fresh, places)
        LibraryDb.savePairs(save.context, "${prefix}_x", pairs)
        kept += pairs.size
      }
      writeNanos += System.nanoTime() - writing
      saved += entries.size
      tmdb += entries.count { it.tmdbId != null }
    }

    /** The last library's items no entry matched are gone: only for a list that ended properly (D-262). */
    fun saveGone() {
      val writing = System.nanoTime()
      old?.left()?.chunked(GONE_BATCH)?.forEach { LibraryDb.saveGone(save.context, "${prefix}_n", it) }
      writeNanos += System.nanoTime() - writing
    }

    /** The counts, timings and fingerprint of the list's "end". */
    fun result(): Map<String, Any> =
      mapOf(
        "saved" to saved.toDouble(),
        "tmdb" to tmdb.toDouble(),
        "oldMs" to millis(oldNanos),
        "parseMs" to millis(parseNanos),
        "hashMs" to millis(hashNanos),
        "writeMs" to millis(writeNanos),
        // "n2": made from the entries' hashes (D-264), so one made the old way never matches.
        "fingerprint" to "n2:" + list.digest().joinToString("") { "%02x".format(it) },
      ) + (if (old == null) emptyMap() else mapOf("kept" to kept.toDouble()))

    private fun keyOf(hash: ByteArray): Long = ByteBuffer.wrap(hash).long

    /** A SHA-1 of an entry's saved fields; a field ends with 1, a missing one is 2 (D-135). */
    private fun hash(entry: SavedEntry): ByteArray {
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
          one.update(MISSING)
        } else {
          one.update(field.toByteArray(Charsets.UTF_8))
          one.update(FIELD_END)
        }
      }
      // `digest` also resets, for the next entry.
      return one.digest()
    }
  }

  private fun millis(nanos: Long): Double = (nanos / 1_000_000).toDouble()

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
     * fingerprint }`; a reply that is not an array ends as when it is read in JavaScript. This thread downloads and cuts
     * the list into batches; a second one parses, compares and saves them in the same order (DECISIONS.md#d-264). An
     * error on either side fails the list, and only a list that ended properly and was saved whole gets its "end".
     */
    private fun saveList(response: HttpURLConnection, save: Save) {
      lowPriority()
      val saving = Saving(save)
      val saver = SecondThread<String>("list-saver-$id", READY, { closed }, {
        lowPriority()
        saving.readOld()
      }, saving::batch)
      // Where this thread's time goes, for the Log.
      var readNanos = 0L
      var splitNanos = 0L
      var handNanos = 0L
      var refused = false
      val splitter = JsonArraySplitter(batchChars) { batch ->
        if (!refused) {
          val handing = System.nanoTime()
          refused = !saver.put(batch)
          handNanos += System.nanoTime() - handing
        }
      }
      val saved: Boolean
      try {
        InputStreamReader(response.inputStream, Charsets.UTF_8).use { reader ->
          val buffer = CharArray(64 * 1024)
          while (!closed && !refused) {
            val waiting = System.nanoTime()
            val count = reader.read(buffer)
            val splitting = System.nanoTime()
            readNanos += splitting - waiting
            if (count < 0) break
            val handed = handNanos
            val more = splitter.feed(buffer, count)
            splitNanos += System.nanoTime() - splitting - (handNanos - handed)
            if (!more) break
          }
        }
        saved = saver.finish()
      } catch (error: NotJson) {
        deliver(mapOf("kind" to "incomplete", "text" to error.preview, "chars" to splitter.chars.toDouble()))
        return
      } finally {
        // A download that failed: nothing more is saved once this returns.
        saver.cancel()
      }
      // Closed: nobody waits for the rest.
      if (closed) return
      check(saved) { "the list was not saved whole" }
      val chars = splitter.chars.toDouble()
      val end = splitter.finish()
      // Only a list that ended properly says which items are gone: a cut-off one must not remove titles (D-262).
      if (end is JsonArraySplitter.End.Complete) saving.saveGone()
      deliver(
        when (end) {
          is JsonArraySplitter.End.Complete ->
            mapOf(
              "kind" to "end",
              "chars" to chars,
              "readMs" to millis(readNanos),
              "splitMs" to millis(splitNanos),
              "handMs" to millis(handNanos),
            ) + saving.result()
          is JsonArraySplitter.End.Whole -> mapOf("kind" to "whole", "text" to end.text, "chars" to chars)
          is JsonArraySplitter.End.Incomplete -> mapOf("kind" to "incomplete", "text" to end.preview, "chars" to chars)
        },
      )
    }

    /** So the remote stays smooth while a list is saved. */
    private fun lowPriority() = Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)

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
