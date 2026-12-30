package app.nextmovie.i18n

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/**
 * The app's screen language: English, Persian, Spanish or French, like the iPhone app. Strings are keyed by
 * their English text (the same keys as the iPhone app's Localizable.xcstrings, so the apps say the same thing).
 * Placeholders are %1$s, %2$s… in the English key.
 */
object Lang {
    var code by mutableStateOf<String?>(null)
    val rtl get() = code == "fa"
}

fun t(english: String, vararg args: Any?): String {
    val table = when (Lang.code) { "fa" -> FA; "es" -> ES; "fr" -> FR; else -> null }
    val text = table?.get(english) ?: english
    return if (args.isEmpty()) text else runCatching { String.format(text, *args) }.getOrDefault(text)
}
