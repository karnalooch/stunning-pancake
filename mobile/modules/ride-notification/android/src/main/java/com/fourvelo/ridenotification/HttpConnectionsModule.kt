package com.fourvelo.ridenotification

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Has nothing to call from JS: being listed in `expo-module.config.json` is what turns it on. */
class HttpConnectionsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HttpConnections")

    OnCreate { HttpConnections.closeDeadOnes() }
  }
}
