import XCTest
@testable import NextMovieCore

final class PickHistoryTests: XCTestCase {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let films = (1...20).map { Movie(id: $0, title: "Film \($0)", genreIds: [$0 % 3]) }
    let genre = Genre(id: 35, name: "Comedy")
    var source: PickSource { .favorites(Array(films.prefix(3)), genre) }

    @MainActor private func history(_ member: Int = 7, account: String = "A") -> PickHistory {
        PickHistory(account: account, member: member, directory: directory)
    }

    @MainActor func testBackReopenAndCategoryIsolation() async throws {
        let original = history()
        let session = PickSession(kind: .movie, source: source, cap: .pg, movies: Array(films.dropFirst(3)))
        original.importOnce([session])
        original.open(kind: .show, source: source, cap: .pg)
        original.open(kind: .movie, source: .mood("Cozy"), cap: .pg)
        original.open(kind: .movie, source: .mood("cozy"), cap: .pg)
        original.open(kind: .movie, source: .favorites([], genre), cap: .pg)
        let reopened = history()
        XCTAssertEqual(reopened.sessions.count, 3)
        XCTAssertEqual(reopened.sessions.first?.source, source)
        XCTAssertEqual(reopened.sessions.first?.movies, session.movies)
        XCTAssertTrue(history(8).sessions.isEmpty)
        XCTAssertTrue(history(account: "B").sessions.isEmpty)
        reopened.startOver(session.id)
        XCTAssertNil(history().find(kind: .movie, source: source))
        XCTAssertNotNil(history().find(kind: .show, source: source))
        XCTAssertEqual(history().sessions.count, 2)
        XCTAssertFalse(history().needsImport)
    }

    @MainActor func testFiveThenTenIncludingBackAndInFlightFeedback() async throws {
        var library = history()
        let session = PickSession(kind: .movie, source: source, cap: .pg, movies: films)
        library.importOnce([session])
        let id = session.id
        XCTAssertTrue(library.beginRating(id, movie: films[0]))
        library.finishRating(id, movie: films[0], liked: nil)
        XCTAssertEqual(library.sessions.first?.progress, 0)
        for i in 0..<5 {
            XCTAssertTrue(library.beginRating(id, movie: films[i]))
            XCTAssertFalse(library.beginRating(id, movie: films[i]))
            library.finishRating(id, movie: films[i], liked: i.isMultiple(of: 2))
            library = history()
            XCTAssertEqual(library.sessions.first?.needsRefresh, i == 4)
        }
        let snapshot = try XCTUnwrap(library.beginRefresh(id))
        XCTAssertNil(library.beginRefresh(id))
        XCTAssertTrue(library.beginRating(id, movie: films[5]))
        library.finishRating(id, movie: films[5], liked: false)
        library.finishRefresh(snapshot, results: films, cap: .pg)
        library = history()
        XCTAssertEqual(library.sessions.first?.movies.count, 14)
        XCTAssertEqual(library.sessions.first?.progress, 1)
        for i in 6..<10 {
            XCTAssertTrue(library.beginRating(id, movie: films[i]))
            library.finishRating(id, movie: films[i], liked: false)
            XCTAssertEqual(library.sessions.first?.needsRefresh, i == 9)
        }
        let retry = try XCTUnwrap(library.beginRefresh(id))
        library.finishRefresh(retry, results: nil, cap: .pg)
        XCTAssertEqual(history().sessions.first?.movies.count, 10)
        XCTAssertTrue(history().sessions.first!.needsRefresh)
        let final = try XCTUnwrap(library.beginRefresh(id))
        library.finishRefresh(final, results: films, cap: .pg)
        XCTAssertEqual(history().sessions.first?.progress, 0)
    }
}

final class PassTests: XCTestCase {
    @MainActor func testPassHidesTitleWithoutRatingAndOldHistoriesStillLoad() async throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let a = Movie(id: 1, title: "A", genreIds: [28]), b = Movie(id: 2, title: "B", genreIds: [35])
        let history = PickHistory(account: "acct", member: 7, directory: dir)
        history.importOnce([PickSession(kind: .movie, source: .mood("cozy"), cap: .pg, movies: [a, b])])
        let id = try XCTUnwrap(history.sessions.first?.id)

        history.pass(id, movie: a)
        let session = try XCTUnwrap(history.sessions.first)
        XCTAssertEqual(session.movies.map(\.id), [2], "passed title leaves the list")
        XCTAssertEqual(session.taste.count, 0, "a pass is not a rating")
        XCTAssertEqual(session.taste.excludedIDs, [1], "and stays out of future refreshes")
        XCTAssertEqual(session.taste.ranked([a, b], services: []).map(\.id), [2])

        let reloaded = PickHistory(account: "acct", member: 7, directory: dir)
        XCTAssertEqual(reloaded.sessions.first?.taste.excludedIDs, [1], "persists across launches")

        // A history file written before Pass existed (no "passed" key) still decodes.
        let legacy = #"{"weights":{},"seen":[5]}"#
        let decoded = try JSONDecoder().decode(TasteRanking.self, from: Data(legacy.utf8))
        XCTAssertEqual(decoded.excludedIDs, [5])
    }
}

final class CategoryLimitTests: XCTestCase {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)

    @MainActor func testTwoFreeCategoriesPlusOneForTodaysAd() async throws {
        let history = PickHistory(account: "A", member: 1, directory: directory)
        history.importOnce([])
        XCTAssertTrue(history.canStartCategory(premium: false))
        history.open(kind: .movie, source: .mood("Cozy"), cap: .pg)
        history.open(kind: .show, source: .mood("Cozy"), cap: .pg)
        XCTAssertFalse(history.canStartCategory(premium: false))
        XCTAssertTrue(history.canStartCategory(premium: true))
        XCTAssertFalse(history.isNewCategory(kind: .movie, source: .mood("cozy")))
        XCTAssertTrue(history.isNewCategory(kind: .movie, source: .mood("Scary")))

        // Today's ad allows a third; the next day the limit is 2 again.
        XCTAssertTrue(history.canStartCategory(premium: false, extraToday: true))
        history.open(kind: .movie, source: .mood("Scary"), cap: .pg)
        XCTAssertFalse(history.canStartCategory(premium: false, extraToday: true))
        XCTAssertFalse(history.canStartCategory(premium: false, extraToday: false))

        history.startOver(history.sessions[0].id)
        history.startOver(history.sessions[0].id)
        XCTAssertTrue(history.canStartCategory(premium: false))
    }
}

final class LikeThisTests: XCTestCase {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)

    @MainActor func testMoreLikeThisIsItsOwnCategoryPerTitle() async throws {
        let history = PickHistory(account: "A", member: 1, directory: directory)
        history.importOnce([])
        let inception = Movie(id: 27205, title: "Inception")
        let favorites = [inception, Movie(id: 1, title: "Interstellar"), Movie(id: 2, title: "Tenet")]
        history.open(kind: .movie, source: .favorites(favorites, nil), cap: .pg13)
        history.open(kind: .movie, source: .like(favorites), cap: .pg13)
        history.open(kind: .movie, source: .like([Movie(id: 603, title: "The Matrix")]), cap: .pg13)
        history.open(kind: .movie, source: .like([inception]), cap: .pg13)   // same seed reopens
        XCTAssertEqual(history.sessions.count, 3)
        XCTAssertEqual(history.sessions.first?.source.favorites.first?.id, 27205)
        XCTAssertEqual(history.sessions.first?.title, "Like Inception · Movies")
        XCTAssertEqual(PickSource.like(favorites).category, "for-you")
        // Saved history with the new case round-trips.
        let reopened = PickHistory(account: "A", member: 1, directory: directory)
        XCTAssertEqual(reopened.sessions.count, 3)
    }
}

final class PrimaryGenreTests: XCTestCase {
    func testMainCategoryForPick3() {
        XCTAssertEqual(Genre.primary(of: [35, 10751], kind: .movie)?.name, "Comedy")        // Home Alone
        XCTAssertEqual(Genre.primary(of: [12, 878], kind: .movie)?.name, "Adventure")       // the title's first genre wins
        XCTAssertEqual(Genre.primary(of: [16, 10751], kind: .show)?.name, "Animation")
        XCTAssertNil(Genre.primary(of: [99999], kind: .movie))
        XCTAssertNil(Genre.primary(of: nil, kind: .movie))
    }
}
