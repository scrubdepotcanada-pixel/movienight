import Foundation

/// A TMDB genre; ids and names match the website's GENRE_MAP / TV_GENRE_MAP.
public struct Genre: Codable, Hashable, Identifiable, Sendable {
    public let id: Int
    public let name: String

    public init(id: Int, name: String) {
        self.id = id
        self.name = name
    }

    /// A title's main category for Pick 3: its first TMDB genre that the picker offers
    /// (Home Alone: Comedy, Family → Comedy). Nil when none match.
    public static func primary(of genreIds: [Int]?, kind: MediaKind) -> Genre? {
        let catalog = all(for: kind)
        for id in genreIds ?? [] {
            if let genre = catalog.first(where: { $0.id == id }) { return genre }
        }
        return nil
    }

    public static func all(for kind: MediaKind) -> [Genre] {
        kind == .show ? showGenres : movieGenres
    }

    static let movieGenres: [Genre] = [
        .init(id: 28, name: "Action"), .init(id: 35, name: "Comedy"), .init(id: 18, name: "Drama"),
        .init(id: 27, name: "Horror"), .init(id: 878, name: "Sci-Fi"), .init(id: 10749, name: "Romance"),
        .init(id: 53, name: "Thriller"), .init(id: 16, name: "Animation"), .init(id: 14, name: "Fantasy"),
        .init(id: 99, name: "Documentary"), .init(id: 9648, name: "Mystery"), .init(id: 12, name: "Adventure"),
        .init(id: 10751, name: "Family"),
    ]

    static let showGenres: [Genre] = [
        .init(id: 10759, name: "Action & Adventure"), .init(id: 35, name: "Comedy"), .init(id: 18, name: "Drama"),
        .init(id: 80, name: "Crime"), .init(id: 10765, name: "Sci-Fi & Fantasy"), .init(id: 9648, name: "Mystery"),
        .init(id: 16, name: "Animation"), .init(id: 10751, name: "Family"), .init(id: 99, name: "Documentary"),
        .init(id: 10764, name: "Reality"),
    ]
}

/// Subscription streaming services, with TMDB provider ids (as in src/lib/providers.ts).
public struct StreamingService: Hashable, Identifiable, Sendable {
    public let id: Int
    public let name: String

    public init(id: Int, name: String) {
        self.id = id
        self.name = name
    }

    static let netflix = StreamingService(id: 8, name: "Netflix")
    static let disney = StreamingService(id: 337, name: "Disney+")
    static let hulu = StreamingService(id: 15, name: "Hulu")
    static let max = StreamingService(id: 1899, name: "Max")
    static let prime = StreamingService(id: 9, name: "Prime Video")
    static let peacock = StreamingService(id: 386, name: "Peacock")
    static let paramount = StreamingService(id: 531, name: "Paramount+")
    static let apple = StreamingService(id: 350, name: "Apple TV+")
    static let crave = StreamingService(id: 230, name: "Crave")

    /// Same lists the website offers per country (providersForRegion).
    public static func available(in region: String) -> [StreamingService] {
        if region == "US" { return [netflix, disney, hulu, max, prime, peacock, paramount, apple] }
        let common = [netflix, disney, prime, paramount, apple]
        return region == "CA" ? common + [crave] : common
    }

    public static func names(for ids: [Int], region: String) -> [String] {
        let known = available(in: region) + [crave, hulu, max, peacock]
        return ids.compactMap { id in known.first { $0.id == id }?.name }
    }
}

extension Movie {
    /// True when the title streams on one of the given services (subscription, not rent/buy).
    public func streams(on serviceIds: [Int]) -> Bool {
        guard !serviceIds.isEmpty else { return false }
        return (providers?.flatrate ?? []).contains { provider in serviceIds.contains { provider.matches($0) } }
    }
}

/// Puts titles you can watch tonight on your services first, keeping the server's order otherwise.
public func watchableFirst(_ movies: [Movie], serviceIds: [Int]) -> [Movie] {
    guard !serviceIds.isEmpty else { return movies }
    let indexed = movies.enumerated().map { ($0.offset, $0.element) }
    return indexed.sorted { lhs, rhs in
        let l = lhs.1.streams(on: serviceIds), r = rhs.1.streams(on: serviceIds)
        return l != r ? l : lhs.0 < rhs.0
    }.map(\.1)
}
