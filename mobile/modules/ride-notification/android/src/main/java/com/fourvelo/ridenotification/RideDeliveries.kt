package com.fourvelo.ridenotification

import android.content.Context
import android.os.Bundle
import android.os.SystemClock
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Log
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.EOFException
import java.io.File
import java.io.FileOutputStream
import java.security.KeyStore
import java.util.TreeMap
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * The deliveries of positions that JS has not dealt with yet, on the disk of the phone (#973). Each
 * one is written before it goes to JS, so a dead JS loses nothing: the next one takes them in order
 * (`recordWaiting` in GpsSyncManager.ts) into the ride itself. This is a queue, not a second ride.
 *
 * One file for a delivery: ride-deliveries/<account.start>/<stretch>/<number>.<times taken>, with
 * `DONE` added once JS has it in its own store; only such a file is removed before a month. Outside
 * of the backup, encrypted with a key that never leaves the Keystore. Whose it is, its stretch and
 * its number are sealed with it, so a file moved elsewhere cannot be read. Without encryption
 * nothing is written. Nothing here logs a place, an account or a ride.
 */
internal object RideDeliveries {
  /** `cameMs` by the clock of the phone's boot. A position: its time and `COORDS`; NaN: not known. */
  class Delivery(val number: Long, val cameMs: Long, val cameWallMs: Long, val positions: List<DoubleArray>, val lost: Boolean = false)

  private const val DONE = 10

  /** Not now, but nothing is lost. The message has no path: it carries the account. */
  class Unreadable(message: String) : Exception(message)
  private class Refused(message: String) : Exception(message)
  private class Damaged : Exception()
  private data class Emptied(val ride: String, val leg: String, val upTo: Long)

  /** The Keystore, or a fake one in a test. */
  interface Keys {
    /** Null: there is none, for certain. Throws when that is not known. */
    fun get(): SecretKey?
    fun make(): SecretKey
    fun drop()
  }

  private class Leg(val ride: String, val leg: String, val dir: File) {
    /** Number of a delivery -> how many times it was taken for JS, and `DONE` when JS is done with it. */
    val taken = TreeMap<Long, Int>()
    fun file(number: Long, times: Int = taken.getValue(number)) = File(dir, "$number.$times")
  }

  private const val TAG = "RideDeliveries"
  private const val FOLDER = "ride-deliveries"
  /** What JS stores of a position, and nothing else. */
  private val COORDS = listOf("latitude", "longitude", "altitude", "accuracy", "altitudeAccuracy", "speed")
  private const val CIPHER = "AES/GCM/NoPadding"
  private const val TAG_BITS = 128
  private const val FORMAT = 1
  /** Of one stretch: 16 hours of a dead JS with a delivery every 5 s. A file takes 4 KB of the disk. */
  internal const val MOST = 12_000
  /** JS died twice while it had this one. */
  private const val MOST_TIMES = 2
  /**
   * The store of JS outlives its process at once, but a loss of power only after the system has
   * written it down. Until then the delivery stays here too, and JS skips it by its number.
   */
  private const val WRITTEN_DOWN_MS = 60_000L
  /** Nothing takes them any more. */
  private const val OLD_MS = 30L * 24 * 60 * 60_000

  private const val EMPTIED = "emptied"
  private const val IV_BYTES = 12
  private const val TRIES = 3
  private const val TRY_AGAIN_MS = 50L

  internal var keys: Keys = Keystore

  private var current: Leg? = null
  /** JS has taken all of this stretch, up to a number. */
  private var emptied: Emptied? = null
  /** The last one given to JS. When JS asks for one after it, JS has stored it. */
  private var given: Pair<Leg, Long>? = null
  /** Up to which number JS was done, and when, the oldest first. */
  private val done = ArrayDeque<Pair<Long, Long>>()
  private var refusedTold = false

  /** The highest number of any process, also of one before this; null: nothing is here. */
  @Synchronized
  fun highestNumber(context: Context): Long? = File(context.noBackupFilesDir, FOLDER).walk().maxDepth(3)
    .filter { it.isFile }.mapNotNull { numberOf(it)?.first }.maxOrNull()

  /** Written and forced to the disk. False: not accepted, and nothing older is given up for it. */
  @Synchronized
  fun keep(context: Context, ride: String, leg: String, delivery: Delivery): Boolean {
    val here = open(context, ride, leg) ?: return false
    var file: File? = null
    try {
      if (here.taken.size >= MOST) throw Refused("full")
      if (!here.dir.isDirectory && !here.dir.mkdirs()) throw Refused("no folder")
      val sealed = seal(context, pack(delivery), aad(here, delivery.number))
      file = here.file(delivery.number, 0)
      FileOutputStream(file).use {
        it.write(sealed)
        it.fd.sync()
      }
      here.taken[delivery.number] = 0
      refusedTold = false
      return true
    } catch (error: Exception) {
      file?.delete()
      // Its number alone: JS hears that it is lost, unless it has got it all the same.
      if (here.taken.size < MOST) runCatching { here.file(delivery.number, MOST_TIMES).createNewFile() }
      here.taken[delivery.number] = MOST_TIMES
      if (!refusedTold) Log.w(TAG, "Not kept: ${reason(error)}")
      refusedTold = true
      return false
    }
  }

  /**
   * The oldest delivery of this stretch with a number between the two, for JS. How many times it was
   * taken is stored before it is read: one that ends JS each time must not hold the rest for ever.
   * Only that and damage of its own use the times up; then it comes as `lost`, so that JS notes it.
   * Null: JS has all of them. Throws `Unreadable` when it cannot be read now: nothing has changed then.
   */
  @Synchronized
  fun take(context: Context, ride: String, leg: String, after: Double, before: Double): Delivery? {
    emptied = null
    val here = open(context, ride, leg) ?: return null
    given?.let { (of, last) -> if (of === here && last <= after) settle(here, last) }
    given = null
    val number = here.taken.keys.firstOrNull { it > after && it < before }
    if (number == null) {
      if (before == Double.POSITIVE_INFINITY) emptied = Emptied(ride, leg, here.taken.keys.lastOrNull() ?: 0)
      return null
    }
    var refused = 0
    while (here.taken.getValue(number) % DONE < MOST_TIMES) {
      // First the key: without it the delivery is not even touched.
      val key = try { key() } catch (error: Exception) { throw Unreadable(reason(error)) }
      if (key == null) {
        lostKey(context)
        break
      }
      if (!count(here, number, 1)) throw Unreadable("not marked")
      try {
        return unpack(number, open(key, here.file(number).readBytes(), aad(here, number))).also { given = here to number }
      } catch (error: Exception) {
        when (error) {
          is KeyPermanentlyInvalidatedException -> lostKey(context)
          is Damaged, is AEADBadTagException, is EOFException -> Log.w(TAG, "Number $number is damaged: ${reason(error)}")
          else -> {
            count(here, number, -1)
            refused += 1
            if (refused == TRIES) throw Unreadable(reason(error))
            Thread.sleep(TRY_AGAIN_MS)
          }
        }
      }
    }
    Log.w(TAG, "Number $number is lost")
    given = here to number
    return Delivery(number, 0, 0, emptyList(), lost = true)
  }

  private fun settle(here: Leg, number: Long) {
    val times = here.taken[number] ?: return
    // Without a file: one that was not accepted.
    if (times < DONE && !count(here, number, DONE) && !here.file(number).exists()) here.taken[number] = times + DONE
  }

  private fun count(here: Leg, number: Long, by: Int): Boolean {
    val times = here.taken.getValue(number) + by
    if (!here.file(number).renameTo(here.file(number, times))) return false
    here.taken[number] = times
    return true
  }

  /** Null: there is none, for certain. A Keystore that is only busy throws, and is asked again first. */
  private fun key(): SecretKey? {
    var refused: Exception? = null
    repeat(TRIES) {
      if (it > 0) Thread.sleep(TRY_AGAIN_MS)
      try {
        keys.get()?.let { key -> return key }
        refused = null
      } catch (error: Exception) {
        refused = error
      }
    }
    refused?.let { throw it }
    return null
  }

  /** JS could not store it, and that is not the fault of this delivery: it does not count. */
  @Synchronized
  fun putBack(context: Context, ride: String, leg: String, number: Long) {
    val here = open(context, ride, leg) ?: return
    given = null
    if ((here.taken[number] ?: 0) % DONE > 0) count(here, number, -1)
  }

  /** JS is done with this one. An earlier one that it never got is not, and stays. */
  @Synchronized
  fun done(context: Context, ride: String, leg: String, number: Long) {
    val here = open(context, ride, leg) ?: return
    settle(here, number)
    val now = SystemClock.elapsedRealtime()
    done.addLast(number to now)
    var upTo: Long? = null
    while (done.isNotEmpty() && now - done.first().second >= WRITTEN_DOWN_MS) upTo = done.removeFirst().first
    val old = here.taken.headMap(upTo ?: return, true).filterValues { it >= DONE }.keys.toList()
    for (n in old) if (here.file(n).delete() || !here.file(n).exists()) here.taken.remove(n)
  }

  /**
   * A pause or the end of the ride. What JS has taken goes, but only after `WRITTEN_DOWN_MS`: a mark
   * says so, also to a later process. What it could not take stays, sealed for its account and ride.
   */
  @Synchronized
  fun ended(context: Context) {
    val (ride, leg, upTo) = emptied ?: return
    emptied = null
    val dir = folder(context, ride, leg)?.takeIf { it.isDirectory } ?: return
    File(dir, EMPTIED).writeText("$upTo")
  }

  /**
   * A stretch begins. Nothing of another one goes now: neither what JS could not take, also of this
   * ride, nor what it took a moment ago. After a month nothing takes it any more.
   */
  @Synchronized
  fun begins(context: Context, ride: String, leg: String) {
    // An end that was not carried out, or that a loss of power took back: the same stretch goes on.
    if (emptied?.let { it.ride == ride && it.leg == leg } == true) emptied = null
    folder(context, ride, leg)?.let { File(it, EMPTIED).delete() }
    ended(context)
    val now = System.currentTimeMillis()
    for (dir in legs(context)) {
      if (dir.name == leg && dir.parentFile?.name == ride || now - dir.lastModified() < OLD_MS) continue
      Log.i(TAG, "Left of an earlier stretch: ${dir.list()?.size ?: 0}")
      if (dir == current?.dir) current = null
      dir.deleteRecursively()
      removeEmpty(dir)
    }
  }

  /** Removes what JS has taken of the stretches that ended this long ago. */
  @Synchronized
  fun clean(context: Context, afterMs: Long = WRITTEN_DOWN_MS) {
    val now = System.currentTimeMillis()
    for (dir in legs(context)) {
      val mark = File(dir, EMPTIED)
      if (!mark.exists() || now - mark.lastModified() < afterMs) continue
      val upTo = mark.readText().toLongOrNull() ?: 0
      if (dir == current?.dir) current = null
      dir.listFiles().orEmpty().filter { file -> numberOf(file)?.let { it.first <= upTo && it.second >= DONE } == true }.forEach { it.delete() }
      mark.delete()
      removeEmpty(dir)
    }
  }

  private fun legs(context: Context): List<File> = File(context.noBackupFilesDir, FOLDER).listFiles().orEmpty()
    .flatMap { it.listFiles().orEmpty().toList() }

  /** Of a folder with something in it `delete` does nothing. */
  private fun removeEmpty(dir: File) {
    if (dir.delete() || !dir.exists()) dir.parentFile?.delete()
  }

  /** What `data` of a task carries, without what JS does not store. */
  @Suppress("DEPRECATION")
  fun positionsOf(data: Bundle): List<DoubleArray> = data.getParcelableArrayList<Bundle>("locations").orEmpty().map { position ->
    val coords = position.getBundle("coords")
    doubleArrayOf(position.getDouble("timestamp", Double.NaN), *COORDS.map { coords?.getDouble(it, Double.NaN) ?: Double.NaN }.toDoubleArray())
  }

  /** The same shape as expo-location gives. */
  fun toJs(delivery: Delivery): Map<String, Any> = mapOf(
    "number" to delivery.number.toDouble(),
    "lost" to delivery.lost,
    "cameMs" to delivery.cameMs.toDouble(),
    "cameWallMs" to delivery.cameWallMs.toDouble(),
    "locations" to delivery.positions.map { position ->
      val coords = COORDS.mapIndexed { i, name -> name to position[i + 1] }.filterNot { it.second.isNaN() }.toMap()
      mapOf("timestamp" to position[0], "coords" to coords)
    }
  )

  private fun folder(context: Context, ride: String, leg: String): File? {
    // They come from JS and make a path.
    if (!ride.matches(Regex("\\d+\\.\\d+")) || !leg.matches(Regex("\\d+(\\.\\d+)?"))) return null
    return File(File(File(context.noBackupFilesDir, FOLDER), ride), leg)
  }

  private fun open(context: Context, ride: String, leg: String): Leg? {
    current?.let { if (it.ride == ride && it.leg == leg) return it }
    val here = Leg(ride, leg, folder(context, ride, leg) ?: return null)
    for (file in here.dir.listFiles().orEmpty()) numberOf(file)?.let { (number, times) -> here.taken[number] = times }
    done.clear()
    current = here
    return here
  }

  private fun numberOf(file: File): Pair<Long, Int>? {
    val number = file.name.substringBefore('.').toLongOrNull() ?: return null
    return number to (file.name.substringAfter('.', "").toIntOrNull() ?: return null)
  }

  /**
   * Nothing can read the files of a key that is gone. Only their numbers stay, without what was in
   * them, so that JS hears of each that it is lost.
   */
  private fun lostKey(context: Context) {
    val files = legs(context).flatMap { it.listFiles().orEmpty().toList() }.filter { numberOf(it) != null }
    if (files.isNotEmpty()) Log.w(TAG, "The key is lost, and ${files.size} deliveries with it")
    for (file in files) {
      FileOutputStream(file).close()
      val (number, times) = numberOf(file)!!
      file.renameTo(File(file.parentFile, "$number.${lost(times)}"))
    }
    current?.taken?.replaceAll { _, times -> lost(times) }
    keys.drop()
  }

  private fun lost(times: Int) = if (times >= DONE) DONE + MOST_TIMES else MOST_TIMES

  private fun seal(context: Context, text: ByteArray, aad: ByteArray): ByteArray {
    val key = key() ?: newKey(context)
    return try {
      seal(key, text, aad)
    } catch (_: KeyPermanentlyInvalidatedException) {
      seal(newKey(context), text, aad)
    }
  }

  private fun newKey(context: Context): SecretKey {
    lostKey(context)
    return keys.make()
  }

  /** The Keystore makes the IV by itself, a random one each time, and refuses one from here. */
  private fun seal(key: SecretKey, text: ByteArray, aad: ByteArray): ByteArray {
    val cipher = Cipher.getInstance(CIPHER)
    cipher.init(Cipher.ENCRYPT_MODE, key)
    cipher.updateAAD(aad)
    val sealed = cipher.doFinal(text)
    return byteArrayOf(FORMAT.toByte(), cipher.iv.size.toByte()) + cipher.iv + sealed
  }

  private fun open(key: SecretKey, file: ByteArray, aad: ByteArray): ByteArray {
    if (file.size < 2 + IV_BYTES + TAG_BITS / 8 || file[0].toInt() != FORMAT || file[1].toInt() != IV_BYTES) throw Damaged()
    val from = 2 + file[1]
    val cipher = Cipher.getInstance(CIPHER)
    cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, file, 2, from - 2))
    cipher.updateAAD(aad)
    return cipher.doFinal(file, from, file.size - from)
  }

  private fun aad(here: Leg, number: Long) = "${here.ride}|${here.leg}|$number".toByteArray()

  private fun pack(delivery: Delivery): ByteArray {
    val bytes = ByteArrayOutputStream()
    DataOutputStream(bytes).run {
      writeLong(delivery.cameMs)
      writeLong(delivery.cameWallMs)
      writeInt(delivery.positions.size)
      for (position in delivery.positions) position.forEach { writeDouble(it) }
    }
    return bytes.toByteArray()
  }

  private fun unpack(number: Long, bytes: ByteArray): Delivery = DataInputStream(ByteArrayInputStream(bytes)).run {
    Delivery(number, readLong(), readLong(), List(readInt()) { DoubleArray(COORDS.size + 1) { readDouble() } })
  }

  /** The message of such an error may carry a path, and with it the account. */
  private fun reason(error: Exception) = if (error is Refused) "${error.message}" else error.javaClass.simpleName

  /** AES-256 that cannot be read out. It works with the phone locked: a ride goes on in a pocket. */
  private object Keystore : Keys {
    private const val STORE = "AndroidKeyStore"
    private const val NAME = "ride-deliveries"

    private fun store() = KeyStore.getInstance(STORE).apply { load(null) }

    /** Android gives null only when the entry does not exist; any other trouble is an exception. */
    override fun get(): SecretKey? = store().getKey(NAME, null) as? SecretKey

    override fun make(): SecretKey = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE).run {
      init(
        KeyGenParameterSpec.Builder(NAME, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .setKeySize(256)
          .build()
      )
      generateKey()
    }

    override fun drop() = store().deleteEntry(NAME)
  }
}
