package com.fourvelo.ridenotification

import android.app.Notification
import android.content.Context
import fake.Fake

/*
 * The real RideNotification.kt on a JVM: run by __tests__/services/rideNotificationAndroid.test.ts.
 * The GPS service may end at any moment of what `clear` and `update` do on their own thread,
 * so every moment is tried.
 */

private const val SERVICE = 481756
private const val USUAL = "usual"
private const val NUMBERS = "1 km"

private var failed = 0
private fun check(what: String, got: Any?, expected: Any?) {
  if (got == expected) return
  failed += 1
  println("FAIL $what: $got, expected $expected")
}

private fun startRide(context: Context) {
  Fake.startService(SERVICE, Notification("4velo:ride", USUAL))
  Fake.pass(1_000)
  numbers(context)
  Fake.pass(1_000)
}

private fun numbers(context: Context, text: String = NUMBERS) = RideNotification.update(
  context,
  RideNotification.Content("ride", 0, listOf(0L to text, 15_000L to "$text, old")),
  0,
  true
)

/** Every way to run: how fast Android is, and how long a notification waits for its place. */
private fun everyAndroid(test: (String) -> Unit) {
  for (fast in listOf(false, true)) for (delay in listOf(0L, 200L)) {
    Fake.reset()
    Fake.androidIsFast = fast
    Fake.postDelayMs = delay
    test("fast=$fast delay=$delay")
  }
}

/**
 * The service ends at step `stopAt` of the work below, Android hears of its notification
 * `later` steps after that. Returns whether the work had so many steps at all.
 */
private fun endsAt(stopAt: Int, later: Int): () -> Boolean {
  var step = 0
  var remove: (() -> Unit)? = null
  var told = false
  val tell = { if (!told) { told = true; remove!!() } }
  Fake.between = {
    if (step == stopAt) remove = Fake.stopService()
    if (remove != null && step >= stopAt + later) tell()
    step += 1
  }
  return {
    val reached = step > stopAt
    Fake.between = {}
    if (remove == null) remove = Fake.stopService()
    tell()
    reached
  }
}

private fun everyMoment(what: String, work: (Context) -> Unit) {
  for (later in 0..3) {
    var stopAt = 0
    var reached = true
    while (reached) {
      everyAndroid { android ->
        val context = Context()
        startRide(context)
        val end = endsAt(stopAt, later)
        work(context)
        Fake.pass(0)
        reached = end()
        Fake.pass(60_000)
        check("$what, service ends at step $stopAt, told $later later, $android", Fake.texts(), emptyList<String>())
        check("$what: nobody listens any more", context.receivers.size, 0)
      }
      stopAt += 1
    }
  }
}

fun main() {
  everyMoment("end of the ride") { RideNotification.clear() }
  everyMoment("end of the ride with new numbers on their way") { context ->
    numbers(context, "2 km")
    Fake.pass(0)
    RideNotification.clear()
  }
  everyMoment("end of the ride, numbers asked for just before") { context ->
    numbers(context, "2 km")
    RideNotification.clear()
  }

  everyAndroid { android ->
    val context = Context()
    startRide(context)
    check("numbers during the ride, $android", Fake.texts(), listOf(NUMBERS))
    Fake.pass(20_000)
    check("they grow old, $android", Fake.texts(), listOf("$NUMBERS, old"))

    RideNotification.clear()
    Fake.pass(5_000)
    check("the service did not stop: the usual text is back, $android", Fake.texts(), listOf(USUAL))
    Fake.pass(60_000)
    check("and stays, $android", Fake.texts(), listOf(USUAL))
    Fake.stopService()()
    Fake.pass(5_000)
    check("until the service stops, $android", Fake.texts(), emptyList<String>())
  }

  // A pause and at once the ride again, with the same service.
  for (gap in listOf(0L, 100L, 900L, 1_100L, 1_600L, 3_000L)) everyAndroid { android ->
    val context = Context()
    startRide(context)
    RideNotification.clear()
    Fake.stopService()()
    Fake.pass(gap)
    Fake.startService(SERVICE, Notification("4velo:ride", USUAL))
    Fake.pass(100)
    numbers(context, "2 km")
    Fake.pass(10_000)
    check("the ride goes on after $gap ms, $android", Fake.texts(), listOf("2 km"))
    RideNotification.clear()
    Fake.stopService()()
    Fake.pass(60_000)
    check("and ends, $android", Fake.texts(), emptyList<String>())
  }

  if (failed > 0) {
    println("$failed failed")
    kotlin.system.exitProcess(1)
  }
  println("ok")
}
