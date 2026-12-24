package com.fourvelo.ridenotification

import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Used only by `mobile/src/services/rideNotification.ts`. Both calls return at once. */
class RideNotificationModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RideNotification")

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
      RideNotification.clear()
    }
  }
}
