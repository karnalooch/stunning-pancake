package okhttp3

import java.util.concurrent.TimeUnit

class OkHttpClient {
  class Builder {
    var pingMs = 0L

    fun pingInterval(interval: Long, unit: TimeUnit) = apply { pingMs = unit.toMillis(interval) }
  }
}
