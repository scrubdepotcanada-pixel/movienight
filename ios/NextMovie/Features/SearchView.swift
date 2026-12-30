import NextMovieCore
import SafariServices
import SwiftUI

/// Look up any movie or show and see where it streams in your country.
struct SearchView: View {
    @Environment(SessionStore.self) private var store
    @State private var query = ""
    @State private var kind: MediaKind = .movie
    @State private var results: [Movie] = []
    @State private var searching = false
    @State private var failed = false

    private var trimmed: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            List {
                Picker("Type", selection: $kind) {
                    Text("Movies").tag(MediaKind.movie)
                    Text("Shows").tag(MediaKind.show)
                }
                .pickerStyle(.segmented)
                .listRowSeparator(.hidden)

                if trimmed.isEmpty {
                    ContentUnavailableView("Find where to watch", systemImage: "magnifyingglass",
                                           description: Text("Search any movie or show to see if it’s streaming on Netflix, Disney+, Prime Video and more in your country."))
                        .listRowSeparator(.hidden)
                } else if failed {
                    ErrorRetryView(message: String(localized: "Search didn’t work. Please try again.", bundle: .app)) { failed = false; rerun.toggle() }
                        .listRowSeparator(.hidden)
                } else if results.isEmpty && !searching {
                    ContentUnavailableView.search(text: trimmed).listRowSeparator(.hidden)
                } else {
                    ForEach(results) { movie in
                        NavigationLink(value: movie) {
                            HStack(spacing: 12) {
                                PosterView(movie: movie, width: 92).frame(width: 50)
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(movie.title).font(.headline)
                                    Text([movie.year, movie.certification].compactMap { $0 }.joined(separator: " · "))
                                        .font(.subheadline).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                }
            }
            .listStyle(.plain)
            .overlay { if searching && results.isEmpty { ProgressView() } }
            .navigationTitle("Search")
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always),
                        prompt: kind == .show ? Text("Search a show") : Text("Search a movie"))
            .navigationDestination(for: Movie.self) { movie in
                WhereToWatchView(movie: movie, kind: kind)
            }
            .task(id: "\(kind.rawValue)|\(trimmed)|\(rerun)") { await search() }
            .task { await store.loadCountryIfNeeded() }
        }
    }

    @State private var rerun = false

    private func search() async {
        guard !trimmed.isEmpty else { results = []; searching = false; return }
        // Wait for the user to pause typing; a new keystroke cancels this task.
        do { try await Task.sleep(for: .milliseconds(350)) } catch { return }
        searching = true
        failed = false
        do {
            let found = try await store.call { client in try await client.search(trimmed, kind: kind) }
            guard !Task.isCancelled else { return }
            results = found
        } catch {
            if !Task.isCancelled { failed = true; results = [] }
        }
        if !Task.isCancelled { searching = false }
    }
}

/// Streaming, rental and purchase options for one title in the user's country.
struct WhereToWatchView: View {
    @Environment(SessionStore.self) private var store
    let movie: Movie
    let kind: MediaKind

    @State private var providers: WatchProviders?
    @State private var details: TitleDetails?
    @State private var failed = false
    @State private var saved = false
    @State private var showingTrailer = false
    @State private var theaters: TheaterFinder?
    @State private var browsing: BrowserPage?

    private var countryName: String {
        Locale.current.localizedString(forRegionCode: store.country) ?? store.country
    }

    var body: some View {
        List {
            Section {
                HStack(alignment: .top, spacing: 14) {
                    PosterView(movie: movie, width: 185).frame(width: 100)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(movie.title).font(.title3.bold())
                        Text([movie.year, movie.certification, details?.runtime.map { String(localized: "\($0) min", bundle: .app) }]
                            .compactMap { $0 }.joined(separator: " · "))
                            .font(.subheadline).foregroundStyle(.secondary)
                        HStack(spacing: 14) {
                            Button {
                                showingTrailer = true
                            } label: {
                                Label("Trailer", systemImage: "play.fill")
                            }
                            Button {
                                Task { await toggleSave() }
                            } label: {
                                Label(saved ? "Saved" : "Save", systemImage: saved ? "heart.fill" : "heart")
                            }
                        }
                        .font(.subheadline.weight(.semibold))
                        .buttonStyle(.borderless)
                        .padding(.top, 4)
                    }
                }
                // What the movie is about.
                if let overview = [details?.overview, movie.overview].compactMap({ $0 }).first(where: { !$0.isEmpty }) {
                    Text(overview)
                        .font(.body)
                        .foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("overview")
                }
                // Opens Pick 3 in this title's category with it already picked.
                MoreLikeThisButton(movie: Movie(id: movie.id, title: movie.title, posterPath: movie.posterPath,
                                                voteAverage: movie.voteAverage, overview: movie.overview,
                                                releaseDate: movie.releaseDate, certification: movie.certification,
                                                genreIds: movie.genreIds ?? details?.genreIds),
                                   kind: kind)
            }

            if let providers {
                let stream = providers.flatrate ?? []
                let rent = providers.rent ?? []
                let buy = providers.buy ?? []
                if stream.isEmpty && rent.isEmpty && buy.isEmpty {
                    Section {
                        if let note = details?.upcomingNote() {
                            upcoming(note)
                        } else {
                            Label("Not available to stream, rent or buy in \(countryName) right now.", systemImage: "tv.slash")
                                .foregroundStyle(.secondary)
                        }
                    }
                } else {
                    providerSection("Stream · included with a subscription", stream, color: .green)
                    providerSection("Rent", rent, color: .secondary)
                    providerSection("Buy", buy, color: .secondary)
                }
                if kind == .movie, details?.inTheaters == true {
                    Section {
                        if let theaters {
                            NearbyTheaters(finder: theaters, movie: movie.title) { browsing = BrowserPage(url: $0) }
                        } else {
                            Button {
                                let finder = TheaterFinder()
                                theaters = finder
                                Task { await finder.start() }
                            } label: {
                                Label("Find theaters near me", systemImage: "location")
                                    .font(.headline)
                                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                            }
                            .accessibilityIdentifier("find-theaters")
                        }
                    } header: {
                        Text("In theaters near you")
                    } footer: {
                        Text("Theaters up to 30 km away, closest first.")
                    }
                }
                Section {
                } footer: {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Availability for \(countryName). Change your streaming country in Settings.")
                        JustWatchCredit()
                    }
                }
            } else if failed {
                ErrorRetryView(message: String(localized: "Couldn’t check where it’s streaming.", bundle: .app)) { Task { await load() } }
            } else {
                Section { ProgressView("Checking where it’s streaming…") }
            }
        }
        .navigationTitle("Where to watch")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .sheet(item: $browsing) { page in InAppBrowser(url: page.url).ignoresSafeArea() }
        .sheet(isPresented: $showingTrailer) {
            TrailerSheet(url: details?.trailerURL ?? movie.trailerSearch(kind: kind))
        }
    }

    @ViewBuilder
    private func providerSection(_ title: LocalizedStringKey, _ list: [Provider], color: Color) -> some View {
        if !list.isEmpty {
            Section(title) {
                ForEach(list, id: \.providerId) { provider in
                    HStack(spacing: 12) {
                        AsyncImage(url: provider.logoPath.flatMap { URL(string: "https://image.tmdb.org/t/p/w92\($0)") }) { image in
                            image.resizable()
                        } placeholder: {
                            Color(white: 0.2)
                        }
                        .frame(width: 36, height: 36)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                        .accessibilityHidden(true)
                        Text(provider.providerName).font(.body.weight(.medium))
                        Spacer()
                        if color == .green {
                            Image(systemName: "checkmark.circle.fill").foregroundStyle(.green).accessibilityHidden(true)
                        }
                    }
                }
            }
        }
    }

    private func load() async {
        failed = false
        async let saves = try? store.call { try await $0.savedPicks() }
        async let info = try? store.call { client in try await client.details(for: movie.id, kind: kind) }
        do {
            providers = try await store.call { client in try await client.whereToWatch(id: movie.id, kind: kind) }
        } catch {
            if !Task.isCancelled { failed = true }
        }
        details = await info
        saved = await saves?.picks.contains { $0.id == movie.id && $0.kind == kind } ?? false
    }

    private func toggleSave() async {
        let pick = SavedPick(id: movie.id, title: movie.title, kind: kind)
        let wasSaved = saved
        saved.toggle()
        do {
            try await store.call { client in
                if wasSaved { try await client.removeSaved(pick) } else { try await client.save(pick) }
            }
        } catch {
            saved = wasSaved
        }
    }
}

private struct TrailerSheet: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController { SFSafariViewController(url: url) }
    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}

extension WhereToWatchView {
    /// "Coming soon" with the date and network, or "premiered, not listed in your country yet".
    @ViewBuilder func upcoming(_ note: UpcomingNote) -> some View {
        let day = note.date.formatted(Date.FormatStyle(date: .long, time: .omitted).locale(AppLanguage.current.locale))
        VStack(alignment: .leading, spacing: 6) {
            switch note.kind {
            case .comingSoon:
                Label("Coming soon", systemImage: "calendar.badge.clock").font(.headline).foregroundStyle(.orange)
                if kind == .movie {
                    Text("In theaters \(day)")
                } else if let network = note.network {
                    Text("Premieres \(day) on \(network)")
                } else {
                    Text("Premieres \(day)")
                }
            case .notListedYet:
                Label("Just released", systemImage: "sparkles").font(.headline).foregroundStyle(.orange)
                if let network = note.network {
                    Text("Premiered \(day) on \(network)")
                } else {
                    Text("Released \(day)")
                }
                Text("Where to watch in \(countryName) isn’t listed yet. Check back soon.")
                    .font(.subheadline).foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("coming-soon")
    }
}

