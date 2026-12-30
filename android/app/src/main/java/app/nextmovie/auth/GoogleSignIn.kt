package app.nextmovie.auth

import app.nextmovie.i18n.t
import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import app.nextmovie.BuildConfig
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

/**
 * Google sign-in with Android's Credential Manager. The ID token is issued for the website's OAuth client
 * (server client id) and exchanged at /api/mobile/session, so it's the same account as on the web and iPhone.
 */
object GoogleSignIn {
    val configured get() = BuildConfig.GOOGLE_SERVER_CLIENT_ID.isNotBlank()

    /** The Google ID token, null if the person cancelled. Throws with a message on other failures. */
    suspend fun idToken(activity: Activity): String? {
        if (!configured) throw IllegalStateException(t("Google sign-in isn’t set up in this build yet."))
        val option = GetSignInWithGoogleOption.Builder(BuildConfig.GOOGLE_SERVER_CLIENT_ID).build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        return try {
            val credential = CredentialManager.create(activity).getCredential(activity, request).credential
            if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                GoogleIdTokenCredential.createFrom(credential.data).idToken
            } else throw IllegalStateException(t("Google didn’t return an account."))
        } catch (_: GetCredentialCancellationException) {
            null
        }
    }
}
