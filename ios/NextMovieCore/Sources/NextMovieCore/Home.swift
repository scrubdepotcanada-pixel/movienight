import Foundation

/// Home screen tabs: For you, Movies, TV shows, In theaters.
public enum HomeTab: String, CaseIterable, Identifiable, Sendable {
    case forYou = "for-you", movies, shows, theaters
    public var id: String { rawValue }
    public var label: String {
        switch self {
        case .forYou: return "For you"
        case .movies: return "Movies"
        case .shows: return "TV shows"
        case .theaters: return "In theaters"
        }
    }
}

/// A movie or show on the Home screen.
public struct HomeTitle: Decodable, Hashable, Identifiable, Sendable {
    public let id: Int
    public let kind: MediaKind
    public let title: String
    public let posterPath: String?
    public let backdropPath: String?
    public let releaseDate: String?
    public let genreIds: [Int]
    public let voteAverage: Double?
    public let overview: String?
    public let certification: String?

    public var year: String? { releaseDate.flatMap { $0.count >= 4 ? String($0.prefix(4)) : nil } }

    public func backdropURL(width: Int = 1280) -> URL? {
        backdropPath.flatMap { URL(string: "https://image.tmdb.org/t/p/w\(width)\($0)") }
    }

    /// Genre names known to the app, e.g. ["Sci-Fi", "Adventure"] (English identifiers; the app localizes them).
    public var genres: [Genre] {
        let catalog = kind == .show ? Genre.showGenres : Genre.movieGenres
        return genreIds.compactMap { id in catalog.first { $0.id == id } }
    }

    /// The same title as a `Movie`, for the shared detail and save screens.
    public var movie: Movie {
        Movie(id: id, title: title, posterPath: posterPath, voteAverage: voteAverage, overview: overview,
              releaseDate: releaseDate, certification: certification, genreIds: genreIds)
    }

    public init(id: Int, kind: MediaKind, title: String, posterPath: String? = nil, backdropPath: String? = nil,
                releaseDate: String? = nil, genreIds: [Int] = [], voteAverage: Double? = nil,
                overview: String? = nil, certification: String? = nil) {
        self.id = id; self.kind = kind; self.title = title; self.posterPath = posterPath
        self.backdropPath = backdropPath; self.releaseDate = releaseDate; self.genreIds = genreIds
        self.voteAverage = voteAverage; self.overview = overview; self.certification = certification
    }
}

public struct HomeFeed: Decodable, Sendable {
    public let tab: String
    /// The country the feed was made for, e.g. "CA" (In theaters is that country's now-playing list).
    public let region: String?
    /// In theaters only: the country had too few listings, so the list is new releases worldwide.
    public let worldwide: Bool?
    /// In theaters only: false where nearby theaters and showtimes can't be looked up (show only what's playing).
    public let showtimes: Bool?
    public let pick: HomeTitle?
    public let trending: [HomeTitle]
}
