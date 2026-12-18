import Foundation

/// MPAA age caps, matching src/lib/ageRating.ts on the website.
public enum MaxRating: String, CaseIterable, Codable, Sendable {
    case g = "G"
    case pg = "PG"
    case pg13 = "PG-13"
    case r = "R"
    case nc17 = "NC-17"
    case all = "ALL"

    /// Same thresholds as the website's defaultMaxRatingForAge.
    public static func `default`(forAge age: Int?) -> MaxRating {
        guard let age else { return .all }
        if age < 7 { return .g }
        if age < 10 { return .pg }
        if age < 14 { return .pg13 }
        if age < 17 { return .r }
        return .all
    }

    public var label: String {
        switch self {
        case .g: return "G · Little kids"
        case .pg: return "PG · Family"
        case .pg13: return "PG-13 · Teens"
        case .r: return "R · Adults"
        case .nc17: return "NC-17"
        case .all: return "Everything"
        }
    }

    /// Kids-level caps; used to keep ads off kids' profiles.
    public var isKidSafe: Bool { self == .g || self == .pg }
}
