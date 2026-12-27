package com.fourvelo.ridenotification

import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Used only by `mobile/src/services/rideNotification.ts`. The calls return at once, `clear` after at most 300 ms. */
class RideNotificationModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RideNotification")

    // Before the first line of JS: the ride may go on in a process whose JS never gets that far.
    OnCreate {
      appContext.reactContext?.applicationContext?.let { RideSaving.restore(it) }
    }

    // The ride starts, or all the positions JS got so far are stored (#973).
    Function("rideSaved") { channel: String, title: String, text: String ->
      appContext.reactContext?.applicationContext?.let { context ->
        RideSaving.saved(context, RideSaving.Words(channel, title, text))
      }
      Unit
    }

    Function("update") { taskName: String, startedAtMs: Double, afterMs: List<Double>, texts: List<String>, ageMs: Double, show: Boolean ->
      appContext.reactContext?.applicationContext?.let { context ->
        RideNotification.update(
          context,
          RideNotification.Content(taskName, startedAtMs.toLong(), afterMs.map { it.toLong() }.zip(texts)),
          ageMs.toLong(),
          show
        )
      }
      Unit
    }

    // Counts the time the phone sleeps, unlike performance.now() (#773).
    Function("elapsedRealtimeMs") {
      SystemClock.elapsedRealtime().toDouble()
    }

    Function("clear") {
      RideSaving.stop()
      RideNotification.clear()
    }
  }
}
