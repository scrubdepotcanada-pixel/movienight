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
