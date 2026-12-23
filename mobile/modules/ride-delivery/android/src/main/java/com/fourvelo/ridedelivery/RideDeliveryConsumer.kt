package com.fourvelo.ridedelivery

import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.interfaces.taskManager.TaskConsumer
import expo.modules.interfaces.taskManager.TaskInterface
import expo.modules.interfaces.taskManager.TaskManagerUtilsInterface

/**
 * The JS task that sends waiting rides, as expo-task-manager knows it. Registered from JS,
 * restored by expo-task-manager after a restart of the phone; each time it asks WorkManager
 * for a run with a network. A run is started by RideDeliveryWorker through the receiver of
 * expo-task-manager, which also loads the app without a screen when it is not running.
 */
class RideDeliveryConsumer(context: Context, taskManagerUtils: TaskManagerUtilsInterface?) :
  TaskConsumer(context, taskManagerUtils) {
  private var task: TaskInterface? = null

  override fun taskType(): String = "rideDelivery"

  override fun didRegister(task: TaskInterface) {
    this.task = task
    schedule()
  }

  /** Registered again: a ride waits again. */
  override fun setOptions(options: Map<String, Any>) {
    super.setOptions(options)
    schedule()
  }

  override fun didUnregister() {
    task = null
    context?.let { RideDeliveryWork.cancel(it.applicationContext) }
  }

  override fun didReceiveBroadcast(intent: Intent) {
    val runId = intent.getStringExtra(RideDeliveryWork.RUN_ID) ?: return
    val task = task ?: return
    RideDeliveryRuns.started(runId)
    task.execute(Bundle().apply { putString("runId", runId) }, null)
  }

  private fun schedule() {
    val task = task ?: return
    val context = context ?: return
    RideDeliveryWork.enqueue(context.applicationContext, task.appScopeKey, task.name)
  }
}
