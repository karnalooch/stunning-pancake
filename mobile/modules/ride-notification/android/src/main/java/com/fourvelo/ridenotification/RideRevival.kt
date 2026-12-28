package com.fourvelo.ridenotification

import android.app.Activity
import android.app.Application
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import com.facebook.react.ReactApplication
import expo.modules.updates.errorrecovery.ErrorRecovery
import java.io.File
import java.io.FileOutputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread

/**
 * JS that died in a ride while the app has no screen (#973). Two things kept such a ride dead: the
 * reload of Expo needs a screen, and expo-updates ends the process, which Android then brings back
 * after twice the time of the ride, or not at all. So for a ride that is going on for certain, and
 * without any screen, the process lives and JS is started anew, once. In every other case, also
 * when something is not known, all is as it was.
 */
internal object RideRevival : Application.ActivityLifecycleCallbacks {
  private const val TAG = "RideRevival"
  /** One limit for this and for the reload with a screen (crashReload.ts). */
  private const val GAP_MS = 10 * 60_000L
  private const val MOST_OF_RIDE = 3
  private const val ANSWER_MS = 1_000L
  private const val DESTROY_S = 10L
  /** Of an error that JS threw just before it was gone. */
  private const val SETTLE_MS = 250L

  private class Awaited(val after: Long, val sinceMs: Long)

  /** Null: the screens are not counted, so nothing is known about them. */
  @Volatile private var app: Application? = null
  private val screens = AtomicInteger()
  /** JS was started anew, and no later delivery is stored yet. */
  @Volatile private var awaited: Awaited? = null

  /** At the start of the process, before any screen (RideSavingStart). */
  fun attach(application: Application) {
    if (app != null) return
    application.registerActivityLifecycleCallbacks(this)
    app = application
    ErrorRecovery.keepProcess = { keepProcess() }
  }

  /**
   * expo-updates has nothing left but to end the process (our patch asks here). True: it lives, and
   * JS starts anew when the limit allows it. When it does not, or JS fails again, the watching of
   * RideSaving tells the rider.
   */
  private fun keepProcess(): Boolean = decide { ride ->
    if (takeReload(ride)) startJs(ride) else Log.w(TAG, "The process lives for the ride, JS does not: the limit")
    true
  }

  /** The reload with a screen was refused. The limit is counted already, for the same attempt. */
  fun revive(ride: String): Boolean = decide { it == ride && startJs(ride) }

  /** False, as for a ride that is not known, also when there is no answer in time. */
  private fun decide(then: (String) -> Boolean): Boolean {
    val answer = CompletableFuture<Boolean>()
    RideSaving.withCertainRide { ride ->
      if (!answer.isDone) answer.complete(ride != null && app != null && screens.get() == 0 && then(ride))
    }
    return try {
      answer.get(ANSWER_MS, TimeUnit.MILLISECONDS)
    } catch (error: Exception) {
      answer.cancel(false)
      Log.w(TAG, "No answer about the ride: as without one")
      false
    }
  }

  /**
   * May JS be started anew in this ride? Counted for the phone and stored before it happens: what
   * is not surely on the disk does not count, and then there is no new start either. Signing out
   * changes nothing here. The ride is only a mark that its account and start give it.
   */
  @Synchronized
  fun takeReload(ride: String): Boolean {
    val dir = app?.noBackupFilesDir ?: return false
    if (ride.isEmpty()) return false
    return try {
      val file = File(dir, "ride-reload")
      val now = SystemClock.elapsedRealtime()
      var tries = 0
      if (file.exists()) {
        val last = file.readText().split('|')
        val count = last.getOrNull(1)?.toIntOrNull()
        val at = last.getOrNull(2)?.toLongOrNull()
        // Nobody knows how many there were: that costs one time of waiting.
        if (last.size != 3 || count == null || at == null) {
          store(file, "$ride|1|$now")
          return false
        }
        // A smaller reading than the stored one: the phone was started anew meanwhile.
        if (now >= at && now - at < GAP_MS) return false
        if (last[0] == ride) tries = count
      }
      tries < MOST_OF_RIDE && store(file, "$ride|${tries + 1}|$now")
    } catch (error: Exception) {
      Log.w(TAG, "The limit cannot be stored: ${error.javaClass.simpleName}")
      false
    }
  }

  /** The old text or the new one, never a part of it. */
  private fun store(file: File, text: String): Boolean {
    val next = File(file.path + ".new")
    FileOutputStream(next).use {
      it.write(text.toByteArray())
      it.fd.sync()
    }
    Files.move(next.toPath(), file.toPath(), ATOMIC_MOVE, REPLACE_EXISTING)
    return file.readText() == text
  }

  /**
   * The old JS has to be gone first. React Native ends it by itself too, after the error, and that
   * end must not meet a new JS that is just starting: both then stand for good (measured, trial Z0b).
   */
  private fun startJs(ride: String): Boolean {
    val host = (app as? ReactApplication)?.reactHost ?: return false
    awaited = Awaited(RideSaving.lastNumber(), SystemClock.elapsedRealtime())
    thread(name = TAG) {
      try {
        if (!host.destroy("4VELO: JS starts anew for the ride", null).waitForCompletion(DESTROY_S, TimeUnit.SECONDS)) {
          Log.w(TAG, "The old JS does not end, no new one")
          return@thread
        }
        Thread.sleep(SETTLE_MS)
        // Meanwhile a pause, the end of the ride or a sign-out may have been carried out.
        RideSaving.withCertainRide { now ->
          if (now == ride) {
            Log.w(TAG, "JS starts anew without a screen")
            host.start()
          } else {
            Log.w(TAG, "The ride does not go on any more, JS is not started")
          }
        }
      } catch (error: Throwable) {
        Log.w(TAG, "JS not started anew: ${error.javaClass.simpleName}")
      }
    }
    return true
  }

  /** A delivery of the ride is stored: that, and not the start of JS, says that the ride goes on. */
  fun saved(number: Long) {
    val since = awaited ?: return
    if (number <= since.after) return
    awaited = null
    Log.i(TAG, "The ride goes on ${SystemClock.elapsedRealtime() - since.sinceMs} ms after JS was started anew")
  }

  override fun onActivityCreated(activity: Activity, state: Bundle?) { screens.incrementAndGet() }
  override fun onActivityDestroyed(activity: Activity) { screens.decrementAndGet() }
  override fun onActivityStarted(activity: Activity) = Unit
  override fun onActivityResumed(activity: Activity) = Unit
  override fun onActivityPaused(activity: Activity) = Unit
  override fun onActivityStopped(activity: Activity) = Unit
  override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) = Unit
}
