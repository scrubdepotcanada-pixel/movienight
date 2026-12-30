package app.nextmovie.ui

import app.nextmovie.i18n.t
import android.app.Activity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.nextmovie.auth.GoogleSignIn
import app.nextmovie.data.SessionStore
import kotlinx.coroutines.launch

/** Sign in with Google or an emailed code, or start as a guest (same accounts as the website and iPhone). */
@Composable
fun SignInScreen(store: SessionStore) {
    val activity = LocalContext.current as Activity
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var email by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var codeSent by remember { mutableStateOf(false) }

    fun run(block: suspend () -> Unit) = scope.launch {
        busy = true; error = null
        runCatching { block() }.onFailure { error = it.message ?: t("Something went wrong. Please try again.") }
        busy = false
    }

    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Text("🍿", fontSize = 64.sp)
        Text(t("Next Movie"), style = MaterialTheme.typography.headlineLarge, color = MaterialTheme.colorScheme.primary)
        Text(t("Pick 3 movies you love. Get picks the whole family can watch tonight."), textAlign = TextAlign.Center,
            color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 8.dp, bottom = 28.dp))

        Button(onClick = { run { GoogleSignIn.idToken(activity)?.let { store.signIn(store.api.exchangeGoogle(it)); store.refresh() } } },
            enabled = !busy, modifier = Modifier.fillMaxWidth().height(52.dp).testTag("google-sign-in")) { Text(t("Continue with Google")) }

        Spacer(Modifier.height(20.dp))
        OutlinedTextField(value = email, onValueChange = { email = it; codeSent = false }, label = { Text(t("Email")) }, singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth().testTag("email"))
        if (codeSent) {
            OutlinedTextField(value = code, onValueChange = { code = it.filter(Char::isDigit).take(6) }, label = { Text(t("6-digit code")) }, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword), modifier = Modifier.fillMaxWidth().padding(top = 8.dp).testTag("code"))
            Button(onClick = { run { store.signIn(store.api.verifyEmailCode(email.trim(), code)); store.refresh() } },
                enabled = !busy && code.length == 6, modifier = Modifier.fillMaxWidth().padding(top = 8.dp).height(48.dp)) { Text(t("Sign in")) }
            TextButton(onClick = { run { store.api.sendEmailCode(email.trim()) } }, enabled = !busy) { Text(t("Send a new code")) }
        } else {
            OutlinedButton(onClick = { run { store.api.sendEmailCode(email.trim()); codeSent = true } },
                enabled = !busy && email.contains("@"), modifier = Modifier.fillMaxWidth().padding(top = 8.dp).height(48.dp)) { Text(t("Email me a sign-in code")) }
        }

        TextButton(onClick = { run { store.signIn(store.api.guestSession()); store.refresh() } }, enabled = !busy,
            modifier = Modifier.padding(top = 16.dp).testTag("start-guest")) { Text(t("Start as guest")) }
        if (busy) CircularProgressIndicator(Modifier.padding(top = 12.dp))
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 12.dp)) }
        Text(t("By continuing you agree to the Terms and Privacy Policy at nextmovie.app."), fontSize = 11.sp, textAlign = TextAlign.Center,
            color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 20.dp))
    }
}
