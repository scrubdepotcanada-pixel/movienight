import Foundation

public struct TitleDetails: Decodable, Sendable {
    public struct Credit: Decodable, Sendable {
        public let name: String
        public let character: String?
    }
    public let originalLanguage: String?
    public let posterPath: String?
    public let releaseDate: String?
    public let certification: String?
    public let voteAverage: Double?
    public let overview: String?
    public let runtime: Int?
    public let seasons: Int?
    public let genres: [String]?
    /// TMDB genre ids (language-independent), e.g. [35, 10751].
    public let genreIds: [Int]?
    /// Shows: where it airs, e.g. ["HBO"]. Used for "coming soon".
    public let networks: [String]?
    /// TMDB status, e.g. "Released", "Post Production", "In Production", "Returning Series".
    public let status: String?
    /// Shows: the next episode's air date (yyyy-MM-dd), if announced.
    public let nextAirDate: String?
    /// Movies playing in theaters now in the viewer's country ("Where to watch" offers nearby theaters).
    public let inTheaters: Bool?

    /// What to say when a title has no streaming, rental or purchase listing in the viewer's country:
    /// coming soon with its date and network, newly released and not listed yet, or nil (not available).
    public func upcomingNote(today: Date = Date()) -> UpcomingNote? {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone(identifier: "UTC")
        formatter.dateFormat = "yyyy-MM-dd"
        let todayString = formatter.string(from: today)
        let where_ = (networks ?? []).prefix(2).joined(separator: ", ")
        if let next = nextAirDate ?? releaseDate, next >= todayString, let day = formatter.date(from: next) {
            return UpcomingNote(kind: .comingSoon, date: day, network: where_.isEmpty ? nil : where_)
        }
        if let released = releaseDate, let day = formatter.date(from: released),
           today.timeIntervalSince(day) <= 30 * 86_400 {
            return UpcomingNote(kind: .notListedYet, date: day, network: where_.isEmpty ? nil : where_)
        }
        return nil
    }
    public let director: String?
    public let cast: [Credit]?
    public let trailerKey: String?

    public var trailerURL: URL? {
        guard let key = trailerKey, key.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil else { return nil }
        return URL(string: "https://www.youtube.com/watch?v=\(key)")
    }
}

extension Movie {
    public func trailerSearch(kind: MediaKind) -> URL {
        var url = URLComponents(string: "https://www.youtube.com/results")!
        let query = [title, year, kind == .show ? "TV series" : "movie", "official trailer"]
            .compactMap { $0 }.joined(separator: " ")
        url.queryItems = [URLQueryItem(name: "search_query", value: query)]
        return url.url!
    }
}

/// Scoped to one saved category. Always start from server order so ties stay stable.
public struct TasteRanking: Codable, Sendable {
    public init() {}
    private var weights: [Int: Int] = [:]
    private var seen = Set<Int>()
    /// Titles skipped without rating. Optional so histories saved before Pass existed still decode.
    private var passed: Set<Int>?
    public var excludedIDs: [Int] { Array(seen.union(passed ?? [])) }
    /// Ratings only; passes don't count toward the next refresh.
    public var count: Int { seen.count }

    /// Not interested: hide it from these picks and future refreshes without affecting taste.
    public mutating func pass(_ movie: Movie) {
        guard !seen.contains(movie.id) else { return }
        passed = (passed ?? []).union([movie.id])
    }

    public mutating func record(_ movie: Movie, liked: Bool) {
        guard seen.insert(movie.id).inserted else { return }
        for genre in Set(movie.genreIds ?? []) {
            weights[genre, default: 0] += liked ? 1 : -1
        }
    }

    public func ranked(_ movies: [Movie], services: [Int]) -> [Movie] {
        func score(_ movie: Movie) -> Int {
            (movie.genreIds ?? []).reduce(0) { $0 + weights[$1, default: 0] }
        }
        let hidden = seen.union(passed ?? [])
        let remaining = movies.filter { !hidden.contains($0.id) }
        return watchableFirst(remaining.sorted { score($0) > score($1) }, serviceIds: services)
    }
}

/// "Coming soon" information for a title with no listings yet.
public struct UpcomingNote: Equatable, Sendable {
    public enum Kind: Sendable { case comingSoon, notListedYet }
    public let kind: Kind
    public let date: Date
    /// Where it airs or streams, e.g. "HBO" (shows only).
    public let network: String?
}

