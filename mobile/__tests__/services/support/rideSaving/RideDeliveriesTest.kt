package com.fourvelo.ridenotification

import android.app.Application
import android.os.Bundle
import android.util.Log
import expo.modules.location.taskConsumers.LocationTaskConsumer
import fake.Phone
import java.io.File
import java.security.InvalidKeyException
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import kotlin.io.path.createTempDirectory

/* The real RideDeliveries.kt behind RideSaving.kt on a JVM: run by rideSavingAndroid.test.ts. All places are made up. */

private val dir = createTempDirectory("ride-deliveries").toFile()
private val app = Application().apply { noBackupFilesDir = dir }
private val root = File(dir, "ride-deliveries")
private val words = RideSaving.Words("channel", "it stands", "open the app")
private const val RIDE = "1.1700000000000"
private const val LEG = "1700000000000"
private const val MIN = 60_000L

private object Key : RideDeliveries.Keys {
  var key: SecretKey? = null
  var refuses = false
  override fun get() = if (refuses) throw InvalidKeyException("busy") else key
  override fun make(): SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey().also { key = it }
  override fun drop() { key = null }
}

private var failed = 0
private fun check(what: String, got: Any?, expected: Any?) {
  if (got == expected) return
  failed += 1
  println("FAIL $what: $got, expected $expected")
}

private fun bundle(vararg values: Pair<String, Any?>) = Bundle().apply { this.values.putAll(values) }
/** GPS hands over positions at these latitudes: the number of the delivery, and whether it is kept. */
private fun came(vararg lats: Double): Pair<Long, Boolean> {
  val places = lats.map { bundle("timestamp" to 5.0, "mocked" to true, "coords" to bundle("latitude" to it, "longitude" to 21.125, "heading" to 77.0, "speed" to 3.0)) }
  val data = bundle("locations" to ArrayList(places))
  LocationTaskConsumer.onHandedOver!!.invoke(data)
  return data.getDouble("delivery", 0.0).toLong() to (data.values["kept"] == true)
}
private fun take(ride: String = RIDE, leg: String = LEG, after: Long = 0, before: Double = Double.POSITIVE_INFINITY) =
  RideDeliveries.take(app, ride, leg, after.toDouble(), before)
private fun lat(delivery: RideDeliveries.Delivery?) = delivery?.positions?.map { it[1] }
/** Everything JS gets when it takes one after another. */
private fun takeAll(ride: String = RIDE, leg: String = LEG): List<Double> {
  val all = mutableListOf<Double>()
  var after = 0L
  while (true) {
    val next = take(ride, leg, after) ?: return all
    all += next.positions.map { it[1] }
    after = next.number
  }
}
private fun files() = root.walk().filter { it.isFile }.toList()
private fun file(number: Long) = files().single { it.name.startsWith("$number.") }
private fun set(of: Any, field: String, value: Any?) = of.javaClass.getDeclaredField(field).apply { isAccessible = true }.set(of, value)

/** Nothing but the disk is left of the old process. */
private fun newProcess() {
  set(RideSaving, "watch", null)
  for (field in listOf("current", "emptied")) set(RideDeliveries, field, null)
  RideDeliveries::class.java.getDeclaredField("done").apply { isAccessible = true }.let { (it.get(RideDeliveries) as ArrayDeque<*>).clear() }
  LocationTaskConsumer.onHandedOver = null
  RideSaving.restore(app)
}
private fun begin(ride: String = RIDE, leg: String = LEG) {
  root.deleteRecursively()
  Phone.kept.clear()
  Key.refuses = false
  newProcess()
  Log.lines.clear()
  RideSaving.start(app, leg, ride, words)
}

fun main() {
  Phone.atOnce = true
  RideDeliveries.keys = Key

  // JS is dead: what comes is on the disk before anything else happens with it.
  begin()
  val numbers = listOf(came(52.5), came(52.25, 52.75), came(52.125))
  check("all kept", numbers.map { it.second }, listOf(true, true, true))
  check("one after another", numbers.map { it.first - numbers[0].first }, listOf(0L, 1L, 2L))
  check("in order", takeAll(), listOf(52.5, 52.25, 52.75, 52.125))
  val first = take()!!
  check("only what JS stores", RideDeliveries.toJs(first)["locations"], listOf(mapOf("timestamp" to 5.0, "coords" to mapOf("latitude" to 52.5, "longitude" to 21.125, "speed" to 3.0))))
  check("no more than before the present one", lat(take(after = numbers[0].first, before = numbers[1].first.toDouble())), null)
  val bytes = files().map { it.readBytes() }
  check("no place in a file", bytes.any { file -> listOf(52.5, 21.125).any { place ->
    val wanted = java.nio.ByteBuffer.allocate(8).putDouble(place).array().toList()
    file.toList().windowed(8).any { it == wanted }
  } }, false)
  check("nor in the log", Log.lines.any { "52" in it || "21.1" in it || RIDE in it }, false)

  // Another process has everything too, and its numbers are higher, also with the clock set back.
  begin()
  val old = came(52.5).first
  file(old).renameTo(File(file(old).parentFile, "${old + 5_000_000_000_000}.0"))
  newProcess()
  check("the numbers grow", came(52.25).first > old + 5_000_000_000_000, true)
  check("under another number a file is not read", takeAll(), listOf(52.25))

  // Whose it is.
  begin()
  came(52.5)
  check("another account", takeAll(ride = "2.1700000000000"), emptyList<Double>())
  check("another stretch", takeAll(leg = "5"), emptyList<Double>())
  File(root, "2.1700000000000/$LEG").mkdirs()
  files().single().let { it.copyTo(File(root, "2.1700000000000/$LEG/${it.name}")) }
  check("a file moved to another account is not read", takeAll(ride = "2.1700000000000"), emptyList<Double>())
  check("no path from outside", takeAll(ride = "../x"), emptyList<Double>())

  // JS is done with one: it goes only when the system has surely written the store of JS down.
  begin()
  val a = came(52.5).first
  RideSaving.saved(LEG, a)
  check("still there", files().size, 1)
  check("JS skips it by its number", lat(take(after = a)), null)
  Phone.pass(MIN)
  val b = came(52.25).first
  RideSaving.saved(LEG, b)
  check("the older one is gone", takeAll(), listOf(52.25))

  // STOP, a pause or a sign-out. JS takes the rest first; when it cannot, the rest stays.
  begin()
  came(52.5)
  takeAll()
  came(52.25)
  RideSaving.stop()
  check("after everything was taken nothing is left", files().size, 0)
  check("without a ride nothing is kept", came(52.25).second to files().size, false to 0)
  begin()
  came(52.5)
  RideSaving.stop()
  newProcess()
  check("a dead JS: it waits for its owner", takeAll(), listOf(52.5))
  RideSaving.start(app, "9", "2.1800000000000", words)
  came(52.25)
  check("not in the ride of another account", takeAll("2.1800000000000", "9"), listOf(52.25))
  begin()
  came(52.5)
  RideSaving.stop()
  RideSaving.start(app, "1700000900000", RIDE, words)
  check("a resume, after JS took the rest: the old stretch is gone", files().size, 0)
  begin()
  came(52.5)
  RideSaving.stop()
  files().single().parentFile.setLastModified(System.currentTimeMillis() - 31L * 24 * 60 * MIN)
  RideSaving.start(app, "9", "2.1800000000000", words)
  check("of an ended ride after a month", files().size, 0)

  // JS ends each time it has this one.
  begin()
  came(52.5)
  came(52.25)
  check("once", lat(take()), listOf(52.5))
  newProcess()
  check("twice", lat(take()), listOf(52.5))
  newProcess()
  check("no more, the next one goes on", lat(take()), listOf(52.25))
  begin()
  val back = came(52.5).first
  repeat(5) {
    check("the store of JS was full: it does not count", lat(take()), listOf(52.5))
    RideDeliveries.putBack(app, RIDE, LEG, back)
  }

  // Damaged, broken off in the middle, empty.
  for (damage in listOf<(File) -> Unit>({ it.writeBytes(it.readBytes().also { b -> b[b.size - 3]++ }) }, { it.writeBytes(it.readBytes().copyOf(9)) }, { it.writeBytes(ByteArray(0)) })) {
    begin()
    val bad = came(52.5).first
    val good = came(52.25).first
    damage(file(bad))
    check("the damaged one is passed over", take()?.number, good)
  }

  // The key is lost, before a new delivery and before the taking.
  begin()
  came(52.5)
  Key.key = null
  check("a new key, the unreadable one is gone", came(52.25).second to takeAll(), true to listOf(52.25))
  Key.key = null
  check("nothing to read", takeAll() to files().size, emptyList<Double>() to 0)
  check("and it goes on", came(52.125).second to takeAll(), true to listOf(52.125))

  // Without the key nothing is written, and the positions go to JS all the same.
  begin()
  came(52.5)
  Key.refuses = true
  check("not kept", came(52.25).second to files().size, false to 1)
  Key.refuses = false
  check("the older one is not lost by it", takeAll(), listOf(52.5))

  // The disk is full, or the queue is: nothing older is given up.
  begin()
  came(52.5)
  val folder = files().single().parentFile
  folder.renameTo(File(folder.path + "x"))
  folder.writeText("no folder can be here")
  check("cannot be written", came(52.25).second, false)
  folder.delete()
  File(folder.path + "x").renameTo(folder)
  check("later it can", came(52.125).second to takeAll(), true to listOf(52.5, 52.125))
  begin()
  came(52.5)
  files().single().parentFile.let { full -> repeat(RideDeliveries.MOST - 1) { File(full, "$it.0").createNewFile() } }
  newProcess()
  check("full", came(52.25).second to files().size, false to RideDeliveries.MOST)
  check("said without a place", Log.lines.last(), "RideDeliveries: Not kept: full")

  dir.deleteRecursively()
  println(if (failed == 0) "ok" else "$failed failed")
}
