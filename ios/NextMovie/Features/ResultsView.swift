import NextMovieCore
import SwiftUI

enum PickSource: Hashable {
    case favorites([Movie], Genre?)
    case mood(String)
}

struct ResultsView: View {
    @Environment(SessionStore.self) private var store
    let member: Member
    let kind: MediaKind
    let source: PickSource

    @State private var movies: [Movie] = []
    @State private var savedIds: Set<Int> = []
    @State private var loading = true
    @State private var error: String?

    private var loadingText: String {
        switch source {
        case .favorites(let favorites, _): return "Finding picks like \(favorites.prefix(3).map(\.title).joined(separator: ", "))…"
        case .mood(let mood): return "Finding picks for “\(mood)”…"
        }
    }

    var body: some View {
        Group {
            if loading {
                VStack(spacing: 16) {
                    ProgressView()
                    Text(loadingText).multilineTextAlignment(.center)
                    Text("This can take up to 30 seconds.").font(.footnote).foregroundStyle(.secondary)
                }
                .padding()
            } else if let error {
                ErrorRetryView(message: error) { Task { await load() } }
            } else if movies.isEmpty {
                ContentUnavailableView("No picks found", systemImage: "film",
                                       description: Text("Try different favorites or another mood."))
            } else {
                List(movies) { movie in
                    ResultRow(movie: movie, kind: kind, saved: savedIds.contains(movie.id),
                              onServices: movie.streams(on: member.serviceIds)) {
                        Task { await toggleSave(movie) }
                    }
                }
                .listStyle(.plain)
            }
        }
        .navigationTitle("Picks for \(member.name)")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func load() async {
        loading = true
        error = nil
        do {
            async let saved = store.call { try await $0.savedPicks() }
            let response: RecommendationsResponse
            switch source {
            case .favorites(let favorites, let genre):
                response = try await store.call {
                    try await $0.recommendations(kind: kind, favorites: favorites, memberId: member.id,
                                                 genre: genre, serviceIds: member.serviceIds)
                }
            case .mood(let mood):
                response = try await store.call { try await $0.moodPicks(mood: mood, kind: kind, memberId: member.id) }
            }
            movies = watchableFirst(response.movies, serviceIds: member.serviceIds)
            savedIds = Set((try? await saved.picks.map(\.id)) ?? [])
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't get picks. Please try again."
        }
        loading = false
    }

    private func toggleSave(_ movie: Movie) async {
        let pick = SavedPick(id: movie.id, title: movie.title, kind: kind)
        let wasSaved = savedIds.contains(movie.id)
        if wasSaved { savedIds.remove(movie.id) } else { savedIds.insert(movie.id) }
        do {
            try await store.call { client in
                if wasSaved { try await client.removeSaved(pick) } else { try await client.save(pick) }
            }
        } catch {
            if wasSaved { savedIds.insert(movie.id) } else { savedIds.remove(movie.id) }
        }
    }
}

struct ResultRow: View {
    let movie: Movie
    let kind: MediaKind
    let saved: Bool
    let onServices: Bool
    let onToggleSave: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            PosterView(movie: movie, width: 185).frame(width: 90)
            VStack(alignment: .leading, spacing: 6) {
                Text(movie.title).font(.headline)
                Text([movie.year, movie.certification, movie.voteAverage.map { String(format: "★ %.1f", $0) }]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                if onServices {
                    Label("On your services", systemImage: "checkmark.circle.fill")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.green)
                }
                if let reason = movie.reason {
                    Text(reason).font(.callout).lineLimit(3)
                }
                if let providers = movie.providers {
                    Text(providers.summary).font(.footnote).foregroundStyle(.tint)
                }
                HStack(spacing: 16) {
                    Button(action: onToggleSave) {
                        Label(saved ? "Saved" : "Save", systemImage: saved ? "heart.fill" : "heart")
                    }
                    if kind == .movie {
                        ShareLink(item: movie.webURL) {
                            Label("Share", systemImage: "square.and.arrow.up")
                        }
                    }
                }
                .font(.footnote)
                .buttonStyle(.borderless)
            }
        }
        .padding(.vertical, 6)
    }
}
