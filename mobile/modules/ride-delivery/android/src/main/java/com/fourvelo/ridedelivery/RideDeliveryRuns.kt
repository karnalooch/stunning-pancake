package com.fourvelo.ridedelivery

import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Runs of the JS task that sends waiting rides, and when to try again. Plain Kotlin, so that
 * it can be tested without Android.
 */
internal object RideDeliveryRuns {
  class Run(val id: String) {
    internal val started = CountDownLatch(1)
    internal val finished = CountDownLatch(1)
    @Volatile internal var done = false
  }

  private val runs = ConcurrentHashMap<String, Run>()

  fun open(): Run = Run(UUID.randomUUID().toString()).also { runs[it.id] = it }

  /** The task got the run: from now on the app is loading or sending. */
  fun started(id: String) {
    runs[id]?.started?.countDown()
  }

  /** What JS says at the end of a run: true when nothing waits any more that it could send. */
  fun finish(id: String, done: Boolean) {
    val run = runs[id] ?: return
    run.done = done
    run.finished.countDown()
  }

  fun close(id: String) {
    runs.remove(id)
  }

  /**
   * True: nothing more to send. False: try again later, also when JS did not answer in time.
   * Null: the task did not get the run in time, so nobody will answer this one. A ride may wait.
   */
  fun await(run: Run, startMs: Long, finishMs: Long): Boolean? {
    if (!run.started.await(startMs, TimeUnit.MILLISECONDS)) return null
    if (!run.finished.await(finishMs, TimeUnit.MILLISECONDS)) return false
    return run.done
  }

  /** Only a clear "nothing more to send" ends the tries. Work that Android stopped adds none. */
  fun triesAgain(answer: Boolean?, stopped: Boolean): Boolean = answer != true && !stopped

  /** Each next try waits longer; with a network, never more than 15 minutes. */
  fun waitBeforeMs(attempt: Int): Long =
    TimeUnit.MINUTES.toMillis(
      when {
        attempt <= 1 -> 1L
        attempt == 2 -> 2L
        attempt == 3 -> 5L
        else -> 15L
      },
    )

  /**
   * After a week without success Android stops trying; opening the app tries again. The ride
   * stays on the phone. A clock set back does not end the tries.
   */
  fun givesUp(sinceMs: Long, nowMs: Long): Boolean = nowMs - sinceMs > GIVE_UP_AFTER_MS

  private val GIVE_UP_AFTER_MS = TimeUnit.DAYS.toMillis(7)
}
