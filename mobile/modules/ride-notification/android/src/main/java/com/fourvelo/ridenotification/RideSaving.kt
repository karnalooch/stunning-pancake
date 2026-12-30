package com.fourvelo.ridenotification

import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import expo.modules.location.services.LocationTaskService
import expo.modules.location.taskConsumers.LocationTaskConsumer
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicLong

/**
 * Tells the rider that the ride is not being saved (#973). The GPS service hands positions over to
 * JS in deliveries, each with a number, and JS names the delivery it has stored. One that nobody
 * names means that JS is dead or cannot write. No position at all is not a fault here: a tunnel and
 * a stop look the same.
 *
 * It works without JS: on a thread of its own, from the first moment of the process
 * (RideSavingStart), and what to say is kept in the phone. It gives the positions of a ride to
 * RideDeliveries before JS gets them, and knows only their numbers itself. An error here never
 * reaches the recording.
 */
internal object RideSaving {
  data class Words(val channel: String, val title: String, val text: String)

  /**
   * `leg`: one stretch of recording of one ride and account, from its start or resume to its end.
   * `ride`: the same through all the stretches of a ride.
   */
  private data class Watch(val leg: String, val ride: String, val words: Words)

  /** `awakeAt` by the clock that stops while the phone sleeps, and JS with it. */
  private class Delivery(val number: Long, val at: Long, val awakeAt: Long)

  private const val TAG = "RideSaving"
  private const val CHANNEL = "ride-saving"
  private const val STORE = "ride-saving"
  private const val NOTIFICATION = 4_973
  /** Longer than a start of JS in the background, which the first position has to wait for. */
  private const val LIMIT_MS = 20_000L
  /** The phone may sleep between two positions and JS with it, so time alone proves nothing. */
  private const val ENOUGH = 3
  /**
   * JS has just stored something, so what is late may only be the rest of a queue. The longest break of a
   * JS that was working off 1000 of them was 6.6 s.
   */
  private const val GOING_ON_MS = 10_000L
  /** Of a dead JS; more of them tell nothing new. */
  private const val MOST = 500
  /** A position that came this lately says that the ride is going on. */
  private const val FRESH_MS = 60_000L
  private const val KEEP_AGAIN_MS = 10_000L
  /** A disk or a Keystore that hangs must not hold the positions back from JS. */
  private const val DISK_MS = 2_000L
  /** A little over the time that RideDeliveries waits for the store of JS to be written down. */
  private const val CLEAN_MS = 65_000L
  private const val A_DAY_MS = 24L * 60 * 60_000
  /** Above the numbers of the last process that are not on the disk. */
  private const val NEW_PROCESS = 1_000_000L
  /** Two pairs, as `ride_warning` in HapticService.ts, but longer: the phone may be in a pocket. */
  private val VIBRATION = longArrayOf(0, 200, 100, 200, 400, 200, 100, 200)

  private val handler by lazy {
    Handler(HandlerThread(TAG).apply { start() }.looper)
  }

  /**
   * Grows by one through the whole life of the process, also over a reload of JS and over rides. A
   * new process begins far above the old one, so JS sees from the number alone that something may be
   * missing before it: a delivery nobody stored, or whatever the old process still had (`noteLoss`
   * in GpsSyncManager.ts). Also with the clock set back it begins above every number that is kept, for
   * JS skips a lower one as already stored.
   */
  private val lastNumber = AtomicLong(System.currentTimeMillis() * 1_000)

  // Only on the handler's thread:
  private var context: Context? = null
  /** Null: no ride is being recorded. */
  private var watch: Watch? = null
  /** Handed over and not stored yet, the oldest first. */
  private val waiting = ArrayDeque<Delivery>()
  /** The highest number JS has stored, and when, by the clock of the phone's boot. */
  private var lastSaved = 0L
  private var savedAt: Long? = null
  /** Once for each time the saving stops, also when the rider removed the notification. */
  private var told = false
  /** Also one of an earlier process, which this one does not remember. */
  private var mayBeShown = true
  /** The last delivery of this stretch in this process, by the clock of the phone's boot. */
  private var cameAt: Long? = null
  /** The store does not have `watch`: a next process would not know of the ride. Since when, or null. */
  private var notKeptAt: Long? = null

  private val clean = Runnable { safely { context?.let { RideDeliveries.clean(it) } } }
  private val overdue = Runnable { safely { if (waiting.isNotEmpty()) tell() } }

  /** At the start of the process: a ride of an earlier one may be going on. */
  fun restore(context: Context) {
    LocationTaskConsumer.onHandedOver = { data -> handedOver(data) }
    safely { RideDeliveries.highestNumber(context)?.let { lastNumber.accumulateAndGet(it + NEW_PROCESS, ::maxOf) } }
    onThread {
      this.context = context
      if (watch == null) watch = kept(context)
      // Only what JS took long ago: after a loss of power it may need the newer ones once more.
      safely { RideDeliveries.clean(context, A_DAY_MS) }
    }
  }

  /** The ride starts, or is resumed. For the same stretch once more, what waits goes on waiting. */
  fun start(context: Context, leg: String, ride: String, words: Words) = onThread {
    this.context = context
    val next = Watch(leg, ride, words)
    if (next == watch) return@onThread
    if (leg != watch?.leg) forgetWaiting()
    watch = next
    keep(context, next)
    safely { RideDeliveries.begins(context, ride, leg) }
    cleanLater()
  }

  fun lastNumber(): Long = lastNumber.get()

  /**
   * On the thread of the watching, so after every start, pause and end that came before. The ride
   * that is being recorded for certain, or null. What is kept in the phone is not enough: an end
   * that could not be stored leaves it there. So GPS has to be at work too: its service, or a
   * position of this stretch that came to this very process.
   */
  fun withCertainRide(work: (String?) -> Unit) = onThread {
    val ride = watch?.ride?.takeIf { it.isNotEmpty() }
    val fresh = cameAt?.let { SystemClock.elapsedRealtime() - it <= FRESH_MS } ?: false
    work(ride?.takeIf { fresh || serviceRuns() })
  }

  @Suppress("DEPRECATION") // Of its own services Android still tells.
  private fun serviceRuns(): Boolean = context?.getSystemService(ActivityManager::class.java)
    ?.getRunningServices(Int.MAX_VALUE)
    ?.any { it.foreground && it.service.className == LocationTaskService::class.java.name } ?: false

  /**
   * JS has stored delivery `number`. That proves nothing about a later one: it goes on waiting. An
   * earlier one that is still here was lost or failed, but the saving works, so it is only logged.
   * So it does while JS works off what an earlier process left, although nothing of this one is stored
   * yet. The same one twice proves nothing. One of another stretch says nothing about this one, and
   * cannot begin the watching anew.
   */
  fun saved(leg: String, number: Long) = onThread {
    if (leg != watch?.leg) return@onThread
    RideRevival.saved(number)
    context?.let { context -> watch?.let { safely { RideDeliveries.done(context, it.ride, it.leg, number) } } }
    if (number <= lastSaved) return@onThread
    lastSaved = number
    savedAt = SystemClock.elapsedRealtime()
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
    val context = context ?: return@onThread
    safely { RideDeliveries.ended(context) }
    cleanLater()
    if (store(context).edit().clear().commit() || store(context).edit().clear().commit()) return@onThread
    // What stays there harms nobody, see `withCertainRide`: without a ride no position comes either.
    Log.w(TAG, "The end of the ride is not stored, its file removed: ${context.deleteSharedPreferences(STORE)}")
  }

  /**
   * Called by expo-location (our patch) for each delivery of positions, right before it goes to JS.
   * Gives it its number and the time and, in a ride, keeps it on the disk first; `kept` tells JS that it
   * is there. `late`: that took too long, so it may be there in a moment, or not at all.
   */
  fun handedOver(data: Bundle) {
    val number = lastNumber.incrementAndGet()
    data.putDouble("delivery", number.toDouble())
    val delivery = Delivery(number, SystemClock.elapsedRealtime(), SystemClock.uptimeMillis())
    val cameWallMs = System.currentTimeMillis()
    data.putDouble("cameMs", delivery.at.toDouble())
    data.putDouble("cameWallMs", cameWallMs.toDouble())
    val kept = CompletableFuture<Boolean>()
    onThread {
      val watch = watch
      val context = context
      try {
        if (watch != null && context != null) {
          val positions = RideDeliveries.positionsOf(data)
          kept.complete(RideDeliveries.keep(context, watch.ride, watch.leg, RideDeliveries.Delivery(number, delivery.at, cameWallMs, positions)))
        }
      } finally {
        kept.complete(false)
      }
      if (watch == null) return@onThread
      cameAt = delivery.at
      if (notKeptAt?.let { delivery.at - it >= KEEP_AGAIN_MS } == true) context?.let { keep(it, watch) }
      waiting.addLast(delivery)
      if (waiting.size > MOST) waiting.removeFirst()
      val since = waiting.first().at
      if (waiting.size == 1) waitForOldest(0)
      else if (!told && waiting.size >= ENOUGH && delivery.at - since >= LIMIT_MS && !goesOn(delivery.at)) tell()
    }
    try {
      if (kept.get(DISK_MS, TimeUnit.MILLISECONDS)) data.putBoolean("kept", true)
    } catch (_: TimeoutException) {
      data.putBoolean("late", true)
      Log.w(TAG, "Number $number is not on the disk yet")
    }
  }

  private fun goesOn(now: Long): Boolean = savedAt?.let { now - it < GOING_ON_MS } ?: false

  private fun cleanLater() {
    handler.removeCallbacks(clean)
    handler.postDelayed(clean, CLEAN_MS)
  }

  /** This timer runs only while the phone is awake. */
  private fun waitForOldest(atLeastMs: Long) {
    handler.removeCallbacks(overdue)
    val oldest = waiting.firstOrNull() ?: return
    val leftMs = LIMIT_MS - (SystemClock.uptimeMillis() - oldest.awakeAt)
    handler.postDelayed(overdue, maxOf(leftMs, atLeastMs))
  }

  private fun forgetWaiting() {
    cameAt = null
    notKeptAt = null
    savedAt = null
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
      // High: shown over the screen. The app makes no sounds, it only vibrates (#521). This counts when
      // the channel is made for the first time; later the phone keeps what the rider has set for it.
      NotificationChannel(CHANNEL, words.channel, NotificationManager.IMPORTANCE_HIGH).apply {
        setSound(null, null)
        enableVibration(true)
        vibrationPattern = VIBRATION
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

  private fun store(context: Context) = context.getSharedPreferences(STORE, Context.MODE_PRIVATE)

  /** This process watches the ride also when that fails. Then it is tried again with later positions. */
  private fun keep(context: Context, watch: Watch) {
    val kept = store(context).edit()
      .putString("leg", watch.leg)
      .putString("ride", watch.ride)
      .putString("channel", watch.words.channel)
      .putString("title", watch.words.title)
      .putString("text", watch.words.text)
      .commit()
    if (!kept && notKeptAt == null) Log.w(TAG, "Not stored: the watching would not outlive this process")
    notKeptAt = if (kept) null else SystemClock.elapsedRealtime()
  }

  private fun kept(context: Context): Watch? {
    val store = store(context)
    return Watch(
      store.getString("leg", null) ?: return null,
      store.getString("ride", null) ?: return null,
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
      // Only the name: a message may carry a path, and with it the account.
      Log.w(TAG, "The saving of the ride is not watched: ${error.javaClass.simpleName}")
    }
  }
}
