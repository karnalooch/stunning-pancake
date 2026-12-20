package android.content

import android.app.NotificationManager
import android.os.Handler

class Intent { companion object { const val ACTION_SCREEN_ON = "android.intent.action.SCREEN_ON" } }
class IntentFilter(val action: String)
abstract class BroadcastReceiver { abstract fun onReceive(context: Context, intent: Intent) }

class Context {
  private val manager = NotificationManager()
  val receivers = mutableSetOf<BroadcastReceiver>()

  @Suppress("UNCHECKED_CAST")
  fun <T> getSystemService(type: Class<T>): T? = if (type == NotificationManager::class.java) manager as T else null

  @Suppress("UNUSED_PARAMETER")
  fun registerReceiver(receiver: BroadcastReceiver, filter: IntentFilter, permission: String?, handler: Handler) {
    receivers += receiver
  }

  fun unregisterReceiver(receiver: BroadcastReceiver) { check(receivers.remove(receiver)) }
}
