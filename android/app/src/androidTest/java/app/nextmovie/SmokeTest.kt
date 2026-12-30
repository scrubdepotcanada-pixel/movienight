package app.nextmovie

import android.graphics.Bitmap
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.services.storage.TestStorage
import org.junit.Rule
import org.junit.Test

/** Drives the real app against the live server and saves a screenshot of each screen. */
@OptIn(ExperimentalTestApi::class)
class SmokeTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    private fun shot(name: String) {
        Thread.sleep(1500)
        val bitmap = InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot() ?: return
        TestStorage().openOutputFile("$name.png").use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        println("SCREENSHOT $name")
    }

    @Test
    fun guestFlow() {
        try { flow() } catch (e: Throwable) { shot("zz-failure"); throw e }
    }

    private fun flow() {
        val app = rule.activity.application as NextMovieApp
        if (app.store.signedIn) rule.runOnUiThread { app.store.signOut() }
        rule.waitUntilAtLeastOneExists(hasTestTag("start-guest"), 30_000)
        shot("01-sign-in")
        rule.onNodeWithTag("start-guest").performClick()

        rule.waitUntilAtLeastOneExists(hasText("TONIGHT'S PICK", substring = true), 60_000)
        shot("02-home")
        rule.onNodeWithTag("home-tab-theaters").performClick()
        rule.waitUntilAtLeastOneExists(hasTestTag("showtimes") or hasText("playing in theaters", substring = true), 60_000)
        shot("03-in-theaters")

        rule.onNodeWithTag("tab-pick").performClick()
        rule.waitUntilAtLeastOneExists(hasTestTag("create-profile"), 30_000)
        rule.onNodeWithTag("create-profile").performClick()
        rule.waitUntilAtLeastOneExists(hasTestTag("profile-name"), 10_000)
        rule.onNodeWithTag("profile-name").performTextInput("Oreo")
        rule.onNodeWithText("R · Adults").performClick()
        rule.onNodeWithText("Save").performClick()
        rule.waitUntilAtLeastOneExists(hasTestTag("profile-Oreo"), 30_000)
        shot("04-whos-watching")
        rule.onNodeWithTag("profile-Oreo").performClick()

        rule.waitUntilAtLeastOneExists(hasTestTag("poster-tile"), 60_000)
        repeat(3) { i -> rule.onAllNodesWithTag("poster-tile")[i].performClick() }
        shot("05-pick-3")
        rule.onNodeWithTag("find-recommendations").performClick()
        rule.waitUntilAtLeastOneExists(hasTestTag("results-header"), 120_000)
        shot("06-early-or-results")
        rule.waitUntil(120_000) { rule.onAllNodesWithTag("ai-pending").fetchSemanticsNodes().isEmpty() }
        shot("07-results")
        rule.onAllNodesWithTag("save-heart").onFirst().performClick()

        rule.onNodeWithTag("tab-search").performClick()
        rule.waitUntilAtLeastOneExists(hasTestTag("search-field"), 10_000)
        rule.onNodeWithTag("search-field").performTextInput("Inside Out")
        rule.waitUntilAtLeastOneExists(hasTestTag("search-result"), 30_000)
        shot("08-search")
        rule.onAllNodesWithTag("search-result").onFirst().performClick()
        rule.waitUntilAtLeastOneExists(hasTestTag("more-like-this"), 30_000)
        shot("09-where-to-watch")

        rule.onNodeWithTag("tab-saved").performClick()
        rule.waitUntilAtLeastOneExists(hasText("Streaming alerts"), 30_000)
        shot("10-saved")
        rule.onNodeWithTag("tab-settings").performClick()
        rule.waitUntilAtLeastOneExists(hasTestTag("open-premium"), 30_000)
        shot("11-settings")
        rule.onNodeWithTag("open-premium").performClick()
        rule.waitUntilAtLeastOneExists(hasText("Restore purchases"), 30_000)
        // Billing 8: the client connects to Google Play and asks for the three plans.
        rule.waitUntil(30_000) { app.billing.products.isNotEmpty() || app.billing.message != null }
        println("BILLING products=${app.billing.products.keys.map { it.productId }} message=${app.billing.message}")
        shot("12-premium")
    }
}
