package com.fourvelo.ridenotification

import com.facebook.react.modules.network.NetworkingModule

fun main() {
  val before = NetworkingModule.clientOfNextRequest().pingMs
  HttpConnections.closeDeadOnes()
  println("$before ${NetworkingModule.clientOfNextRequest().pingMs} ${NetworkingModule.clientOfNextRequest().pingMs}")
}
