package com.fourvelo.ridenotification

import android.app.Application
import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri

/**
 * Android creates it before anything else of the app in every process, so RideSaving hears of the
 * very first positions of an app started without a screen. `OnCreate` of an Expo module does not:
 * it waits until JS asks for the constants of the modules, and a dead JS never does (#973).
 */
class RideSavingStart : ContentProvider() {
  override fun onCreate(): Boolean {
    val app = context?.applicationContext ?: return true
    RideSaving.restore(app)
    // Here no screen can exist yet, so they are counted from the first one.
    (app as? Application)?.let { RideRevival.attach(it) }
    return true
  }

  override fun query(uri: Uri, columns: Array<String>?, which: String?, args: Array<String>?, order: String?): Cursor? = null
  override fun getType(uri: Uri): String? = null
  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, which: String?, args: Array<String>?) = 0
  override fun update(uri: Uri, values: ContentValues?, which: String?, args: Array<String>?) = 0
}
