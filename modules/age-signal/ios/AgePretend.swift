// Only for tests, only in builds with the flag AGE_PRETEND or DEBUG. Store builds do not contain this file's code.
// Start the app with the environment variable AGE_PRETEND, words separated by spaces:
//   no | error | yes                          the answer to "is it required?"
//   under13 13-15 16-17 adult refuse fail     the answer to the question
//   slow                                      every answer takes eight seconds
//   window                                    shows a pretend question with two buttons
#if AGE_PRETEND || DEBUG
import UIKit

@MainActor
struct AgePretend {
    let words: [String]

    static var now: AgePretend? {
        guard let text = ProcessInfo.processInfo.environment["AGE_PRETEND"], !text.isEmpty else { return nil }
        return AgePretend(words: text.split(separator: " ").map(String.init))
    }

    private func wait() async { if words.contains("slow") { try? await Task.sleep(nanoseconds: 8_000_000_000) } }

    func required() async -> String {
        print("AGE_PRETEND asked: is it required?")
        await wait()
        return words.contains("yes") ? "yes" : words.contains("no") ? "no" : "error"
    }

    func ask(_ root: UIViewController) async -> AgeSignal.Answer {
        print("AGE_PRETEND asked: the question")
        await wait()
        if Task.isCancelled { print("AGE_PRETEND stopped"); return .init(result: "error", group: "unknown") }
        if words.contains("window"), await window(root) == false { return .init(result: "refused", group: "unknown") }
        if words.contains("refuse") { return .init(result: "refused", group: "unknown") }
        let bounds: [String: (Int?, Int?)] = ["under13": (nil, 12), "13-15": (13, 15), "16-17": (16, 17), "adult": (18, nil)]
        guard let b = words.compactMap({ bounds[$0] }).first else { return .init(result: "error", group: "unknown") }
        return .init(result: "shared", group: AgeGroup.of(lower: b.0, upper: b.1))
    }

    private func window(_ root: UIViewController) async -> Bool {
        await withCheckedContinuation { done in
            let box = UIAlertController(title: "Pretend age question", message: "Only in test builds", preferredStyle: .alert)
            box.addAction(UIAlertAction(title: "Don't share", style: .cancel) { _ in done.resume(returning: false) })
            box.addAction(UIAlertAction(title: "Share", style: .default) { _ in done.resume(returning: true) })
            root.present(box, animated: true)
        }
    }
}
#endif
