package com.fourvelo.ridenotification

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import expo.modules.location.taskConsumers.LocationTaskConsumer

/**
 * Tells the rider that the ride is not being saved (#973). The GPS service hands positions over
 * to JS and JS says when it has stored them; positions nobody stored mean that JS is dead or
 * cannot write. No position at all is not a fault here: a tunnel and a stop look the same.
 *
 * It works without JS: on a thread of its own, and what to say is kept in the phone, so that it
 * also knows it in a process Android started anew. It gets no position, only the fact of one.
 * An error here never reaches the recording.
 */
internal object RideSaving {
  data class Words(val channel: String, val title: String, val text: String)

  private const val TAG = "RideSaving"
  private const val CHANNEL = "ride-saving"
  private const val NOTIFICATION = 4_973
  /** Longer than a start of JS in the background, which the first position has to wait for. */
  private const val LIMIT_MS = 20_000L
  /** The phone may sleep between two positions and JS with it, so time alone proves nothing. */
  private const val ENOUGH = 3

  private val handler by lazy {
    Handler(HandlerThread(TAG).apply { start() }.looper)
  }

  // Only on the handler's thread:
  private var context: Context? = null
  /** Null: no ride is being recorded. */
  private var words: Words? = null
  /** Handed over and not stored yet, and since when. */
  private var waiting = 0
  private var waitingSince = 0L
  /** Once for each time the saving stops, also when the rider removed the notification. */
  private var told = false
  /** Also one of an earlier process, which this one does not remember. */
  private var mayBeShown = true

  private val overdue = Runnable { safely { tell() } }

  /** At the start of JS, before any of its code: a ride of an earlier process may be going on. */
  fun restore(context: Context) = onThread {
    LocationTaskConsumer.onHandedOver = { handedOver() }
    this.context = context
    if (words == null) words = kept(context)
  }

  /** The ride starts, or everything handed over so far is stored. Either way: watch what comes next. */
  fun saved(context: Context, words: Words) = onThread {
    this.context = context
    if (words != this.words) keep(context, words)
    this.words = words
    forgetWaiting()
  }

  /** Pause and the end of the ride. */
  fun stop() = onThread {
    words = null
    forgetWaiting()
    context?.let { store(it).edit().clear().apply() }
  }

  /** Called by expo-location (our patch) for each delivery of positions to JS. */
  fun handedOver() {
    val at = SystemClock.elapsedRealtime()
    onThread {
      if (words == null || told) return@onThread
      waiting += 1
      if (waiting == 1) {
        waitingSince = at
        // Counts only while the phone is awake, and so is JS.
        handler.postDelayed(overdue, LIMIT_MS)
      } else if (waiting >= ENOUGH && at - waitingSince >= LIMIT_MS) {
        tell()
      }
    }
  }

  private fun forgetWaiting() {
    waiting = 0
    told = false
    handler.removeCallbacks(overdue)
    if (!mayBeShown) return
    val manager = manager() ?: return
    manager.cancel(NOTIFICATION)
    mayBeShown = false
  }

  private fun tell() {
    handler.removeCallbacks(overdue)
    val context = context ?: return
    val words = words ?: return
    val manager = manager() ?: return
    // The rider sees nothing then, and nothing here can change that.
    if (!manager.areNotificationsEnabled()) Log.w(TAG, "The ride is not being saved; notifications are off")
    manager.createNotificationChannel(
      // High: shown over the screen. The app makes no sounds (#521).
      NotificationChannel(CHANNEL, words.channel, NotificationManager.IMPORTANCE_HIGH).apply {
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
    )
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val notification = Notification.Builder(context, CHANNEL)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(words.title)
      .setContentText(words.text)
      .setStyle(Notification.BigTextStyle().bigText(words.text))
      .setCategory(Notification.CATEGORY_ERROR)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setContentIntent(open?.let { PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE) })
      .build()
    mayBeShown = true
    manager.notify(NOTIFICATION, notification)
    told = true
    Log.w(TAG, "The ride is not being saved: $waiting deliveries wait")
  }

  private fun manager() = context?.getSystemService(NotificationManager::class.java)

  private fun store(context: Context) = context.getSharedPreferences("ride-saving", Context.MODE_PRIVATE)

  private fun keep(context: Context, words: Words) = store(context).edit()
    .putString("channel", words.channel).putString("title", words.title).putString("text", words.text)
    .apply()

  private fun kept(context: Context): Words? {
    val store = store(context)
    return Words(
      store.getString("channel", null) ?: return null,
      store.getString("title", null) ?: return null,
      store.getString("text", null) ?: return null
    )
  }

  private fun onThread(work: () -> Unit) = safely { handler.post { safely(work) } }

  private inline fun safely(block: () -> Unit) {
    try {
      block()
    } catch (error: Throwable) {
      Log.w(TAG, "The saving of the ride is not watched", error)
    }
  }
}
