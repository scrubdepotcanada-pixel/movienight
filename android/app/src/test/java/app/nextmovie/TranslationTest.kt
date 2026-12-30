package app.nextmovie

import app.nextmovie.i18n.ES
import app.nextmovie.i18n.FA
import app.nextmovie.i18n.FR
import app.nextmovie.i18n.Lang
import app.nextmovie.i18n.t
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class TranslationTest {
    private val keys: Set<String> by lazy {
        val pattern = Regex("""\bt\("((?:[^"\\]|\\.)*)"""")
        File("src/main/java").walkTopDown().filter { it.extension == "kt" && it.name != "Translations.kt" }
            .flatMap { f -> pattern.findAll(f.readText()).map { it.groupValues[1].replace("\\$", "$").replace("\\\"", "\"") } }
            .toSet()
    }

    @Test fun everyScreenTextIsTranslated() {
        assertTrue("found the app's texts", keys.size > 100)
        for ((name, table) in listOf("fa" to FA, "es" to ES, "fr" to FR)) {
            val missing = keys.filter { it !in table }
            assertTrue("$name is missing: $missing", missing.isEmpty())
        }
    }

    @Test fun placeholdersMatch() {
        val ph = Regex("%\\d\\\$s")
        for (table in listOf(FA, ES, FR)) for ((en, tr) in table) {
            assertEquals("placeholders in “$en” → “$tr”", ph.findAll(en).map { it.value }.toSet(), ph.findAll(tr).map { it.value }.toSet())
        }
    }

    @Test fun switchesLanguage() {
        Lang.code = "es"; assertEquals("Elige 2 más", t("Pick %1\$s more", 2))
        Lang.code = "fa"; assertTrue(Lang.rtl)
        Lang.code = null; assertEquals("Pick 2 more", t("Pick %1\$s more", 2))
    }
}
