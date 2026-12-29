import Foundation

// JSON from the Next.js API uses snake_case; decode with APIClient.decoder (convertFromSnakeCase).

public struct Movie: Codable, Hashable, Identifiable, Sendable {
    public let id: Int
    public let title: String
    public let posterPath: String?
    public let voteAverage: Double?
    public let overview: String?
    public let releaseDate: String?
    public let certification: String?
    public let genreIds: [Int]?
    public let reason: String?
    public let providers: WatchProviders?
    /// Where a pick came from: "ai" (matched to this person by the AI), "related" or "catalog".
    public let recommendationSource: String?

    public init(id: Int, title: String, posterPath: String? = nil, voteAverage: Double? = nil, overview: String? = nil,
                releaseDate: String? = nil, certification: String? = nil, genreIds: [Int]? = nil,
                reason: String? = nil, providers: WatchProviders? = nil, recommendationSource: String? = nil) {
        self.id = id
        self.title = title
        self.posterPath = posterPath
        self.voteAverage = voteAverage
        self.overview = overview
        self.releaseDate = releaseDate
        self.certification = certification
        self.genreIds = genreIds
        self.reason = reason
        self.providers = providers
        self.recommendationSource = recommendationSource
    }

    public var year: String? {
        guard let releaseDate, releaseDate.count >= 4 else { return nil }
        return String(releaseDate.prefix(4))
    }

    public func posterURL(width: Int = 342) -> URL? {
        guard let posterPath else { return nil }
        return URL(string: "https://image.tmdb.org/t/p/w\(width)\(posterPath)")
    }

    /// Canonical web page for the movie (shareable, resolves on the website).
    public var webURL: URL {
        URL(string: "https://www.nextmovie.app/movies/\(id)")!
    }
}

public struct WatchProviders: Codable, Hashable, Sendable {
    public let flatrate: [Provider]?
    public let rent: [Provider]?
    public let buy: [Provider]?
    public let link: String?

    public init(flatrate: [Provider]? = nil, rent: [Provider]? = nil, buy: [Provider]? = nil, link: String? = nil) {
        self.flatrate = flatrate
        self.rent = rent
        self.buy = buy
        self.link = link
    }

    /// Short human summary, e.g. "Stream on Netflix, Hulu" or "Rent or buy".
    public var summary: String {
        let streaming = (flatrate ?? []).map(\.providerName)
        if !streaming.isEmpty { return "Stream on " + streaming.prefix(3).joined(separator: ", ") }
        if !(rent ?? []).isEmpty || !(buy ?? []).isEmpty { return "Rent or buy" }
        return "Not streaming in your country"
    }
}

public struct Provider: Codable, Hashable, Sendable {
    public let providerId: Int
    public let providerName: String
    public let logoPath: String?
    /// Equivalent listings the server merged into this one (e.g. Max tiers).
    public let providerIds: [Int]?

    public init(providerId: Int, providerName: String, logoPath: String? = nil, providerIds: [Int]? = nil) {
        self.providerId = providerId
        self.providerName = providerName
        self.logoPath = logoPath
        self.providerIds = providerIds
    }

    /// Same rule as the website's matchesProvider.
    public func matches(_ id: Int) -> Bool {
        providerId == id || (providerIds ?? []).contains(id)
    }
}

public struct Member: Codable, Hashable, Identifiable, Sendable {
    public let id: Int
    public let name: String
    public let avatar: String?
    public let age: Int?
    public let maxRating: String?
    /// JSON array of TMDB provider ids, stored as text by the website (members.preferred_providers).
    public let preferredProviders: String?

    public init(id: Int, name: String, avatar: String? = nil, age: Int? = nil, maxRating: String? = nil, serviceIds: [Int] = []) {
        self.id = id
        self.name = name
        self.avatar = avatar
        self.age = age
        self.maxRating = maxRating
        self.preferredProviders = serviceIds.isEmpty ? nil : "[" + serviceIds.map(String.init).joined(separator: ",") + "]"
    }

    /// The profile's streaming services; synced with the website.
    public var serviceIds: [Int] {
        guard let data = preferredProviders?.data(using: .utf8),
              let ids = try? JSONDecoder().decode([Int].self, from: data) else { return [] }
        return ids
    }

    public func withServices(_ ids: [Int]) -> Member {
        Member(id: id, name: name, avatar: avatar, age: age, maxRating: maxRating, serviceIds: ids)
    }

    /// The cap the server applies: an explicit rating, else the age default.
    public var effectiveMaxRating: MaxRating {
        if let maxRating, let rating = MaxRating(rawValue: maxRating) { return rating }
        return MaxRating.default(forAge: age)
    }
}

public struct NewMember: Encodable, Sendable {
    public let name: String
    public let avatar: String
    public let age: Int?
    public let maxRating: String

    public init(name: String, avatar: String, age: Int?, maxRating: MaxRating) {
        self.name = name
        self.avatar = avatar
        self.age = age
        self.maxRating = maxRating.rawValue
    }
}

public enum MediaKind: String, Codable, Sendable {
    case movie
    case show
}

public struct SavedPick: Codable, Hashable, Identifiable, Sendable {
    public let id: Int
    public let title: String
    public let kind: MediaKind
    public let streamingOn: [String]?

    public init(id: Int, title: String, kind: MediaKind = .movie, streamingOn: [String]? = nil) {
        self.id = id
        self.title = title
        self.kind = kind
        self.streamingOn = streamingOn
    }
}

public struct SavedPicksResponse: Decodable, Sendable {
    public struct Alerts: Decodable, Sendable { public let enabled: Bool; public let regionName: String? }
    public var alerts: Alerts? = nil
    public let picks: [SavedPick]
    public let isPremium: Bool
}

public struct PremiumStatus: Decodable, Sendable {
    public let canManage: Bool?
    public let isPremium: Bool
    public let plan: String?
    public let expiresAt: String?
    public let memberCount: Int?
    public let memberLimit: Int?
}

public struct RecommendationsResponse: Decodable, Sendable {
    public let movies: [Movie]
    public let region: String?

    public init(movies: [Movie], region: String?) {
        self.movies = movies
        self.region = region
    }
}

public struct GridResponse: Decodable, Sendable {
    public let movies: [Movie]
}

public struct GeoResponse: Decodable, Sendable {
    public let country: String
}

/// Result of exchanging a Google/Apple identity token at /api/mobile/session.
public struct SessionToken: Codable, Hashable, Sendable {
    public let token: String
    public let cookieName: String
    public let expiresAt: Date
    public let user: SessionUser

    public init(token: String, cookieName: String, expiresAt: Date, user: SessionUser) {
        self.token = token
        self.cookieName = cookieName
        self.expiresAt = expiresAt
        self.user = user
    }

    public func isExpired(now: Date = Date()) -> Bool { expiresAt <= now }
}

public struct SessionUser: Codable, Hashable, Sendable {
    public let id: String
    public let email: String?
    public let name: String?

    public init(id: String, email: String?, name: String?) {
        self.id = id
        self.email = email
        self.name = name
    }
}

public enum IdentityProvider: String, Codable, Sendable {
    case google
    case apple
}

/// Early picks (checked TMDB titles) arrive before the AI picks; this folds the AI picks in without
/// moving cards someone may already be reading.
public enum EarlyPicks {
    /// The AI's best pick takes the top spot, the other AI picks go after the first `seen` early cards,
    /// early cards keep their order, and the list keeps the final length by dropping early cards from the end.
    public static func merge(early: [Movie], final: [Movie], seen: Int = 2) -> [Movie] {
        let shown = Set(early.map(\.id))
        let newAI = final.filter { $0.recommendationSource == "ai" && !shown.contains($0.id) }
        guard let top = newAI.first else { return Array(early.prefix(max(final.count, 1))) }
        let cut = min(max(seen, 0), early.count)
        var merged = [top] + early[..<cut] + newAI.dropFirst() + early[cut...]
        let aiIDs = Set(newAI.map(\.id))
        let target = max(final.count, newAI.count)
        var index = merged.count - 1
        while merged.count > target, index >= 0 {
            if !aiIDs.contains(merged[index].id) { merged.remove(at: index) }
            index -= 1
        }
        return merged
    }
}

