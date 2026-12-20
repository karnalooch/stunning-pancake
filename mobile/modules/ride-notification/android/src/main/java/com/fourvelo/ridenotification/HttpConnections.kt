package com.fourvelo.ridenotification

import com.facebook.react.modules.network.NetworkingModule
import java.util.concurrent.TimeUnit

/**
 * React Native sends every request over one HTTP/2 connection. When the network goes away, that
 * connection may die without a word, and the time limit of a request ends only the request: the
 * next ones would go into the same dead connection until the app is restarted (#649).
 *
 * With pings OkHttp closes a connection that has not answered one before the next is due, and the
 * next request opens a new one. Pings go only while a connection is open; OkHttp closes it after
 * 5 minutes without requests. They do not wake a sleeping phone.
 */
internal object HttpConnections {
  private const val PING_EVERY_S = 20L

  fun closeDeadOnes() {
    NetworkingModule.setCustomClientBuilder { it.pingInterval(PING_EVERY_S, TimeUnit.SECONDS) }
  }
}
