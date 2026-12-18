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
    private let urlSession: URLSession

    public init(baseURL: URL = APIClient.production, session: SessionToken? = nil, urlSession: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
        self.urlSession = urlSession
    }

    public func withSession(_ session: SessionToken?) -> APIClient {
        APIClient(baseURL: baseURL, session: session, urlSession: urlSession)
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

    public func popularGrid(page: Int = 1, maxRating: MaxRating?) async throws -> [Movie] {
        var query = [URLQueryItem(name: "page", value: String(page))]
        if let maxRating, maxRating != .all { query.append(URLQueryItem(name: "maxRating", value: maxRating.rawValue)) }
        let response: GridResponse = try await send("GET", "/api/movies/popular-grid", query: query)
        return response.movies
    }

    /// AI picks seeded by at least 3 favorites; the server applies the profile's age cap.
    public func recommendations(favorites: [Movie], memberId: Int?) async throws -> RecommendationsResponse {
        struct Pick: Encodable { let title: String; let tmdbId: Int }
        struct Body: Encodable { let moviePicks: [Pick]; let memberId: Int? }
        let body = Body(moviePicks: favorites.map { Pick(title: $0.title, tmdbId: $0.id) }, memberId: memberId)
        return try await send("POST", "/api/movies/for-you", body: body, timeout: 120)
    }

    public func savedPicks() async throws -> SavedPicksResponse {
        try await send("GET", "/api/saved-picks")
    }

    public func save(_ pick: SavedPick) async throws {
        struct Body: Encodable { let id: Int; let title: String; let kind: MediaKind }
        let _: EmptyResponse = try await send("POST", "/api/saved-picks", body: Body(id: pick.id, title: pick.title, kind: pick.kind))
    }

    public func removeSaved(_ pick: SavedPick) async throws {
        struct Body: Encodable { let id: Int; let kind: MediaKind }
        let _: EmptyResponse = try await send("DELETE", "/api/saved-picks", body: Body(id: pick.id, kind: pick.kind))
    }

    public func premium() async throws -> PremiumStatus {
        try await send("GET", "/api/premium")
    }

    /// Permanently deletes the account (App Store requirement).
    public func deleteAccount() async throws {
        struct Body: Encodable { let confirm = "DELETE" }
        let _: EmptyResponse = try await send("DELETE", "/api/account", body: Body())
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
        if authenticated, let session {
            request.setValue("\(session.cookieName)=\(session.token)", forHTTPHeaderField: "Cookie")
        }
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
