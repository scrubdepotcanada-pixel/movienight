import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum APIError: Error, Equatable, LocalizedError {
    /// Session missing or expired; the app should show sign-in again.
    case unauthorized
    /// Feature needs Premium (e.g. a third family profile).
    case premiumRequired(String)
    case server(status: Int, message: String)
    case invalidResponse

    public var errorDescription: String? {
        switch self {
        case .unauthorized: return "Please sign in again."
        case .premiumRequired(let message): return message
        case .server(_, let message): return message
        case .invalidResponse: return "Something went wrong. Please try again."
        }
    }
}

/// Talks to the Next Movie website API. The session token is sent as the
/// website's Auth.js session cookie, so every existing route works unchanged.
public struct APIClient: Sendable {
    public static let production = URL(string: "https://www.nextmovie.app")!

    public let baseURL: URL
    public let session: SessionToken?
    /// Website language for titles, overviews and AI reasons ("fa", "es", "fr"); nil means English.
    public let language: String?
    public var region: String?
    private let urlSession: URLSession

    /// Languages the website translates content into (src/lib/locales.ts).
    public static let contentLanguages: Set<String> = ["fa", "es", "fr"]

    /// The content language for the app's current localization, e.g. Bundle.main.preferredLocalizations.
    public static func contentLanguage(for localizations: [String]) -> String? {
        guard let code = localizations.first?.split(separator: "-").first.map(String.init)?.lowercased() else { return nil }
        return contentLanguages.contains(code) ? code : nil
    }

    public init(baseURL: URL = APIClient.production, session: SessionToken? = nil, language: String? = nil,
                urlSession: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
        self.language = language.flatMap { Self.contentLanguages.contains($0) ? $0 : nil }
        self.urlSession = urlSession
    }

    public func withSession(_ session: SessionToken?) -> APIClient {
        APIClient(baseURL: baseURL, session: session, language: language, urlSession: urlSession)
    }

    // MARK: Endpoints

    public func exchangeIdentity(provider: IdentityProvider, identityToken: String, fullName: String?) async throws -> SessionToken {
        struct Body: Encodable { let provider: IdentityProvider; let identityToken: String; let fullName: String? }
        return try await send("POST", "/api/mobile/session",
                              body: Body(provider: provider, identityToken: identityToken, fullName: fullName),
                              authenticated: false)
    }

    public func members() async throws -> [Member] {
        try await send("GET", "/api/members")
    }

    public func addMember(_ member: NewMember) async throws -> Member {
        try await send("POST", "/api/members", body: member)
    }

    public func deleteMember(id: Int) async throws {
        struct Body: Encodable { let memberId: Int }
        struct Confirmation: Decodable { let success: Bool }
        let result: Confirmation = try await send("DELETE", "/api/members", body: Body(memberId: id))
        guard result.success else { throw APIError.invalidResponse }
    }

    static func base(_ kind: MediaKind) -> String { kind == .show ? "/api/shows" : "/api/movies" }

    /// Popular titles to pick favorites from, capped at the profile's rating.
    /// `serviceId` narrows movies to one streaming service (the shows grid doesn't support it).
    public func popularGrid(kind: MediaKind = .movie, page: Int = 1, maxRating: MaxRating?,
                            genre: Genre? = nil, serviceId: Int? = nil) async throws -> [Movie] {
        var query = [URLQueryItem(name: "page", value: String(page))]
        if let genre { query.append(URLQueryItem(name: "genre", value: String(genre.id))) }
        if let maxRating, maxRating != .all { query.append(URLQueryItem(name: "maxRating", value: maxRating.rawValue)) }
        if let serviceId, kind == .movie { query.append(URLQueryItem(name: "providerId", value: String(serviceId))) }
        let response: GridResponse = try await send("GET", Self.base(kind) + "/popular-grid", query: query)
        return response.movies
    }

    public func previousPicks(member: Member) async throws -> [PickSession] {
        struct Entry: Decodable {
            let kind: MediaKind
            let titles: [String]
            let movies: [Movie]
        }
        struct Previous: Decodable { let sessions: [Entry] }
        let result: Previous = try await send("GET", "/api/mobile/picks",
                                              query: [URLQueryItem(name: "memberId", value: String(member.id))])
        return result.sessions.map { entry in
            let favorites = entry.titles.enumerated().map { Movie(id: -1 - $0.offset, title: $0.element) }
            return PickSession(kind: entry.kind, source: .favorites(favorites, nil),
                               cap: member.effectiveMaxRating, movies: entry.movies)
        }
    }

    /// AI picks seeded by at least 3 favorites; the server applies the profile's age cap
    /// and ranks titles on the profile's streaming services higher.
    public func recommendations(kind: MediaKind = .movie, favorites: [Movie], memberId: Int?,
                                genre: Genre? = nil, serviceIds: [Int] = [],
                                refreshOnly: Bool = false, shownIds: [Int] = [],
                                familyCap: MaxRating? = nil, excludeIds: [Int] = [],
                                onEarly: (@Sendable ([Movie]) async -> Void)? = nil) async throws -> RecommendationsResponse {
        struct Pick: Encodable { let title: String; let tmdbId: Int? }
        struct Body: Encodable {
            let guestMaxRating: MaxRating?; let excludeIds: [Int]
            let category: String; let refreshOnly: Bool; let shownIds: [Int]
            let moviePicks: [Pick]; let memberId: Int?; let genreName: String?; let preferredProviderIds: [Int]?
        }
        let body = Body(guestMaxRating: familyCap, excludeIds: excludeIds, category: genre.map { String($0.id) } ?? "for-you", refreshOnly: refreshOnly, shownIds: shownIds,
                        moviePicks: favorites.map { Pick(title: $0.title, tmdbId: $0.id > 0 ? $0.id : nil) }, memberId: memberId,
                        genreName: genre?.name, preferredProviderIds: serviceIds.isEmpty ? nil : serviceIds)
        guard let onEarly else { return try await send("POST", Self.base(kind) + "/for-you", body: body, timeout: 120) }
        // Streamed: early, already-checked picks arrive first, then the full result with the AI picks.
        var request = makeRequest("POST", Self.base(kind) + "/for-you", body: try JSONEncoder().encode(body), timeout: 120)
        request.setValue("application/x-ndjson", forHTTPHeaderField: "Accept")
        return try await streamRecommendations(request, onEarly: onEarly)
    }

    func streamRecommendations(_ request: URLRequest, onEarly: @Sendable ([Movie]) async -> Void) async throws -> RecommendationsResponse {
        #if canImport(FoundationNetworking)
        // Linux (tests only): no byte streaming, so read everything, then handle the events in order.
        let (data, response) = try await urlSession.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else { throw Self.error(status: http.statusCode, data: data) }
        guard http.value(forHTTPHeaderField: "Content-Type")?.contains("x-ndjson") == true else {
            do { return try Self.decoder.decode(RecommendationsResponse.self, from: data) } catch { throw APIError.invalidResponse }
        }
        for line in String(decoding: data, as: UTF8.self).split(separator: "\n") {
            if let result = try await Self.handleStreamLine(String(line), onEarly: onEarly) { return result }
        }
        #else
        let (bytes, response) = try await urlSession.bytes(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            var data = Data()
            for try await byte in bytes { data.append(byte) }
            throw Self.error(status: http.statusCode, data: data)
        }
        // A server that doesn't stream answers with plain JSON.
        if http.value(forHTTPHeaderField: "Content-Type")?.contains("x-ndjson") != true {
            var data = Data()
            for try await byte in bytes { data.append(byte) }
            do { return try Self.decoder.decode(RecommendationsResponse.self, from: data) } catch { throw APIError.invalidResponse }
        }
        for try await line in bytes.lines {
            if let result = try await Self.handleStreamLine(line, onEarly: onEarly) { return result }
        }
        #endif
        throw APIError.invalidResponse
    }

    /// One line of the picks stream: early picks go to `onEarly`; the result is returned; an error throws.
    static func handleStreamLine(_ line: String, onEarly: @Sendable ([Movie]) async -> Void) async throws -> RecommendationsResponse? {
        struct Event: Decodable { let type: String; let data: RecommendationsResponse?; let status: Int? }
        guard !line.isEmpty, let event = try? decoder.decode(Event.self, from: Data(line.utf8)) else { return nil }
        switch event.type {
        case "partial":
            if let movies = event.data?.movies, !movies.isEmpty { await onEarly(movies) }
            return nil
        case "result": return event.data
        case "error": throw error(status: event.status ?? 500, data: Data())
        default: return nil
        }
    }

    /// Picks from a free-text mood ("funny but not dumb") instead of favorites.
    public func moodPicks(mood: String, kind: MediaKind = .movie, memberId: Int?,
                          familyCap: MaxRating? = nil, excludeIds: [Int] = []) async throws -> RecommendationsResponse {
        struct Body: Encodable { let mood: String; let contentType: MediaKind; let memberId: Int?; let guestMaxRating: MaxRating?; let excludeIds: [Int] }
        return try await send("POST", "/api/movies/mood", body: Body(mood: mood, contentType: kind, memberId: memberId, guestMaxRating: familyCap, excludeIds: excludeIds), timeout: 120)
    }

    /// Saves a profile's streaming services (the same field the website uses).
    public func updateServices(memberId: Int, serviceIds: [Int]) async throws {
        struct Body: Encodable { let memberId: Int; let preferredProviders: [Int] }
        let _: EmptyResponse = try await send("PATCH", "/api/members", body: Body(memberId: memberId, preferredProviders: serviceIds))
    }

    /// The streaming country the website detects for this device (defaults to US).
    public func country() async throws -> String {
        let response: GeoResponse = try await send("GET", "/api/geo", authenticated: false)
        return response.country
    }

    /// Title search (up to 8 results). No age cap: this is for looking a title up.
    public func search(_ query: String, kind: MediaKind) async throws -> [Movie] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }
        return try await send("GET", Self.base(kind) + "/search", query: [URLQueryItem(name: "q", value: String(trimmed.prefix(100)))])
    }

    /// Where a title streams, rents or sells in the user's streaming country.
    public func whereToWatch(id: Int, kind: MediaKind) async throws -> WatchProviders {
        let param = kind == .show ? "showId" : "movieId"
        return try await send("GET", Self.base(kind) + "/providers", query: [URLQueryItem(name: param, value: String(id))])
    }

    private var guestKey: String? {
        guard let session, session.cookieName == "guest_family_id" else { return nil }
        return "guest-saves-" + session.user.id
    }

    private func guestPicks(_ key: String) throws -> [SavedPick] {
        guard let data = UserDefaults.standard.data(forKey: key) else { return [] }
        return try JSONDecoder().decode([SavedPick].self, from: data)
    }

    public func savedPicks() async throws -> SavedPicksResponse {
        if let guestKey { return SavedPicksResponse(picks: try guestPicks(guestKey), isPremium: false) }
        return try await send("GET", "/api/saved-picks")
    }

    public func save(_ pick: SavedPick) async throws {
        if let guestKey {
            let prior = try guestPicks(guestKey).filter { $0.id != pick.id || $0.kind != pick.kind }
            UserDefaults.standard.set(try JSONEncoder().encode([pick] + prior), forKey: guestKey)
            return
        }
        struct Body: Encodable { let id: Int; let title: String; let kind: MediaKind }
        let _: EmptyResponse = try await send("POST", "/api/saved-picks", body: Body(id: pick.id, title: pick.title, kind: pick.kind))
    }

    public func removeSaved(_ pick: SavedPick) async throws {
        if let guestKey {
            let prior = try guestPicks(guestKey).filter { $0.id != pick.id || $0.kind != pick.kind }
            UserDefaults.standard.set(try JSONEncoder().encode(prior), forKey: guestKey)
            return
        }
        struct Body: Encodable { let id: Int; let kind: MediaKind }
        let _: EmptyResponse = try await send("DELETE", "/api/saved-picks", body: Body(id: pick.id, kind: pick.kind))
    }

    /// Today's unlocks, or claims one after a rewarded ad: `earned` is a filter, `extraCategory` one more saved category.
    /// Unlocks last until local midnight, once per feature per day.
    /// `mode` is "live" for real ads in App Store builds and "test" for Google's test ads.
    public func rewards(member: Int, sessionID: UUID, earned: PickFilter? = nil, extraCategory: Bool = false,
                        day: String = RewardAccess.today(), mode: String = "test") async throws -> RewardAccess {
        if earned != nil || extraCategory {
            struct Claim: Encodable {
                let memberId: Int
                let sessionId: UUID
                let feature: String
                let day: String
                let mode: String
            }
            return try await send("POST", "/api/mobile/rewards",
                                  body: Claim(memberId: member, sessionId: sessionID,
                                              feature: earned?.rawValue ?? "session", day: day,
                                              mode: mode == "live" ? "live" : "test"))
        }
        return try await send("GET", "/api/mobile/rewards", query: [
            URLQueryItem(name: "memberId", value: String(member)),
            URLQueryItem(name: "sessionId", value: sessionID.uuidString),
            URLQueryItem(name: "day", value: day)
        ])
    }

    public func guestSession() async throws -> SessionToken {
        try await send("POST", "/api/mobile/guest", authenticated: false)
    }

    /// Tonight's pick and a trending row for a Home tab, within `maxRating` (family-safe PG by default).
    /// `seed` (a title the viewer liked) personalizes "For you".
    public func home(tab: HomeTab, maxRating: MaxRating? = nil, seed: (id: Int, kind: MediaKind)? = nil) async throws -> HomeFeed {
        // Language and country are part of the address, so a cached answer never crosses languages.
        var query = [URLQueryItem(name: "tab", value: tab.rawValue),
                     URLQueryItem(name: "lang", value: language ?? "en")]
        if let region { query.append(URLQueryItem(name: "region", value: region)) }
        if let maxRating { query.append(URLQueryItem(name: "maxRating", value: maxRating.rawValue)) }
        if let seed { query.append(URLQueryItem(name: "seed", value: "\(seed.kind.rawValue):\(seed.id)")) }
        return try await send("GET", "/api/home", query: query)
    }

    public func purchaseToken() async throws -> UUID {
        struct Result: Decodable { let token: UUID }
        let value: Result = try await send("GET", "/api/mobile/purchases")
        return value.token
    }

    public func validatePurchase(_ signedTransaction: String) async throws {
        struct Body: Encodable { let signedTransaction: String }
        let _: EmptyResponse = try await send("POST", "/api/mobile/purchases", body: Body(signedTransaction: signedTransaction))
    }

    public struct WeeklyEmail: Decodable, Sendable {
        public let available: Bool
        public let enabled: Bool
    }

    /// The weekly movie email (opt-in). `available` is false for guests, who have no email address.
    public func weeklyEmail() async throws -> WeeklyEmail {
        try await send("GET", "/api/newsletter/preference")
    }

    public func setWeeklyEmail(_ enabled: Bool) async throws {
        struct Body: Encodable { let enabled: Bool }
        let _: EmptyResponse = try await send("PUT", "/api/newsletter/preference", body: Body(enabled: enabled))
    }

    public func setAlerts(_ enabled: Bool) async throws {
        struct Body: Encodable { let enabled: Bool }
        let _: EmptyResponse = try await send("PUT", "/api/saved-picks/alerts", body: Body(enabled: enabled))
    }

    public struct Round: Decodable, Sendable {
        public let sessionId: String
        public let candidates: [Movie]
    }

    public func startRound(_ ids: [Int]) async throws -> Round {
        struct Body: Encodable { let memberIds: [Int] }
        return try await send("POST", "/api/swipe/create", body: Body(memberIds: ids), timeout: 120)
    }

    public func vote(_ session: String, member: Int, movie: Int, yes: Bool) async throws {
        struct Body: Encodable { let sessionId: String; let memberId: Int; let tmdbId: Int; let vote: String }
        let _: EmptyResponse = try await send("POST", "/api/swipe/vote", body: Body(sessionId: session, memberId: member, tmdbId: movie, vote: yes ? "yes" : "no"))
    }

    public func matches(_ session: String) async throws -> [String] {
        struct Match: Decodable { let title: String }
        struct Tally: Decodable { let perfectMatches: [Match] }
        let tally: Tally = try await send("GET", "/api/swipe/results", query: [URLQueryItem(name: "sessionId", value: session)])
        return tally.perfectMatches.map(\.title)
    }

    public func premium(billing: Bool = false) async throws -> PremiumStatus {
        try await send("GET", "/api/premium", query: billing ? [URLQueryItem(name: "billing", value: "1")] : [])
    }

    /// Permanently deletes the account (App Store requirement).
    public func deleteAccount() async throws {
        struct Body: Encodable { let confirm = "DELETE" }
        let _: EmptyResponse = try await send("DELETE", "/api/account", body: Body())
    }

    public func details(for id: Int, kind: MediaKind) async throws -> TitleDetails {
        try await send("GET", Self.base(kind) + "/details",
                       query: [URLQueryItem(name: kind == .movie ? "movieId" : "showId", value: String(id))])
    }

    public func rate(_ movie: Movie, liked: Bool, memberId: Int, kind: MediaKind, category: String) async throws {
        struct Body: Encodable {
            let memberId: Int
            let contentType: MediaKind
            let category: String
            let movie: Title
            struct Title: Encodable {
                let id: Int
                let title: String
                let poster_path: String?
                let vote_average: Double?
                let certification: String?
            }
        }
        let title = Body.Title(id: movie.id, title: movie.title, poster_path: movie.posterPath,
                               vote_average: movie.voteAverage, certification: movie.certification)
        let body = Body(memberId: memberId, contentType: kind, category: category, movie: title)
        // Both endpoints support movies and shows and mark the title as seen.
        let _: EmptyResponse = try await send("POST", liked ? "/api/movies/watched" : "/api/movies/dislike", body: body)
    }


    // MARK: Plumbing

    struct EmptyResponse: Decodable {}

    public static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        decoder.dateDecodingStrategy = .custom { decoder in
            let text = try decoder.singleValueContainer().decode(String.self)
            for options: ISO8601DateFormatter.Options in [[.withInternetDateTime, .withFractionalSeconds], [.withInternetDateTime]] {
                let formatter = ISO8601DateFormatter()
                formatter.formatOptions = options
                if let date = formatter.date(from: text) { return date }
            }
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "Invalid date \(text)"))
        }
        return decoder
    }()

    func makeRequest(_ method: String, _ path: String, query: [URLQueryItem] = [], body: Data? = nil,
                     authenticated: Bool = true, timeout: TimeInterval = 30) -> URLRequest {
        var components = URLComponents(url: baseURL.appendingPathComponent(path), resolvingAgainstBaseURL: false)!
        if !query.isEmpty { components.queryItems = query }
        var request = URLRequest(url: components.url!, timeoutInterval: timeout)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        // Cookies are managed explicitly so stray web cookies never mix with the app session.
        request.httpShouldHandleCookies = false
        var cookies: [String] = []
        if authenticated, let session { cookies.append("\(session.cookieName)=\(session.token)") }
        // Same cookie the website sets for its language switcher.
        if let language { cookies.append("locale=\(language)") }
        if let region, ["US", "CA"].contains(region) { cookies.append("nextmovie_region=" + region) }
        if !cookies.isEmpty { request.setValue(cookies.joined(separator: "; "), forHTTPHeaderField: "Cookie") }
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        return request
    }

    private func send<Response: Decodable>(_ method: String, _ path: String, query: [URLQueryItem] = [],
                                           authenticated: Bool = true, timeout: TimeInterval = 30) async throws -> Response {
        try await perform(makeRequest(method, path, query: query, authenticated: authenticated, timeout: timeout))
    }

    private func send<Response: Decodable, Body: Encodable>(_ method: String, _ path: String, query: [URLQueryItem] = [], body: Body,
                                                             authenticated: Bool = true, timeout: TimeInterval = 30) async throws -> Response {
        let data = try JSONEncoder().encode(body)
        return try await perform(makeRequest(method, path, query: query, body: data, authenticated: authenticated, timeout: timeout))
    }

    private func perform<Response: Decodable>(_ request: URLRequest) async throws -> Response {
        let (data, response) = try await urlSession.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else { throw Self.error(status: http.statusCode, data: data) }
        if Response.self == EmptyResponse.self { return EmptyResponse() as! Response }
        do {
            return try Self.decoder.decode(Response.self, from: data)
        } catch {
            throw APIError.invalidResponse
        }
    }

    static func error(status: Int, data: Data) -> APIError {
        struct Body: Decodable { let error: String?; let message: String? }
        let body = try? JSONDecoder().decode(Body.self, from: data)
        if status == 401 { return .unauthorized }
        if body?.error == "PREMIUM_REQUIRED" { return .premiumRequired(body?.message ?? "This needs Premium.") }
        return .server(status: status, message: body?.error ?? body?.message ?? "Something went wrong (\(status)).")
    }
}
