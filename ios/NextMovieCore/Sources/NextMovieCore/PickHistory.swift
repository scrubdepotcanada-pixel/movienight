import Foundation
import Observation

public enum PickSource: Codable, Hashable, Sendable {
    case favorites([Movie], Genre?)
    case mood(String)
    /// "More like this": the first title is the one tapped, followed by its closest recommendations.
    case like([Movie])

    /// The favorites the recommendations are based on.
    public var favorites: [Movie] {
        switch self {
        case .favorites(let movies, _), .like(let movies): return movies
        case .mood: return []
        }
    }

    public var category: String {
        switch self {
        case .favorites(_, let genre): return genre.map { String($0.id) } ?? "for-you"
        case .like: return "for-you"
        case .mood: return "mood"
        }
    }

    private var key: String {
        switch self {
        case .favorites: return category
        case .like(let movies): return "like:" + String(movies.first?.id ?? 0)
        case .mood(let text): return "mood:" + text.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        }
    }

    func matches(_ other: PickSource) -> Bool { key == other.key }
}

public struct PickSession: Codable, Identifiable, Sendable {
    public let id: UUID
    public let kind: MediaKind
    public let source: PickSource
    public private(set) var movies: [Movie]
    public private(set) var cap: MaxRating
    public private(set) var taste = TasteRanking()
    public private(set) var hasResults: Bool
    public private(set) var refreshedAt = 0
    public var progress: Int { taste.count - refreshedAt }
    public var needsRefresh: Bool { progress >= 5 }
    public var title: String {
        let type = kind == .movie ? "Movies" : "Shows"
        switch source {
        case .favorites(_, let genre): return genre.map { "\($0.name) · \(type)" } ?? "All \(type)"
        case .like(let movies): return "Like \(movies.first?.title ?? "") · \(type)"
        case .mood(let mood): return "\(mood) · \(type)"
        }
    }

    public init(kind: MediaKind, source: PickSource, cap: MaxRating, movies: [Movie] = []) {
        id = UUID()
        self.kind = kind
        self.source = source
        self.cap = cap
        self.movies = movies
        hasResults = !movies.isEmpty
    }

    fileprivate mutating func remove(_ movie: Movie, reaction: Bool?) {
        movies.removeAll { $0.id == movie.id }
        if let reaction { taste.record(movie, liked: reaction) }
    }

    fileprivate mutating func pass(_ movie: Movie) {
        movies.removeAll { $0.id == movie.id }
        taste.pass(movie)
    }

    fileprivate mutating func replace(_ results: [Movie], through: Int, cap: MaxRating) {
        hasResults = true
        movies = results
        self.cap = cap
        // Swipes completed during the request belong to the next batch.
        refreshedAt = through - through % 5
    }
}

/// One file per signed-in account and profile. The first session is the last opened.
@MainActor @Observable
public final class PickHistory {
    public private(set) var sessions: [PickSession] = []
    public private(set) var needsImport = false
    public private(set) var storageError = false
    public private(set) var refreshing = Set<UUID>()
    public private(set) var failed = Set<UUID>()
    public private(set) var pending = [UUID: Set<Int>]()
    private let file: URL

    /// Free profiles keep 2 categories; one rewarded ad a day adds a third for that day. Premium is unlimited.
    public static let freeCategories = 2
    public static func categoryLimit(extraToday: Bool) -> Int { freeCategories + (extraToday ? 1 : 0) }

    /// Whether a new category can be started (continuing a saved one is always allowed).
    /// `extraToday` is today's server-recorded ad unlock for one more category.
    public func canStartCategory(premium: Bool, extraToday: Bool = false) -> Bool {
        premium || sessions.count < Self.categoryLimit(extraToday: extraToday)
    }

    /// Whether opening this kind and source would create a new category.
    public func isNewCategory(kind: MediaKind, source: PickSource) -> Bool {
        find(kind: kind, source: source) == nil
    }

    private static func folder(_ account: String, in directory: URL) -> URL {
        let scope = Data(account.utf8).base64EncodedString().replacingOccurrences(of: "/", with: "_")
        return directory.appendingPathComponent("picks-" + scope, isDirectory: true)
    }

    public static func eraseAccount(_ account: String, directory: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]) {
        try? FileManager.default.removeItem(at: folder(account, in: directory))
    }

    public init(account: String, member: Int, directory: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]) {
        file = Self.folder(account, in: directory).appendingPathComponent("\(member).json")
        if FileManager.default.fileExists(atPath: file.path) {
            do { sessions = try JSONDecoder().decode([PickSession].self, from: Data(contentsOf: file)) }
            catch { storageError = true }
        } else { needsImport = true }
    }

    private func save() {
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(sessions).write(to: file, options: .atomic)
            storageError = false
        } catch { storageError = true }
    }

    public func importOnce(_ previous: [PickSession]) {
        guard needsImport else { return }
        needsImport = false
        sessions = previous
        save()
    }

    public func find(kind: MediaKind, source: PickSource) -> PickSession? {
        sessions.first { $0.kind == kind && $0.source.matches(source) }
    }

    public func open(kind: MediaKind, source: PickSource, cap: MaxRating) {
        let entry = find(kind: kind, source: source) ?? PickSession(kind: kind, source: source, cap: cap)
        sessions.removeAll { $0.id == entry.id }
        sessions.insert(entry, at: 0)
        needsImport = false
        save()
    }

    public func startOver(_ id: UUID) {
        sessions.removeAll { $0.id == id }
        failed.remove(id)
        save()
    }

    public func beginRating(_ id: UUID, movie: Movie) -> Bool {
        guard sessions.contains(where: { $0.id == id && $0.movies.contains(where: { $0.id == movie.id }) }) else { return false }
        return pending[id, default: []].insert(movie.id).inserted
    }

    public func finishRating(_ id: UUID, movie: Movie, liked: Bool?) {
        guard pending[id]?.remove(movie.id) != nil, let liked,
              let kind = sessions.first(where: { $0.id == id })?.kind else { return }
        for i in sessions.indices where sessions[i].kind == kind {
            sessions[i].remove(movie, reaction: sessions[i].id == id ? liked : nil)
        }
        save()
    }

    /// Skips a title in this category only; it isn't rated or sent to the server.
    public func pass(_ id: UUID, movie: Movie) {
        guard pending[id]?.contains(movie.id) != true,
              let i = sessions.firstIndex(where: { $0.id == id }) else { return }
        sessions[i].pass(movie)
        save()
    }

    public func beginRefresh(_ id: UUID) -> PickSession? {
        guard let session = sessions.first(where: { $0.id == id }),
              refreshing.insert(id).inserted else { return nil }
        failed.remove(id)
        return session
    }

    public func finishRefresh(_ snapshot: PickSession, results: [Movie]?, cap: MaxRating) {
        guard refreshing.remove(snapshot.id) != nil,
              let i = sessions.firstIndex(where: { $0.id == snapshot.id }) else { return }
        guard let results, !results.isEmpty else {
            failed.insert(snapshot.id)
            return
        }
        var ids = Set<Int>()
        let fresh = sessions[i].taste.ranked(results, services: []).filter { ids.insert($0.id).inserted }
        guard !fresh.isEmpty else { failed.insert(snapshot.id); return }
        sessions[i].replace(fresh, through: snapshot.taste.count, cap: cap)
        save()
    }

    public func erase() {
        sessions = []
        needsImport = false
        try? FileManager.default.removeItem(at: file)
    }
}
