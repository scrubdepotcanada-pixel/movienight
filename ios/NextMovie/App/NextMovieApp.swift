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
    @AppStorage(AppLanguage.storageKey) private var language = AppLanguage.system.rawValue

    var body: some View {
        let chosen = AppLanguage(rawValue: language) ?? .system
        // Changing the language rebuilds the screens, so text and movie data reload in it at once.
        LanguageRoot()
            .environment(\.locale, chosen.locale)
            .environment(\.layoutDirection, chosen.isRightToLeft ? .rightToLeft : .leftToRight)
            .id(language)
    }
}

private struct LanguageRoot: View {
    @Environment(SessionStore.self) private var store
    @AppStorage("hasSeenWelcome") private var hasSeenWelcome = false

    var body: some View {
        if store.isSignedIn {
            MainTabView()
                .task { await store.listenForPurchases() }
                .task { await store.syncPurchases() }
        } else if !hasSeenWelcome {
            WelcomeView { withAnimation { hasSeenWelcome = true } }
        } else {
            SignInView()
        }
    }
}

/// Debug-only launch switches used by the App Store screenshot UI tests. Compiled out of App Store builds.
enum ScreenshotMode {
    #if DEBUG
    static let plans = ProcessInfo.processInfo.arguments.contains("-ScreenshotPlans")
    #else
    static let plans = false
    #endif
}

struct MainTabView: View {
    @Environment(SessionStore.self) private var store
    @Environment(\.scenePhase) private var phase
    @State private var screenshotPlans = ScreenshotMode.plans
    @State private var selectedTab = 0
    var body: some View {
        TabView(selection: $selectedTab) {
            DiscoverHomeView(onPick: { selectedTab = 1 })
                .tabItem { Label("Home", systemImage: "house") }
                .tag(0)
            HomeView()
                .tabItem { Label("Pick", systemImage: "popcorn") }
                .tag(1)
            SearchView()
                .tabItem { Label("Search", systemImage: "magnifyingglass") }
                .tag(2)
            SavedPicksView()
                .tabItem { Label("Saved", systemImage: "heart") }
                .tag(3)
            DiscoverHomeView(theaters: true, onPick: { selectedTab = 1 })
                .tabItem { Label("In theaters", systemImage: "ticket") }
                .tag(4)
        }
        .task(id: phase) {
            if phase == .active { await store.refreshMembership() }
        }
        .sheet(isPresented: $screenshotPlans) { PremiumPlansView() }
        .onChange(of: store.requestedTab) { _, tab in
            if let tab { selectedTab = tab; store.requestedTab = nil }
        }
    }
}
