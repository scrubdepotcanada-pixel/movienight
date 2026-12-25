import NextMovieCore
import SwiftUI
import SafariServices

struct SavedPicksView: View {
    @Environment(SessionStore.self) private var store
    @State private var picks: [SavedPick] = []
    @State private var alerts = false
    @State private var changingAlerts = false
    @State private var loading = true
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Group {
                if loading && picks.isEmpty {
                    List(0..<3, id: \.self) { _ in
                        Text("Loading saved pick").redacted(reason: .placeholder)
                    }
                } else if let error {
                    ErrorRetryView(message: error) { Task { await load() } }
                } else if picks.isEmpty && !alerts {
                    ContentUnavailableView("No saved picks yet", systemImage: "heart",
                                           description: Text(store.guest ? "Guest saves stay on this device until you leave the session." : "Tap Save on a recommendation to keep it here. Saved picks sync with nextmovie.app."))
                } else {
                    List {
                        if store.membership?.isPremium == true {
                            Section {
                                Toggle("Streaming email alerts", isOn: Binding(get: { alerts }, set: { enabled in
                                    changingAlerts = true
                                    Task {
                                        defer { changingAlerts = false }
                                        do {
                                            try await store.call { try await $0.setAlerts(enabled) }
                                            await load()
                                        } catch { self.error = error.localizedDescription }
                                    }
                                })).disabled(changingAlerts)
                            } footer: {
                                Text("Email me when a saved title becomes available on my services. Turn off and on again to update the country.")
                            }
                        }
                        ForEach(picks, id: \.mediaKey) { pick in
                            NavigationLink(value: pick) {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(pick.title).font(.headline)
                                    Text(pick.kind == .movie ? "Movie" : "TV show")
                                        .font(.caption).foregroundStyle(.secondary)
                                    if let services = pick.streamingOn, !services.isEmpty {
                                        Text("Streaming now on \(services.joined(separator: ", "))")
                                            .font(.footnote).foregroundStyle(.green)
                                    }
                                }
                            }
                        }
                        .onDelete { offsets in
                            Task { await remove(offsets) }
                        }
                    }
                }
            }
            .navigationTitle("Saved")
            .navigationDestination(for: SavedPick.self) { pick in
                SavedTitleView(pick: pick)
            }
            .task { await load() }
            .refreshable { await load() }
        }
    }

    private func load() async {
        error = nil
        do {
            let response = try await store.call { try await $0.savedPicks() }
            picks = response.picks
            alerts = response.alerts?.enabled == true
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? String(localized: "Couldn't load saved picks.", bundle: .app)
        }
        loading = false
    }

    private func remove(_ offsets: IndexSet) async {
        let removed = offsets.map { picks[$0] }
        picks.remove(atOffsets: offsets)
        for pick in removed {
            do {
                try await store.call { try await $0.removeSaved(pick) }
            } catch {
                await load()
                return
            }
        }
    }
}

private extension SavedPick {
    var mediaKey: String { "\(kind.rawValue)-\(id)" }
}

private struct SavedTitleView: View {
    @Environment(SessionStore.self) private var store
    let pick: SavedPick
    @State private var details: TitleDetails?
    @State private var failed = false
    @State private var showingTrailer = false

    var body: some View {
        Group {
            if let details {
                content(details)
            } else if failed {
                ErrorRetryView(message: String(localized: "Couldn’t load details for \(pick.title).", bundle: .app)) {
                    Task { await load() }
                }
            } else {
                ProgressView("Loading details…")
            }
        }
        .navigationTitle(pick.title)
        .navigationBarTitleDisplayMode(.inline)
        .task { if details == nil { await load() } }
    }

    private func content(_ details: TitleDetails) -> some View {
        let movie = Movie(id: pick.id, title: pick.title, posterPath: details.posterPath, overview: details.overview,
                          releaseDate: details.releaseDate, certification: details.certification, genreIds: details.genreIds)
        let facts = [movie.year, details.certification,
                     details.runtime.map { pick.kind == .movie ? String(localized: "\($0) min", bundle: .app) : String(localized: "\($0) min per episode", bundle: .app) },
                     details.seasons.map { $0 == 1 ? String(localized: "1 season", bundle: .app) : String(localized: "\($0) seasons", bundle: .app) },
                     details.voteAverage.flatMap { $0 > 0 ? String(format: "★ %.1f", $0) : nil }]
            .compactMap { $0 }.joined(separator: " · ")
        return ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .top, spacing: 16) {
                    if movie.posterPath != nil {
                        PosterView(movie: movie).frame(width: 110)
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        Text(pick.title).font(.title2.bold())
                        if !facts.isEmpty { Text(facts).font(.subheadline).foregroundStyle(.secondary) }
                        if let genres = details.genres, !genres.isEmpty {
                            Text(genres.joined(separator: " · ")).font(.subheadline)
                        }
                    }
                }
                if let services = pick.streamingOn, !services.isEmpty {
                    Label(String(localized: "Stream on \(services.joined(separator: ", "))", bundle: .app), systemImage: "tv")
                        .foregroundStyle(.green)
                }
                Button {
                    showingTrailer = true
                } label: {
                    Label(details.trailerURL == nil ? "Find trailer on YouTube" : "Watch trailer",
                          systemImage: "play.fill")
                        .frame(maxWidth: .infinity, minHeight: 36)
                }
                .buttonStyle(.borderedProminent)
                MoreLikeThisButton(movie: movie, kind: pick.kind)
                if let overview = details.overview, !overview.isEmpty {
                    Text(overview).lineSpacing(4)
                }
                if let director = details.director {
                    Text(pick.kind == .show ? "Created by \(director)" : "Directed by \(director)").font(.headline)
                }
                if let cast = details.cast, !cast.isEmpty {
                    Divider()
                    Text("Cast").font(.headline)
                    ForEach(cast.indices, id: \.self) { index in
                        VStack(alignment: .leading) {
                            Text(cast[index].name)
                            if let role = cast[index].character, !role.isEmpty {
                                Text(role).font(.subheadline).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding()
        }
        .sheet(isPresented: $showingTrailer) {
            TrailerBrowser(url: details.trailerURL ?? movie.trailerSearch(kind: pick.kind))
        }
    }

    private func load() async {
        failed = false
        do {
            details = try await store.call { try await $0.details(for: pick.id, kind: pick.kind) }
        } catch {
            if !Task.isCancelled { failed = true }
        }
    }
}

private struct TrailerBrowser: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        SFSafariViewController(url: url)
    }

    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
