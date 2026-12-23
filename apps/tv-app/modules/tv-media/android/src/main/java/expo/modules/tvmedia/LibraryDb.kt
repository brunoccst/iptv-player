package expo.modules.tvmedia

import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteCursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteProgram
import expo.modules.kotlin.Promise
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * The library database (D-121): Android's own SQLite, so the app carries no database library. JavaScript sends SQL
 * with parameters as JSON and gets rows back as JSON; all library logic stays in @iptv/shared (`sqlLibrary.ts`).
 *
 * - Writes run on one thread and reads on two others; with write-ahead logging a list is not held up by an update being
 *   saved, and one slow read (an update comparing names) does not hold up the next list (DECISIONS.md#d-242). Each call
 *   is one transaction, begun and ended on its thread (Android ties transactions to threads).
 * - Settings for big updates (D-135): `synchronous = NORMAL` (safe with write-ahead logging: a power cut can lose the
 *   last commit, never the database), a larger page cache, and helper threads for SQLite's sorts (indexes, ORDER BY,
 *   GROUP BY), one per core, where the device's SQLite has them.
 * - A movie or series list is saved by a thread of its own ([saveItems], D-135, D-264), never through JavaScript.
 * - Characters outside the BMP (emoji) are written as JSON escapes both ways: Expo hands text across as modified
 *   UTF-8, which would garble them (see [JsonArraySplitter]).
 */
internal object LibraryDb {
  private const val NAME = "library.db"
  /** Page cache of the connection that writes, in KB (SQLite's default is about 2 MB). */
  private const val CACHE_KB = 16 * 1024
  private const val READERS = 2
  private const val READ_ROWS = 2000
  /** Rows of one INSERT (SQLite before 3.8.8 takes no more than 500). */
  private const val VALUES_ROWS = 500
  private val writer = Executors.newSingleThreadExecutor { Thread(it, "library-db-write") }
  /** Two readers: Android's pool gives each thread its own connection with write-ahead logging (D-242). */
  private val reader = Executors.newFixedThreadPool(READERS) { Thread(it, "library-db-read") }

  @Volatile private var db: SQLiteDatabase? = null

  /** Calls that waited [SLOW_WAIT_MS] or more behind others since the last [takeWaits] (DECISIONS.md#d-259). */
  private const val SLOW_WAIT_MS = 10L
  private var waitCalls = 0
  private var waitTotalMs = 0L
  private var waitLongestMs = 0L

  /** Notes how long a call queued at [queued] (`System.nanoTime`) waited for its thread. */
  @Synchronized private fun waited(queued: Long) {
    val ms = (System.nanoTime() - queued) / 1_000_000
    if (ms < SLOW_WAIT_MS) return
    waitCalls++
    waitTotalMs += ms
    waitLongestMs = maxOf(waitLongestMs, ms)
  }

  @Synchronized fun takeWaits(): Map<String, Double> {
    val waits = mapOf("calls" to waitCalls.toDouble(), "totalMs" to waitTotalMs.toDouble(), "longestMs" to waitLongestMs.toDouble())
    waitCalls = 0
    waitTotalMs = 0
    waitLongestMs = 0
    return waits
  }

  private fun open(context: Context): SQLiteDatabase =
    db ?: synchronized(this) {
      db ?: SQLiteDatabase.openOrCreateDatabase(context.getDatabasePath(NAME).apply { parentFile?.mkdirs() }, null).also {
        it.enableWriteAheadLogging()
        configure(it)
        db = it
      }
    }

  /**
   * Settings of the connection that writes (D-135). A setting the device's SQLite does not know is skipped: the
   * database works without it, only slower.
   */
  private fun configure(database: SQLiteDatabase) {
    for (pragma in listOf("PRAGMA synchronous = NORMAL", "PRAGMA cache_size = -$CACHE_KB")) {
      try {
        database.execSQL(pragma)
      } catch (error: Exception) {
        // Kept as it was.
      }
    }
    // `threads` answers with a row, so it is a query; in a transaction it runs on the connection that writes.
    try {
      database.beginTransaction()
      try {
        database.rawQuery("PRAGMA threads = ${Runtime.getRuntime().availableProcessors()}", null).use { it.moveToFirst() }
        database.setTransactionSuccessful()
      } finally {
        database.endTransaction()
      }
    } catch (error: Exception) {
      // An SQLite without helper threads sorts on one.
    }
  }

  /**
   * Saves movie or series entries into a library items table (`sqlLibrary.ts`, `_r`) in one transaction, on the
   * calling thread: the list's saver (D-264). Throws when the database fails; the list then ends with an error.
   */
  fun saveItems(context: Context, table: String, entries: List<SavedEntry>, rowIds: List<Long>? = null) {
    if (entries.isEmpty()) return
    val database = open(context)
    database.beginTransactionNonExclusive()
    try {
      // With [rowIds] (only some of the list, D-262), each entry keeps its place in the list as its row id.
      val id = if (rowIds == null) "" else "rowid, "
      val place = if (rowIds == null) "" else "?, "
      database.compileStatement(
        "INSERT INTO $table (${id}sid, name, cat, poster, rating, added, released, ext, tmdb, ryear) VALUES (${place}?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ).use { insert ->
        val shift = if (rowIds == null) 0 else 1
        entries.forEachIndexed { index, entry ->
          insert.clearBindings()
          if (rowIds != null) insert.bindLong(1, rowIds[index])
          insert.bindString(shift + 1, entry.streamId)
          insert.bindString(shift + 2, entry.name)
          bindText(insert, shift + 3, entry.categoryId)
          bindText(insert, shift + 4, entry.posterUrl)
          if (entry.rating == null) insert.bindNull(shift + 5) else insert.bindDouble(shift + 5, entry.rating)
          bindLong(insert, shift + 6, entry.addedAt)
          bindLong(insert, shift + 7, entry.released)
          bindText(insert, shift + 8, entry.containerExtension)
          bindText(insert, shift + 9, entry.tmdbId)
          bindLong(insert, shift + 10, entry.releaseYear)
          insert.executeInsert()
        }
      }
      database.setTransactionSuccessful()
    } finally {
      database.endTransaction()
    }
  }

  /**
   * Which row of the last library (second) each unchanged entry, by its place in the new list, is (D-262). Many rows
   * per statement: nearly every entry of a list is one, and a call into SQLite for each took seconds (D-264).
   */
  fun savePairs(context: Context, table: String, pairs: List<Pair<Long, Long>>) {
    if (pairs.isEmpty()) return
    val database = open(context)
    database.beginTransactionNonExclusive()
    try {
      for (rows in pairs.chunked(VALUES_ROWS)) {
        database.execSQL("INSERT INTO $table (rid, oid) VALUES " + rows.joinToString(",") { "(${it.first},${it.second})" })
      }
      database.setTransactionSuccessful()
    } finally {
      database.endTransaction()
    }
  }

  /** The last library's rows that are not in the new list (D-262). */
  fun saveGone(context: Context, table: String, rowIds: List<Long>) {
    insertLongs(context, "INSERT INTO $table (oid) VALUES (?)", rowIds.size) { insert, index -> insert.bindLong(1, rowIds[index]) }
  }

  private fun insertLongs(context: Context, sql: String, count: Int, bind: (SQLiteProgram, Int) -> Unit) {
    if (count == 0) return
    val database = open(context)
    database.beginTransactionNonExclusive()
    try {
      database.compileStatement(sql).use { insert ->
        for (index in 0 until count) {
          insert.clearBindings()
          bind(insert, index)
          insert.executeInsert()
        }
      }
      database.setTransactionSuccessful()
    } finally {
      database.endTransaction()
    }
  }

  /**
   * Gives `out` every item of a library as (row id, key of its saved fields), from the library's table of hashes
   * (D-265, `sqlLibrary.ts` makes it with its triggers). Items without a hash yet are read, hashed with `keyOf` and
   * noted first: each part is read and written in one transaction, so no other writer can change an item in between.
   */
  fun readKeys(context: Context, library: String, keyOf: (SavedEntry) -> Long, out: (Long, Long) -> Unit) {
    val items = "${library}_i"
    val hashes = "${library}_sum2"
    val database = open(context)
    val missing = ArrayList<Long>()
    database.rawQuery("SELECT rowid FROM $items WHERE rowid NOT IN (SELECT rid FROM $hashes)", null).use { cursor ->
      while (cursor.moveToNext()) missing.add(cursor.getLong(0))
    }
    for (part in missing.chunked(VALUES_ROWS)) hashItems(database, items, hashes, part, keyOf)
    var after = 0L
    do {
      var rows = 0
      database.rawQuery("SELECT rid, k FROM $hashes WHERE rid > $after ORDER BY rid LIMIT $READ_ROWS", null).use { cursor ->
        while (cursor.moveToNext()) {
          after = cursor.getLong(0)
          rows++
          out(after, cursor.getLong(1))
        }
      }
    } while (rows == READ_ROWS)
  }

  private fun hashItems(
    database: SQLiteDatabase,
    items: String,
    hashes: String,
    rowIds: List<Long>,
    keyOf: (SavedEntry) -> Long,
  ) {
    database.beginTransactionNonExclusive()
    try {
      val values = ArrayList<String>(rowIds.size)
      database.rawQuery(
        "SELECT rowid, sid, name, cat, poster, rating, added, released, ext, tmdb, ryear FROM $items x " +
          "WHERE rowid IN (${rowIds.joinToString(",")}) AND NOT EXISTS (SELECT 1 FROM $hashes h WHERE h.rid = x.rowid)",
        null,
      ).use { cursor ->
        fun text(column: Int): String? = if (cursor.isNull(column)) null else cursor.getString(column)
        fun long(column: Int): Long? = if (cursor.isNull(column)) null else cursor.getLong(column)
        while (cursor.moveToNext()) {
          val entry = SavedEntry(
            streamId = cursor.getString(1),
            name = cursor.getString(2),
            categoryId = text(3),
            posterUrl = text(4),
            rating = if (cursor.isNull(5)) null else cursor.getDouble(5),
            addedAt = long(6),
            released = long(7),
            containerExtension = text(8),
            tmdbId = text(9),
            releaseYear = long(10),
          )
          values.add("(${cursor.getLong(0)},${keyOf(entry)})")
        }
      }
      if (values.isNotEmpty()) database.execSQL("INSERT INTO $hashes (rid, k) VALUES " + values.joinToString(","))
      database.setTransactionSuccessful()
    } finally {
      database.endTransaction()
    }
  }

  private fun bindText(program: SQLiteProgram, index: Int, value: String?) {
    if (value == null) program.bindNull(index) else program.bindString(index, value)
  }

  private fun bindLong(program: SQLiteProgram, index: Int, value: Long?) {
    if (value == null) program.bindNull(index) else program.bindLong(index, value)
  }

  /** `statements`: `[{ sql, rows? }]`; each statement runs once per row of parameters (once without rows). */
  fun run(context: Context, statements: String, promise: Promise) {
    val queued = System.nanoTime()
    writer.execute {
      waited(queued)
      try {
        val database = open(context)
        val list = JSONArray(statements)
        database.beginTransaction()
        try {
          for (i in 0 until list.length()) {
            val statement = list.getJSONObject(i)
            database.compileStatement(statement.getString("sql")).use { compiled ->
              val rows = statement.optJSONArray("rows")
              if (rows == null) compiled.execute()
              else for (r in 0 until rows.length()) {
                compiled.clearBindings()
                bind(compiled, rows.getJSONArray(r))
                compiled.execute()
              }
            }
          }
          database.setTransactionSuccessful()
        } finally {
          database.endTransaction()
        }
        promise.resolve(null)
      } catch (error: Throwable) {
        promise.reject("ERR_LIBRARY_DB", error.message ?: error.toString(), error)
      }
    }
  }

  /** Rows as a JSON array of arrays. Parameters are bound with their types (numbers stay numbers). */
  fun query(context: Context, sql: String, params: String, promise: Promise) {
    val queued = System.nanoTime()
    reader.execute {
      waited(queued)
      try {
        val values = JSONArray(params)
        val cursor = open(context).rawQueryWithFactory(
          { _, driver, editTable, query ->
            bind(query, values)
            SQLiteCursor(driver, editTable, query)
          },
          sql,
          null,
          // No table to edit through the cursor (the parameter may not be null).
          "",
        )
        promise.resolve(cursor.use { toJson(it) })
      } catch (error: Throwable) {
        promise.reject("ERR_LIBRARY_DB", error.message ?: error.toString(), error)
      }
    }
  }

  private fun bind(program: SQLiteProgram, values: JSONArray) {
    for (i in 0 until values.length()) {
      val index = i + 1
      when (val value = values.get(i)) {
        JSONObject.NULL -> program.bindNull(index)
        is Int -> program.bindLong(index, value.toLong())
        is Long -> program.bindLong(index, value)
        is Number -> program.bindDouble(index, value.toDouble())
        is Boolean -> program.bindLong(index, if (value) 1 else 0)
        else -> program.bindString(index, value.toString())
      }
    }
  }

  private fun toJson(cursor: Cursor): String {
    val out = StringBuilder()
    out.append('[')
    var first = true
    while (cursor.moveToNext()) {
      if (!first) out.append(',')
      first = false
      out.append('[')
      for (column in 0 until cursor.columnCount) {
        if (column > 0) out.append(',')
        when (cursor.getType(column)) {
          Cursor.FIELD_TYPE_NULL -> out.append("null")
          Cursor.FIELD_TYPE_INTEGER -> out.append(cursor.getLong(column))
          Cursor.FIELD_TYPE_FLOAT -> {
            val value = cursor.getDouble(column)
            if (value.isNaN() || value.isInfinite()) out.append("null") else out.append(value)
          }
          Cursor.FIELD_TYPE_STRING -> quote(out, cursor.getString(column))
          else -> out.append("null")
        }
      }
      out.append(']')
    }
    return out.append(']').toString()
  }

  private const val HEX = "0123456789abcdef"

  private fun quote(out: StringBuilder, text: String) {
    out.append('"')
    for (c in text) {
      when {
        c == '"' -> out.append("\\\"")
        c == '\\' -> out.append("\\\\")
        c < ' ' || c in '\uD800'..'\uDFFF' || c == ' ' || c == ' ' ->
          out.append("\\u").append(HEX[c.code shr 12 and 15]).append(HEX[c.code shr 8 and 15])
            .append(HEX[c.code shr 4 and 15]).append(HEX[c.code and 15])
        else -> out.append(c)
      }
    }
    out.append('"')
  }
}
