import NextMovieCore
import SwiftUI

/// The Home tab: "What are we watching tonight?" with Tonight's pick, a trending row and a way into Pick 3.
/// Uses the website's purple-to-pink brand colors. Family-safe by default (the Whole Family age cap).
struct DiscoverHomeView: View {
    @Environment(SessionStore.self) private var store
    /// Switches the app to the Pick tab.
    let onPick: () -> Void

    @State private var tab: HomeTab
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var settings = false
    /// The movie whose showtimes sheet is open (theaters near you, in the app).
    @State private var showtimesFor: String?

    init(theaters: Bool = false, onPick: @escaping () -> Void) {
        self.onPick = onPick
        _tab = State(initialValue: theaters ? .theaters : .forYou)
    }
    @State private var feeds: [HomeTab: HomeFeed] = [:]
    @State private var failed = false
    @State private var cap: MaxRating = .pg
    @State private var seed: (id: Int, kind: MediaKind)?
    /// The latest saved title the first tab is based on; nil means it shows what's popular.
    @State private var seedTitle: String?
    @State private var saved = Set<String>()
    @State private var prepared = false

    static let brand = LinearGradient(colors: [Color(red: 0.75, green: 0.52, blue: 0.99), Color(red: 0.96, green: 0.45, blue: 0.71)],
                                      startPoint: .leading, endPoint: .trailing)

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    header
                    if tab != .theaters { tabs }
                    content
                    if tab == .theaters || feeds[tab] == nil { pickCard }
                }
                .padding(.horizontal)
                .padding(.bottom, 24)
            }
            .clipped()
            .padding(.bottom, tab == .theaters ? 8 : 0)
            .background(LinearGradient(colors: [Color(red: 0.078, green: 0.05, blue: 0.14), Color(red: 0.035, green: 0.029, blue: 0.067)], startPoint: .top, endPoint: .bottom).ignoresSafeArea())
            .navigationDestination(for: HomeTitle.self) { title in
                WhereToWatchView(movie: title.movie, kind: title.kind)
            }
            .refreshable { await load(force: true) }
        }
        .sheet(item: Binding(get: { showtimesFor.map(BrowserPage.Showtimes.init) }, set: { showtimesFor = $0?.title })) { target in
            ShowtimesSheet(title: target.title)
        }
        .sheet(isPresented: $settings) {
            SettingsView()
        }
        .task { await prepare() }
        .task(id: tab) { await load() }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Image("PopcornMascot").resizable().scaledToFit()
                    .frame(width: 34, height: 44).accessibilityHidden(true)
                Text(verbatim: "Next Movie")
                    .font(.system(.title, design: .rounded, weight: .heavy))
                    .foregroundStyle(Self.brand)
                    .accessibilityAddTraits(.isHeader)
                Spacer()
                Button { settings = true } label: {
                    Image(systemName: "gearshape")
                        .font(.title3.weight(.medium))
                        .frame(width: 44, height: 44)
                        .background(.white.opacity(0.1), in: Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text("Settings"))
                .accessibilityIdentifier("open-settings")
            }
            if tab != .theaters {
                Text("What are we watching tonight?")
                    .font(.system(.largeTitle, design: .rounded, weight: .heavy))
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.top, 8)
    }

    private var tabs: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 10) {
                ForEach(HomeTab.allCases.filter { $0 != .theaters }) { option in
                    Button { tab = option } label: {
                        Text(tabLabel(option))
                            .lineLimit(1)
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, 16)
                            .frame(minHeight: 40)
                            .foregroundStyle(tab == option ? Color.white : Color.primary)
                            .background(tab == option ? AnyShapeStyle(Color.accentColor) : AnyShapeStyle(Color(white: 0.16)),
                                        in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(tab == option ? .isSelected : [])
                    .accessibilityIdentifier("home-tab-\(option.rawValue)")
                }
            }
        }
    }

    @ViewBuilder private var content: some View {
        if let feed = feeds[tab] {
            if tab == .theaters {
                // Every movie now playing in the viewer's country, each with nearby showtimes.
                theaterList(([feed.pick].compactMap { $0 }) + feed.trending, region: feed.region ?? store.country,
                            worldwide: feed.worldwide == true, showtimes: feed.showtimes != false)
            } else {
                if let pick = feed.pick { hero(pick) }
                pickCard
                if !feed.trending.isEmpty { trending(feed.trending) }
            }
            if feed.pick == nil && feed.trending.isEmpty {
                Text("Nothing to show here right now.").foregroundStyle(.secondary)
            }
        } else if failed {
            ErrorRetryView(message: String(localized: "Couldn’t load tonight’s picks.", bundle: .app)) {
                Task { await load(force: true) }
            }
        } else {
            RoundedRectangle(cornerRadius: 24).fill(Color(white: 0.12)).frame(height: 420)
                .overlay(ProgressView())
                .accessibilityLabel(Text("Loading"))
        }
    }

    private func hero(_ pick: HomeTitle) -> some View {
        // A fixed-size card: the backdrop fills it without widening the screen.
        Color(white: 0.12)
            .frame(maxWidth: .infinity)
            .frame(height: 350)
            .overlay {
                AsyncImage(url: pick.backdropURL(width: 780)) { phase in
                    switch phase {
                    case .success(let image):
                        image.resizable().scaledToFill()
                    case .failure:
                        // Some titles may lack the smaller rendition.
                        AsyncImage(url: pick.backdropURL()) { image in
                            image.resizable().scaledToFill()
                        } placeholder: {
                            Color(white: 0.12)
                        }
                    default:
                        Color(white: 0.12)
                    }
                }
                .accessibilityHidden(true)
            }
            .overlay {
                LinearGradient(colors: [.clear, .black.opacity(0.35), .black.opacity(0.92)], startPoint: .top, endPoint: .bottom)
            }
            .overlay(alignment: .topLeading) {
                Label("TONIGHT’S PICK", systemImage: "sparkles")
                    .font(.caption.weight(.bold))
                    .tracking(1.5)
                    .padding(.horizontal, 12).padding(.vertical, 7)
                    .background(.black.opacity(0.55), in: Capsule())
                    .foregroundStyle(.white)
                    .padding(20)
            }
            .overlay(alignment: .bottomLeading) {
                VStack(alignment: .leading, spacing: 12) {
                    Text(pick.title)
                        .font(.system(size: 34, weight: .heavy))
                        .lineLimit(2)
                        .minimumScaleFactor(0.7)
                    Text(facts(pick))
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.85))
                    HStack(spacing: 12) {
                        NavigationLink(value: pick) {
                            Text("Explore").font(.headline)
                                .frame(maxWidth: .infinity, minHeight: 50)
                                .background(Color(red: 0.83, green: 0.69, blue: 1), in: RoundedRectangle(cornerRadius: 14))
                                .foregroundStyle(.black)
                        }
                        saveButton(pick)
                    }
                }
                .padding(20)
                .foregroundStyle(.white)
            }
            .clipShape(RoundedRectangle(cornerRadius: 24))
            .accessibilityElement(children: .contain)
    }

    private func saveButton(_ title: HomeTitle) -> some View {
        let isSaved = saved.contains(key(title))
        return Button { Task { await toggleSave(title) } } label: {
            Image(systemName: isSaved ? "heart.fill" : "plus")
                .font(.title3.weight(.semibold))
                .frame(width: 56, height: 50)
                .background(Color.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 14))
                .foregroundStyle(isSaved ? Color.pink : Color.white)
        }
        .accessibilityLabel(isSaved ? Text("Saved") : Text("Save"))
    }

    private func trending(_ titles: [HomeTitle]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Trending now").font(.title2.bold())
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 12) {
                    ForEach(titles) { title in
                        NavigationLink(value: title) {
                            VStack(alignment: .leading, spacing: 6) {
                                PosterView(movie: title.movie, width: 342)
                                    .frame(width: 130, height: 195)
                                    .clipShape(RoundedRectangle(cornerRadius: 14))
                                Text(title.title).font(.footnote.weight(.semibold)).lineLimit(1)
                                Text(facts(title, genres: 1)).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            }
                            .frame(width: 130)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            JustWatchCredit()
        }
    }

    private func theaterList(_ titles: [HomeTitle], region: String, worldwide: Bool, showtimes: Bool) -> some View {
        LazyVStack(alignment: .leading, spacing: 12) {
            Group {
                if worldwide {
                    // The country has few theater listings, so this is new releases worldwide.
                    Text("New in theaters")
                } else {
                    Text("Now playing in \(AppLanguage.current.locale.localizedString(forRegionCode: region) ?? region)")
                }
            }
            .font(.title2.bold())
            ForEach(titles) { title in
                let layout = typeSize.isAccessibilitySize
                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
                    : AnyLayout(HStackLayout(alignment: .center, spacing: 12))
                layout {
                    NavigationLink(value: title) {
                        PosterView(movie: title.movie)
                            .frame(width: 88, height: 132)
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text(title.title))
                    VStack(alignment: .leading, spacing: 6) {
                        Text(title.title)
                            .font(.system(.headline, design: .rounded, weight: .bold))
                            .fixedSize(horizontal: false, vertical: true)
                        if let line = theaterLine(title) {
                            Text(line).font(.subheadline.weight(.medium))
                                .foregroundStyle(.white.opacity(0.88))
                        }
                        if !title.genres.isEmpty {
                            Text(title.genres.prefix(2).map(\.localizedName).joined(separator: " · "))
                                .font(.footnote).foregroundStyle(.white.opacity(0.72))
                        }
                        ViewThatFits(in: .horizontal) {
                            HStack(spacing: 8) {
                                theaterActions(title, showtimes: showtimes)
                            }.fixedSize(horizontal: true, vertical: false)
                            VStack(alignment: .leading, spacing: 8) {
                                theaterActions(title, showtimes: showtimes)
                            }
                        }
                        .padding(.top, 4)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(12)
                .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 18))
                .overlay {
                    RoundedRectangle(cornerRadius: 18).strokeBorder(.white.opacity(0.09))
                        .allowsHitTesting(false)
                }
            }
        }
    }

    @ViewBuilder
    private func theaterActions(_ title: HomeTitle, showtimes: Bool) -> some View {
        if showtimes {
            Button { showtimesFor = title.title } label: {
                Label("Showtimes", systemImage: "ticket")
                    .font(.footnote.bold())
                    .foregroundStyle(Color(red: 0.10, green: 0.04, blue: 0.18))
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .frame(minHeight: 44)
                    .background(Color(red: 0.83, green: 0.70, blue: 1), in: Capsule())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text("Showtimes near you"))
            .accessibilityIdentifier("showtimes")
        }
        NavigationLink(value: title) {
            Text("Details").font(.footnote.weight(.semibold))
                .foregroundStyle(.white)
                .padding(.horizontal, 12).padding(.vertical, 8)
                .frame(minHeight: 44)
                .background(.white.opacity(0.09), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("theater-details")
    }

    /// Google lists nearby theaters and times for a movie using the viewer's location,
    /// searched in the app's language (e.g. "cartelera", "séances", "سانس سینما").
    static func showtimesURL(_ title: String, language: String = AppLanguage.current.code) -> URL {
        let phrase: String
        switch language {
        case "fa": phrase = "\(title) سانس سینما نزدیک من"
        case "es": phrase = "\(title) cartelera horarios cerca de mí"
        case "fr": phrase = "\(title) séances cinéma près de moi"
        default: phrase = "\(title) showtimes near me"
        }
        var components = URLComponents(string: "https://www.google.com/search")!
        components.queryItems = [URLQueryItem(name: "q", value: phrase), URLQueryItem(name: "hl", value: language)]
        return components.url!
    }

    /// One theater's showtimes for a movie when Apple Maps has no website for it (opened in the in-app browser).
    static func theaterShowtimesURL(theater: String, movie: String, language: String = AppLanguage.current.code) -> URL {
        var components = URLComponents(string: "https://www.google.com/search")!
        components.queryItems = [URLQueryItem(name: "q", value: "\(theater) \(movie) showtimes"), URLQueryItem(name: "hl", value: language)]
        return components.url!
    }

    private func theaterLine(_ title: HomeTitle) -> String? {
        var parts: [String] = []
        if let rating = title.certification, !rating.isEmpty, rating != "NR" { parts.append(rating) }
        if let date = title.releaseDate, let parsed = Self.dayFormat.date(from: date) {
            let day = parsed.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted).locale(AppLanguage.current.locale))
            parts.append(day)
        }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    private static let dayFormat: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    private var pickCard: some View {
        Button(action: onPick) {
            HStack(spacing: 14) {
                Image(systemName: "ticket.fill").font(.largeTitle).foregroundStyle(Self.brand).rotationEffect(.degrees(-12)).frame(width: 44, height: 48).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 4) {
                    Text("Get picks made for you").font(.headline)
                    Text("Pick 3 favorites and we’ll find what to watch next.")
                        .font(.subheadline).foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").foregroundStyle(.secondary)
            }
            .padding(16)
            .background(Color.accentColor.opacity(0.18), in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.accentColor.opacity(0.6)))
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("home-pick-3")
    }

    /// The first tab says what it's based on: the latest saved title, or what's popular.
    /// It never says "For you", because a family account doesn't tell Home who is watching.
    private func tabLabel(_ option: HomeTab) -> String {
        guard option == .forYou else { return NSLocalizedString(option.label, bundle: .app, comment: "Home tab") }
        guard let seedTitle, !seedTitle.isEmpty else { return String(localized: "Popular", bundle: .app) }
        let short = seedTitle.count > 22 ? String(seedTitle.prefix(21)) + "…" : seedTitle
        return String(localized: "Like \(short)", bundle: .app)
    }

    // MARK: - Data

    private func facts(_ title: HomeTitle, genres count: Int = 2) -> String {
        ([title.year] + title.genres.prefix(count).map { Optional($0.localizedName) }).compactMap { $0 }.joined(separator: " · ")
    }

    private func key(_ title: HomeTitle) -> String { "\(title.kind.rawValue)-\(title.id)" }

    private func fetchMembers() async -> [Member]? {
        try? await store.call { try await $0.members() }
    }

    private func fetchSaved() async -> SavedPicksResponse? {
        try? await store.call { try await $0.savedPicks() }
    }

    /// Home needs the family cap and latest save. Cinema listings only use location and language.
    private func prepare() async {
        prepared = false
        if tab == .theaters {
            await store.loadCountryIfNeeded()
            guard !Task.isCancelled else { return }
            prepared = true
            await load(force: true)
            return
        }

        async let profiles = fetchMembers()
        async let picks = fetchSaved()
        await store.loadCountryIfNeeded()
        let (members, savedPicks) = await (profiles, picks)
        guard !Task.isCancelled else { return }
        if let members {
            let newCap: MaxRating = members.isEmpty ? .pg : Member.wholeFamily(members).effectiveMaxRating
            if cap != newCap { feeds.removeAll() }
            cap = newCap
        }
        if let savedPicks {
            saved = Set(savedPicks.picks.map { "\($0.kind.rawValue)-\($0.id)" })
            seed = nil; seedTitle = nil
            if let latest = savedPicks.picks.first { seed = (latest.id, latest.kind); seedTitle = latest.title }
        }
        prepared = true
        await load(force: true)
    }

    private func load(force: Bool = false) async {
        guard prepared, force || feeds[tab] == nil else { return }
        let current = tab
        let rating = cap
        let forYouSeed = current == .forYou ? seed : nil
        failed = false
        do {
            let feed = try await store.call { client in try await client.home(tab: current, maxRating: rating, seed: forYouSeed) }
            guard !Task.isCancelled else { return }
            feeds[current] = feed
        } catch {
            if !Task.isCancelled && feeds[current] == nil { failed = true }
        }
    }

    private func toggleSave(_ title: HomeTitle) async {
        let pick = SavedPick(id: title.id, title: title.title, kind: title.kind)
        let wasSaved = saved.contains(key(title))
        if wasSaved { saved.remove(key(title)) } else { saved.insert(key(title)) }
        do {
            if wasSaved { try await store.call { try await $0.removeSaved(pick) } }
            else { try await store.call { try await $0.save(pick) } }
        } catch {
            if wasSaved { saved.insert(key(title)) } else { saved.remove(key(title)) }
        }
    }
}
