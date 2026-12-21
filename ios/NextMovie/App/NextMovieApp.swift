import GoogleSignIn
import SwiftUI

@main
struct NextMovieApp: App {
    @State private var store = SessionStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .preferredColorScheme(.dark)
                .onOpenURL { url in
                    _ = GIDSignIn.sharedInstance.handle(url)
                }
        }
    }
}

struct RootView: View {
    @Environment(SessionStore.self) private var store
    @AppStorage("hasSeenWelcome") private var hasSeenWelcome = false

    var body: some View {
        if store.isSignedIn {
            MainTabView()
        } else if !hasSeenWelcome {
            WelcomeView { withAnimation { hasSeenWelcome = true } }
        } else {
            SignInView()
        }
    }
}

struct MainTabView: View {
    @Environment(SessionStore.self) private var store
    @Environment(\.scenePhase) private var phase
    var body: some View {
        TabView {
            HomeView()
                .tabItem { Label("Pick", systemImage: "popcorn") }
            SearchView()
                .tabItem { Label("Search", systemImage: "magnifyingglass") }
            SavedPicksView()
                .tabItem { Label("Saved", systemImage: "heart") }
            SettingsView()
                .tabItem { Label("Settings", systemImage: "gearshape") }
        }
        .task(id: phase) {
            if phase == .active { await store.refreshMembership() }
        }
    }
}
