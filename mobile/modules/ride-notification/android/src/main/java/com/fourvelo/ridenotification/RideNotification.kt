package com.fourvelo.ridenotification

import android.app.Notification
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.service.notification.StatusBarNotification
import android.util.Log
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Puts the numbers of the ride into the notification expo-location already shows
 * for its GPS service. It never creates a notification: without that one it does
 * nothing. It knows nothing about GPS or the recording.
 *
 * Everything runs on a thread of its own and no error leaves it, so the recording
 * neither waits for this nor fails because of it. One for the whole process: the
 * text must grow old also when the JS of the app sleeps or is gone.
 */
internal object RideNotification {
  /** `texts`: what to show once the last position is so many ms old, in growing order. */
  class Content(val taskName: String, val startedAtMs: Long, val texts: List<Pair<Long, String>>)

  private const val TAG = "RideNotification"
  private const val WITH_NUMBERS = "com.fourvelo.ridenotification.WITH_NUMBERS"
  /** By then the GPS service has stopped, and Android has worked off what it was told. */
  private const val SETTLED_MS = 1_000L
  /** The longest time the end of a ride waits for this thread; usually it is a few ms. */
  private const val WAIT_MS = 300L

  private val handler by lazy {
    Handler(HandlerThread(TAG).apply { start() }.looper)
  }

  /** Grows with every `clear`: what was asked for before it is no longer shown. */
  @Volatile
  private var cleared = 0

  // Only on the handler's thread:
  private var context: Context? = null
  private var content: Content? = null
  /** `cleared` when the content was asked for. */
  private var contentOf = 0
  private var positionAt = 0L
  private var listening = false
  /** The notification as expo-location made it, to go back to. */
  private var usual: StatusBarNotification? = null

  private val growOld = Runnable { safely { show() } }
  private val lookForLeftover = Runnable { safely { showUsual() } }

  /** The thread may have slept together with the phone, so look again when somebody does. */
  private val screenOn = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = safely { show() }
  }

  /**
   * A new position, `ageMs` old already. With `show` false only its age counts; the text
   * waits for the next one.
   */
  fun update(context: Context, content: Content, ageMs: Long, show: Boolean) {
    val asked = cleared
    // This clock cannot be set by anybody.
    val takenAt = SystemClock.elapsedRealtime() - ageMs.coerceAtLeast(0)
    handler.post {
      safely {
        if (asked != cleared) return@safely
        // The ride goes on: the notification is in use again.
        handler.removeCallbacks(lookForLeftover)
        this.context = context
        this.content = content
        contentOf = asked
        positionAt = takenAt
        listen(context)
        if (show) show() else waitForNext()
      }
    }
  }

  /**
   * The GPS service is about to stop, and its notification with it. Nothing may be shown at
   * that moment: Android marks a notification as one of the service first and puts it on the
   * list later. With the stop in between it stays without a service, and an app may not
   * remove a notification with that mark (#576).
   *
   * So this comes back when the thread has finished what it was doing, and from then on shows
   * nothing. If that takes too long, the service stops anyway: a notification may then stay
   * until the next ride, which is better than a ride that does not end.
   */
  fun clear() {
    cleared += 1
    val quiet = CountDownLatch(1)
    handler.post {
      safely {
        handler.removeCallbacks(growOld)
        content = null
        if (listening) {
          listening = false
          context?.unregisterReceiver(screenOn)
        }
      }
      handler.removeCallbacks(lookForLeftover)
      handler.postDelayed(lookForLeftover, SETTLED_MS)
      quiet.countDown()
    }
    safely { quiet.await(WAIT_MS, TimeUnit.MILLISECONDS) }
  }

  private fun listen(context: Context) {
    if (listening) return
    context.registerReceiver(screenOn, IntentFilter(Intent.ACTION_SCREEN_ON), null, handler)
    listening = true
  }

  /** One wake-up per step, and none after the last: there is no ticking clock here. */
  private fun waitForNext() {
    handler.removeCallbacks(growOld)
    val age = SystemClock.elapsedRealtime() - positionAt
    val next = content?.texts?.firstOrNull { it.first > age } ?: return
    handler.postDelayed(growOld, next.first - age)
  }

  private fun show() {
    // Compared with the number from `update`, not with one read here: a stop that came
    // while this waited for its turn must end the old numbers too.
    val asked = contentOf
    if (asked != cleared) return
    val content = content ?: return
    val context = context ?: return
    waitForNext()

    val age = SystemClock.elapsedRealtime() - positionAt
    val text = content.texts.lastOrNull { it.first <= age }?.second ?: return
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    // expo-location names the channel "<app>:<task>"; the id of the notification
    // changes with every start of its service.
    val shown = manager.activeNotifications
      .filter { it.notification.channelId?.endsWith(":${content.taskName}") == true }
      .maxByOrNull { it.id } ?: return
    if (!shown.notification.extras.getBoolean(WITH_NUMBERS)) usual = shown

    // A copy: the builder writes into the notification it is given, and `usual` has to keep
    // its own text. clone() copies the extras too, where the text is.
    val notification = Notification.Builder.recoverBuilder(context, shown.notification.clone())
      .setContentText(text)
      .setWhen(content.startedAtMs)
      .setShowWhen(true)
      .setUsesChronometer(true)
      .setOnlyAlertOnce(true)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .addExtras(Bundle().apply { putBoolean(WITH_NUMBERS, true) })
      .build()
    put(manager, shown, notification)
    if (asked != cleared) manager.cancel(shown.tag, shown.id)
  }

  /**
   * The notification is still there a while after `clear`, so the service did not stop: old
   * numbers must not stay. If it stopped after all, while `clear` could not wait any longer,
   * Android passes the mark of the service on to this one too and does not let it be removed.
   */
  private fun showUsual() {
    val shown = usual ?: return
    usual = null
    val manager = context?.getSystemService(NotificationManager::class.java) ?: return
    if (manager.activeNotifications.none { it.id == shown.id && it.tag == shown.tag }) return
    put(manager, shown, shown.notification)
    // For a service that ended just now. The one of a running service cannot be removed.
    manager.cancel(shown.tag, shown.id)
  }

  private fun put(manager: NotificationManager, shown: StatusBarNotification, notification: Notification) {
    // Android sets this flag itself while the service runs. Copied, it would keep
    // a notification that came too late from being removed.
    notification.flags = notification.flags and Notification.FLAG_FOREGROUND_SERVICE.inv()
    manager.notify(shown.tag, shown.id, notification)
  }

  private inline fun safely(block: () -> Unit) {
    try {
      block()
    } catch (error: Throwable) {
      Log.w(TAG, "The ride notification keeps its usual text", error)
    }
  }
}
