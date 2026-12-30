package expo.modules.updates.errorrecovery

import android.os.Looper
import android.os.Message
import expo.modules.updates.UpdatesConfiguration.CheckAutomaticallyConfiguration
import expo.modules.updates.errorrecovery.ErrorRecoveryDelegate.RemoteLoadStatus
import expo.modules.updates.launcher.Launcher
import expo.modules.updates.logging.UpdatesLogger

/* The real ErrorRecoveryHandler.kt with our patch: run by __tests__/services/errorRecoveryAndroid.test.ts. */

private var failed = 0
private fun check(what: String, got: Any?, expected: Any?) {
  if (got == expected) return
  failed += 1
  println("FAIL $what: $got, expected $expected")
}

/** One process, with a network that has nothing newer. */
private class Process(var successes: Int = 0, val older: Boolean = false) : ErrorRecoveryDelegate {
  val did = mutableListOf<String>()
  var status = RemoteLoadStatus.IDLE
  private val handler = ErrorRecoveryHandler(Looper(), this, UpdatesLogger())

  override fun loadRemoteUpdate() { did += "look" }
  override fun relaunch(callback: Launcher.LauncherCallback) {
    did += "relaunch"
    if (older) callback.onSuccess() else callback.onFailure(Exception("nothing older"))
  }
  override fun throwException(exception: Exception) { did += "end ${exception.message}" }
  override fun markFailedLaunchForLaunchedUpdate() { did += "failed launch" }
  override fun markSuccessfulLaunchForLaunchedUpdate() { did += "good launch" }
  override fun getRemoteLoadStatus() = status
  override fun getCheckAutomaticallyConfiguration() = CheckAutomaticallyConfiguration.ALWAYS
  override fun getLaunchedUpdateSuccessfulLaunchCount() = successes

  private fun tell(what: Int, obj: Any? = null) = handler.handleMessage(Message(what, obj))
  fun pass(ms: Long) = handler.pass(ms)
  fun screen() = tell(ErrorRecoveryHandler.MessageType.CONTENT_APPEARED)
  fun loaded(status: RemoteLoadStatus) = tell(ErrorRecoveryHandler.MessageType.REMOTE_LOAD_STATUS_CHANGED, status)

  /** An error of JS, and what the recovery does in the next `ms`. */
  fun error(name: String, ms: Long = 5_000): List<String> {
    did.clear()
    tell(ErrorRecoveryHandler.MessageType.EXCEPTION_ENCOUNTERED, Exception(name))
    pass(ms)
    return did.toList()
  }
}

private fun keeps(answer: () -> Boolean) {
  ErrorRecovery.keepProcess = answer
}

fun main() {
  // As in the original: nobody asked, a no, and a fault of the one that is asked.
  val answers = listOf(null, { false }, { error("broken") })
  for (answer in answers) {
    ErrorRecovery.keepProcess = answer
    check("without a screen", Process().error("a"), listOf("failed launch", "look", "relaunch", "end a"))
    check("after good launches", Process(3).error("a"), listOf("look", "end a"))
    val seen = Process().apply { screen() }
    check("after the first screen", seen.error("a"), listOf("look", "end a"))
    check("the original does nothing more", seen.error("b"), emptyList<String>())
  }

  var asked = 0
  keeps { asked += 1; true }
  val ride = Process(3)
  check("a ride: the process lives", ride.error("a"), listOf("look"))
  check("asked once", asked, 1)
  check("the next error in the same process has the whole recovery", ride.error("b"), listOf("look"))
  keeps { false }
  check("and may end it, with its own name", ride.error("c"), listOf("look", "end c"))

  // An update that never worked is still left for an older one, and its launches still count as failed.
  keeps { true }
  val bad = Process()
  repeat(2) { check("a bad update, error $it", bad.error("a"), listOf("failed launch", "look", "relaunch")) }
  val back = Process(older = true)
  check("an older update is there: nobody is asked", back.error("a"), listOf("failed launch", "look", "relaunch"))

  // After the first screen the way to an older update stays closed.
  val seen = Process().apply { screen() }
  check("kept after a screen", seen.error("a"), listOf("look"))
  check("no way back to an older update", seen.error("b"), listOf("look"))
  val later = Process()
  later.error("a")
  later.screen()
  check("the screen came after the first error", later.error("b"), listOf("look"))

  // The 5 s of waiting for the network belong to the error that began them.
  val quick = Process(3)
  quick.error("a", 1_000)
  quick.loaded(RemoteLoadStatus.IDLE)
  check("the second error", quick.error("b", 4_500), listOf("look"))
  keeps { false }
  quick.pass(400)
  check("waits its own time", quick.did.toList(), listOf("look"))
  quick.pass(100)
  check("and no longer", quick.did.toList(), listOf("look", "end b"))

  // A fix that has come meanwhile is still taken.
  keeps { true }
  val fixed = Process(3, older = true)
  fixed.error("a")
  fixed.status = RemoteLoadStatus.NEW_UPDATE_LOADED
  check("a new update after a kept process", fixed.error("b"), listOf("relaunch"))

  println(if (failed == 0) "ok" else "$failed failed")
}
