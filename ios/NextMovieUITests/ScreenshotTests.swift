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

    /// Guest → profile → pick 3 → recommendations → where to watch.
    func test2PickAndResults() {
        let app = XCUIApplication()
        app.launchArguments = english + ["-hasSeenWelcome", "YES"]
        app.launch()

        if app.buttons["Start as guest"].waitForExistence(timeout: 15) {
            app.buttons["Start as guest"].tap()
        }
        if tapIfPresent(app.buttons["Create a profile"], timeout: 30) {
            let name = app.textFields["Name"]
            XCTAssertTrue(name.waitForExistence(timeout: 10))
            name.tap()
            name.typeText("Oreo")
            _ = tapIfPresent(app.buttons["Save"])
        }
        // Open the profile (the guest profile list, or straight into the picker).
        let profile = app.buttons.containing(NSPredicate(format: "label CONTAINS[c] %@", "Oreo")).firstMatch
        _ = tapIfPresent(profile, timeout: 20)

        let posters = app.buttons.matching(NSPredicate(format: "label ENDSWITH %@", " poster"))
        XCTAssertTrue(posters.firstMatch.waitForExistence(timeout: 60), "Poster grid did not load")
        sleep(3)
        shot("02-pick-3")
        for index in 0..<3 where posters.count > index {
            posters.element(boundBy: index).tap()
        }
        sleep(1)
        shot("03-pick-3-selected")

        let find = app.buttons.containing(NSPredicate(format: "label BEGINSWITH %@", "Get ")).firstMatch
        if tapIfPresent(find, timeout: 10) {
            sleep(2)
            shot("04-loading")
            let top = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH %@", "Top picks for")).firstMatch
            XCTAssertTrue(top.waitForExistence(timeout: 120), "Recommendations did not load")
            sleep(4)
            shot("05-top-picks")
            app.swipeUp()
            sleep(2)
            shot("06-more-picks")
        }

        // Search a title and see where it streams.
        app.tabBars.buttons["Search"].tap()
        let field = app.searchFields.firstMatch
        if field.waitForExistence(timeout: 10) {
            field.tap()
            field.typeText("Inside Out 2")
            sleep(4)
            shot("07-search")
            let result = app.cells.firstMatch.exists ? app.cells.firstMatch : app.buttons.containing(NSPredicate(format: "label CONTAINS %@", "Inside Out")).firstMatch
            if tapIfPresent(result, timeout: 15) {
                sleep(5)
                shot("08-where-to-watch")
            }
        }

        app.tabBars.buttons["Settings"].tap()
        sleep(2)
        shot("09-settings")
        app.swipeUp()
        sleep(1)
        shot("10-settings-data-sources")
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
        shot("11-iap-premium-plans")
        if monthly.exists {
            monthly.tap()
            sleep(4)
            shot("12-iap-purchase-sheet")
        }
    }
}
