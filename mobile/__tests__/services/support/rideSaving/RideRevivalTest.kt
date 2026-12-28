package com.fourvelo.ridenotification

import android.app.Activity
import android.app.Application
import android.util.Log
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import expo.modules.location.taskConsumers.LocationTaskConsumer
import expo.modules.updates.errorrecovery.ErrorRecovery
import fake.Phone
import java.io.File
import kotlin.concurrent.thread
import kotlin.io.path.createTempDirectory

/* The real RideRevival.kt with RideSaving.kt on a JVM: run by __tests__/services/rideSavingAndroid.test.ts. */

private const val MIN = 60_000L

private class App : Application(), ReactApplication {
  override var reactHost: ReactHost? = ReactHost()
  /** How long the disk takes. */
  var slowMs = 0L
  override var noBackupFilesDir = dir
    get() { Thread.sleep(slowMs); return field }
}

private val dir = createTempDirectory("ride-reload").toFile()
private var app = App()
private val file = File(dir, "ride-reload")
private val words = RideSaving.Words("channel", "it stands", "open the app")

private var failed = 0
private fun check(what: String, got: Any?, expected: Any?) {
  if (got == expected) return
  failed += 1
  println("FAIL $what: $got, expected $expected")
}

private fun position(): Long = android.os.Bundle().also { LocationTaskConsumer.onHandedOver!!.invoke(it) }.getDouble("delivery", 0.0).toLong()
private fun start(leg: String = "leg", ride: String = "ride") = RideSaving.start(app, leg, ride, words)
private fun set(of: Any, field: String, value: Any?) =
  of.javaClass.getDeclaredField(field).apply { isAccessible = true }.set(of, value)

/** Android starts the app without a screen: nothing but the disk is left of the old process. */
private fun newProcess() {
  RideSaving::class.java.getDeclaredField("waiting").apply { isAccessible = true }.let { (it.get(RideSaving) as ArrayDeque<*>).clear() }
  for (field in listOf("watch", "cameAt", "notKeptAt")) set(RideSaving, field, null)
  for (field in listOf("app", "awaited")) set(RideRevival, field, null)
  RideRevival::class.java.getDeclaredField("screens").apply { isAccessible = true }.let { (it.get(RideRevival) as MutableSet<*>).clear() }
  ErrorRecovery.keepProcess = null
  app = App()
  RideSavingStart().also { it.context = app }.onCreate()
}

/** A ride with a position a moment ago, no screen, and the limit not used in this ride. */
private fun begin() {
  Phone.atOnce = true
  RideSaving.stop()
  Phone.kept.clear()
  Phone.gpsServiceRuns = false
  file.delete()
  Log.lines.clear()
  newProcess()
  start()
  position()
}

/** What became of JS; `meanwhile`: between the end of the old one and the start of the new one. */
private fun outcome(meanwhile: () -> Unit = {}): List<String> {
  Thread.getAllStackTraces().keys.filter { it.name == "RideRevival" }.forEach { it.join() }
  Phone.pass(0)
  meanwhile()
  Phone.pass(250)
  return app.reactHost?.calls.orEmpty().toList().also { app.reactHost?.calls?.clear() }
}

/** expo-updates has nothing left but to end the process: does it live, and what became of JS. */
private fun crash(meanwhile: () -> Unit = {}): Pair<Boolean, List<String>> =
  ErrorRecovery.keepProcess!!.invoke() to outcome(meanwhile)
private val lets = false to emptyList<String>()
private val revives = true to listOf("destroy", "start")
private val onlyLives = true to emptyList<String>()

private fun limit() {
  begin()
  check("the first", RideRevival.takeReload("ride"), true)
  check("at once again", RideRevival.takeReload("ride"), false)
  check("another account or ride at once", RideRevival.takeReload("other"), false)
  Phone.now += 10 * MIN - 1
  newProcess()
  check("just before 10 minutes, in another process", RideRevival.takeReload("ride"), false)
  Phone.now += 1
  check("the second", RideRevival.takeReload("ride"), true)
  Phone.now += 10 * MIN
  check("the third", RideRevival.takeReload("ride"), true)
  Phone.now += 60 * MIN
  check("no fourth", RideRevival.takeReload("ride"), false)
  check("another ride has its own three", RideRevival.takeReload("other"), true)

  begin()
  RideRevival.takeReload("ride")
  val before = Phone.now
  Phone.now = 1_000
  check("the phone was started anew: the time begins again", RideRevival.takeReload("ride"), true)
  check("the count does not", file.readText(), "ride|2|1000")
  Phone.now = before

  for (damaged in listOf("", "ride", "ride|x|5", "ride|1|", "a|b|1|2")) {
    begin()
    file.writeText(damaged)
    check("a damaged count '$damaged'", RideRevival.takeReload("ride"), false)
    Phone.now += 10 * MIN
    check("costs one time of waiting", RideRevival.takeReload("ride"), true)
  }

  begin()
  check("a ride that is not known", RideRevival.takeReload(""), false)
  app.noBackupFilesDir = File(dir, "none")
  check("a count that cannot be stored", RideRevival.takeReload("ride"), false)
  check("then nothing starts", crash(), onlyLives)
  File(dir, "ride-reload.new").mkdir()
  app.noBackupFilesDir = dir
  check("nor one whose file cannot be replaced", RideRevival.takeReload("ride"), false)
  File(dir, "ride-reload.new").delete()
}

private fun whether() {
  begin()
  check("a ride without a screen", crash(), revives)
  check("the second error at once", crash(), onlyLives)
  Phone.now += 10 * MIN
  position()
  check("later once more", crash(), revives)

  begin()
  val screen = Activity()
  app.screens!!.onActivityCreated(screen, null)
  check("with a screen", crash(), lets)
  app.screens!!.onActivityDestroyed(screen)
  check("the screen is gone", crash(), revives)

  begin()
  RideSaving.stop()
  check("no ride", crash(), lets)
  check("nor after a late position", position().let { crash() }, lets)

  begin()
  Phone.now += 60_001
  check("the last position is old and there is no GPS service", crash(), lets)
  Phone.gpsServiceRuns = true
  check("a tunnel: old, but the service is at work", crash(), revives)

  // What is kept in the phone is not enough.
  begin()
  newProcess()
  check("a new process that only remembers a ride", crash(), lets)
  position()
  check("and one that got a position of it", crash(), revives)
  begin()
  Phone.storeBroken = true
  Phone.fileStuck = true
  RideSaving.stop()
  Phone.storeBroken = false
  Phone.fileStuck = false
  newProcess()
  check("an ended ride that stayed in the phone", Phone.kept["ride"] to crash(), "ride" to lets)

  begin()
  start("leg", "")
  check("a ride without a name", crash(), lets)

  // The thread that knows does not answer: as without a ride, and a late answer starts nothing.
  begin()
  Phone.atOnce = false
  check("no answer", crash(), lets)
  Phone.pass(0)
  check("a late one", outcome(), emptyList<String>())
  check("which does not count either", file.exists(), false)

  begin()
  app.reactHost = null
  check("no React Native", crash(), onlyLives)
}

/** Whoever was told no ends the process, so nothing may begin after that; and a slow disk is no no. */
private fun answers() {
  begin()
  app.slowMs = 1_500
  val from = System.nanoTime()
  val lives = ErrorRecovery.keepProcess!!.invoke()
  check("the answer does not wait for the disk", lives to ((System.nanoTime() - from) / 1_000_000 < 900), true to true)
  check("nothing starts before the count is stored", app.reactHost!!.calls.toList(), emptyList<String>())
  check("then once", outcome(), listOf("destroy", "start"))

  // Both slow, and the one who asked has given up.
  begin()
  app.slowMs = 1_500
  Phone.atOnce = false
  check("given up", ErrorRecovery.keepProcess!!.invoke(), false)
  Phone.pass(0)
  Phone.atOnce = true
  check("nothing after that", outcome() to file.exists(), emptyList<String>() to false)

  // The answer comes at the very moment of giving up.
  for (ms in 996L..1_003L) {
    begin()
    Phone.atOnce = false
    val late = thread { Thread.sleep(ms); Phone.pass(0) }
    val told = ErrorRecovery.keepProcess!!.invoke()
    late.join()
    Phone.atOnce = true
    check("after $ms ms JS starts only when the process was to live", outcome().contains("start"), told)
  }
}

/** The rider opens the app while JS is being started anew. */
private fun opened() {
  val screen = Activity()
  fun open() = app.screens!!.onActivityCreated(screen, null)

  begin()
  app.reactHost!!.onDestroy = ::open
  check("before the old JS ended: no start here", crash(), true to listOf("destroy"))
  check("the screen without content is made anew", screen.madeAnew, 1)

  begin()
  check("right after it ended: the screen starts JS", crash(::open), true to listOf("destroy"))
  check("and is left alone", screen.madeAnew, 1)

  begin()
  app.reactHost!!.onDestroy = ::open
  check("opened and closed again", crash { app.screens!!.onActivityDestroyed(screen) }, revives)

  begin()
  app.reactHost!!.onDestroy = { open(); RideSaving.stop() }
  check("opened, and the ride ended", crash(), true to listOf("destroy"))
  check("its screen is not left white either", screen.madeAnew, 2)
}

/** The pause, the end and the sign-out all end the watching, before or during the new start. */
private fun races() {
  begin()
  Phone.atOnce = false
  RideSaving.stop()
  Phone.atOnce = true
  val behind = RideSaving::class.java.getDeclaredField("watch").apply { isAccessible = true }
  check("the end is still on its way", behind.get(RideSaving) != null, true)
  Phone.pass(0)
  check("the end came first", crash(), lets)

  begin()
  app.reactHost!!.onDestroy = { RideSaving.stop() }
  check("the end while the old JS ends", crash(), true to listOf("destroy"))
  begin()
  app.reactHost!!.onDestroy = { RideSaving.stop(); start("new leg", "another"); position() }
  check("another account and ride meanwhile", crash(), true to listOf("destroy"))
  begin()
  app.reactHost!!.onDestroy = { RideSaving.stop(); start("new leg"); position() }
  check("a pause and a resume of the same ride", crash(), revives)

  // Both at once would stand for good (trial Z0b).
  begin()
  app.reactHost!!.ends = false
  check("the old JS does not end", crash(), true to listOf("destroy"))
}

private fun afterwards() {
  begin()
  fun goesOn() = Log.lines.any { it.contains("The ride goes on") }
  val old = position()
  crash()
  RideSaving.saved("leg", old)
  check("what the old JS stored is no proof", goesOn(), false)
  val next = position()
  RideSaving.saved("another leg", next)
  check("nor is another stretch", goesOn(), false)
  RideSaving.saved("leg", next)
  check("a later delivery is", goesOn(), true)

  // The reload was refused: the attempt is counted already.
  begin()
  check("for another ride", RideRevival.revive("other"), false)
  RideRevival.takeReload("ride")
  check("for this one", RideRevival.revive("ride") to outcome(), true to listOf("destroy", "start"))
  check("counted once", file.readText().split('|')[1], "1")
  app.screens!!.onActivityCreated(Activity(), null)
  check("with a screen", RideRevival.revive("ride"), false)
}

fun main() {
  check("nobody asked before the start of the process", RideRevival.takeReload("ride"), false)
  limit()
  whether()
  answers()
  opened()
  races()
  afterwards()
  dir.deleteRecursively()
  println(if (failed == 0) "ok" else "$failed failed")
}
