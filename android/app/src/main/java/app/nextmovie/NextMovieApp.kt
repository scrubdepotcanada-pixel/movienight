package app.nextmovie

import android.app.Application
import app.nextmovie.billing.Billing
import app.nextmovie.data.SessionStore

class NextMovieApp : Application() {
    val store by lazy { SessionStore(this) }
    val billing by lazy { Billing(this, store) }
}
