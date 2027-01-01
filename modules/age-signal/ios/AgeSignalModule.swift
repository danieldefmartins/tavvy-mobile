import ExpoModulesCore

/// The age signal for Expo apps (lib/ageSignal.ts). Keeps, sends and logs nothing.
public class AgeSignalModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AgeSignal")

    AsyncFunction("check") { () async -> [String: String] in
      ["result": await AgeSignal.required()]
    }

    AsyncFunction("ask") { () async -> [String: String] in
      let answer = await AgeSignal.ask()
      return ["result": answer.result, "group": answer.group]
    }

    AsyncFunction("stop") { () async -> Void in
      await AgeSignal.stop()
    }
  }
}
