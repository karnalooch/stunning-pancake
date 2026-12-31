package com.fourvelo.ridenotification

import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Bundle
import android.util.Log
import expo.modules.location.taskConsumers.LocationTaskConsumer
import fake.Phone

/* The real RideSaving.kt and RideSavingStart.kt on a JVM: run by __tests__/services/rideSavingAndroid.test.ts. */

private val context = Application()
private val words = RideSaving.Words("channel", "it stands", "open the app")

private var failed = 0
private fun check(what: String, got: Any?, expected: Any?) {
  if (got == expected) return
  failed += 1
  println("FAIL $what: $got, expected $expected")
}

/** GPS hands positions over to JS; the number this delivery got. */
private fun position(): Long = Bundle().also { LocationTaskConsumer.onHandedOver!!.invoke(it) }.getDouble("delivery", 0.0).toLong().also { Phone.pass(100) }
private fun saved(number: Long, leg: String = "leg") { RideSaving.saved(leg, number); Phone.pass(0) }
private fun start(leg: String = "leg") { RideSaving.start(context, leg, "ride", words); Phone.pass(0) }
private fun stop() { RideSaving.stop(); Phone.pass(0) }
private fun up() = Phone.shown != null
private fun begin() {
  stop()
  Phone.pass(60_000)
  Phone.cameUp.clear()
  Phone.vibrated = 0
  Phone.notificationsOn = true
  Phone.broken = false
  Log.lines.clear()
  start()
}

/** The saving stops and goes on again. */
private fun standstill() {
  begin()
  val number = position()
  Phone.pass(20_000)
  repeat(20) { position(); Phone.pass(5_000) }
  saved(number + 20)
}

/** A new process: Android makes the provider, and nothing but the store is left of the old one. */
private fun newProcess() {
  fun field(name: String) = RideSaving::class.java.getDeclaredField(name).apply { isAccessible = true }
  for ((name, atFirst) in listOf("watch" to null, "savedAt" to null, "lastSaved" to 0L, "told" to false, "mayBeShown" to true)) {
    field(name).set(RideSaving, atFirst)
  }
  (field("waiting").get(RideSaving) as ArrayDeque<*>).clear()
  LocationTaskConsumer.onHandedOver = null
  RideSavingStart().also { it.context = context }.onCreate()
}

fun main() {
  // The delivery waits for the thread of RideSaving, which keeps it on the disk.
  Phone.atOnce = true
  newProcess()

  begin()
  repeat(100) { saved(position()); Phone.pass(5_000) }
  check("a ride that is saved", Phone.cameUp.size, 0)
  Phone.pass(3_600_000)
  check("an hour without GPS", Phone.cameUp.size, 0)

  begin()
  position()
  Phone.pass(19_800)
  check("not before the limit", up(), false)
  Phone.pass(100)
  check("one position nobody stored", up(), true)
  check("what it says", Phone.shown?.title to Phone.shown?.text, words.title to words.text)
  repeat(700) { position(); Phone.pass(5_000) }
  check("once for all of it", Phone.cameUp.size, 1)
  saved(position())
  check("it goes when the saving goes on", up(), false)
  position()
  Phone.pass(20_000)
  check("the next time it stops", Phone.cameUp.size, 2)
  stop()
  check("it goes at a pause and at the end", up(), false)
  repeat(10) { position(); Phone.pass(5_000) }
  check("no ride: nobody watches", Phone.cameUp.size, 2)

  // A and B go to JS, JS stores A and dies before B.
  begin()
  val a = position()
  Phone.pass(3_000)
  val b = position()
  check("numbers grow", b > a, true)
  saved(a)
  Phone.pass(19_800)
  check("B is not late yet", up(), false)
  Phone.pass(100)
  check("storing A does not store B", up(), true)
  saved(a)
  check("A once more proves nothing", up(), true)
  saved(b)
  check("B stored late", up(), false)
  Phone.pass(60_000)
  check("and nothing else waits", Phone.cameUp.size, 1)

  // JS loses B and goes on with C, as after a reload.
  begin()
  position()
  saved(position())
  Phone.pass(60_000)
  check("the saving goes on", Phone.cameUp.size, 0)
  check("the lost one is in the log", Log.lines.any { it.contains("1 deliveries before number") }, true)

  // JS works off a queue after it has been late: the alert does not come back for each of them.
  begin()
  val late = List(6) { position().also { Phone.pass(5_000) } }
  check("late", Phone.cameUp.size, 1)
  late.forEach { saved(it); Phone.pass(1_000) }
  check("one by one", up() to Phone.cameUp.size, false to 1)

  // The next process works off what a dead one left, while GPS goes on: that is saving too, although
  // nothing of its own positions is stored for a long time.
  begin()
  val left = List(40) { position().also { Phone.pass(1_000) } }
  check("a dead JS", Phone.cameUp.size, 1)
  newProcess()
  Phone.pass(0)
  Phone.cameUp.clear()
  left.dropLast(1).forEach { saved(it); position(); Phone.pass(1_000) }
  check("working off the queue of another process", up() to Phone.cameUp.size, false to 0)
  // As long as the longest break that was measured, with positions in it.
  repeat(6) { position(); Phone.pass(1_000) }
  check("a break in it", Phone.cameUp.size, 0)
  saved(left.last())
  check("and on", up(), false)
  // JS dies in the middle of it.
  repeat(8) { position(); Phone.pass(1_000) }
  check("not at once", up(), false)
  repeat(3) { position(); Phone.pass(1_000) }
  check("it stands still again", up() to Phone.cameUp.size, true to 1)
  saved(left.last())
  saved(left.first())
  check("one stored before proves nothing", up(), true)
  val present = position()
  check("the first of its own", present > left.last(), true)
  saved(present)
  check("then it goes", up(), false)

  // The same without a new position: only the timer watches.
  begin()
  val rest = List(3) { position() }
  newProcess()
  Phone.pass(0)
  position()
  Phone.pass(15_000)
  saved(rest[0])
  Phone.pass(9_900)
  check("ten seconds after the last one stored", up(), false)
  Phone.pass(200)
  check("and no longer", up(), true)

  // Answers that come too late: after a pause, and after the resume that followed it.
  begin()
  val old = position()
  stop()
  saved(old)
  position()
  Phone.pass(60_000)
  check("a late answer does not begin the watching anew", Phone.cameUp.size, 0)
  check("nor in the store", Phone.kept.isEmpty(), true)
  start("next leg")
  position()
  saved(old)
  saved(old + 100)
  Phone.pass(20_000)
  check("an answer of another leg stores nothing of this one", up(), true)

  // The phone does not store the start: this process watches all the same, and tries again.
  begin()
  stop()
  Phone.storeBroken = true
  start("full")
  repeat(3) { saved(position(), "full"); Phone.pass(5_000) }
  check("a start that is not stored", Phone.kept["leg"], null)
  check("said once", Log.lines.count { it.contains("would not outlive") }, 1)
  Phone.storeBroken = false
  repeat(3) { saved(position(), "full"); Phone.pass(5_000) }
  check("stored with a later position", Phone.kept["leg"] to Phone.kept["ride"], "full" to "ride")

  // The end is not stored: its file goes instead, and when not even that, it watches nothing.
  Phone.storeBroken = true
  stop()
  check("the end that is not stored", Phone.kept.isEmpty(), true)
  Phone.storeBroken = false
  start("stuck")
  Phone.storeBroken = true
  Phone.fileStuck = true
  stop()
  Phone.storeBroken = false
  Phone.fileStuck = false
  check("what is left of an ended ride", Phone.kept["leg"], "stuck")
  newProcess()
  Phone.pass(3_600_000)
  check("brings up nothing", up(), false)
  start("next")
  check("and the next ride takes its place", Phone.kept["leg"], "next")

  // The same leg is started once more (the account was confirmed): what waits goes on waiting.
  begin()
  position()
  Phone.pass(10_000)
  start()
  Phone.pass(9_900)
  check("started again in between", up(), true)
  start()
  check("the alert stays", up() to Phone.cameUp.size, true to 1)

  // The phone sleeps between two positions, and JS stores the first one only afterwards.
  begin()
  val before = position()
  Phone.sleep(900_000)
  val after = position()
  check("JS slept too", up(), false)
  saved(before)
  saved(after)
  Phone.pass(60_000)
  check("and stored both", Phone.cameUp.size, 0)
  // Awake for a moment with each position, never for 20 s in all.
  repeat(3) { position(); Phone.sleep(60_000) }
  check("three of them in a sleeping phone", up(), true)

  // Android starts the app without a screen and JS never gets to its code. The first position comes
  // before the thread of RideSaving has done anything.
  begin()
  newProcess()
  position()
  Phone.pass(19_900)
  check("a new process without JS, from its first position", up(), true)
  newProcess()
  Phone.pass(0)
  saved(position())
  check("a third one takes the alert of the second away", up(), false)
  stop()
  newProcess()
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

  // ALR-01, a new installation: the alert vibrates, once for each time the saving stops, without a sound.
  Phone.channels.clear()
  begin()
  repeat(20) { saved(position()); Phone.pass(5_000) }
  check("a ride that is saved has no alert and no channel", Phone.vibrated to Phone.channels.size, 0 to 0)
  standstill()
  check("one alert, one vibration", Phone.cameUp.size to Phone.vibrated, 1 to 1)
  val channel = Phone.channels.values.single()
  check("no sound", channel.sound, null)
  check("two pairs", channel.vibrationPattern?.toList(), listOf<Long>(0, 200, 100, 200, 400, 200, 100, 200))
  check("over the screen, also a locked one", channel.importance to channel.lockscreenVisibility, NotificationManager.IMPORTANCE_HIGH to Notification.VISIBILITY_PUBLIC)

  // The rider turned its vibration off in the settings of the phone: it stays so.
  channel.enableVibration(false)
  standstill()
  check("the setting of the rider stays", Phone.cameUp.size to Phone.vibrated, 1 to 0)
  check("in the same channel", Phone.channels.values.single() === channel, true)

  // ALR-02, an update from 0.3.23 (22), which had the channel of the ride only: that one stays as it was.
  val ofTheRide = NotificationChannel("ride", "ride", 2).apply { setSound(null, null) }
  Phone.channels.clear()
  Phone.channels[ofTheRide.id] = ofTheRide
  standstill()
  check("the alert vibrates after an update", Phone.cameUp.size to Phone.vibrated, 1 to 1)
  check("the old channel is not touched", Phone.channels["ride"] === ofTheRide && !ofTheRide.vibrates && ofTheRide.importance == 2, true)
  check("one new channel", Phone.channels.size, 2)

  println(if (failed == 0) "ok" else "$failed failed")
}
