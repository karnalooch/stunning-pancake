package android.util

/** RideNotification swallows its errors; here each one must be seen. */
object Log { fun w(tag: String, message: String, error: Throwable): Int = throw IllegalStateException("$tag: $message", error) }
