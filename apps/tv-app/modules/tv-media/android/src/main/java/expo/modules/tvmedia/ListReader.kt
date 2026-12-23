package expo.modules.tvmedia

import android.content.Context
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
 * a library items table on this thread, while the next part downloads, and only the counts go to JavaScript. Each list
 * has its own thread, so the lists (and the cores) work side by side.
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
   * The last library's items by a hash of their saved fields; each is paired with at most one new entry, so repeated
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
      // Read before the list: its entries are compared with these as they arrive (D-262).
      val old = save.base?.let { oldItems(save.context, it) }
      val prefix = save.table.removeSuffix("_r")
      var kept = 0
      val entries = ArrayList<SavedEntry>()
      val fresh = ArrayList<SavedEntry>()
      val places = ArrayList<Long>()
      val pairs = ArrayList<Pair<Long, Long>>()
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
        if (old == null) {
          LibraryDb.saveItems(save.context, save.table, entries)
        } else {
          fresh.clear()
          places.clear()
          pairs.clear()
          entries.forEachIndexed { index, entry ->
            // The entry's place in the list, the row id it would have if everything were saved.
            val place = (saved + index + 1).toLong()
            val same = old.take(keyOf(entry))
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
      val end = splitter.finish()
      // Only a list that ended properly says which items are gone: a cut-off one must not remove titles (D-262).
      if (old != null && end is JsonArraySplitter.End.Complete) {
        old.left().chunked(GONE_BATCH).forEach { LibraryDb.saveGone(save.context, "${prefix}_n", it) }
      }
      deliver(
        when (end) {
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
            ) + (if (old == null) emptyMap() else mapOf("kept" to kept.toDouble()))
          is JsonArraySplitter.End.Whole -> mapOf("kind" to "whole", "text" to end.text, "chars" to chars)
          is JsonArraySplitter.End.Incomplete -> mapOf("kind" to "incomplete", "text" to end.preview, "chars" to chars)
        },
      )
    }

    private val keys = MessageDigest.getInstance("SHA-1")

    /** 64 bits of an entry's saved fields: equal for equal entries. */
    private fun keyOf(entry: SavedEntry): Long {
      fingerprint(keys, entry)
      // `digest` also resets, for the next entry.
      return ByteBuffer.wrap(keys.digest()).long
    }

    private fun oldItems(context: Context, base: String): OldItems {
      val old = OldItems()
      LibraryDb.readItems(context, "${base}_i") { rowId, entry -> old.add(keyOf(entry), rowId) }
      return old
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
