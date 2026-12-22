package com.fourvelo.ridedelivery

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.work.Constraints
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/**
 * One piece of work at a time, under one name: run the JS task that sends waiting rides once
 * there is a network. It survives the end of the app and a restart of the phone. What is sent
 * and when it is done is decided by JS; the ride itself never leaves the store of the app here.
 */
internal object RideDeliveryWork {
  const val NAME = "4velo-ride-delivery"
  const val RUN_ID = "com.fourvelo.ridedelivery.RUN_ID"

  private const val APP_SCOPE_KEY = "appScopeKey"
  private const val TASK_NAME = "taskName"
  private const val ATTEMPT = "attempt"
  private const val SINCE = "since"

  // expo-task-manager: its receiver hands the intent to the consumer of the task.
  private const val TASK_RECEIVER = "expo.modules.taskManager.TaskBroadcastReceiver"

  /** A ride waits. Work that is already waiting or running stays as it is. */
  fun enqueue(context: Context, appScopeKey: String, taskName: String) {
    val input = Data.Builder()
      .putString(APP_SCOPE_KEY, appScopeKey)
      .putString(TASK_NAME, taskName)
      .putInt(ATTEMPT, 0)
      .putLong(SINCE, System.currentTimeMillis())
      .build()
    WorkManager.getInstance(context)
      .enqueueUniqueWork(NAME, ExistingWorkPolicy.KEEP, request(input, 0L))
  }

  /** Called by the running work: the next try comes after it, later each time. */
  fun again(context: Context, input: Data) {
    val attempt = input.getInt(ATTEMPT, 0) + 1
    val since = input.getLong(SINCE, System.currentTimeMillis())
    if (RideDeliveryRuns.givesUp(since, System.currentTimeMillis())) return
    val next = Data.Builder().putAll(input).putInt(ATTEMPT, attempt).build()
    WorkManager.getInstance(context).enqueueUniqueWork(
      NAME,
      ExistingWorkPolicy.APPEND_OR_REPLACE,
      request(next, RideDeliveryRuns.waitBeforeMs(attempt)),
    )
  }

  fun cancel(context: Context) {
    WorkManager.getInstance(context).cancelUniqueWork(NAME)
  }

  private fun request(input: Data, delayMs: Long): OneTimeWorkRequest =
    OneTimeWorkRequest.Builder(RideDeliveryWorker::class.java)
      .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
      .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
      .setInputData(input)
      .build()

  /** The same intent expo-task-manager gives Android for its own tasks, with the run in it. */
  fun wakeTask(context: Context, input: Data, runId: String): Intent? {
    val appScopeKey = input.getString(APP_SCOPE_KEY) ?: return null
    val taskName = input.getString(TASK_NAME) ?: return null
    val data = Uri.Builder()
      .appendQueryParameter("appId", appScopeKey)
      .appendQueryParameter("taskName", taskName)
      .build()
    return Intent(TASK_RECEIVER, data)
      .setClassName(context, TASK_RECEIVER)
      .putExtra(RUN_ID, runId)
  }
}

/**
 * Wakes the JS task and waits for its answer. While this runs, Android keeps the app alive,
 * so the sending is not frozen half way.
 */
class RideDeliveryWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result {
    val run = RideDeliveryRuns.open()
    try {
      val wake = RideDeliveryWork.wakeTask(applicationContext, inputData, run.id) ?: return Result.success()
      applicationContext.sendBroadcast(wake)
      // Null: the task is gone (the app data was cleared). The app schedules it again when it is opened.
      val done = RideDeliveryRuns.await(run, START_WAIT_MS, FINISH_WAIT_MS) ?: return Result.success()
      if (!done && !isStopped) RideDeliveryWork.again(applicationContext, inputData)
      return Result.success()
    } finally {
      RideDeliveryRuns.close(run.id)
    }
  }

  private companion object {
    val START_WAIT_MS = TimeUnit.SECONDS.toMillis(30)
    // Less than the ten minutes Android gives one piece of work.
    val FINISH_WAIT_MS = TimeUnit.MINUTES.toMillis(5)
  }
}
