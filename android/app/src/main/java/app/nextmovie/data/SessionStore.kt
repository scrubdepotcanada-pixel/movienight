package app.nextmovie.data

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import java.util.Locale

/** App-wide state: the session (kept encrypted on the device), profiles, Premium and the streaming country. */
class SessionStore(private val context: Context) {
    private val prefs: SharedPreferences = runCatching {
        EncryptedSharedPreferences.create(context, "session",
            MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM)
    }.getOrElse { context.getSharedPreferences("session-fallback", Context.MODE_PRIVATE) }

    var session by mutableStateOf(load())
        private set
    var members by mutableStateOf<List<Member>>(emptyList())
    var premium by mutableStateOf<PremiumStatus?>(null)
    var country by mutableStateOf("US")
    var language by mutableStateOf(prefs.getString("language", null) ?: contentLanguage(Locale.getDefault().language))
        private set
    /** "More like this": a title to open Pick 3 with (already picked) and the profile it's for. */
    var likeThis by mutableStateOf<Pair<Movie, MediaKind>?>(null)
    var requestedTab by mutableStateOf<String?>(null)

    val api = Api(context, session, language)

    init { app.nextmovie.i18n.Lang.code = language }
    val signedIn get() = session != null
    val isPremium get() = premium?.isPremium == true

    private fun load(): SessionToken? = prefs.getString("token", null)?.let { runCatching { json.decodeFromString<SessionToken>(it) }.getOrNull() }

    fun signIn(token: SessionToken) {
        prefs.edit().putString("token", json.encodeToString(SessionToken.serializer(), token)).apply()
        session = token
        api.session = token
    }

    fun signOut() {
        prefs.edit().remove("token").apply()
        session = null; api.session = null; members = emptyList(); premium = null
    }

    fun chooseLanguage(code: String?) {
        language = code?.takeIf { it in CONTENT_LANGUAGES }
        prefs.edit().putString("language", language).apply()
        api.language = language
        // The screens switch with the content, like the iPhone app's language picker.
        app.nextmovie.i18n.Lang.code = language
    }

    /** Runs an API call; an expired session signs out so the app shows sign-in again. */
    suspend fun <T> call(block: suspend (Api) -> T): T = try {
        block(api)
    } catch (e: ApiException) {
        if (e.unauthorized && session != null && !session!!.isGuest) signOut()
        throw e
    }

    suspend fun refresh() {
        runCatching { country = api.country(); api.region = country }
        if (session == null) return
        runCatching { members = call { it.members() } }
        refreshPremium()
    }

    suspend fun refreshPremium() {
        if (session == null) return
        runCatching { premium = call { it.premium() } }
    }

    companion object {
        val CONTENT_LANGUAGES = setOf("fa", "es", "fr")
        fun contentLanguage(code: String?) = code?.lowercase()?.takeIf { it in CONTENT_LANGUAGES }
    }
}
