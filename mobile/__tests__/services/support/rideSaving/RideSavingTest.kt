package com.fourvelo.ridenotification

import android.content.Context
import android.util.Log
import expo.modules.location.taskConsumers.LocationTaskConsumer
import fake.Phone

/* The real RideSaving.kt on a JVM: run by __tests__/services/rideSavingAndroid.test.ts. */

private val context = Context()
private val words = RideSaving.Words("channel", "it stands", "open the app")

private var failed = 0
private fun check(what: String, got: Any?, expected: Any?) {
  if (got == expected) return
  failed += 1
  println("FAIL $what: $got, expected $expected")
}

/** GPS hands positions over; `stored` says whether JS then stores them. */
private fun position(stored: Boolean = false) {
  LocationTaskConsumer.onHandedOver?.invoke()
  Phone.pass(100)
  if (stored) saved()
}
private fun saved() { RideSaving.saved(context, words); Phone.pass(0) }
private fun up() = Phone.shown != null
private fun begin() {
  RideSaving.stop()
  Phone.pass(60_000)
  Phone.cameUp.clear()
  Phone.notificationsOn = true
  Phone.broken = false
  Log.lines.clear()
  saved()
}

fun main() {
  RideSaving.restore(context)
  Phone.pass(0)

  begin()
  repeat(100) { position(stored = true); Phone.pass(5_000) }
  check("a ride that is saved", Phone.cameUp.size, 0)
  Phone.pass(3_600_000)
  check("an hour without GPS", Phone.cameUp.size, 0)

  begin()
  position()
  Phone.pass(19_800)
  check("not before the limit", up(), false)
  Phone.pass(200)
  check("one position nobody stored", up(), true)
  check("what it says", Phone.shown?.title to Phone.shown?.text, words.title to words.text)
  repeat(100) { position(); Phone.pass(5_000) }
  check("once for all of it", Phone.cameUp.size, 1)
  position(stored = true)
  check("it goes when the saving goes on", up(), false)
  position()
  Phone.pass(20_000)
  check("the next time it stops", Phone.cameUp.size, 2)
  RideSaving.stop()
  Phone.pass(0)
  check("it goes at a pause and at the end", up(), false)
  repeat(10) { position(); Phone.pass(5_000) }
  check("no ride: nobody watches", Phone.cameUp.size, 2)

  // The phone sleeps between two positions, and JS stores the first one only afterwards.
  begin()
  position()
  Phone.sleep(900_000)
  position()
  check("JS slept too", up(), false)
  saved()
  Phone.pass(60_000)
  check("and stored both", Phone.cameUp.size, 0)
  // Awake for a moment with each position, never for 20 s in all.
  repeat(3) { position(); Phone.sleep(60_000) }
  check("three of them in a sleeping phone", up(), true)

  // Android starts the app anew: JS never gets to its code. As a new process, but the words are kept.
  begin()
  val field = RideSaving::class.java.getDeclaredField("words").apply { isAccessible = true }
  field.set(RideSaving, null)
  LocationTaskConsumer.onHandedOver = null
  RideSaving.restore(context)
  Phone.pass(0)
  position()
  Phone.pass(20_000)
  check("a new process without JS", up(), true)
  RideSaving.stop()
  Phone.pass(0)
  RideSaving.restore(context)
  Phone.pass(0)
  position()
  Phone.pass(20_000)
  check("a new process after the ride", up(), false)

  begin()
  Phone.notificationsOn = false
  position()
  Phone.pass(20_000)
  check("notifications off: nothing to see", up(), false)
  check("but the log knows", Log.lines.any { it.contains("notifications are off") }, true)

  begin()
  Phone.broken = true
  position()
  Phone.pass(20_000)
  Phone.broken = false
  repeat(3) { position(); Phone.pass(10_000) }
  check("a failed notification is tried again", Phone.cameUp.size, 1)

  println(if (failed == 0) "ok" else "$failed failed")
}
