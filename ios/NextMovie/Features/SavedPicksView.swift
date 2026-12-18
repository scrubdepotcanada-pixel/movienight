import NextMovieCore
import SwiftUI

struct SavedPicksView: View {
    @Environment(SessionStore.self) private var store
    @State private var picks: [SavedPick] = []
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
                } else if picks.isEmpty {
                    ContentUnavailableView("No saved picks yet", systemImage: "heart",
                                           description: Text("Tap Save on a recommendation to keep it here. Saved picks sync with nextmovie.app."))
                } else {
                    List {
                        ForEach(picks) { pick in
                            VStack(alignment: .leading, spacing: 4) {
                                if pick.kind == .movie {
                                    Link(pick.title, destination: URL(string: "https://www.nextmovie.app/movies/\(pick.id)")!)
                                        .font(.headline)
                                } else {
                                    Text(pick.title).font(.headline)
                                }
                                if let services = pick.streamingOn, !services.isEmpty {
                                    Text("Streaming now on " + services.joined(separator: ", "))
                                        .font(.footnote).foregroundStyle(.green)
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
            .task { await load() }
            .refreshable { await load() }
        }
    }

    private func load() async {
        error = nil
        do {
            picks = try await store.call { try await $0.savedPicks() }.picks
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't load saved picks."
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
