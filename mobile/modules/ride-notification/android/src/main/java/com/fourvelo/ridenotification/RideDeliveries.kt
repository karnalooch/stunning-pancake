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
import java.io.File
import java.io.FileOutputStream
import java.security.KeyStore
import java.security.UnrecoverableKeyException
import java.util.TreeMap
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * The deliveries of positions that JS has not dealt with yet, on the disk of the phone (#973). Each
 * one is written before it goes to JS, so a dead JS loses nothing: the next one takes them in order
 * (`recordWaiting` in GpsSyncManager.ts) into the ride itself. This is a queue, not a second ride.
 *
 * One file for a delivery: ride-deliveries/<account.start>/<stretch>/<number>.<times taken>, outside
 * of the backup, encrypted with a key that never leaves the Keystore. Whose it is, its stretch and
 * its number are sealed with it, so a file moved elsewhere cannot be read. Without encryption
 * nothing is written. Nothing here logs a place, an account or a ride.
 */
internal object RideDeliveries {
  /** `cameMs` by the clock of the phone's boot. A position: its time and `COORDS`; NaN: not known. */
  class Delivery(val number: Long, val cameMs: Long, val cameWallMs: Long, val positions: List<DoubleArray>)

  /** The Keystore, or a fake one in a test. */
  interface Keys {
    /** Null: there is none, or it cannot be used any more. */
    fun get(): SecretKey?
    fun make(): SecretKey
    fun drop()
  }

  private class Leg(val ride: String, val leg: String, val dir: File) {
    /** Number of a delivery -> how many times it was taken for JS. */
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
  /** Of an ended ride: nothing takes them any more. */
  private const val OLD_MS = 30L * 24 * 60 * 60_000

  internal var keys: Keys = Keystore

  private var current: Leg? = null
  /** JS has taken all of this stretch: what comes later belongs to no ride. */
  private var emptied: Pair<String, String>? = null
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
    var file: File? = null
    try {
      val here = open(context, ride, leg) ?: return false
      check(here.taken.size < MOST) { "full" }
      check(here.dir.isDirectory || here.dir.mkdirs()) { "no folder" }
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
      if (!refusedTold) Log.w(TAG, "Not kept: ${reason(error)}")
      refusedTold = true
      return false
    }
  }

  /**
   * The oldest delivery of this stretch with a number between the two, for JS. How many times it was
   * taken is stored before it is read: one that ends JS each time must not hold the rest for ever. A
   * damaged one is passed over, and JS sees from the numbers that it is missing.
   */
  @Synchronized
  fun take(context: Context, ride: String, leg: String, after: Double, before: Double): Delivery? {
    emptied = null
    val here = open(context, ride, leg) ?: return null
    // It goes on also when the marker of a single file cannot be changed.
    for (number in here.taken.keys.filter { it > after && it < before }) {
      while (here.taken[number]?.let { it < MOST_TIMES } == true) {
        val times = here.taken.getValue(number)
        if (!here.file(number).renameTo(here.file(number, times + 1))) {
          Log.w(TAG, "Number $number is passed over: not marked")
          break
        }
        here.taken[number] = times + 1
        try {
          val key = keys.get()
          if (key == null) {
            lostKey(context)
            return null
          }
          return unpack(number, open(key, here.file(number).readBytes(), aad(here, number)))
        } catch (error: Exception) {
          Log.w(TAG, "Number $number is not read: ${reason(error)}")
          if (error is KeyPermanentlyInvalidatedException) {
            lostKey(context)
            return null
          }
        }
      }
    }
    if (before == Double.POSITIVE_INFINITY) emptied = ride to leg
    return null
  }

  /** JS could not store it, and that is not the fault of this delivery: it does not count. */
  @Synchronized
  fun putBack(context: Context, ride: String, leg: String, number: Long) {
    val here = open(context, ride, leg) ?: return
    val times = here.taken[number] ?: return
    if (times > 0 && here.file(number).renameTo(here.file(number, times - 1))) here.taken[number] = times - 1
  }

  /** JS is done with every delivery of this stretch up to `number`. */
  @Synchronized
  fun done(context: Context, ride: String, leg: String, number: Long) {
    val here = open(context, ride, leg) ?: return
    val now = SystemClock.elapsedRealtime()
    done.addLast(number to now)
    var upTo: Long? = null
    while (done.isNotEmpty() && now - done.first().second >= WRITTEN_DOWN_MS) upTo = done.removeFirst().first
    val old = here.taken.headMap(upTo ?: return, true).keys.toList()
    for (n in old) if (here.file(n).delete()) here.taken.remove(n)
  }

  /** A pause or the end of the ride. What JS could not take stays, sealed for its account and ride. */
  @Synchronized
  fun ended(context: Context) {
    val (ride, leg) = emptied ?: return
    emptied = null
    folder(context, ride, leg)?.let { delete(it) }
  }

  /**
   * A stretch begins. JS has just taken what the earlier ones of the same ride had left. Other rides
   * are ended: nothing brings them back, and what is left of them goes after a time.
   */
  @Synchronized
  fun begins(context: Context, ride: String, leg: String) {
    // An end that was not carried out: the same stretch goes on.
    if (emptied == ride to leg) emptied = null
    ended(context)
    val root = File(context.noBackupFilesDir, FOLDER)
    val now = System.currentTimeMillis()
    for (dir in root.listFiles().orEmpty()) for (of in dir.listFiles().orEmpty()) {
      if (dir.name == ride && of.name == leg) continue
      if (dir.name != ride && now - of.lastModified() < OLD_MS) continue
      Log.i(TAG, "Left of an earlier stretch: ${of.list()?.size ?: 0}")
      delete(of)
    }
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

  private fun delete(dir: File) {
    if (dir == current?.dir) current = null
    if (!dir.deleteRecursively()) Log.w(TAG, "Not all of it could be removed")
    // Only when it is empty.
    dir.parentFile?.delete()
  }

  /** Nothing can read the files of a key that is gone. The numbers tell JS that they are missing. */
  private fun lostKey(context: Context) {
    val root = File(context.noBackupFilesDir, FOLDER)
    val files = root.walk().count { it.isFile }
    if (files > 0) Log.w(TAG, "The key is lost, and $files deliveries with it")
    current?.taken?.clear()
    root.deleteRecursively()
    keys.drop()
  }

  private fun seal(context: Context, text: ByteArray, aad: ByteArray): ByteArray {
    val key = keys.get() ?: newKey(context)
    return try {
      seal(key, text, aad)
    } catch (_: KeyPermanentlyInvalidatedException) {
      seal(newKey(context), text, aad)
    }
  }

  private fun newKey(context: Context): SecretKey {
    lostKey(context)
    current?.dir?.mkdirs()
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
    require(file.size > 2 && file[0].toInt() == FORMAT && file.size > 2 + file[1]) { "damaged" }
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
  private fun reason(error: Exception) = if (error is IllegalStateException) "${error.message}" else error.javaClass.simpleName

  /** AES-256 that cannot be read out. It works with the phone locked: a ride goes on in a pocket. */
  private object Keystore : Keys {
    private const val STORE = "AndroidKeyStore"
    private const val NAME = "ride-deliveries"

    private fun store() = KeyStore.getInstance(STORE).apply { load(null) }

    override fun get(): SecretKey? = try {
      store().getKey(NAME, null) as? SecretKey
    } catch (_: UnrecoverableKeyException) {
      // Once more: a busy Keystore says the same as one that has lost the key.
      try {
        store().getKey(NAME, null) as? SecretKey
      } catch (_: UnrecoverableKeyException) {
        null
      }
    }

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
