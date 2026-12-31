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
private const val LOST = -1.0

private object Key : RideDeliveries.Keys {
  var key: SecretKey? = null
  var refuses = false
  /** The next so many readings fail: a Keystore that is busy for a moment. */
  var busy = 0
  /** The key is there, but the Keystore does not work with it now. */
  var useless = false
  private val noKey = object : SecretKey {
    override fun getAlgorithm() = "AES"
    override fun getFormat(): String? = null
    override fun getEncoded(): ByteArray? = null
  }
  override fun get() = if (refuses || busy-- > 0) throw InvalidKeyException("busy, $dir") else if (useless) noKey else key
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
/** Everything JS gets when it takes one after another; `LOST` for one that it only hears of. */
private fun takeAll(ride: String = RIDE, leg: String = LEG): List<Double> {
  val all = mutableListOf<Double>()
  var after = 0L
  while (true) {
    val next = take(ride, leg, after) ?: return all
    all += if (next.lost) listOf(LOST) else next.positions.map { it[1] }
    after = next.number
  }
}
private fun files() = root.walk().filter { it.isFile && it.name != "emptied" }.toList()
private fun unreadable(work: () -> Unit) = try { work(); null } catch (error: RideDeliveries.Unreadable) { error.message }
/** The mark of an ended stretch is this old. */
private fun endedAgo(ms: Long) = root.walk().filter { it.name == "emptied" }.forEach { it.setLastModified(System.currentTimeMillis() - ms) }
private fun file(number: Long) = files().single { it.name.startsWith("$number.") }
private fun set(of: Any, field: String, value: Any?) = of.javaClass.getDeclaredField(field).apply { isAccessible = true }.set(of, value)

/** Nothing but the disk is left of the old process. */
private fun newProcess() {
  set(RideSaving, "watch", null)
  for (field in listOf("current", "emptied", "given")) set(RideDeliveries, field, null)
  RideDeliveries::class.java.getDeclaredField("done").apply { isAccessible = true }.let { (it.get(RideDeliveries) as ArrayDeque<*>).clear() }
  LocationTaskConsumer.onHandedOver = null
  RideSaving.restore(app)
}
private fun begin(ride: String = RIDE, leg: String = LEG) {
  root.deleteRecursively()
  Phone.kept.clear()
  Key.refuses = false
  Key.busy = 0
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

  // The disk hangs: JS gets the positions all the same, and hears that it is not known yet whether they
  // are kept. The file comes later, with the same time.
  begin()
  Phone.atOnce = false
  val slow = bundle("locations" to ArrayList(listOf(bundle("timestamp" to 5.0, "coords" to bundle("latitude" to 52.5)))))
  LocationTaskConsumer.onHandedOver!!.invoke(slow)
  check("late, not kept", slow.values["late"] to slow.values["kept"], true to null)
  check("nothing there yet", files().size, 0)
  Phone.atOnce = true
  Phone.pass(0)
  check("there in the end", take()?.let { listOf(it.number.toDouble(), it.cameMs.toDouble(), it.cameWallMs.toDouble()) }, listOf("delivery", "cameMs", "cameWallMs").map { slow.values[it] })
  check("only its number in the log", Log.lines.last(), "RideSaving: Number ${slow.getDouble("delivery", 0.0).toLong()} is not on the disk yet")
  RideSaving.stop()
  val after = bundle("locations" to ArrayList<Bundle>())
  LocationTaskConsumer.onHandedOver!!.invoke(after)
  check("no ride: neither", after.values["late"] to after.values["kept"], null to null)

  // Another process has everything too, and its numbers are higher, also with the clock set back.
  begin()
  val old = came(52.5).first
  file(old).renameTo(File(file(old).parentFile, "${old + 5_000_000_000_000}.0"))
  newProcess()
  check("the numbers grow", came(52.25).first > old + 5_000_000_000_000, true)
  check("under another number a file is not read", takeAll(), listOf(LOST, 52.25))

  // Whose it is.
  begin()
  came(52.5)
  check("another account", takeAll(ride = "2.1700000000000"), emptyList<Double>())
  check("another stretch", takeAll(leg = "5"), emptyList<Double>())
  File(root, "2.1700000000000/$LEG").mkdirs()
  files().single().let { it.copyTo(File(root, "2.1700000000000/$LEG/${it.name}")) }
  check("a file moved to another account is not read", takeAll(ride = "2.1700000000000"), listOf(LOST))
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

  // STOP, a pause or a sign-out after JS took everything. The store of JS may still be taken back by a
  // loss of power, so it goes a minute later.
  begin()
  came(52.5)
  takeAll()
  RideSaving.stop()
  check("not at once", files().size, 1)
  Phone.pass(MIN + 5_000)
  check("not before it is old enough", files().size, 1)
  RideSaving.start(app, LEG, RIDE, words)
  check("the power was lost and JS is back in the same stretch", takeAll(), listOf(52.5))
  RideSaving.stop()
  endedAgo(MIN + 1_000)
  Phone.pass(MIN + 5_000)
  check("a minute later, with its folder", root.list()?.size, 0)
  begin()
  came(52.5)
  takeAll()
  RideSaving.stop()
  endedAgo(25 * 60 * MIN)
  newProcess()
  check("the process ended before that: a later one does it", files().size, 0)

  // What came after JS took the rest, and an end that then was not carried out.
  begin()
  came(52.5)
  takeAll()
  came(52.25)
  RideSaving.stop()
  endedAgo(MIN + 1_000)
  Phone.pass(MIN + 5_000)
  check("what JS did not take stays", takeAll(), listOf(52.25))
  RideSaving.stop()
  check("without a ride nothing is kept", came(52.125).second, false)

  // JS went on without two that it could not read: what it stored later does not cover them.
  begin()
  came(52.5)
  came(52.25)
  repeat(3) {
    RideSaving.saved(LEG, came(52.125).first)
    Phone.pass(MIN + 1_000)
  }
  check("done with one, not with those before it", files().map { it.name.substringAfter('.') }.sorted(), listOf("0", "0", "10"))
  check("nothing more for JS", take(after = files().maxOf { it.name.substringBefore('.').toLong() }), null)
  RideSaving.stop()
  endedAgo(MIN + 1_000)
  Phone.pass(MIN + 5_000)
  check("nor does the end cover them", takeAll(), listOf(52.5, 52.25))

  // JS could not take it. No end and no beginning removes it.
  begin()
  came(52.5)
  RideSaving.stop()
  newProcess()
  check("a dead JS: it waits for its owner", takeAll(), listOf(52.5))
  begin()
  came(52.5)
  RideSaving.stop()
  RideSaving.start(app, "1700000900000", RIDE, words)
  came(52.25)
  Phone.pass(MIN + 5_000)
  check("a resume without taking: the old stretch is whole", takeAll(), listOf(52.5))
  check("and the new one too", takeAll(leg = "1700000900000"), listOf(52.25))
  RideSaving.start(app, "9", "2.1800000000000", words)
  came(52.125)
  check("not in the ride of another account", takeAll("2.1800000000000", "9"), listOf(52.125))
  check("which leaves it where it is", takeAll(), listOf(52.5))
  begin()
  came(52.5)
  RideSaving.stop()
  files().single().parentFile.setLastModified(System.currentTimeMillis() - 31L * 24 * 60 * MIN)
  RideSaving.start(app, "9", "2.1800000000000", words)
  check("after a month", files().size, 0)

  // JS ends each time it has this one.
  begin()
  came(52.5)
  came(52.25)
  check("once", lat(take()), listOf(52.5))
  newProcess()
  check("twice", lat(take()), listOf(52.5))
  newProcess()
  check("no more: JS hears that it is lost, and the next one goes on", takeAll(), listOf(LOST, 52.25))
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
    check("the damaged one is told as lost", listOf(take()!!, take(after = bad)!!).map { it.number to it.lost }, listOf(bad to true, good to false))
  }

  // The key is lost for certain. Of what it sealed only the numbers stay, and JS hears of each.
  begin()
  came(52.5)
  Key.key = null
  check("a new key", came(52.25).second to takeAll(), true to listOf(LOST, 52.25))
  Key.key = null
  check("nothing to read", takeAll() to files().sumOf { it.length() }, listOf(LOST, LOST) to 0L)
  check("and it goes on", came(52.125).second to takeAll(), true to listOf(LOST, LOST, 52.125))

  // The Keystore refuses for a while: that is not a lost key and not a damaged delivery.
  begin()
  val waiting = listOf(came(52.5), came(52.25), came(52.125)).map { it.first }
  val names = files().map { it.name }.sorted()
  Key.busy = 2
  check("for a moment: nobody sees it", lat(take()), listOf(52.5))
  RideDeliveries.putBack(app, RIDE, LEG, waiting[0])
  Key.refuses = true
  repeat(5) { check("JS is told, without a path", unreadable { take() }, "InvalidKeyException") }
  Key.refuses = false
  Key.useless = true
  repeat(5) { check("nor while it opens the file", unreadable { take() }, "InvalidKeyException") }
  Key.useless = false
  Key.refuses = true
  check("no time is counted", files().map { it.name }.sorted(), names)
  RideSaving.stop()
  endedAgo(MIN + 1_000)
  Phone.pass(MIN + 5_000)
  newProcess()
  check("STOP meanwhile removes nothing", files().size, 3)
  Key.refuses = false
  check("then everything is back", takeAll(), listOf(52.5, 52.25, 52.125))

  // A file that cannot be marked is not taken, and holds the later ones back.
  begin()
  val stuck = came(52.5).first
  came(52.25)
  val inTheWay = File(file(stuck).parentFile, "$stuck.1").apply { mkdirs() }
  File(inTheWay, "x").createNewFile()
  check("not marked", unreadable { take() }, "not marked")
  inTheWay.deleteRecursively()
  check("later it is", takeAll(), listOf(52.5, 52.25))

  // Without the key nothing is written, and the positions go to JS all the same. If JS is dead, the
  // next one hears that they are lost, also after a new process.
  begin()
  came(52.5)
  Key.refuses = true
  check("not kept", came(52.25).second, false)
  Key.refuses = false
  newProcess()
  check("the older one stays, the other one is told", takeAll(), listOf(52.5, LOST))
  check("no path in the log", Log.lines.any { dir.name in it || RIDE in it }, false)

  // The disk is full, or the queue is: nothing older is given up.
  begin()
  came(52.5)
  val folder = files().single().parentFile
  folder.renameTo(File(folder.path + "x"))
  folder.writeText("no folder can be here")
  check("cannot be written", came(52.25).second, false)
  folder.delete()
  File(folder.path + "x").renameTo(folder)
  check("later it can", came(52.125).second to takeAll(), true to listOf(52.5, LOST, 52.125))
  begin()
  came(52.5)
  files().single().parentFile.let { full -> repeat(RideDeliveries.MOST - 1) { File(full, "$it.0").createNewFile() } }
  newProcess()
  check("full", came(52.25).second to files().size, false to RideDeliveries.MOST)
  check("said without a place", Log.lines.last(), "RideDeliveries: Not kept: full")
  check("and JS hears of it", take(after = 11_999)?.let { it.lost }, false)
  check("after the last one that is there", take(after = files().maxOf { it.name.substringBefore('.').toLong() })?.lost, true)

  dir.deleteRecursively()
  println(if (failed == 0) "ok" else "$failed failed")
}
