// Apple's part of the age signal: Declared Age Range. The same file goes into the Godot plugin and the Capacitor apps.
// Written from developer.apple.com/documentation/declaredagerange and the iOS 27.3 SDK, 2027-01-01.
//
// It keeps nothing, sends nothing and logs nothing. The answer only goes back to the game, which holds it in memory.
import DeclaredAgeRange
import UIKit

@MainActor
enum AgeSignal {
    struct Answer: Sendable {
        /// shared, refused, later (not now, nothing was asked), error
        let result: String
        /// unknown, under13, 13-15, 16-17, adult
        let group: String
    }

    private static var asking: Task<Answer, Never>?

    /// Does a law ask for it, for this person? yes, no or error. Shows nothing.
    static func required() async -> String {
        #if AGE_PRETEND || DEBUG
        if let p = AgePretend.now { return await p.required() }
        #endif
        guard #available(iOS 26.2, *) else { return "no" }
        do { return try await AgeRangeService.shared.isEligibleForAgeFeatures ? "yes" : "no" } catch { return "error" }
    }

    /// Asks in Apple's own way. Only after required() said yes. Where the law says so, Apple answers without a question.
    static func ask() async -> Answer {
        let nothing = Answer(result: "later", group: "unknown")
        guard asking == nil, let root = screen() else { return nothing }
        let task = Task { @MainActor in
            #if AGE_PRETEND || DEBUG
            if let p = AgePretend.now { return await p.ask(root) }
            #endif
            guard #available(iOS 26.2, *) else { return nothing }
            return await real(root)
        }
        asking = task
        let answer = await task.value
        asking = nil
        // Stopped before the answer: the game moved on to something where no question may come.
        return task.isCancelled && answer.result == "error" ? nothing : answer
    }

    /// A grown-up door or a level opens while Apple has not answered yet.
    static func stop() { asking?.cancel() }

    @available(iOS 26.2, *)
    private static func real(_ root: UIViewController) async -> Answer {
        do {
            switch try await AgeRangeService.shared.requestAgeRange(ageGates: 13, 16, 18, in: root) {
            case .sharing(let range): return Answer(result: "shared", group: AgeGroup.of(lower: range.lowerBound, upper: range.upperBound))
            case .declinedSharing: return Answer(result: "refused", group: "unknown")
            @unknown default: return Answer(result: "error", group: "unknown")
            }
        } catch let error as AgeRangeService.Error {
            // Apple: notAvailable also comes "when the system prompts a person and they decide not to share".
            if error == .notAvailable { return Answer(result: "refused", group: "unknown") }
            if #available(iOS 27.0, *), error == .declinedOnboarding { return Answer(result: "refused", group: "unknown") }
            return Answer(result: "error", group: "unknown")
        } catch {
            return Answer(result: "error", group: "unknown")
        }
    }

    /// The game's screen. Nil when another window is open above it (sharing, a store page) or the app is not in front.
    private static func screen() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.filter { $0.activationState == .foregroundActive }
        guard let root = scenes.flatMap(\.windows).first(where: \.isKeyWindow)?.rootViewController, root.presentedViewController == nil else { return nil }
        return root
    }
}
