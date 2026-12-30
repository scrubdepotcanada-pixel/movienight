package app.nextmovie

import app.nextmovie.data.Movie
import app.nextmovie.data.TitleDetails
import app.nextmovie.data.WatchProviders
import app.nextmovie.data.parse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Real responses saved from the live server, decoded the way the app does. */
class LiveJsonTest {
    private fun read(name: String) = javaClass.classLoader!!.getResource(name)!!.readText()

    @Test fun search() { val list = parse<List<Movie>>(read("search-inside-out.json")); assertTrue(list.isNotEmpty() && list[0].title == "Inside Out") }
    @Test fun providers() { parse<WatchProviders>(read("providers.json")) }
    @Test fun details() { assertTrue(parse<TitleDetails>(read("details.json")).overview?.isNotBlank() == true) }
}
