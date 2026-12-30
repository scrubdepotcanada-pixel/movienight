import XCTest

/// Captures App Store screenshots from the real app as a guest, in English, on whatever
/// simulator runs the tests (the workflow uses iPhone 17 Pro Max: 1320 × 2868, Apple's 6.9" size).
/// Each screenshot is a test attachment kept even when a later step fails.
final class ScreenshotTests: XCTestCase {
    private let english = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US", "-appLanguage", "en"]

    override func setUp() {
        continueAfterFailure = true
    }

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func tapIfPresent(_ element: XCUIElement, timeout: TimeInterval = 5) -> Bool {
        guard element.waitForExistence(timeout: timeout) else { return false }
        element.tap()
        return true
    }

    func testHomeNavigation() {
        let app = XCUIApplication()
        app.launchArguments = english + ["-hasSeenWelcome", "YES"]
        app.launch()
        _ = tapIfPresent(app.buttons["start-guest"], timeout: 15)
        XCTAssertTrue(app.buttons["open-settings"].waitForExistence(timeout: 40))
        XCTAssertTrue(app.buttons["home-pick-3"].waitForExistence(timeout: 45))
        sleep(3)
        shot("home-new")
        XCTAssertTrue(tapIfPresent(app.tabBars.buttons["In theaters"]))
        XCTAssertTrue(app.descendants(matching: .any).matching(identifier: "showtimes").firstMatch.waitForExistence(timeout: 60))
        let times = app.descendants(matching: .any).matching(identifier: "showtimes").firstMatch
        let details = app.buttons.matching(identifier: "theater-details").firstMatch
        XCTAssertTrue(details.waitForExistence(timeout: 10))
        XCTAssertTrue(times.isHittable && details.isHittable)
        XCTAssertGreaterThanOrEqual(times.frame.height, 44)
        XCTAssertGreaterThanOrEqual(details.frame.height, 44)
        XCTAssertFalse(times.frame.intersects(details.frame))
        XCTAssertLessThanOrEqual(max(times.frame.maxX, details.frame.maxX), app.frame.maxX)
        XCTAssertLessThan(max(times.frame.maxY, details.frame.maxY), app.tabBars.firstMatch.frame.minY)
        print("Theater layout showtimes \(times.frame), details \(details.frame)")
        sleep(2)
        shot("theaters-new")
        XCTAssertTrue(tapIfPresent(app.buttons["open-settings"]))
        XCTAssertTrue(tapIfPresent(app.buttons["Done"]))
        XCTAssertTrue(tapIfPresent(app.tabBars.buttons["Home"]))
        XCTAssertTrue(app.buttons["home-pick-3"].waitForExistence(timeout: 15))
    }

    /// Welcome pages shown on first launch.
    func test1Welcome() {
        let app = XCUIApplication()
        app.launchArguments = english + ["-hasSeenWelcome", "NO"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Welcome to Next Movie"].waitForExistence(timeout: 20))
        sleep(1)
        shot("01-welcome")
        for page in 2...4 {
            _ = tapIfPresent(app.buttons["Next"])
            sleep(1)
            shot(String(format: "01-welcome-%d", page))
        }
    }

    /// Guest → adult profile → pick 3 → recommendations → save a pick → rewarded test ad → search → settings.
    /// Doubles as the guest-flow, saved-picks and rewarded-ad check.
    func test2PickAndResults() {
        let app = XCUIApplication()
        app.launchArguments = english + ["-hasSeenWelcome", "YES"]
        // Ad permission and consent prompts are dismissed without tracking.
        addUIInterruptionMonitor(withDescription: "System alerts") { alert in
            for label in ["Ask App Not to Track", "Don’t Allow", "Not Now", "OK"] where alert.buttons[label].exists {
                alert.buttons[label].tap(); return true
            }
            return false
        }
        app.launch()

        if app.buttons["Start as guest"].waitForExistence(timeout: 20) {
            app.buttons["Start as guest"].tap()
        }
        // Home tab: Tonight's pick and Trending now.
        let tonight = app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] %@", "Tonight")).firstMatch
        XCTAssertTrue(tonight.waitForExistence(timeout: 90), "Home: Tonight's pick did not load")
        sleep(5)
        shot("00-home")
        app.swipeUp()
        sleep(2)
        shot("00-home-trending")
        // In theaters: every movie now playing, with nearby showtimes.
        app.swipeDown(); app.swipeDown()
        if tapIfPresent(app.buttons["In theaters"], timeout: 5) {
            let showtimes = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Showtimes near you")).firstMatch
            XCTAssertTrue(showtimes.waitForExistence(timeout: 60), "In theaters: no showtimes buttons")
            sleep(4)
            shot("00-home-in-theaters")
            // Showtimes stay in the app: a sheet with theaters near you and Google's times in an in-app browser.
            showtimes.tap()
            let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
            for label in ["Allow While Using App", "Allow Once"] where springboard.buttons[label].waitForExistence(timeout: 4) {
                springboard.buttons[label].tap(); break
            }
            XCTAssertTrue(app.buttons["all-showtimes"].waitForExistence(timeout: 15), "Showtimes: the in-app sheet did not open")
            sleep(6)
            shot("00-showtimes-sheet")
            _ = tapIfPresent(app.buttons["Done"], timeout: 5)
            sleep(1)
        }
        app.tabBars.buttons["Pick"].tap()
        if tapIfPresent(app.buttons["Create a profile"], timeout: 60) {
            let name = app.textFields["Name"]
            XCTAssertTrue(name.waitForExistence(timeout: 15))
            name.tap()
            name.typeText("Oreo")
            // Adult rating, so the rewarded test ad is offered (never on kids' profiles).
            let rating = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Highest rating")).firstMatch
            if tapIfPresent(rating) { _ = tapIfPresent(app.buttons["R · Adults"]) }
            _ = tapIfPresent(app.buttons["Save"])
        }

        let posters = app.buttons.matching(identifier: "poster-tile")
        // After saving, the app shows "Who's watching?" or opens the profile straight away.
        if !posters.firstMatch.waitForExistence(timeout: 15) {
            let profile = app.staticTexts["Oreo"].firstMatch
            if profile.waitForExistence(timeout: 60) { profile.tap() }
        }
        XCTAssertTrue(posters.firstMatch.waitForExistence(timeout: 120), "Guest flow: poster grid did not load")
        sleep(4)
        shot("02-pick-3")
        for index in 0..<3 { posters.element(boundBy: index).tap() }
        sleep(1)
        shot("03-pick-3-selected")

        XCTAssertTrue(tapIfPresent(app.buttons["find-recommendations"], timeout: 10), "Guest flow: no recommendations button")
        sleep(2)
        shot("04-loading")
        let header = app.staticTexts["results-header"]
        XCTAssertTrue(header.waitForExistence(timeout: 180), "Guest flow: recommendations did not load")
        // Early picks show first; wait until the AI's best match has filled the top spot.
        shot("04a-first-results")
        let pendingTop = app.descendants(matching: .any)["ai-pending"]
        print("EARLY-PICKS-SHOWN: \(pendingTop.exists || app.staticTexts["Matching your taste…"].exists && app.staticTexts["More picks for you"].exists)")
        if pendingTop.waitForExistence(timeout: 3) {
            shot("04b-early-picks")
            let gone = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: pendingTop)
            wait(for: [gone], timeout: 90)
        }
        sleep(5)
        shot("05-top-picks")

        // Banner: one test banner after the 3rd pick for a free adult profile.
        // Scrolling to it first shows Google's privacy message, then Apple's tracking prompt.
        let banner = app.descendants(matching: .any)["results-banner"]
        for _ in 0..<3 { app.swipeUp(); sleep(2) }
        if tapIfPresent(app.buttons["Continue"], timeout: 15) { shot("05a-ad-consent") }
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        for _ in 0..<15 {
            if tapIfPresent(springboard.buttons["Ask App Not to Track"], timeout: 1) || tapIfPresent(app.buttons["Ask App Not to Track"], timeout: 1) { break }
            sleep(1)
        }
        sleep(3)
        for _ in 0..<6 where !banner.exists {
            app.swipeUp()
            sleep(3)
        }
        let bannerShown = banner.waitForExistence(timeout: 30)
        // Bring it on screen for the screenshot.
        for _ in 0..<8 where bannerShown && !banner.isHittable { app.swipeDown(); sleep(1) }
        sleep(2)
        shot("05b-results-banner")
        let status = app.descendants(matching: .any)["results-banner-status"]
        print("BANNER-STATUS: \(status.exists ? status.label : "no status element")")
        XCTAssertTrue(bannerShown, "Banner: no ad delivered after the 3rd pick for a free adult guest profile")
        for _ in 0..<15 { app.swipeDown() }
        sleep(2)

        // Saved picks: heart the top pick, then find it in the Saved tab.
        let heart = app.buttons.matching(identifier: "save-heart").firstMatch
        if heart.waitForExistence(timeout: 10) {
            heart.tap()
            sleep(2)
            XCTAssertTrue(app.buttons["Remove from saved"].waitForExistence(timeout: 15), "Saved picks: heart did not stick")
            app.tabBars.buttons["Saved"].tap()
            sleep(3)
            shot("06-saved-picks")
            XCTAssertFalse(app.staticTexts["No saved picks yet"].exists, "Saved picks: list is empty")
            app.tabBars.buttons["Pick"].tap()
            sleep(2)
        } else {
            XCTFail("Saved picks: no heart button on results")
        }

        // Rewarded test ad: unlock Runtime for today.
        if tapIfPresent(app.buttons["filter-runtime"], timeout: 10) {
            let watch = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Watch a short ad")).firstMatch
            if watch.waitForExistence(timeout: 20) {
                shot("07-rewarded-offer")
                watch.tap()
                // Google's consent explainer, then Apple's tracking prompt (answered "Ask App Not to Track").
                if tapIfPresent(app.buttons["Continue"], timeout: 20) {
                    shot("07b-ad-consent")
                }
                let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
                _ = tapIfPresent(springboard.buttons["Ask App Not to Track"], timeout: 10)
                sleep(10)
                shot("08-rewarded-ad-playing")
                // Google's test ad: wait for "Reward granted", then close it with the ✕ in the top-right corner
                // (a web element without an accessibility label, so it is tapped by position).
                let granted = app.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] %@", "Reward granted")).firstMatch
                _ = granted.waitForExistence(timeout: 60)
                shot("08b-reward-granted")
                for _ in 0..<5 where !(app.buttons["Done"].exists && app.buttons["Done"].isHittable) {
                    app.coordinate(withNormalizedOffset: CGVector(dx: 0.944, dy: 0.0897)).tap()
                    sleep(3)
                }
                sleep(4)
                shot("09-rewarded-unlocked")
                XCTAssertTrue(app.buttons["Done"].exists && app.buttons["Done"].isHittable, "Rewarded ad: the ad did not close")
                XCTAssertFalse(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Watch a short ad")).firstMatch.exists,
                               "Rewarded ad: filter still locked after the ad")
            } else {
                shot("07-rewarded-offer-missing")
                XCTFail("Rewarded ad: no 'Watch a short ad' button for an adult guest profile")
            }
            _ = tapIfPresent(app.buttons["Done"], timeout: 5)
        } else {
            XCTFail("Rewarded ad: no Runtime filter button on results")
        }

        // Search a title and see where it streams.
        app.tabBars.buttons["Search"].tap()
        let field = app.searchFields.firstMatch
        if field.waitForExistence(timeout: 15) {
            field.tap()
            field.typeText("Inside Out 2")
            sleep(5)
            shot("10-search")
            // iOS keyboard tips can cover the screen on a fresh simulator.
            _ = tapIfPresent(app.buttons["Continue"], timeout: 2)
            let result = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ AND label CONTAINS %@", "Inside Out 2", "2024")).firstMatch
            if tapIfPresent(result, timeout: 20) {
                sleep(6)
                shot("11-where-to-watch")
                // The JustWatch credit is the list's last line.
                let credit = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "JustWatch")).firstMatch
                for _ in 0..<4 where !credit.exists { app.swipeUp(); sleep(1) }
                XCTAssertTrue(credit.exists, "Where to watch: JustWatch credit missing")
                for _ in 0..<4 { app.swipeDown() }
                // What the movie is about is on the details screen.
                XCTAssertTrue(app.staticTexts["overview"].waitForExistence(timeout: 10), "Where to watch: no overview")
                // "More like this" opens Pick 3 in the title's category with it already picked as 1 of 3.
                if tapIfPresent(app.buttons["more-like-this"], timeout: 5) {
                    // Several profiles: Who's watching says which movie it's for; tap the profile.
                    if app.descendants(matching: .any)["like-banner"].waitForExistence(timeout: 5) {
                        _ = tapIfPresent(app.descendants(matching: .any)["profile-Oreo"], timeout: 5)
                    }
                    XCTAssertTrue(app.descendants(matching: .any)["like-header"].waitForExistence(timeout: 60), "More like this: Pick 3 doesn't name the movie")
                    let pickTwoMore = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Pick 2 more")).firstMatch
                    XCTAssertTrue(pickTwoMore.waitForExistence(timeout: 90), "More like this: Pick 3 didn't open with the title picked")
                    // The header names the title and "Pick 2 more" shows it already counts as 1 of 3.
                    sleep(3)
                    shot("11b-more-like-this")
                } else {
                    XCTFail("Where to watch: no More like this button")
                }
            } else {
                XCTFail("Search: no result row for Inside Out 2")
            }
        }

        _ = tapIfPresent(app.buttons["Not Now"], timeout: 2)
        _ = tapIfPresent(app.buttons["Continue"], timeout: 2)
        app.tabBars.buttons["Home"].tap()
        if !app.buttons["open-settings"].isHittable { app.swipeDown() }
        app.buttons["open-settings"].tap()
        sleep(2)
        shot("12-settings")
        app.swipeUp()
        sleep(1)
        app.swipeUp()
        sleep(1)
        shot("13-settings-data-sources")
        XCTAssertTrue(app.staticTexts["This product uses the TMDB API but is not endorsed or certified by TMDB."].exists,
                      "Settings: TMDB notice missing")
    }

    /// In theaters in each app language: Persian (right-to-left), Spanish and French.
    func test4InTheatersInEveryLanguage() {
        for language in ["fa", "es", "fr"] {
            let app = XCUIApplication()
            app.launchArguments = ["-AppleLanguages", "(\(language))", "-appLanguage", language, "-hasSeenWelcome", "YES"]
            app.launch()
            _ = tapIfPresent(app.buttons["start-guest"], timeout: 15)
            let theaters = app.tabBars.buttons[["fa": "در سینماها", "fr": "Au cinéma", "es": "En cines"][language]!]
            XCTAssertTrue(theaters.waitForExistence(timeout: 90), "\(language): Home tabs did not load")
            theaters.tap()
            let showtimes = app.descendants(matching: .any).matching(identifier: "showtimes").firstMatch
            XCTAssertTrue(showtimes.waitForExistence(timeout: 60), "\(language): In theaters list did not load")
            sleep(4)
            shot("16-in-theaters-\(language)")
            app.terminate()
        }
    }

    /// Premium purchase screen with the three in-app purchases, for App Review's IAP screenshot.
    func test3PremiumPlans() {
        let app = XCUIApplication()
        app.launchArguments = english + ["-hasSeenWelcome", "YES", "-ScreenshotPlans"]
        app.launch()
        _ = tapIfPresent(app.buttons["Start as guest"], timeout: 15)
        let monthly = app.buttons.containing(NSPredicate(format: "label CONTAINS %@", "Premium Monthly")).firstMatch
        _ = monthly.waitForExistence(timeout: 30)
        sleep(2)
        shot("14-iap-premium-plans")
        if monthly.exists {
            monthly.tap()
            sleep(4)
            shot("15-iap-purchase-sheet")
        }
    }
}
