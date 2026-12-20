package android.app

import android.content.Context
import android.os.Bundle
import android.service.notification.StatusBarNotification
import fake.Fake

class Notification(val channelId: String?, var text: String) {
  var flags = 0
  var extras = Bundle()

  fun clone() = Notification(channelId, text).also {
    it.flags = flags
    it.extras = Bundle(extras)
  }

  /** Like the real one, it writes into the notification it is given. */
  class Builder private constructor(private val made: Notification) {
    fun setContentText(text: String) = apply { made.text = text }
    fun setWhen(ms: Long) = apply { check(ms >= 0) }
    fun setShowWhen(show: Boolean) = apply { check(show) }
    fun setUsesChronometer(uses: Boolean) = apply { check(uses) }
    fun setOnlyAlertOnce(once: Boolean) = apply { check(once) }
    fun setVisibility(visibility: Int) = apply { check(visibility == VISIBILITY_PUBLIC) }
    fun addExtras(more: Bundle) = apply { made.extras.putAll(more) }
    fun build() = made

    companion object {
      @Suppress("UNUSED_PARAMETER")
      fun recoverBuilder(context: Context, notification: Notification) = Builder(notification)
    }
  }

  companion object {
    const val FLAG_FOREGROUND_SERVICE = 0x40
    const val VISIBILITY_PUBLIC = 1
  }
}

class NotificationManager {
  val activeNotifications: Array<StatusBarNotification> get() = Fake.active()
  fun notify(tag: String?, id: Int, notification: Notification) { check(tag == null); Fake.notify(id, notification) }
  fun cancel(tag: String?, id: Int) { check(tag == null); Fake.cancel(id) }
}
