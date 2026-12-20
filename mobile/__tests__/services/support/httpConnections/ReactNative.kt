package com.facebook.react.modules.network

import okhttp3.OkHttpClient

fun interface CustomClientBuilder {
  fun apply(builder: OkHttpClient.Builder)
}

/** React Native applies the stored builder to the client of every request. */
class NetworkingModule {
  companion object {
    private var custom: CustomClientBuilder? = null

    @JvmStatic
    fun setCustomClientBuilder(ccb: CustomClientBuilder?) {
      custom = ccb
    }

    fun clientOfNextRequest() = OkHttpClient.Builder().also { custom?.apply(it) }
  }
}
