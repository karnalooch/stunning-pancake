package headlessapp

import android.app.Activity
import android.app.Application
import android.os.Bundle
import android.os.Clock
import android.util.Log
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.ReactContext
import com.facebook.react.common.LifecycleState
import expo.modules.adapters.react.ReactAdapterPackage
import expo.modules.interfaces.taskManager.TaskManagerInterface
import expo.modules.taskManager.Task
import expo.modules.taskManager.TaskService

private const val JS_LOADS_MS = 1_500L

/** One process of the app: its screens, its JS and the events Android hands over. */
private class Process(private val key: String) {
  private val service: TaskService
  private val activity = Activity()

  /** How long JS works on one event. */
  var worksMs = 100L

  /** The numbers of the events JS has got. */
  val got = mutableListOf<Int>()
  var loads = 0
  var closes = 0
  private var state = LifecycleState.BEFORE_CREATE

  val host = object : ReactHost {
    override val lifecycleState get() = state
    override var currentReactContext: ReactContext? = null
    private val listeners = mutableListOf<ReactInstanceEventListener>()
    private var loading = false

    override fun addReactInstanceEventListener(listener: ReactInstanceEventListener) {
      listeners.add(listener)
    }

    override fun removeReactInstanceEventListener(listener: ReactInstanceEventListener) {
      listeners.remove(listener)
    }

    override fun start() {
      if (loading || currentReactContext != null) return
      loading = true
      Clock.post(JS_LOADS_MS) {
        loading = false
        loads++
        val context = ReactContext(app)
        currentReactContext = context
        listeners.toList().forEach { it.onReactContextInitialized(context) }
        jsManager = Js()
        service.setTaskManager(jsManager, key, "app")
      }
    }

    override fun destroy(reason: String, ex: Exception?) {
      closes++
      currentReactContext = null
      jsManager = null
      service.setTaskManager(null, key, "app")
    }
  }

  // The library keeps only a weak reference.
  private var jsManager: Js? = null

  private inner class Js : TaskManagerInterface {
    override fun executeTaskWithBody(body: Bundle) {
      val event = body.getBundle("executionInfo")!!.getString("eventId")!!
      got.add(body.getBundle("data")!!.getString("number")!!.toInt())
      Clock.post(worksMs) { service.notifyTaskFinished("task", key, mapOf("eventId" to event)) }
    }

    override fun registerTask(taskName: String, consumer: Class<*>, options: Map<String, Any>) = Unit
    override fun unregisterTask(taskName: String, consumer: Class<*>) = Unit
    override fun taskHasConsumerOfClass(taskName: String, consumer: Class<*>) = false
    override fun flushQueuedEvents() = Unit
    override fun getAppScopeKey() = key
  }

  init {
    app.reactHost = host
    service = TaskService(app)
  }

  fun event(number: Int) {
    val data = Bundle().apply { putString("number", "$number") }
    service.executeTask(Task("task", key, "app", null, emptyMap(), service), data, null, null)
  }

  /** The host learns about the screen only when it is resumed. */
  fun openScreen(resumed: Boolean = true) {
    app.callbacks.forEach { it.onActivityCreated(activity, null) }
    host.start()
    if (resumed) state = LifecycleState.RESUMED
  }

  fun destroyScreen() {
    state = LifecycleState.BEFORE_CREATE
    app.callbacks.forEach { it.onActivityDestroyed(activity) }
  }

  val headless get() = service.isStartedByHeadlessLoader(key)
}

private object app : Application(), ReactApplication {
  override var reactHost: ReactHost? = null
}

private fun same(what: String, expected: Any, actual: Any) {
  if (expected != actual) throw AssertionError("$what: expected $expected, was $actual")
}

private val cases = linkedMapOf<String, () -> Unit>(
  "an event before JS is loaded, with a screen: later events still reach JS" to {
    val process = Process("a")
    process.openScreen()
    Clock.advance(500)
    process.event(1)
    Clock.advance(10_000)
    process.event(2)
    Clock.advance(10_000)
    process.event(3)
    Clock.advance(10_000)
    same("events", listOf(1, 2, 3), process.got)
    same("headless", false, process.headless)
    // The screen is gone during the ride, the process lives on.
    process.destroyScreen()
    (4..8).forEach {
      process.event(it)
      Clock.advance(5_000)
    }
    process.openScreen()
    process.event(9)
    Clock.advance(10_000)
    same("events", (1..9).toList(), process.got)
    same("loads", 1, process.loads)
    same("closes", 0, process.closes)
    process.destroyScreen()
  },
  "a screen that is only being created keeps JS too" to {
    val process = Process("b")
    process.event(1)
    Clock.advance(JS_LOADS_MS + 100 + 1_900)
    process.openScreen(resumed = false)
    Clock.advance(10_000)
    process.event(2)
    Clock.advance(10_000)
    same("events", listOf(1, 2), process.got)
    same("loads", 1, process.loads)
    same("closes", 0, process.closes)
    process.destroyScreen()
  },
  "a screen that opens during a wake-up: the app is no longer a headless one" to {
    val process = Process("c")
    process.event(1)
    Clock.advance(1_000)
    process.openScreen()
    Clock.advance(10_000)
    same("headless", false, process.headless)
    process.event(2)
    Clock.advance(10_000)
    same("events", listOf(1, 2), process.got)
    same("closes", 0, process.closes)
    process.destroyScreen()
  },
  "a wake-up without a screen: JS is closed and the next one loads it again" to {
    val process = Process("d")
    process.event(1)
    Clock.advance(10_000)
    same("closes", 1, process.closes)
    same("headless", false, process.headless)
    process.event(2)
    Clock.advance(10_000)
    same("events", listOf(1, 2), process.got)
    same("loads", 2, process.loads)
    same("closes", 2, process.closes)
    process.openScreen()
    Clock.advance(10_000)
    process.event(3)
    Clock.advance(10_000)
    same("events", listOf(1, 2, 3), process.got)
    same("loads", 3, process.loads)
    same("closes", 2, process.closes)
    process.destroyScreen()
  },
  "a waiting event holds the closing back" to {
    val process = Process("e")
    process.event(1)
    Clock.advance(JS_LOADS_MS + 100 + 1_000)
    process.worksMs = 5_000
    process.event(2)
    Clock.advance(5_000 + 1_900)
    same("closes", 0, process.closes)
    Clock.advance(200)
    same("closes", 1, process.closes)
    same("events", listOf(1, 2), process.got)
  },
  "the screens are counted from before the first one, and the log says so" to {
    val lines = Log.lines.filter { it.startsWith("Screen ") }
    same("log", listOf("Screen counter attached, before any screen", "Screen created, now 1"), lines.take(2))
  },
)

fun main() {
  // As ApplicationLifecycleDispatcher does in Application.onCreate.
  ReactAdapterPackage().createApplicationLifecycleListeners(app).forEach { it.onCreate(app) }
  cases.forEach { (name, run) ->
    val result = runCatching(run).exceptionOrNull()
    println(if (result == null) "ok: $name" else "FAIL: $name: $result")
  }
}
