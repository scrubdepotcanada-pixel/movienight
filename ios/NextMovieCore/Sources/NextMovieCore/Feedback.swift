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
