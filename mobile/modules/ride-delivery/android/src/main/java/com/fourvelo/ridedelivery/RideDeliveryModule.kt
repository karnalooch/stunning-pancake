package com.fourvelo.ridedelivery

import expo.modules.interfaces.taskManager.TaskManagerInterface
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Called from mobile/src/services/rideDeliveryWork.ts. */
class RideDeliveryModule : Module() {
  private val taskManager: TaskManagerInterface?
    get() = appContext.legacyModule<TaskManagerInterface>()

  override fun definition() = ModuleDefinition {
    Name("RideDelivery")

    /** A stopped ride waits for the server: send it when there is a network, also without the app. */
    AsyncFunction("schedule") { taskName: String ->
      val manager = taskManager ?: return@AsyncFunction false
      manager.registerTask(taskName, RideDeliveryConsumer::class.java, mutableMapOf<String, Any>())
      true
    }

    /** Nothing waits any more. */
    AsyncFunction("cancel") { taskName: String ->
      appContext.reactContext?.let { RideDeliveryWork.cancel(it.applicationContext) }
      val manager = taskManager ?: return@AsyncFunction
      if (manager.taskHasConsumerOfClass(taskName, RideDeliveryConsumer::class.java)) {
        manager.unregisterTask(taskName, RideDeliveryConsumer::class.java)
      }
    }

    /** The answer of one run of the JS task: true when nothing waits that it could send. */
    Function("finished") { runId: String, done: Boolean ->
      RideDeliveryRuns.finish(runId, done)
    }
  }
}
