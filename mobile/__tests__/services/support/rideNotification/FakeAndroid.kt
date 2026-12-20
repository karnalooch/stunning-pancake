/*
 * The little of Android that RideNotification.kt uses, on a plain JVM, with a clock of its own.
 * The rules of notify, cancel and the end of a service are those of Android 11 to 15
 * (NotificationManagerService, ActiveServices, ServiceRecord); each is named where it is used.
 */
package fake

import android.app.Notification
import android.service.notification.StatusBarNotification

object Fake {
  var now = 0L
  private var order = 0
  private class Job(val at: Long, val order: Int, val run: Runnable)
  private val jobs = mutableListOf<Job>()

  /** Called between the steps of notify and cancel, where another thread may get its turn. */
  var between: () -> Unit = {}
  /** Does Android work its queue off at every such moment, or only after the app has finished? */
  var androidIsFast = false
  /** Between the arrival of a notification and its place on the list. */
  var postDelayMs = 0L

  private val androidQueue = ArrayDeque<() -> Unit>()
  private class Entry(val id: Int, val notification: Notification)
  private val enqueued = mutableListOf<Entry>()
  private val posted = mutableListOf<Entry>()
  private var serviceId: Int? = null

  fun reset() {
    jobs.clear(); androidQueue.clear(); enqueued.clear(); posted.clear()
    serviceId = null; between = {}; androidIsFast = false; postDelayMs = 0
  }

  // The only part two threads use at the same moment; see Race in RideNotificationTest.kt.
  fun post(run: Runnable, delayMs: Long) = synchronized(jobs) { jobs += Job(now + delayMs, order++, run) }
  fun remove(run: Runnable) { synchronized(jobs) { jobs.removeAll { it.run === run } } }
  private fun take(until: Long): Job? = synchronized(jobs) {
    val next = jobs.filter { it.at <= until }.minWithOrNull(compareBy({ it.at }, { it.order }))
    next?.also { jobs.remove(it) }
  }

  fun step() {
    between()
    if (androidIsFast) android()
  }

  private fun android() { while (androidQueue.isNotEmpty()) androidQueue.removeFirst()() }

  fun pass(ms: Long) {
    val until = now + ms
    while (true) {
      android()
      val next = take(until) ?: break
      now = maxOf(now, next.at)
      next.run.run()
    }
    now = until
  }

  fun startService(id: Int, notification: Notification) {
    serviceId = id
    enqueue(id, notification)
  }

  /**
   * Service.stopForeground(true): the service is no longer in the foreground at once; its
   * notification is removed by a message that arrives when the returned function is called.
   */
  fun stopService(): () -> Unit {
    val id = serviceId
    serviceId = null
    return {
      androidQueue += {
        enqueued.removeAll { it.id == id }
        posted.removeAll { it.id == id }
      }
    }
  }

  fun notify(id: Int, notification: Notification) {
    step()
    enqueue(id, notification)
    step()
  }

  private fun enqueue(id: Int, notification: Notification) {
    val entry = Entry(id, notification.clone())
    // ActiveServices.applyForegroundServiceNotificationLocked, before the queue and its lock.
    entry.notification.flags = entry.notification.flags and Notification.FLAG_FOREGROUND_SERVICE.inv()
    if (serviceId == id) {
      entry.notification.flags = entry.notification.flags or Notification.FLAG_FOREGROUND_SERVICE
    }
    step()
    androidQueue += {
      enqueued += entry
      post({
        // PostNotificationRunnable: cancelled meanwhile, so not shown.
        if (enqueued.remove(entry)) {
          // "Make sure we don't lose the foreground service state": the mark of the one it
          // replaces passes on, also when the service is gone.
          val old = posted.find { it.id == id }?.notification?.flags ?: 0
          entry.notification.flags = entry.notification.flags or (old and Notification.FLAG_FOREGROUND_SERVICE)
          posted.removeAll { it.id == id }
          posted += entry
        }
      }, postDelayMs)
    }
  }

  fun cancel(id: Int) {
    step()
    androidQueue += {
      // CancelNotificationRunnable: the one on the list goes first, and an app may not
      // remove a notification that belongs to a service, not even after that service.
      val found = posted.find { it.id == id } ?: enqueued.find { it.id == id }
      if (found != null && found.notification.flags and Notification.FLAG_FOREGROUND_SERVICE == 0) {
        enqueued.removeAll { it.id == id }
        posted.removeAll { it.id == id }
      }
    }
    step()
  }

  fun active(): Array<StatusBarNotification> {
    step()
    return (posted + enqueued).associateBy { it.id }.values
      .map { StatusBarNotification(null, it.id, it.notification.clone()) }.toTypedArray()
  }

  fun texts(): List<String> = posted.map { it.notification.text }
}
