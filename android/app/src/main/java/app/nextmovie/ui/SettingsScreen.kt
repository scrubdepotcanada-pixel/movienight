package app.nextmovie.ui

import app.nextmovie.i18n.t
import android.app.Activity
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.material3.Switch
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import app.nextmovie.ads.RewardedAds
import app.nextmovie.billing.Plan
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(app: AppState, nav: NavHostController) {
    val store = app.store
    val activity = LocalContext.current as Activity
    val scope = rememberCoroutineScope()
    var confirmDelete by remember { mutableStateOf(false) }
    var deleteText by remember { mutableStateOf("") }
    var deleting by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val guest = store.session?.isGuest == true

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text(t("Settings"), style = MaterialTheme.typography.headlineMedium) }
        item {
            Section(t("Account")) {
                Text(if (guest) t("Guest") else store.session?.user?.name ?: store.session?.user?.email ?: t("Signed in"), style = MaterialTheme.typography.titleMedium)
                store.session?.user?.email?.takeIf { !guest }?.let { Text(it, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                if (guest) Button(onClick = { store.signOut() }) { Text(t("Sign in to save across devices")) }
            }
        }
        item {
            Section(t("Premium")) {
                Text(if (store.isPremium) t("Premium is active") + (store.premium?.plan?.let { " · " + t(it) } ?: "") else t("All filters, Family Swipe and streaming alerts. No rewarded ads."),
                    fontSize = 14.sp)
                Button(onClick = { nav.navigate("premium") }, modifier = Modifier.testTag("open-premium")) { Text(if (store.isPremium) t("Manage") else t("See Premium plans")) }
            }
        }
        if (!guest) item {
            var weekly by remember { mutableStateOf<Boolean?>(null) }
            LaunchedEffect(Unit) { weekly = runCatching { store.call { it.weeklyEmail() } }.getOrNull()?.takeIf { it.available }?.enabled }
            weekly?.let { enabled ->
                Section(t("Weekly movie email")) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(t("Every Friday: your pick of the week, new in theaters, coming soon and new on your services. Family-safe for your profiles. Unsubscribe anytime."),
                            fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                        Switch(checked = enabled, modifier = Modifier.testTag("weekly-email"), onCheckedChange = { value ->
                            weekly = value
                            scope.launch { runCatching { store.call { it.setWeeklyEmail(value) } }.onFailure { weekly = !value } }
                        })
                    }
                }
            }
        }
        item {
            Section(t("Language")) {
                Text(t("Titles, overviews and picks"), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(null to "English", "fa" to "فارسی", "es" to "Español", "fr" to "Français").forEach { (code, label) ->
                        FilterChip(selected = store.language == code, onClick = { store.chooseLanguage(code) }, label = { Text(label) })
                    }
                }
                Text(t("Streaming country: %1\$s", store.country), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        if (RewardedAds.privacyOptionsRequired(activity)) item {
            Section(t("Ads")) { OutlinedButton(onClick = { RewardedAds.showPrivacyOptions(activity) }) { Text(t("Ad privacy choices")) } }
        }
        item {
            Section(t("About")) {
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    TextButton(onClick = { openInApp(activity, "https://www.nextmovie.app/privacy") }) { Text(t("Privacy")) }
                    TextButton(onClick = { openInApp(activity, "https://www.nextmovie.app/terms") }) { Text(t("Terms")) }
                    TextButton(onClick = { openInApp(activity, "https://www.nextmovie.app/faq") }) { Text(t("Help")) }
                }
                DataAttribution()
            }
        }
        item { OutlinedButton(onClick = { store.signOut() }, modifier = Modifier.fillMaxWidth()) { Text(if (guest) t("Leave guest mode") else t("Sign out")) } }
        if (!guest) item {
            Button(onClick = { confirmDelete = true }, colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                modifier = Modifier.fillMaxWidth().testTag("delete-account")) { Text(t("Delete account")) }
        }
        error?.let { item { Text(it, color = MaterialTheme.colorScheme.error) } }
    }
    if (confirmDelete) AlertDialog(onDismissRequest = { if (!deleting) confirmDelete = false }, title = { Text(t("Delete your account?")) }, text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(t("This permanently deletes your profiles, picks, ratings and saved titles on every device. A Google Play subscription isn’t cancelled automatically: cancel it in Google Play → Subscriptions."))
            OutlinedTextField(deleteText, { deleteText = it }, label = { Text(t("Type DELETE")) }, singleLine = true)
            if (deleting) CircularProgressIndicator()
        }
    }, confirmButton = {
        TextButton(enabled = deleteText == "DELETE" && !deleting, onClick = {
            deleting = true
            scope.launch {
                runCatching { store.call { it.deleteAccount() } }.onSuccess { confirmDelete = false; store.signOut() }
                    .onFailure { error = it.message; confirmDelete = false }
                deleting = false
            }
        }) { Text(t("Delete")) }
    }, dismissButton = { TextButton(onClick = { confirmDelete = false }, enabled = !deleting) { Text(t("Cancel")) } })
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Card).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title.uppercase(), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        content()
    }
}

/** Premium plans from Google Play, buy and restore. Premium is shared with the website and iPhone. */
@Composable
fun PremiumScreen(app: AppState) {
    val store = app.store
    val billing = app.billing
    val activity = LocalContext.current as Activity
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { billing.loadProducts() }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text(t("Next Movie Premium"), style = MaterialTheme.typography.headlineMedium)
            Text(t("Every filter (runtime, rating, language, actor), Family Swipe, streaming alerts, more profiles and saved categories. No ads."),
                color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
        }
        if (store.isPremium) item { Text(t("✓ Premium is active on this account (website, iPhone and Android)."), color = Purple) }
        Plan.entries.forEach { plan ->
            item {
                Button(onClick = { billing.buy(activity, plan) }, enabled = !billing.working && !store.isPremium && billing.products.containsKey(plan),
                    modifier = Modifier.fillMaxWidth().height(56.dp).testTag("plan-${plan.productId}")) {
                    Text(billing.price(plan)?.let { t(plan.name.lowercase().replaceFirstChar(Char::uppercase)) + " · " + it } ?: t(plan.fallbackLabel))
                }
            }
        }
        item {
            OutlinedButton(onClick = { scope.launch { billing.restore() } }, enabled = !billing.working, modifier = Modifier.fillMaxWidth()) { Text(t("Restore purchases")) }
        }
        if (billing.working) item { CircularProgressIndicator() }
        billing.message?.let { item { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant) } }
        item {
            Text(t("Subscriptions renew automatically until cancelled in Google Play → Payments & subscriptions. Lifetime is a one-time purchase."),
                fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row {
                TextButton(onClick = { openInApp(activity, "https://www.nextmovie.app/terms") }) { Text(t("Terms")) }
                TextButton(onClick = { openInApp(activity, "https://www.nextmovie.app/privacy") }) { Text(t("Privacy")) }
            }
        }
    }
}
