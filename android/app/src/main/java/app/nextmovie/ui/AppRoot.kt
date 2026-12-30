package app.nextmovie.ui

import app.nextmovie.i18n.t
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocalMovies
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import app.nextmovie.billing.Billing
import app.nextmovie.data.MediaKind
import app.nextmovie.data.Movie
import app.nextmovie.data.SessionStore

/** Everything the screens share. Results live here so they survive moving between tabs. */
class AppState(val store: SessionStore, val billing: Billing) {
    val results = mutableStateMapOf<String, PickSession>()
}

private data class Tab(val route: String, val label: String, val icon: ImageVector)
private val TABS = listOf(
    Tab("home", "Home", Icons.Filled.Home), Tab("pick", "Pick", Icons.Filled.LocalMovies), Tab("search", "Search", Icons.Filled.Search),
    Tab("saved", "Saved", Icons.Filled.Favorite), Tab("settings", "Settings", Icons.Filled.Settings),
)

fun NavHostController.openTitle(movie: Movie, kind: MediaKind) =
    navigate("title/${kind.api}/${movie.id}?name=${android.net.Uri.encode(movie.displayTitle)}")

fun NavHostController.goTab(route: String) = navigate(route) {
    popUpTo(graph.findStartDestination().id) { saveState = true }
    launchSingleTop = true
    restoreState = true
}

@Composable
fun AppRoot(store: SessionStore, billing: Billing) {
    val app = remember { AppState(store, billing) }
    LaunchedEffect(store.session?.token) {
        store.refresh()
        billing.restore(showResult = false)
    }
    if (!store.signedIn) { SignInScreen(store); return }
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    // "More like this" from any screen switches to Pick.
    LaunchedEffect(store.requestedTab) { store.requestedTab?.let { nav.goTab(it); store.requestedTab = null } }

    Scaffold(bottomBar = {
        NavigationBar {
            TABS.forEach { tab ->
                val selected = entry?.destination?.route?.startsWith(tab.route) == true
                NavigationBarItem(selected = selected, onClick = { nav.goTab(tab.route) }, icon = { Icon(tab.icon, null) },
                    label = { Text(t(tab.label)) }, modifier = Modifier.testTag("tab-${tab.route}"))
            }
        }
    }) { padding ->
        NavHost(nav, startDestination = "home", modifier = Modifier.padding(padding)) {
            composable("home") { HomeScreen(app, nav) }
            composable("pick") { PickScreen(app, nav) }
            composable("search") { SearchScreen(app, nav) }
            composable("saved") { SavedScreen(app, nav) }
            composable("settings") { SettingsScreen(app, nav) }
            composable("premium") { PremiumScreen(app) }
            composable("swipe") { FamilySwipeScreen(app) }
            composable("picker/{memberId}", arguments = listOf(navArgument("memberId") { type = NavType.IntType })) {
                PickerScreen(app, nav, it.arguments!!.getInt("memberId"))
            }
            composable("results/{memberId}", arguments = listOf(navArgument("memberId") { type = NavType.IntType })) {
                ResultsScreen(app, nav, it.arguments!!.getInt("memberId"))
            }
            composable("title/{kind}/{id}?name={name}", arguments = listOf(
                navArgument("kind") { type = NavType.StringType }, navArgument("id") { type = NavType.IntType },
                navArgument("name") { type = NavType.StringType; defaultValue = "" },
            )) {
                val args = it.arguments!!
                TitleScreen(app, nav, args.getInt("id"), MediaKind.from(args.getString("kind")), args.getString("name").orEmpty())
            }
        }
    }
}
