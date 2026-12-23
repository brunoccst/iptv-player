package expo.modules.tvmedia

import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit

/**
 * Work handed from one thread to a second one, in order, with at most [capacity] pieces waiting (DECISIONS.md#d-264).
 * The caller ends it with [finish] (all was handed over) or [cancel] (it was not); both wait until the thread is gone,
 * so nothing is still being written afterwards. No Android classes here.
 */
internal class SecondThread<T : Any>(
  name: String,
  capacity: Int,
  /** True when the whole work is called off (the list was closed). */
  private val stopped: () -> Boolean,
  /** Run on the second thread before the first piece, while the caller already hands pieces over. */
  private val prepare: () -> Unit,
  private val work: (T) -> Unit,
) {
  /** Marks the end of the pieces. */
  private object Last

  private val queue = ArrayBlockingQueue<Any>(capacity)

  @Volatile private var cancelled = false

  @Volatile private var failure: Throwable? = null

  @Volatile private var complete = false

  private val thread = Thread({ run() }, name).apply { start() }

  private fun run() {
    try {
      prepare()
      while (!cancelled && !stopped()) {
        val piece = queue.poll(WAIT_MS, TimeUnit.MILLISECONDS) ?: continue
        if (piece === Last) {
          complete = true
          return
        }
        @Suppress("UNCHECKED_CAST")
        work(piece as T)
      }
    } catch (error: Throwable) {
      failure = error
    }
  }

  /** Hands [piece] over, waiting while the queue is full. False when the second thread takes no more. */
  fun put(piece: T): Boolean = offer(piece)

  private fun offer(piece: Any): Boolean {
    while (thread.isAlive && !stopped()) {
      if (queue.offer(piece, WAIT_MS, TimeUnit.MILLISECONDS)) return true
    }
    return false
  }

  /**
   * No more pieces: waits until those handed over are done. Throws what failed on the second thread. True only when
   * every piece was worked through; false when called off.
   */
  fun finish(): Boolean {
    offer(Last)
    thread.join()
    failure?.let { throw if (it is Exception) it else RuntimeException(it) }
    return complete && !stopped()
  }

  /** Drops the pieces that wait and waits for the thread to end; does nothing after [finish]. */
  fun cancel() {
    cancelled = true
    queue.clear()
    thread.join()
  }

  private companion object {
    const val WAIT_MS = 50L
  }
}
