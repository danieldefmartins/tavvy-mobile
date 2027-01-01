package com.forgames360.agesignal

import android.app.Activity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The age signal for Expo apps (lib/ageSignal.ts). Keeps, sends and logs nothing. */
class AgeSignalModule : Module() {
  private var signal: AgeSignal? = null
  private val screen: Activity? get() = appContext.currentActivity

  private fun Promise.tell(result: String, group: String) = resolve(mapOf("result" to result, "group" to group))

  override fun definition() = ModuleDefinition {
    Name("AgeSignal")

    AsyncFunction("check") { promise: Promise ->
      val now = screen
      if (now == null) promise.tell("error", "unknown")
      else {
        val open = signal ?: AgeDoor.open(now).also { signal = it }
        open.check { result, group -> promise.tell(result, group) }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("ask") { promise: Promise ->
      val now = screen
      val open = signal
      if (open == null || now == null || !now.hasWindowFocus()) promise.tell("later", "unknown")
      else open.ask(now) { result, group -> promise.tell(result, group) }
    }.runOnQueue(Queues.MAIN)

    // Nothing to take back: where a law asks, Google answers without a question.
    AsyncFunction("stop") { }
  }
}
