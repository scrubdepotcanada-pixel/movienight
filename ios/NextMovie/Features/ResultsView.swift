import NextMovieCore
import SwiftUI

struct ResultsView: View {
    @Environment(SessionStore.self) private var store
    let member: Member
    let session: PickSession
    let history: PickHistory

    @State private var savedIds: Set<Int> = []
    @State private var ratingFailed = false

    private var kind: MediaKind { session.kind }
    private var busy: Bool { history.refreshing.contains(session.id) }
    private var failed: Bool { history.failed.contains(session.id) }
    private var pending: Set<Int> { history.pending[session.id] ?? [] }
    private var current: PickSession? { history.sessions.first { $0.id == session.id } }

    var body: some View {
        List {
            VStack(alignment: .leading, spacing: 6) {
                Text(session.title).font(.headline)
                Text("Seen it? Swipe right if you liked it or left if you didn’t.")
                    .font(.subheadline).foregroundStyle(.secondary)
                if busy {
                    ProgressView(session.movies.isEmpty ? "Finding picks…" : "Updating your picks…")
                } else if failed {
                    Text("Couldn’t find fresh picks. Your ratings are saved.").foregroundStyle(.orange)
                    Button("Try again") { Task { await refresh() } }.disabled(!pending.isEmpty)
                } else {
                    Text("\(session.progress) of 5 ratings toward your next update")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
            // Never show a cached list produced under another age limit.
            if session.cap == member.effectiveMaxRating {
                ForEach(session.taste.ranked(session.movies, services: member.serviceIds)) { movie in
                    ResultRow(movie: movie, kind: kind, saved: savedIds.contains(movie.id),
                              onServices: movie.streams(on: member.serviceIds),
                              pending: pending.contains(movie.id),
                              onToggleSave: { Task { await toggleSave(movie) } },
                              rate: { rate(movie, liked: $0) })
                }
            }
            if !busy && !failed && session.taste.count > 0 {
                Button("Get fresh picks", systemImage: "arrow.clockwise") {
                    Task { await refresh() }
                }
                .disabled(!pending.isEmpty)
            }
        }
        .listStyle(.plain)
        .navigationTitle("Picks for \(member.name)")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if let entry = current, entry.movies.isEmpty || entry.needsRefresh || entry.cap != member.effectiveMaxRating {
                await refresh()
            }
        }
        .task {
            if let saved = try? await store.call({ try await $0.savedPicks() }) {
                savedIds = Set(saved.picks.filter { $0.kind == kind }.map(\.id))
            }
        }
        .alert("Rating wasn’t saved", isPresented: $ratingFailed) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("The title is still in your picks. Please try again.")
        }
    }

    private func rate(_ movie: Movie, liked: Bool) {
        guard history.beginRating(session.id, movie: movie) else { return }
        Task {
            do {
                try await store.call {
                    try await $0.rate(movie, liked: liked, memberId: member.id, kind: kind, category: session.source.category)
                }
                withAnimation { history.finishRating(session.id, movie: movie, liked: liked) }
                if let entry = current, entry.needsRefresh || entry.movies.isEmpty {
                    await refresh()
                }
            } catch {
                history.finishRating(session.id, movie: movie, liked: nil)
                ratingFailed = true
            }
        }
    }

    private func refresh() async {
        guard let snapshot = history.beginRefresh(session.id) else { return }
        let cap = member.effectiveMaxRating
        do {
            let response: RecommendationsResponse
            switch snapshot.source {
            case .favorites(let favorites, let genre):
                response = try await store.call {
                    try await $0.recommendations(kind: kind, favorites: favorites, memberId: member.id,
                                                 genre: genre, serviceIds: member.serviceIds,
                                                 refreshOnly: snapshot.hasResults,
                                                 shownIds: snapshot.movies.map(\.id))
                }
            case .mood(let mood):
                response = try await store.call { try await $0.moodPicks(mood: mood, kind: kind, memberId: member.id) }
            }
            history.finishRefresh(snapshot, results: response.movies, cap: cap)
            if !history.failed.contains(snapshot.id), current?.needsRefresh == true {
                await refresh()
            }
        } catch {
            history.finishRefresh(snapshot, results: nil, cap: cap)
        }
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
    let pending: Bool
    let onToggleSave: () -> Void
    let rate: (Bool) -> Void
    @Environment(SessionStore.self) private var store
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var expanded = false
    @State private var angle = 0.0
    @State private var details: TitleDetails?
    @State private var unavailable = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 8) {
                if expanded {
                    Text(movie.title).font(.headline)
                    back
                } else {
                    front
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
            .rotation3DEffect(.degrees(angle), axis: (x: 0, y: 1, z: 0))
            .onTapGesture { flip() }

            if let providers = movie.providers {
                Text(providers.summary).font(.footnote).foregroundStyle(.secondary)
            }
            HStack(spacing: 10) {
                Button(expanded ? "Close" : "Details", action: flip)
                if let trailer = details?.trailerURL {
                    Link("▶ YouTube trailer", destination: trailer)
                        .accessibilityLabel("Watch trailer on YouTube")
                } else {
                    Link("Find trailer", destination: movie.trailerSearch(kind: kind))
                        .accessibilityLabel("Search YouTube for the trailer")
                }
                Spacer(minLength: 0)
                Button(action: onToggleSave) {
                    Image(systemName: saved ? "heart.fill" : "heart")
                        .foregroundStyle(saved ? Color.pink : Color.accentColor)
                        .frame(minWidth: 32, minHeight: 44)
                }
                .accessibilityLabel(saved ? "Remove from saved" : "Save")
                if kind == .movie {
                    ShareLink(item: movie.webURL) {
                        Image(systemName: "square.and.arrow.up").frame(minHeight: 44)
                    }
                    .accessibilityLabel("Share movie")
                }
            }
            .font(.subheadline.weight(.semibold))
            .fixedSize(horizontal: false, vertical: true)
            .buttonStyle(.borderless)
            if pending {
                ProgressView("Saving rating…")
            } else {
                HStack {
                    reaction(false)
                    Spacer()
                    reaction(true)
                }
                .buttonStyle(.bordered)
            }
        }
        .padding(.vertical, 6)
        .swipeActions(edge: .leading, allowsFullSwipe: true) { if !pending { reaction(true) } }
        .swipeActions(edge: .trailing, allowsFullSwipe: true) { if !pending { reaction(false) } }
        .task(id: movie.id) {
            guard details == nil else { return }
            do {
                details = try await store.call { try await $0.details(for: movie.id, kind: kind) }
            } catch {
                if !Task.isCancelled { unavailable = true }
            }
        }
    }

    private func reaction(_ liked: Bool) -> some View {
        Button { rate(liked) } label: {
            Label(liked ? "Liked" : "Didn’t like", systemImage: liked ? "hand.thumbsup.fill" : "hand.thumbsdown.fill")
        }
        .tint(liked ? .green : .red)
    }

    private func flip() {
        guard angle == 0 else { return }
        if reduceMotion { expanded.toggle(); return }
        // Swap faces edge-on so text never appears mirrored.
        withAnimation(.easeIn(duration: 0.13)) {
            angle = 90
        } completion: {
            expanded.toggle()
            angle = -90
            withAnimation(.easeOut(duration: 0.13)) { angle = 0 }
        }
    }

    private var front: some View {
        HStack(alignment: .top, spacing: 12) {
            PosterView(movie: movie, width: 185).frame(width: 90)
            VStack(alignment: .leading, spacing: 6) {
                Text(movie.title).font(.headline)
                Text([movie.year, movie.certification, details?.runtime.map { "\($0) min" },
                      movie.voteAverage.map { String(format: "★ %.1f", $0) }]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.subheadline).foregroundStyle(.secondary)
                if onServices {
                    Label("On your services", systemImage: "checkmark.circle.fill")
                        .font(.caption.weight(.semibold)).foregroundStyle(.green)
                }
                if let reason = movie.reason {
                    Text(reason).font(.callout).lineLimit(3)
                }
            }
        }
    }

    @ViewBuilder private var back: some View {
        if let overview = details?.overview ?? movie.overview, !overview.isEmpty {
            Text(overview).font(.callout).fixedSize(horizontal: false, vertical: true)
        }
        if let details {
            if let genres = details.genres, !genres.isEmpty {
                Text(genres.joined(separator: " · ")).foregroundStyle(.secondary)
            }
            if let seasons = details.seasons { Text("Seasons: \(seasons)") }
            if let director = details.director {
                Text(kind == .show ? "Created by \(director)" : "Directed by \(director)")
            }
            if let cast = details.cast, !cast.isEmpty {
                Text("Cast: " + cast.map(\.name).joined(separator: ", ")).font(.subheadline)
            }
        } else if unavailable {
            Text("More details unavailable.").foregroundStyle(.secondary)
        } else {
            ProgressView("Loading details…")
        }
    }
}
