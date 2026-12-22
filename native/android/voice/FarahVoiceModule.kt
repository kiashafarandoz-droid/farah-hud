package com.farahandoz.farahhud.voice

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class FarahVoiceModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext), ActivityEventListener {
  companion object {
    private const val REQUEST_CODE = 4217
    private const val TRANSCRIPT_EVENT = "farahVoiceTranscript"
    private const val ERROR_EVENT = "farahVoiceError"
  }

  init {
    reactContext.addActivityEventListener(this)
  }

  override fun getName() = "FarahVoice"

  @ReactMethod
  fun startListening(language: String, promise: Promise) {
    val activity = currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "No foreground activity is available.")
      return
    }

    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language)
      putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
      putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
    }

    try {
      activity.startActivityForResult(intent, REQUEST_CODE)
      promise.resolve(true)
    } catch (error: ActivityNotFoundException) {
      promise.reject("VOICE_UNAVAILABLE", "Android speech recognition is unavailable.", error)
    }
  }

  @ReactMethod
  fun addListener(eventName: String) = Unit

  @ReactMethod
  fun removeListeners(count: Int) = Unit

  override fun onActivityResult(
    activity: Activity,
    requestCode: Int,
    resultCode: Int,
    data: Intent?
  ) {
    if (requestCode != REQUEST_CODE) return
    if (resultCode != Activity.RESULT_OK) {
      emitError()
      return
    }

    val transcript = data
      ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
      ?.firstOrNull()
      ?.trim()

    if (transcript.isNullOrEmpty()) {
      emitError()
    } else {
      val payload = Arguments.createMap().apply { putString("text", transcript) }
      reactContext
        .getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(TRANSCRIPT_EVENT, payload)
    }
  }

  override fun onNewIntent(intent: Intent) = Unit

  private fun emitError() {
    val payload = Arguments.createMap().apply {
      putString("message", "Speech recognition was cancelled or returned no text.")
    }
    reactContext
      .getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(ERROR_EVENT, payload)
  }
}
