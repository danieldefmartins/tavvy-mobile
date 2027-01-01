/// The words of all our games for an age. Regional rules may send other limits than ours: then the youngest possible age counts.
enum AgeGroup {
    static func of(lower: Int?, upper: Int?) -> String {
        guard lower != nil || upper != nil else { return "unknown" }
        switch lower ?? 0 {
        case 18...: return "adult"
        case 16...: return "16-17"
        case 13...: return "13-15"
        default: return "under13"
        }
    }
}
