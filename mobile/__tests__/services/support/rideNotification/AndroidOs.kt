package android.os

import fake.Fake
class Bundle() {
  private val values = mutableMapOf<String, Boolean>()
  constructor(other: Bundle) : this() { putAll(other) }
  fun putBoolean(key: String, value: Boolean) { values[key] = value }
  fun getBoolean(key: String) = values[key] ?: false
  fun putAll(other: Bundle) { values += other.values }
}

class Looper
class HandlerThread(val name: String) {
  val looper = Looper()
  fun start() = Unit
}

@Suppress("UNUSED_PARAMETER")
class Handler(looper: Looper) {
  fun post(run: Runnable) = Fake.post(run, 0)
  fun postDelayed(run: Runnable, delayMs: Long) = Fake.post(run, delayMs)
  fun removeCallbacks(run: Runnable) = Fake.remove(run)
}

object SystemClock { fun elapsedRealtime() = Fake.now }
