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
 * The thread of the module next to the thread of the app, which calls `clear` and then stops
 * the service. The module is held at a chosen step until the app has done its part, or until
 * the app waits for it.
 */
private class Race(private val neverLetGo: Boolean = false) {
  private val app = Thread.currentThread()
  @Volatile private var holdAt = -1
  @Volatile private var held = false
  @Volatile private var resting = false
  @Volatile private var over = false
  @Volatile private var wrong: Throwable? = null
  @Volatile var steps = 0
    private set
  /** Runs on the thread of the module after each step. */
  @Volatile var afterStep: () -> Unit = {}

  private val module = Thread {
    try {
      while (!over) {
        resting = false
        Fake.pass(0)
        resting = true
        Thread.yield()
      }
    } catch (error: Throwable) {
      wrong = error
      resting = true
    }
  }

  init {
    Fake.between = {
      if (Thread.currentThread() === module) {
        if (steps == holdAt) {
          held = true
          while (held && (neverLetGo || app.state != Thread.State.TIMED_WAITING)) Thread.yield()
          held = false
        }
        steps += 1
        afterStep()
      }
    }
  }

  /** Lets the module work up to the step; `false` when it has nothing left to do before that. */
  fun workTo(step: Int): Boolean {
    if (held && steps == step) return true
    holdAt = step
    held = false
    if (module.state == Thread.State.NEW) module.start()
    // Twice at rest in a row: a job that was posted meanwhile has been done too.
    var rests = 0
    while (!held && rests < 2) {
      if (resting) { rests += 1; resting = false }
      wrong?.let { throw it }
      Thread.yield()
    }
    return held
  }

  fun finish() {
    holdAt = -1
    held = false
    workTo(-1)
    over = true
    module.join()
    Fake.between = {}
    wrong?.let { throw it }
  }
}

/** The app clears at step `clearAt` of the module and the service ends at step `stopAt`. */
private fun endsAt(clearAt: Int, stopAt: Int, later: Int, before: (Context) -> Unit): Pair<Boolean, Boolean> {
  val context = Context()
  startRide(context)
  before(context)
  val race = Race()
  val clearReached = race.workTo(clearAt)
  RideNotification.clear()
  val stopReached = race.workTo(maxOf(stopAt, race.steps))
  val remove = Fake.stopService()
  val stopped = race.steps
  var told = false
  val tell = { if (!told) { told = true; remove() } }
  if (later == 0) tell()
  else race.afterStep = { if (race.steps >= stopped + later) tell() }
  race.finish()
  tell()
  Fake.pass(60_000)
  check("nobody listens any more", context.receivers.size, 0)
  return clearReached to stopReached
}

private fun everyMoment(what: String, before: (Context) -> Unit) {
  var clearAt = 0
  do {
    var clearReached = false
    var stopAt = clearAt
    do {
      var stopReached = false
      for (later in 0..3) everyAndroid { android ->
        val (clear, stop) = endsAt(clearAt, stopAt, later, before)
        clearReached = clearReached || clear
        stopReached = stopReached || stop
        check("$what, cleared at step $clearAt, service ends at step $stopAt, told $later later, $android",
          Fake.texts(), emptyList<String>())
      }
      stopAt += 1
    } while (stopReached)
    clearAt += 1
  } while (clearReached)
}

fun main() {
  everyMoment("end of the ride") {}
  everyMoment("end of the ride, new numbers on their way") { numbers(it, "2 km") }

  // The module does not get on: the end of the ride does not wait for it any longer.
  for (step in 0..3) everyAndroid { android ->
    val context = Context()
    startRide(context)
    numbers(context, "2 km")
    val race = Race(neverLetGo = true)
    race.workTo(step)
    val began = System.nanoTime()
    RideNotification.clear()
    val waited = (System.nanoTime() - began) / 1_000_000
    check("clear comes back, $waited ms, $android", waited < 1_500, true)
    Fake.stopService()()
    race.finish()
    Fake.pass(60_000)
    // What may have stayed goes with the next ride.
    startRide(context)
    check("the next ride, $android", Fake.texts(), listOf(NUMBERS))
    RideNotification.clear()
    Fake.stopService()()
    Fake.pass(60_000)
    check("and its end, $android", Fake.texts(), emptyList<String>())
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
