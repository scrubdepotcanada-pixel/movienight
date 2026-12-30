import Foundation

public enum ResultsAds {
    /// Google's dedicated iOS rewarded demo unit, used only in Debug builds and the simulator.
    public static let testUnit = "ca-app-pub-3940256099942544/1712485313"

    /// The rewarded unit to load: Google's test unit when `useTestAds`, otherwise the configured
    /// AdMob unit. Returns nil (no ad offered) if the configured unit is missing or is a Google test unit.
    public static func rewardedUnit(configured: String?, useTestAds: Bool) -> String? {
        if useTestAds { return testUnit }
        guard let unit = configured?.trimmingCharacters(in: .whitespaces),
              unit.range(of: #"^ca-app-pub-\d+/\d+$"#, options: .regularExpression) != nil,
              !unit.hasPrefix("ca-app-pub-3940256099942544/") else { return nil }
        return unit
    }
    /// Google's iOS adaptive banner demo unit, used only in Debug builds and the simulator.
    public static let bannerTestUnit = "ca-app-pub-3940256099942544/2435281174"

    /// The banner unit to load, with the same rules as `rewardedUnit`: nil (no banner) until a real unit is configured.
    public static func bannerUnit(configured: String?, useTestAds: Bool) -> String? {
        if useTestAds { return bannerTestUnit }
        return rewardedUnit(configured: configured, useTestAds: false)
    }

    public static func eligible(member: Member, status: PremiumStatus?) -> Bool {
        guard let status, !status.isPremium else { return false }
        if member.isWholeFamily { return true }
        guard member.age.map({ $0 >= 18 }) ?? true else { return false }
        return [.r, .nc17, .all].contains(member.effectiveMaxRating)
    }

}

public enum PaidPlan: String, CaseIterable, Identifiable, Sendable {
    case monthly, yearly, lifetime
    public var productID: String { "premium_" + rawValue }
    public var id: String { rawValue }
    public var label: String {
        switch self {
        case .monthly: return "Monthly · US$4.99/month"
        case .yearly: return "Yearly · US$49.99/year"
        case .lifetime: return "Lifetime · US$99.99 once"
        }
    }
}

extension Member {
    public var isWholeFamily: Bool { id == 0 }

    public static func wholeFamily(_ members: [Member]) -> Member {
        let cap: MaxRating = members.contains { $0.effectiveMaxRating == .g || ($0.age ?? 18) < 7 } ? .g : .pg
        return Member(id: 0, name: "Whole Family", avatar: "🏡", maxRating: cap.rawValue,
                      serviceIds: Set(members.flatMap(\.serviceIds)).sorted())
    }
}

public enum PickFilter: String, Codable, CaseIterable, Identifiable, Sendable {
    case runtime, rating, language, person
    public var id: String { rawValue }
    public var label: String {
        switch self {
        case .runtime: return "Runtime"
        case .rating: return "Rating"
        case .language: return "Language"
        case .person: return "Actor / Director"
        }
    }
}

/// Today's rewarded unlocks: one ad unlocks one feature until local midnight, shared with the website.
public struct RewardAccess: Decodable, Sendable {
    public let day: String
    public let unlocked: [PickFilter]
    public let used: [PickFilter]
    /// One more saved category for today, unlocked with an ad.
    public let extraCategory: Bool
    public var current: Bool { day == Self.today() }

    /// The viewer's local calendar date, e.g. "2026-12-22".
    public static func today(_ date: Date = Date(), timeZone: TimeZone = .current) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = timeZone
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    private enum Keys: String, CodingKey { case day, unlocked, used }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: Keys.self)
        day = try container.decode(String.self, forKey: .day)
        let names = try container.decodeIfPresent([String].self, forKey: .unlocked) ?? []
        unlocked = names.compactMap(PickFilter.init(rawValue:))
        extraCategory = names.contains("session")
        used = (try container.decodeIfPresent([String].self, forKey: .used) ?? []).compactMap(PickFilter.init(rawValue:))
    }
}

public struct PickRefinements {
    public init() {}
    public var minutes = 0
    public var minimum = 0
    public var language = ""
    public var person = ""

    public func includes(_ movie: Movie, details: TitleDetails?, access: Set<PickFilter>) -> Bool {
        if access.contains(.rating), minimum > 0, (movie.voteAverage ?? 0) < Double(minimum) { return false }
        if access.contains(.runtime), minutes > 0, (details?.runtime ?? Int.max) > minutes { return false }
        if access.contains(.language), !language.isEmpty, details?.originalLanguage != language { return false }
        if access.contains(.person), !person.isEmpty {
            let names = (details?.cast ?? []).map(\.name) + [details?.director ?? ""]
            if !names.contains(where: { $0.localizedStandardContains(person) }) { return false }
        }
        return true
    }
}
