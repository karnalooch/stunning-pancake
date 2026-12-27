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
import java.util.concurrent.atomic.AtomicLong

/**
 * Tells the rider that the ride is not being saved (#973). The GPS service hands positions over to
 * JS in deliveries, each with a number, and JS names the delivery it has stored. One that nobody
 * names means that JS is dead or cannot write. No position at all is not a fault here: a tunnel and
 * a stop look the same.
 *
 * It works without JS: on a thread of its own, from the first moment of the process
 * (RideSavingStart), and what to say is kept in the phone. It gets no position, only the fact of
 * one. An error here never reaches the recording.
 */
internal object RideSaving {
  data class Words(val channel: String, val title: String, val text: String)

  /** `leg`: one stretch of recording of one ride and account, from its start or resume to its end. */
  private data class Watch(val leg: String, val words: Words)

  /** `awakeAt` by the clock that stops while the phone sleeps, and JS with it. */
  private class Delivery(val number: Long, val at: Long, val awakeAt: Long)

  private const val TAG = "RideSaving"
  private const val CHANNEL = "ride-saving"
  private const val NOTIFICATION = 4_973
  /** Longer than a start of JS in the background, which the first position has to wait for. */
  private const val LIMIT_MS = 20_000L
  /** The phone may sleep between two positions and JS with it, so time alone proves nothing. */
  private const val ENOUGH = 3
  /** JS has just stored something, so what is late may only be the rest of a queue. */
  private const val GOING_ON_MS = 5_000L
  /** Of a dead JS; more of them tell nothing new. */
  private const val MOST = 500

  private val handler by lazy {
    Handler(HandlerThread(TAG).apply { start() }.looper)
  }

  /** Grows through the whole life of the process, also over a reload of JS and over rides. */
  private val lastNumber = AtomicLong()

  // Only on the handler's thread:
  private var context: Context? = null
  /** Null: no ride is being recorded. */
  private var watch: Watch? = null
  /** Handed over and not stored yet, the oldest first. */
  private val waiting = ArrayDeque<Delivery>()
  /** Once for each time the saving stops, also when the rider removed the notification. */
  private var told = false
  /** Also one of an earlier process, which this one does not remember. */
  private var mayBeShown = true

  private val overdue = Runnable { safely { if (waiting.isNotEmpty()) tell() } }

  /** At the start of the process: a ride of an earlier one may be going on. */
  fun restore(context: Context) {
    LocationTaskConsumer.onHandedOver = { handedOver() }
    onThread {
      this.context = context
      if (watch == null) watch = kept(context)
    }
  }

  /** The ride starts, or is resumed. For the same stretch once more, what waits goes on waiting. */
  fun start(context: Context, leg: String, words: Words) = onThread {
    this.context = context
    val next = Watch(leg, words)
    if (next == watch) return@onThread
    if (leg != watch?.leg) forgetWaiting()
    watch = next
    keep(context, next)
  }

  /**
   * JS has stored delivery `number`. That proves nothing about a later one: it goes on waiting. An
   * earlier one that is still here was lost or failed, but the saving works, so it is only logged.
   * One of another stretch says nothing about this one, and cannot begin the watching anew.
   */
  fun saved(leg: String, number: Long) = onThread {
    if (leg != watch?.leg) return@onThread
    val oldest = waiting.firstOrNull() ?: return@onThread
    if (number < oldest.number) return@onThread
    var lost = 0
    while (waiting.isNotEmpty() && waiting.first().number <= number) {
      if (waiting.removeFirst().number < number) lost += 1
    }
    if (lost > 0) Log.w(TAG, "$lost deliveries before number $number were not stored")
    hide()
    waitForOldest(GOING_ON_MS)
  }

  /** Pause and the end of the ride. */
  fun stop() = onThread {
    watch = null
    forgetWaiting()
    // At once: a process that ends now must not leave a ride to be watched.
    context?.let { store(it).edit().clear().commit() }
  }

  /** Called by expo-location (our patch) for each delivery of positions to JS. Gives it its number. */
  fun handedOver(): Long {
    val number = lastNumber.incrementAndGet()
    val delivery = Delivery(number, SystemClock.elapsedRealtime(), SystemClock.uptimeMillis())
    onThread {
      if (watch == null) return@onThread
      waiting.addLast(delivery)
      if (waiting.size > MOST) waiting.removeFirst()
      val since = waiting.first().at
      if (waiting.size == 1) waitForOldest(0)
      else if (!told && waiting.size >= ENOUGH && delivery.at - since >= LIMIT_MS) tell()
    }
    return number
  }

  /** This timer runs only while the phone is awake. */
  private fun waitForOldest(atLeastMs: Long) {
    handler.removeCallbacks(overdue)
    val oldest = waiting.firstOrNull() ?: return
    val leftMs = LIMIT_MS - (SystemClock.uptimeMillis() - oldest.awakeAt)
    handler.postDelayed(overdue, maxOf(leftMs, atLeastMs))
  }

  private fun forgetWaiting() {
    waiting.clear()
    handler.removeCallbacks(overdue)
    hide()
  }

  private fun hide() {
    told = false
    if (!mayBeShown) return
    val manager = manager() ?: return
    manager.cancel(NOTIFICATION)
    mayBeShown = false
  }

  private fun tell() {
    handler.removeCallbacks(overdue)
    if (told) return
    val context = context ?: return
    val words = watch?.words ?: return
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
    Log.w(TAG, "The ride is not being saved: ${waiting.size} deliveries wait, from number ${waiting.first().number}")
  }

  private fun manager() = context?.getSystemService(NotificationManager::class.java)

  private fun store(context: Context) = context.getSharedPreferences("ride-saving", Context.MODE_PRIVATE)

  private fun keep(context: Context, watch: Watch) = store(context).edit()
    .putString("leg", watch.leg)
    .putString("channel", watch.words.channel)
    .putString("title", watch.words.title)
    .putString("text", watch.words.text)
    .commit()

  private fun kept(context: Context): Watch? {
    val store = store(context)
    return Watch(
      store.getString("leg", null) ?: return null,
      Words(
        store.getString("channel", null) ?: return null,
        store.getString("title", null) ?: return null,
        store.getString("text", null) ?: return null
      )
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
