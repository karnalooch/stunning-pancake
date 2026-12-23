package com.fourvelo.ridedelivery

import kotlin.concurrent.thread

private fun check(ok: Boolean, what: String) {
  if (!ok) throw AssertionError(what)
}

fun main() {
  // JS answers: done or not.
  for (answer in listOf(true, false)) {
    val run = RideDeliveryRuns.open()
    thread {
      RideDeliveryRuns.started(run.id)
      RideDeliveryRuns.finish(run.id, answer)
    }
    check(RideDeliveryRuns.await(run, 2_000, 2_000) == answer, "answer $answer")
    RideDeliveryRuns.close(run.id)
  }

  // The task never got the run: nobody will answer.
  val lost = RideDeliveryRuns.open()
  check(RideDeliveryRuns.await(lost, 50, 2_000) == null, "not started")
  RideDeliveryRuns.close(lost.id)

  // Started, but JS did not answer in time: try again.
  val silent = RideDeliveryRuns.open()
  RideDeliveryRuns.started(silent.id)
  check(RideDeliveryRuns.await(silent, 2_000, 50) == false, "no answer")
  RideDeliveryRuns.close(silent.id)

  // An answer for a run that is over changes nothing.
  RideDeliveryRuns.finish(silent.id, true)

  // Only "done" ends the tries; a run nobody got is tried again. Stopped work never is.
  check(RideDeliveryRuns.triesAgain(null, false), "not started: again")
  check(RideDeliveryRuns.triesAgain(false, false), "not done: again")
  check(!RideDeliveryRuns.triesAgain(true, false), "done: the end")
  for (answer in listOf(null, false, true)) {
    check(!RideDeliveryRuns.triesAgain(answer, true), "stopped, answer $answer")
  }

  val minutes = (1..6).map { RideDeliveryRuns.waitBeforeMs(it) / 60_000 }
  check(minutes == listOf(1L, 2L, 5L, 15L, 15L, 15L), "waits $minutes")

  val day = 24 * 60 * 60_000L
  check(!RideDeliveryRuns.givesUp(0, 7 * day), "a week")
  check(RideDeliveryRuns.givesUp(0, 7 * day + 1), "more than a week")
  check(!RideDeliveryRuns.givesUp(day, 0), "clock set back")
  println("ok")
}
