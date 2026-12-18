import NextMovieCore
import SwiftUI

struct ResultsView: View {
    @Environment(SessionStore.self) private var store
    let member: Member
    let favorites: [Movie]

    @State private var movies: [Movie] = []
    @State private var savedIds: Set<Int> = []
    @State private var loading = true
    @State private var error: String?

    var body: some View {
        Group {
            if loading {
                VStack(spacing: 16) {
                    ProgressView()
                    Text("Finding picks like \(favorites.prefix(3).map(\.title).joined(separator: ", "))…")
                        .multilineTextAlignment(.center)
                    Text("This can take up to 30 seconds.").font(.footnote).foregroundStyle(.secondary)
                }
                .padding()
            } else if let error {
                ErrorRetryView(message: error) { Task { await load() } }
            } else if movies.isEmpty {
                ContentUnavailableView("No picks found", systemImage: "film",
                                       description: Text("Try different favorites."))
            } else {
                List(movies) { movie in
                    ResultRow(movie: movie, saved: savedIds.contains(movie.id)) {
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
            async let picks = store.call { try await $0.recommendations(favorites: favorites, memberId: member.id) }
            async let saved = store.call { try await $0.savedPicks() }
            movies = try await picks.movies
            savedIds = Set((try? await saved.picks.map(\.id)) ?? [])
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't get picks. Please try again."
        }
        loading = false
    }

    private func toggleSave(_ movie: Movie) async {
        let pick = SavedPick(id: movie.id, title: movie.title, kind: .movie)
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
    let saved: Bool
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
                    ShareLink(item: movie.webURL) {
                        Label("Share", systemImage: "square.and.arrow.up")
                    }
                }
                .font(.footnote)
                .buttonStyle(.borderless)
            }
        }
        .padding(.vertical, 6)
    }
}
