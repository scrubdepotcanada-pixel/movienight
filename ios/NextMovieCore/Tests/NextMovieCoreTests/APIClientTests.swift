import XCTest
@testable import NextMovieCore
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Intercepts URLSession traffic: records each request and answers with a canned response.
final class StubProtocol: URLProtocol {
    struct Reply { let status: Int; let body: String; var contentType = "application/json" }
    nonisolated(unsafe) static var replies: [String: Reply] = [:]
    nonisolated(unsafe) static var requests: [URLRequest] = []
    nonisolated(unsafe) static var bodies: [Data] = []

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        Self.requests.append(request)
        Self.bodies.append(request.httpBody ?? Self.read(request.httpBodyStream))
        let key = "\(request.httpMethod ?? "GET") \(request.url!.path)"
        let reply = Self.replies[key] ?? Reply(status: 404, body: #"{"error":"no stub for \#(key)"}"#)
        let response = HTTPURLResponse(url: request.url!, statusCode: reply.status, httpVersion: nil,
                                       headerFields: ["Content-Type": reply.contentType])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(reply.body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}

    static func read(_ stream: InputStream?) -> Data {
        guard let stream else { return Data() }
        stream.open(); defer { stream.close() }
        var data = Data()
        var buffer = [UInt8](repeating: 0, count: 4096)
        while stream.hasBytesAvailable {
            let count = stream.read(&buffer, maxLength: buffer.count)
            if count <= 0 { break }
            data.append(buffer, count: count)
        }
        return data
    }
}

final class APIClientTests: XCTestCase {
    var client: APIClient!
    let token = SessionToken(token: "abc.def", cookieName: "__Secure-authjs.session-token",
                             expiresAt: Date().addingTimeInterval(3600),
                             user: SessionUser(id: "g-1", email: "a@example.com", name: "A"))

    override func setUp() {
        StubProtocol.replies = [:]
        StubProtocol.requests = []
        StubProtocol.bodies = []
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubProtocol.self]
        client = APIClient(baseURL: URL(string: "https://example.test")!, session: token, urlSession: URLSession(configuration: config))
    }

    func json(_ index: Int = 0) throws -> [String: Any] {
        try JSONSerialization.jsonObject(with: StubProtocol.bodies[index]) as! [String: Any]
    }

    func testExchangeIdentitySendsNoCookieAndDecodesJSDate() async throws {
        StubProtocol.replies["POST /api/mobile/session"] = .init(status: 200, body: """
        {"token":"tok","cookieName":"__Secure-authjs.session-token","expiresAt":"2027-01-17T18:55:12.345Z",
         "user":{"id":"apple:xyz","email":null,"name":"Kai"}}
        """)
        let session = try await client.withSession(nil).exchangeIdentity(provider: .apple, identityToken: "id-token", fullName: "Kai Lee")
        XCTAssertEqual(session.token, "tok")
        XCTAssertEqual(session.user.id, "apple:xyz")
        XCTAssertEqual(session.expiresAt.timeIntervalSince1970, 1800212112.345, accuracy: 0.01)
        XCTAssertNil(StubProtocol.requests[0].value(forHTTPHeaderField: "Cookie"))
        let body = try json()
        XCTAssertEqual(body["provider"] as? String, "apple")
        XCTAssertEqual(body["identityToken"] as? String, "id-token")
        XCTAssertEqual(body["fullName"] as? String, "Kai Lee")
    }

    func testAuthenticatedRequestsSendSessionCookie() async throws {
        StubProtocol.replies["GET /api/members"] = .init(status: 200, body: """
        [{"id":7,"family_id":"f","name":"Mia","avatar":"🐼","age":8,"max_rating":null,"created_at":"x","preferred_providers":null}]
        """)
        let members = try await client.members()
        XCTAssertEqual(StubProtocol.requests[0].value(forHTTPHeaderField: "Cookie"), "__Secure-authjs.session-token=abc.def")
        XCTAssertEqual(members.first?.name, "Mia")
        XCTAssertEqual(members.first?.effectiveMaxRating, .pg, "age 8 defaults to PG like the website")
    }

    func testRecommendationsBodyAndDecoding() async throws {
        StubProtocol.replies["POST /api/movies/for-you"] = .init(status: 200, body: """
        {"movies":[{"id":14160,"title":"Up","poster_path":"/up.jpg","vote_average":8.0,"overview":"Balloons",
          "release_date":"2009-05-28","certification":"PG","genre_ids":[16,10751],"reason":"As in Coco, family ties shape the story.",
          "recommendationSource":"ai","providers":{"flatrate":[{"provider_id":337,"provider_name":"Disney Plus","logo_path":"/d.png"}],"rent":[],"buy":[]}}],
         "extraPickCount":0,"previews":[],"alternatives":[],"region":"US","context":{}}
        """)
        let favorites = [Movie(id: 1, title: "Inside Out"), Movie(id: 14160, title: "Up"), Movie(id: 354912, title: "Coco")]
        let result = try await client.recommendations(favorites: favorites, memberId: 7)
        let body = try json()
        XCTAssertEqual(body["memberId"] as? Int, 7)
        let picks = body["moviePicks"] as! [[String: Any]]
        XCTAssertEqual(picks.map { $0["tmdbId"] as? Int }, [1, 14160, 354912])
        XCTAssertEqual(StubProtocol.requests[0].timeoutInterval, 120)
        let up = try XCTUnwrap(result.movies.first)
        XCTAssertEqual(up.year, "2009")
        XCTAssertEqual(up.posterURL()?.absoluteString, "https://image.tmdb.org/t/p/w342/up.jpg")
        XCTAssertEqual(up.providers?.summary, "Stream on Disney Plus")
        XCTAssertEqual(up.webURL.absoluteString, "https://www.nextmovie.app/movies/14160")
    }

    func testPopularGridSkipsAllRating() async throws {
        StubProtocol.replies["GET /api/movies/popular-grid"] = .init(status: 200, body: #"{"movies":[]}"#)
        _ = try await client.popularGrid(maxRating: .pg)
        _ = try await client.popularGrid(maxRating: .all)
        XCTAssertEqual(StubProtocol.requests[0].url?.query, "page=1&maxRating=PG")
        XCTAssertEqual(StubProtocol.requests[1].url?.query, "page=1")
    }

    func testErrorMapping() async {
        StubProtocol.replies["GET /api/saved-picks"] = .init(status: 401, body: #"{"error":"Sign in to view saved picks."}"#)
        StubProtocol.replies["POST /api/members"] = .init(status: 403, body: #"{"error":"PREMIUM_REQUIRED","message":"Upgrade to add more family members","limit":2}"#)
        StubProtocol.replies["DELETE /api/account"] = .init(status: 500, body: #"{"error":"Couldn't delete your account."}"#)
        await XCTAssertThrowsAsync(try await client.savedPicks(), .unauthorized)
        await XCTAssertThrowsAsync(try await client.addMember(NewMember(name: "Zed", avatar: "🐸", age: nil, maxRating: .all)),
                                   .premiumRequired("Upgrade to add more family members"))
        await XCTAssertThrowsAsync(try await client.deleteAccount(), .server(status: 500, message: "Couldn't delete your account."))
    }

    func testDeleteAccountAndSavedPickBodies() async throws {
        StubProtocol.replies["DELETE /api/account"] = .init(status: 200, body: #"{"deleted":true}"#)
        StubProtocol.replies["DELETE /api/saved-picks"] = .init(status: 200, body: #"{"removed":true}"#)
        StubProtocol.replies["POST /api/saved-picks"] = .init(status: 200, body: #"{"saved":true}"#)
        try await client.deleteAccount()
        try await client.removeSaved(SavedPick(id: 12, title: "Finding Nemo"))
        try await client.save(SavedPick(id: 12, title: "Finding Nemo"))
        XCTAssertEqual(try json(0)["confirm"] as? String, "DELETE")
        XCTAssertEqual(try json(1)["id"] as? Int, 12)
        XCTAssertEqual(try json(1)["kind"] as? String, "movie")
        XCTAssertEqual(try json(2)["title"] as? String, "Finding Nemo")
    }

    func testSavedPicksDecoding() async throws {
        StubProtocol.replies["GET /api/saved-picks"] = .init(status: 200, body: """
        {"picks":[{"id":14160,"title":"Up","kind":"movie","streamingOn":["Disney Plus"]}],"isPremium":false,
         "alerts":{"enabled":false,"region":null,"regionName":null,"services":[]}}
        """)
        let saved = try await client.savedPicks()
        XCTAssertEqual(saved.picks.first?.streamingOn, ["Disney Plus"])
        XCTAssertFalse(saved.isPremium)
    }
}

final class MaxRatingTests: XCTestCase {
    func testAgeDefaultsMatchWebsite() {
        XCTAssertEqual(MaxRating.default(forAge: nil), .all)
        XCTAssertEqual(MaxRating.default(forAge: 5), .g)
        XCTAssertEqual(MaxRating.default(forAge: 7), .pg)
        XCTAssertEqual(MaxRating.default(forAge: 12), .pg13)
        XCTAssertEqual(MaxRating.default(forAge: 16), .r)
        XCTAssertEqual(MaxRating.default(forAge: 40), .all)
        XCTAssertTrue(MaxRating.pg.isKidSafe)
        XCTAssertFalse(MaxRating.pg13.isKidSafe)
    }

    func testExplicitRatingBeatsAge() {
        XCTAssertEqual(Member(id: 1, name: "x", age: 40, maxRating: "PG").effectiveMaxRating, .pg)
    }
}

func XCTAssertThrowsAsync<T>(_ expression: @autoclosure () async throws -> T, _ expected: APIError,
                             file: StaticString = #filePath, line: UInt = #line) async {
    do {
        _ = try await expression()
        XCTFail("Expected \(expected), got success", file: file, line: line)
    } catch let error as APIError {
        XCTAssertEqual(error, expected, file: file, line: line)
    } catch {
        XCTFail("Expected \(expected), got \(error)", file: file, line: line)
    }
}

final class FiltersTests: XCTestCase {
    var client: APIClient!

    override func setUp() {
        StubProtocol.replies = [:]
        StubProtocol.requests = []
        StubProtocol.bodies = []
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubProtocol.self]
        client = APIClient(baseURL: URL(string: "https://example.test")!, urlSession: URLSession(configuration: config))
    }

    func body(_ i: Int) throws -> [String: Any] {
        try JSONSerialization.jsonObject(with: StubProtocol.bodies[i]) as! [String: Any]
    }

    func testGridGenreServiceAndShowsRouting() async throws {
        StubProtocol.replies["GET /api/movies/popular-grid"] = .init(status: 200, body: #"{"movies":[]}"#)
        StubProtocol.replies["GET /api/shows/popular-grid"] = .init(status: 200, body: #"{"movies":[]}"#)
        let comedy = Genre.all(for: .movie).first { $0.name == "Comedy" }!
        _ = try await client.popularGrid(kind: .movie, maxRating: .pg, genre: comedy, serviceId: 8)
        _ = try await client.popularGrid(kind: .show, maxRating: .pg, genre: comedy, serviceId: 8)
        XCTAssertEqual(StubProtocol.requests[0].url?.query, "page=1&genre=35&maxRating=PG&providerId=8")
        XCTAssertEqual(StubProtocol.requests[1].url?.path, "/api/shows/popular-grid")
        XCTAssertEqual(StubProtocol.requests[1].url?.query, "page=1&genre=35&maxRating=PG", "shows grid has no service filter")
    }

    func testRecommendationsSendGenreNameAndServices() async throws {
        StubProtocol.replies["POST /api/shows/for-you"] = .init(status: 200, body: #"{"movies":[]}"#)
        let crime = Genre.all(for: .show).first { $0.id == 80 }!
        _ = try await client.recommendations(kind: .show, favorites: [Movie(id: 1, title: "Bluey")], memberId: 3,
                                             genre: crime, serviceIds: [8, 15])
        let b = try body(0)
        XCTAssertEqual(StubProtocol.requests[0].url?.path, "/api/shows/for-you")
        XCTAssertEqual(b["genreName"] as? String, "Crime")
        XCTAssertEqual(b["preferredProviderIds"] as? [Int], [8, 15])
    }

    func testMoodAndServicesBodies() async throws {
        StubProtocol.replies["POST /api/movies/mood"] = .init(status: 200, body: #"{"movies":[]}"#)
        StubProtocol.replies["PATCH /api/members"] = .init(status: 200, body: #"{"success":true}"#)
        StubProtocol.replies["GET /api/geo"] = .init(status: 200, body: #"{"country":"CA"}"#)
        _ = try await client.moodPicks(mood: "cozy rainy day", kind: .show, memberId: 4)
        try await client.updateServices(memberId: 4, serviceIds: [8, 230])
        let country = try await client.country()
        XCTAssertEqual(try body(0)["mood"] as? String, "cozy rainy day")
        XCTAssertEqual(try body(0)["contentType"] as? String, "show")
        XCTAssertEqual(try body(1)["preferredProviders"] as? [Int], [8, 230])
        XCTAssertEqual(country, "CA")
    }

    func testMemberServicesRoundTrip() throws {
        let json = #"{"id":4,"name":"Sam","avatar":"🦊","age":null,"max_rating":"PG","preferred_providers":"[8,15]"}"#
        let member = try APIClient.decoder.decode(Member.self, from: Data(json.utf8))
        XCTAssertEqual(member.serviceIds, [8, 15])
        XCTAssertEqual(member.withServices([337]).serviceIds, [337])
        XCTAssertEqual(member.withServices([]).serviceIds, [])
    }

    func testWatchableFirstUsesMergedProviderIds() {
        let onMax = Movie(id: 1, title: "A", providers: WatchProviders(flatrate: [Provider(providerId: 384, providerName: "HBO Max", providerIds: [384, 1899])]))
        let elsewhere = Movie(id: 2, title: "B", providers: WatchProviders(flatrate: [Provider(providerId: 8, providerName: "Netflix")]))
        let rentOnly = Movie(id: 3, title: "C", providers: WatchProviders(rent: [Provider(providerId: 1899, providerName: "Max")]))
        XCTAssertEqual(watchableFirst([elsewhere, rentOnly, onMax], serviceIds: [1899]).map(\.id), [1, 2, 3])
        XCTAssertEqual(watchableFirst([elsewhere, onMax], serviceIds: []).map(\.id), [2, 1], "no services keeps server order")
    }

    func testServicesPerCountryMatchWebsite() {
        XCTAssertEqual(StreamingService.available(in: "US").count, 8)
        XCTAssertTrue(StreamingService.available(in: "CA").contains { $0.name == "Crave" })
        XCTAssertFalse(StreamingService.available(in: "GB").contains { $0.name == "Hulu" })
        XCTAssertEqual(StreamingService.names(for: [8, 230], region: "US"), ["Netflix", "Crave"])
    }
}

extension APIClientTests {
    func testMovieAndShowReactions() async throws {
        for path in ["watched", "dislike"] {
            StubProtocol.replies["POST /api/movies/\(path)"] = .init(status: 200, body: #"{"ok":true}"#)
        }
        let film = Movie(id: 12, title: "Finding Nemo", posterPath: "/a.jpg", voteAverage: 8)
        try await client.rate(film, liked: true, memberId: 42, kind: .movie, category: "for-you")
        try await client.rate(Movie(id: 17, title: "Series"), liked: false, memberId: 42, kind: .show, category: "mood")
        XCTAssertEqual(StubProtocol.requests.map { $0.url!.path }, ["/api/movies/watched", "/api/movies/dislike"])
        XCTAssertEqual(try json()["memberId"] as? Int, 42)
        XCTAssertEqual(try json()["contentType"] as? String, "movie")
        XCTAssertEqual((try json()["movie"] as? [String: Any])?["poster_path"] as? String, "/a.jpg")
        XCTAssertEqual(try json(1)["contentType"] as? String, "show")
        XCTAssertEqual(try json(1)["category"] as? String, "mood")
    }

    func testRatingFailurePropagates() async {
        StubProtocol.replies["POST /api/movies/watched"] = .init(status: 500, body: "{}")
        do {
            try await client.rate(Movie(id: 1, title: "A"), liked: true, memberId: 2, kind: .movie, category: "mood")
            XCTFail("Failed writes must not acknowledge a rating")
        } catch { XCTAssertTrue(error is APIError) }
    }

    func testDetailsAndTrailer() async throws {
        StubProtocol.replies["GET /api/movies/details"] = .init(status: 200, body: """
        {"overview":"A story","runtime":89,"cast":[{"name":"Actor"}],"trailerKey":"Abc-DEF_123"}
        """)
        StubProtocol.replies["GET /api/shows/details"] = .init(status: 200, body: #"{"seasons":3,"trailerKey":"../bad"}"#)
        let film = try await client.details(for: 82, kind: .movie)
        let show = try await client.details(for: 93, kind: .show)
        XCTAssertEqual(StubProtocol.requests.map { $0.url!.query! }, ["movieId=82", "showId=93"])
        XCTAssertEqual(film.trailerURL?.absoluteString, "https://www.youtube.com/watch?v=Abc-DEF_123")
        XCTAssertEqual(film.cast?.first?.name, "Actor")
        XCTAssertEqual(show.seasons, 3)
        XCTAssertNil(show.trailerURL)
        let search = Movie(id: 1, title: "A & B", releaseDate: "2021-01-01").trailerSearch(kind: .show)
        XCTAssertEqual(URLComponents(url: search, resolvingAgainstBaseURL: false)?.queryItems?.first?.value,
                       "A & B 2021 TV series official trailer")
    }

    func testTasteUpdatesAfterEachSwipeWithoutDroppingServicePriority() {
        var taste = TasteRanking()
        let onService = WatchProviders(flatrate: [Provider(providerId: 8, providerName: "Netflix")])
        let titles = [
            Movie(id: 1, title: "First", genreIds: [1]),
            Movie(id: 2, title: "Second", genreIds: [2]),
            Movie(id: 3, title: "Third", genreIds: [3]),
            Movie(id: 4, title: "Fourth", genreIds: [1]),
            Movie(id: 5, title: "Fifth", genreIds: [2]),
            Movie(id: 6, title: "Sixth", providers: onService)
        ]
        taste.record(titles[0], liked: true)
        XCTAssertEqual(taste.ranked(titles, services: [8]).map(\.id), [6,4,2,3,5])
        taste.record(titles[1], liked: false)
        taste.record(titles[1], liked: false)
        XCTAssertEqual(taste.count, 2)
        XCTAssertEqual(taste.ranked(titles, services: [8]).map(\.id), [6,4,3,5])
    }
}

extension APIClientTests {
    func testLegacyPicksAndRefreshRequest() async throws {
        StubProtocol.replies["GET /api/mobile/picks"] = .init(status: 200, body: """
        {"sessions":[{"kind":"movie","titles":["A","B","C"],"movies":[{"id":42,"title":"Pick"}]}]}
        """)
        let entries = try await client.previousPicks(member: Member(id: 7, name: "Oreo"))
        guard case let .favorites(films, _) = entries.first?.source else { return XCTFail("Missing favorites") }
        XCTAssertEqual(films.map(\.title), ["A","B","C"])
        XCTAssertEqual(entries.first?.movies.first?.id, 42)
        StubProtocol.replies["POST /api/movies/for-you"] = .init(status: 200, body: #"{"movies":[]}"#)
        _ = try await client.recommendations(favorites: films, memberId: 7, genre: Genre(id: 35, name: "Comedy"),
                                             serviceIds: [8], refreshOnly: true, shownIds: [42])
        let body = try json(1)
        XCTAssertEqual(body["category"] as? String, "35")
        XCTAssertEqual(body["refreshOnly"] as? Bool, true)
        XCTAssertEqual(body["shownIds"] as? [Int], [42])
        XCTAssertNil((body["moviePicks"] as? [[String: Any]])?.first?["tmdbId"])
    }
}

extension APIClientTests {
    func testDeleteProfileRequiresConfirmationFromServer() async throws {
        let route = "DELETE /api/members"
        StubProtocol.replies[route] = .init(status: 200, body: #"{"success":true}"#)
        try await client.deleteMember(id: 7)
        XCTAssertEqual(try json()["memberId"] as? Int, 7)
        XCTAssertNotNil(StubProtocol.requests.first?.value(forHTTPHeaderField: "Cookie"))
        for reply in [StubProtocol.Reply(status: 404, body: "{}"), .init(status: 200, body: #"{"success":false}"#)] {
            StubProtocol.replies[route] = reply
            do {
                try await client.deleteMember(id: 7)
                XCTFail("Unconfirmed deletion should fail")
            } catch { XCTAssertTrue(error is APIError) }
        }
    }

    func testSavedDetailsWithSameMovieAndShowId() async throws {
        StubProtocol.replies["GET /api/movies/details"] = .init(status: 200, body: """
        {"poster_path":"/film.jpg","release_date":"2020-05-01","certification":"PG","vote_average":7.2}
        """)
        StubProtocol.replies["GET /api/shows/details"] = .init(status: 200, body: """
        {"poster_path":"/show.jpg","release_date":"2017-01-01","seasons":4,"overview":"TV"}
        """)
        let film = try await client.details(for: 10, kind: .movie)
        let show = try await client.details(for: 10, kind: .show)
        XCTAssertEqual(film.certification, "PG")
        XCTAssertEqual(film.voteAverage, 7.2)
        XCTAssertEqual(show.posterPath, "/show.jpg")
        XCTAssertEqual(show.releaseDate, "2017-01-01")
        XCTAssertEqual(show.seasons, 4)
    }
}

extension APIClientTests {
    func testAdvertisingRequiresEligibleFreeResults() throws {
        let free = try APIClient.decoder.decode(PremiumStatus.self, from: Data(#"{"isPremium":false}"#.utf8))
        let paid = try APIClient.decoder.decode(PremiumStatus.self, from: Data(#"{"isPremium":true}"#.utf8))
        let adult = Member(id: 42, name: "Test", age: 24)
        XCTAssertTrue(ResultsAds.eligible(member: adult, status: free))
        XCTAssertFalse(ResultsAds.eligible(member: adult, status: paid))
        XCTAssertFalse(ResultsAds.eligible(member: adult, status: nil))
        XCTAssertTrue(ResultsAds.eligible(member: .wholeFamily([]), status: free))
        XCTAssertFalse(ResultsAds.eligible(member: .wholeFamily([]), status: paid))
        XCTAssertFalse(ResultsAds.eligible(member: Member(id: 1, name: "Kid", age: 12, maxRating: "ALL"), status: free))
        XCTAssertFalse(ResultsAds.eligible(member: Member(id: 1, name: "Family", maxRating: "PG"), status: free))
    }

    func testIndividualFilterClaimsAndAccess() async throws {
        let session = UUID()
        let path = "/api/mobile/rewards"
        let response = #"{"day":"2026-12-20","used":[],"unlocked":["rating","session","future-feature"]}"#
        StubProtocol.replies["GET " + path] = .init(status: 200, body: response)
        StubProtocol.replies["POST " + path] = .init(status: 200, body: response)
        let access = try await client.rewards(member: 0, sessionID: session, day: "2026-12-20")
        XCTAssertEqual(access.unlocked, [.rating])
        XCTAssertTrue(access.extraCategory)
        XCTAssertTrue(access.used.isEmpty)
        XCTAssertEqual(StubProtocol.requests.last?.url?.query?.contains("day=2026-12-20"), true)
        for (index, feature) in PickFilter.allCases.enumerated() {
            _ = try await client.rewards(member: 0, sessionID: session, earned: feature, day: "2026-12-20")
            let claim = try json(index + 1)
            XCTAssertEqual(claim["feature"] as? String, feature.rawValue)
            XCTAssertEqual(claim["day"] as? String, "2026-12-20")
            XCTAssertEqual(claim["mode"] as? String, "test")
        }
        _ = try await client.rewards(member: 0, sessionID: session, extraCategory: true, day: "2026-12-20")
        XCTAssertEqual(try json(PickFilter.allCases.count + 1)["feature"] as? String, "session")
        // Local midnight: the same instant is a different day in Tokyo and Los Angeles.
        let instant = Date(timeIntervalSince1970: 1_798_000_000)
        XCTAssertNotEqual(RewardAccess.today(instant, timeZone: TimeZone(identifier: "Asia/Tokyo")!),
                          RewardAccess.today(instant, timeZone: TimeZone(identifier: "America/Los_Angeles")!))
        let details = try APIClient.decoder.decode(TitleDetails.self, from: Data(
            #"{"runtime":106,"director":"Mira Nair","original_language":"hi"}"#.utf8))
        var filters = PickRefinements()
        let film = Movie(id: 1, title: "Test", voteAverage: 7.5)
        filters.minutes = 90
        filters.minimum = 8
        filters.language = "en"
        filters.person = "Other"
        XCTAssertTrue(filters.includes(film, details: details, access: []))
        for feature in PickFilter.allCases {
            XCTAssertFalse(filters.includes(film, details: details, access: [feature]))
        }
        filters.minutes = 120
        filters.minimum = 7
        filters.language = "hi"
        filters.person = "nair"
        XCTAssertTrue(filters.includes(film, details: details, access: Set(PickFilter.allCases)))
        XCTAssertEqual(Member.wholeFamily([Member(id: 1, name: "Kid", age: 5)]).effectiveMaxRating, .g)
    }

    func testAppleProductIdentifiers() {
        XCTAssertEqual(PaidPlan.allCases.map(\.productID), ["premium_monthly", "premium_yearly", "premium_lifetime"])
    }
}

final class LanguageTests: XCTestCase {
    func testContentLanguageFromLocalization() {
        XCTAssertEqual(APIClient.contentLanguage(for: ["fa"]), "fa")
        XCTAssertEqual(APIClient.contentLanguage(for: ["es-MX", "en"]), "es")
        XCTAssertEqual(APIClient.contentLanguage(for: ["fr-CA"]), "fr")
        XCTAssertNil(APIClient.contentLanguage(for: ["en"]))
        XCTAssertNil(APIClient.contentLanguage(for: ["de"]), "only languages the website translates")
        XCTAssertNil(APIClient.contentLanguage(for: []))
    }

    func testLocaleCookieSentWithAndWithoutSession() {
        let session = SessionToken(token: "t", cookieName: "authjs.session-token", expiresAt: Date().addingTimeInterval(60),
                                   user: SessionUser(id: "u", email: nil, name: nil))
        let fa = APIClient(baseURL: URL(string: "https://example.test")!, session: session, language: "fa")
        XCTAssertEqual(fa.makeRequest("GET", "/api/members").value(forHTTPHeaderField: "Cookie"),
                       "authjs.session-token=t; locale=fa")
        XCTAssertEqual(fa.makeRequest("GET", "/api/geo", authenticated: false).value(forHTTPHeaderField: "Cookie"), "locale=fa")
        XCTAssertEqual(fa.withSession(nil).language, "fa", "language survives session changes")
        let english = APIClient(baseURL: URL(string: "https://example.test")!, session: session, language: "en")
        XCTAssertEqual(english.makeRequest("GET", "/api/members").value(forHTTPHeaderField: "Cookie"), "authjs.session-token=t")
        XCTAssertNil(APIClient(baseURL: URL(string: "https://example.test")!).makeRequest("GET", "/x").value(forHTTPHeaderField: "Cookie"))
    }
}

final class SearchTests: XCTestCase {
    var client: APIClient!

    override func setUp() {
        StubProtocol.replies = [:]
        StubProtocol.requests = []
        StubProtocol.bodies = []
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubProtocol.self]
        client = APIClient(baseURL: URL(string: "https://example.test")!, urlSession: URLSession(configuration: config))
    }

    func testSearchMoviesAndShows() async throws {
        StubProtocol.replies["GET /api/movies/search"] = .init(status: 200, body: """
        [{"id":14160,"title":"Up","poster_path":"/up.jpg","vote_average":8.0,"release_date":"2009-05-28","certification":"PG","overview":"x"}]
        """)
        StubProtocol.replies["GET /api/shows/search"] = .init(status: 200, body: #"[{"id":82728,"title":"Bluey","release_date":"2018-10-01"}]"#)
        let movies = try await client.search("  Up & Away ", kind: .movie)
        let shows = try await client.search("Bluey", kind: .show)
        XCTAssertEqual(movies.first?.title, "Up")
        XCTAssertEqual(shows.first?.year, "2018")
        let url = try XCTUnwrap(StubProtocol.requests[0].url)
        XCTAssertEqual(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first?.value, "Up & Away", "trimmed and encoded")
        XCTAssertEqual(StubProtocol.requests[1].url?.path, "/api/shows/search")
        let empty = try await client.search("   ", kind: .movie)
        XCTAssertTrue(empty.isEmpty)
        XCTAssertEqual(StubProtocol.requests.count, 2, "blank query makes no request")
    }

    func testWhereToWatchUsesTheRightParameter() async throws {
        StubProtocol.replies["GET /api/movies/providers"] = .init(status: 200, body: """
        {"flatrate":[{"provider_id":337,"provider_name":"Disney Plus","logo_path":"/d.png"}],"rent":[],"buy":[{"provider_id":2,"provider_name":"Apple TV","logo_path":"/a.png"}]}
        """)
        StubProtocol.replies["GET /api/shows/providers"] = .init(status: 200, body: "{}")
        let up = try await client.whereToWatch(id: 14160, kind: .movie)
        let bluey = try await client.whereToWatch(id: 82728, kind: .show)
        XCTAssertEqual(StubProtocol.requests[0].url?.query, "movieId=14160")
        XCTAssertEqual(StubProtocol.requests[1].url?.query, "showId=82728")
        XCTAssertEqual(up.flatrate?.first?.providerName, "Disney Plus")
        XCTAssertEqual(up.buy?.count, 1)
        XCTAssertNil(bluey.flatrate, "not available anywhere decodes as empty")
    }
}

extension APIClientTests {
    func testGuestPicksSurviveReloadAndStayLocal() async throws {
        let id = "guest_" + UUID().uuidString
        defer { UserDefaults.standard.removeObject(forKey: "guest-saves-" + id) }
        let guest = SessionToken(token: id, cookieName: "guest_family_id", expiresAt: .distantFuture,
                                 user: SessionUser(id: id, email: nil, name: "Guest"))
        let first = client.withSession(guest)
        let pick = SavedPick(id: 354912, title: "Coco")
        try await first.save(pick)
        try await first.save(pick)
        let restored = client.withSession(guest)
        let saved = try await restored.savedPicks()
        XCTAssertEqual(saved.picks, [pick])
        try await restored.removeSaved(pick)
        let empty = try await first.savedPicks()
        XCTAssertTrue(empty.picks.isEmpty)
        XCTAssertTrue(StubProtocol.requests.isEmpty)
    }

    func testStoreKitValidationOnlySendsSignedTransaction() async throws {
        let path = "/api/mobile/purchases"
        let token = UUID()
        StubProtocol.replies["GET " + path] = .init(status: 200, body: "{\"token\":\"\(token.uuidString)\"}")
        StubProtocol.replies["POST " + path] = .init(status: 200, body: "{}")
        let received = try await client.purchaseToken()
        XCTAssertEqual(received, token)
        try await client.validatePurchase("test.signed.transaction")
        XCTAssertEqual(try json(1) as? [String: String], ["signedTransaction": "test.signed.transaction"])
    }

    func testFamilyVoteAndAlertRequests() async throws {
        StubProtocol.replies["POST /api/swipe/create"] = .init(status: 200, body: #"{"sessionId":"s","candidates":[{"id":3,"title":"Movie"}]}"#)
        StubProtocol.replies["POST /api/swipe/vote"] = .init(status: 200, body: "{}")
        StubProtocol.replies["GET /api/swipe/results"] = .init(status: 200, body: #"{"perfectMatches":[{"title":"Movie"}]}"#)
        StubProtocol.replies["PUT /api/saved-picks/alerts"] = .init(status: 200, body: "{}")
        let round = try await client.startRound([1,2])
        XCTAssertEqual(round.candidates.first?.id, 3)
        try await client.vote(round.sessionId, member: 1, movie: 3, yes: true)
        XCTAssertEqual(try json(1)["vote"] as? String, "yes")
        let matches = try await client.matches(round.sessionId)
        XCTAssertEqual(matches, ["Movie"])
        var canadian = client!
        canadian.region = "CA"
        try await canadian.setAlerts(true)
        XCTAssertTrue(StubProtocol.requests.last?.value(forHTTPHeaderField: "Cookie")?.contains("nextmovie_region=CA") == true)
        XCTAssertEqual(try json(3)["enabled"] as? Bool, true)
    }
}

final class RewardedUnitTests: XCTestCase {
    func testRealUnitInAppStoreBuildsTestUnitInDebug() {
        let real = "ca-app-pub-7449494514130870/8479594851"
        XCTAssertEqual(ResultsAds.rewardedUnit(configured: real, useTestAds: true), ResultsAds.testUnit)
        XCTAssertEqual(ResultsAds.rewardedUnit(configured: real, useTestAds: false), real)
        // Never ship Google's test unit, an unset build setting or a malformed value as a live unit.
        XCTAssertNil(ResultsAds.rewardedUnit(configured: ResultsAds.testUnit, useTestAds: false))
        XCTAssertNil(ResultsAds.rewardedUnit(configured: "$(ADMOB_REWARDED_UNIT)", useTestAds: false))
        XCTAssertNil(ResultsAds.rewardedUnit(configured: nil, useTestAds: false))
        XCTAssertEqual(ResultsAds.bannerUnit(configured: nil, useTestAds: true), ResultsAds.bannerTestUnit)
        XCTAssertEqual(ResultsAds.bannerUnit(configured: real, useTestAds: false), real)
        XCTAssertNil(ResultsAds.bannerUnit(configured: "", useTestAds: false))
        XCTAssertNil(ResultsAds.bannerUnit(configured: ResultsAds.bannerTestUnit, useTestAds: false))
        XCTAssertNil(ResultsAds.rewardedUnit(configured: "ca-app-pub-7449494514130870~2804082997", useTestAds: false))
    }
}

final class HomeFeedTests: XCTestCase {
    override func setUp() { StubProtocol.replies = [:]; StubProtocol.requests = []; StubProtocol.bodies = [] }

    func testHomeFeedDecodesAndSendsTabRatingSeed() async throws {
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubProtocol.self]
        let client = APIClient(baseURL: URL(string: "https://example.test")!, urlSession: URLSession(configuration: config))
        StubProtocol.replies["GET /api/home"] = .init(status: 200, body: """
        {"tab":"movies","region":"US","pick":{"id":693134,"kind":"movie","title":"Dune: Part Two","poster_path":"/p.jpg",
        "backdrop_path":"/b.jpg","release_date":"2024-02-27","genre_ids":[878,12],"vote_average":8.1,"overview":"x","certification":"PG-13"},
        "trending":[{"id":1396,"kind":"show","title":"Bluey","poster_path":"/q.jpg","backdrop_path":null,"release_date":"2018-10-01",
        "genre_ids":[16,10751],"vote_average":8.7,"overview":"y","certification":"TV-Y"}]}
        """)
        let feed = try await client.home(tab: .movies, maxRating: .pg13, seed: (id: 27205, kind: .movie))
        XCTAssertEqual(feed.pick?.title, "Dune: Part Two")
        XCTAssertEqual(feed.region, "US")
        XCTAssertEqual(feed.pick?.year, "2024")
        XCTAssertEqual(feed.pick?.backdropURL()?.absoluteString, "https://image.tmdb.org/t/p/w1280/b.jpg")
        XCTAssertEqual(feed.pick?.genres.map(\.name), ["Sci-Fi", "Adventure"])
        XCTAssertEqual(feed.trending.first?.kind, .show)
        XCTAssertEqual(feed.trending.first?.genres.map(\.name), ["Animation", "Family"])
        let query = StubProtocol.requests.last?.url?.query ?? ""
        XCTAssertTrue(query.contains("tab=movies") && query.contains("maxRating=PG-13") && query.contains("seed=movie:27205"), query)
        XCTAssertTrue(query.contains("lang=en"), query)
        // Each language gets its own request address, so cached feeds never mix languages.
        let persian = APIClient(baseURL: URL(string: "https://example.test")!, language: "fa", urlSession: URLSession(configuration: config))
        _ = try await persian.home(tab: .movies)
        XCTAssertTrue(StubProtocol.requests.last?.url?.query?.contains("lang=fa") == true)
    }
}

final class UpcomingNoteTests: XCTestCase {
    private func details(_ json: String) throws -> TitleDetails {
        try APIClient.decoder.decode(TitleDetails.self, from: Data(json.utf8))
    }
    private let today = ISO8601DateFormatter().date(from: "2026-12-25T15:00:00Z")!

    func testComingSoonNotListedYetAndUnavailable() throws {
        // Premieres today on HBO: coming soon, with the network.
        let premiere = try details(#"{"release_date":"2026-12-25","networks":["HBO"],"status":"In Production","genre_ids":[10765]}"#)
        XCTAssertEqual(premiere.upcomingNote(today: today)?.kind, .comingSoon)
        XCTAssertEqual(premiere.upcomingNote(today: today)?.network, "HBO")
        XCTAssertEqual(premiere.genreIds, [10765])
        // A later episode date wins over the first air date.
        let next = try details(#"{"release_date":"2025-01-01","next_air_date":"2027-01-08","networks":["HBO","Max"]}"#)
        XCTAssertEqual(next.upcomingNote(today: today)?.network, "HBO, Max")
        // Released last week, nothing listed yet.
        let recent = try details(#"{"release_date":"2026-12-19"}"#)
        XCTAssertEqual(recent.upcomingNote(today: today)?.kind, .notListedYet)
        // Old and not available: no note.
        XCTAssertNil(try details(#"{"release_date":"2020-05-01"}"#).upcomingNote(today: today))
    }
}

/// Collects early picks handed over by the stream (tests only).
actor EarlyBox { var movies: [Movie] = []; func set(_ m: [Movie]) { movies = m } }

final class StreamedPicksTests: XCTestCase {
    var client: APIClient!

    override func setUp() {
        StubProtocol.replies = [:]
        StubProtocol.requests = []
        StubProtocol.bodies = []
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubProtocol.self]
        client = APIClient(baseURL: URL(string: "https://example.test")!, session: nil, urlSession: URLSession(configuration: config))
    }

    private let favorites = [Movie(id: 862, title: "Toy Story"), Movie(id: 150540, title: "Inside Out"), Movie(id: 12, title: "Finding Nemo")]

    func testEarlyPicksThenResult() async throws {
        let lines = [
            #"{"type":"progress","stage":0}"#,
            #"{"type":"partial","data":{"movies":[{"id":1,"title":"Related 1","recommendation_source":"related"},{"id":2,"title":"Related 2","recommendation_source":"related"}],"region":"US","limit":20}}"#,
            #"{"type":"progress","stage":2}"#,
            #"{"type":"result","data":{"movies":[{"id":9,"title":"AI 1","recommendation_source":"ai"},{"id":1,"title":"Related 1","recommendation_source":"related"}],"region":"US"}}"#,
        ]
        StubProtocol.replies["POST /api/movies/for-you"] = .init(status: 200, body: lines.joined(separator: "\n") + "\n", contentType: "application/x-ndjson")
        let box = EarlyBox()
        let result = try await client.recommendations(favorites: favorites, memberId: nil, onEarly: { await box.set($0) })
        let early = await box.movies
        XCTAssertEqual(early.map(\.id), [1, 2])
        XCTAssertEqual(result.movies.map(\.id), [9, 1])
        XCTAssertEqual(result.movies.first?.recommendationSource, "ai")
        XCTAssertEqual(StubProtocol.requests.last?.value(forHTTPHeaderField: "Accept"), "application/x-ndjson")
    }

    func testPlainJSONStillWorksWithEarlyHandler() async throws {
        StubProtocol.replies["POST /api/movies/for-you"] = .init(status: 200, body: #"{"movies":[{"id":5,"title":"Only"}],"region":"US"}"#)
        let result = try await client.recommendations(favorites: favorites, memberId: nil, onEarly: { _ in })
        XCTAssertEqual(result.movies.map(\.id), [5])
    }

    func testStreamErrorThrows() async {
        StubProtocol.replies["POST /api/movies/for-you"] = .init(status: 200, body: #"{"type":"error","status":500}"# + "\n", contentType: "application/x-ndjson")
        do {
            _ = try await client.recommendations(favorites: favorites, memberId: nil, onEarly: { _ in })
            XCTFail("expected an error")
        } catch {}
    }

    func testWithoutHandlerAsksForPlainJSON() async throws {
        StubProtocol.replies["POST /api/movies/for-you"] = .init(status: 200, body: #"{"movies":[],"region":"US"}"#)
        _ = try await client.recommendations(favorites: favorites, memberId: nil)
        XCTAssertEqual(StubProtocol.requests.last?.value(forHTTPHeaderField: "Accept"), "application/json")
    }
}

final class EarlyPicksMergeTests: XCTestCase {
    private func m(_ id: Int, _ source: String) -> Movie { Movie(id: id, title: "\(id)", recommendationSource: source) }

    func testAITopAndAfterSeenCards() {
        let early = (1...20).map { m($0, "related") }
        let final = (100...108).map { m($0, "ai") } + (1...11).map { m($0, "related") }
        let merged = EarlyPicks.merge(early: early, final: final, seen: 2)
        XCTAssertEqual(merged.count, 20, "keeps the final length")
        XCTAssertEqual(merged[0].id, 100, "AI's best pick on top")
        XCTAssertEqual(merged[1].id, 1); XCTAssertEqual(merged[2].id, 2)   // seen cards stay in order
        XCTAssertEqual(Array(merged[3...10].map(\.id)), Array(101...108))  // other AI picks next
        XCTAssertTrue(merged.filter { $0.recommendationSource == "related" }.map(\.id) == Array(1...11), "early order kept, trimmed from the end")
    }

    func testAIAlreadyShownIsNotDuplicated() {
        let early = [m(1, "related"), m(2, "related"), m(3, "related")]
        let final = [m(2, "ai"), m(50, "ai"), m(1, "related")]
        let merged = EarlyPicks.merge(early: early, final: final, seen: 2)
        XCTAssertEqual(merged.map(\.id), [50, 1, 2])
    }

    func testNoAIKeepsEarly() {
        let early = [m(1, "related"), m(2, "related")]
        XCTAssertEqual(EarlyPicks.merge(early: early, final: [m(1, "related"), m(2, "related")]).map(\.id), [1, 2])
    }
}

