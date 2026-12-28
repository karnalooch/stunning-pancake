package com.fourvelo.ridenotification

import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Used only by `mobile/src/services/rideNotification.ts`. The calls return at once, `clear` after at most 300 ms. */
class RideNotificationModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RideNotification")

    // The recording of a ride starts or is resumed (#973); `clear` ends the watching.
    Function("watchSaving") { leg: String, ride: String, channel: String, title: String, text: String ->
      appContext.reactContext?.applicationContext?.let { context ->
        RideSaving.start(context, leg, ride, RideSaving.Words(channel, title, text))
      }
      Unit
    }

    // The limit of new starts of JS after a fatal error: counted and stored, or false.
    Function("takeReload") { ride: String ->
      RideRevival.takeReload(ride)
    }

    // For that attempt, when the reload was refused for want of a screen. False: nothing happens.
    Function("reviveWithoutScreen") { ride: String ->
      RideRevival.revive(ride)
    }

    // JS has stored the positions of the delivery with this number.
    Function("deliverySaved") { leg: String, number: Double ->
      RideSaving.saved(leg, number.toLong())
    }

    // The oldest delivery JS is not done with, of this stretch and between these numbers. Null: there is
    // none. An error: it cannot be read now.
    Function("takeDelivery") { ride: String, leg: String, after: Double, before: Double ->
      val context = appContext.reactContext?.applicationContext ?: throw RideDeliveries.Unreadable("no context")
      RideDeliveries.take(context, ride, leg, after, before)?.let { RideDeliveries.toJs(it) }
    }

    // It could not be stored for want of a working store: taken for nothing.
    Function("putBackDelivery") { ride: String, leg: String, number: Double ->
      appContext.reactContext?.applicationContext?.let { RideDeliveries.putBack(it, ride, leg, number.toLong()) }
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
