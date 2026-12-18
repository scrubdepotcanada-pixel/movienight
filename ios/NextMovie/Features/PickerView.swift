import NextMovieCore
import SwiftUI

/// Pick 3+ movies you love; posters respect the profile's age cap.
struct PickerView: View {
    @Environment(SessionStore.self) private var store
    let member: Member

    @State private var movies: [Movie] = []
    @State private var selected: [Movie] = []
    @State private var page = 1
    @State private var loading = false
    @State private var error: String?
    @State private var showResults = false

    private let columns = [GridItem(.adaptive(minimum: 104), spacing: 10)]
    private let minimumPicks = 3

    var body: some View {
        ScrollView {
            Text("Tap 3 or more movies \(member.name) loves.")
                .font(.headline)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal)
            LazyVGrid(columns: columns, spacing: 10) {
                ForEach(movies) { movie in
                    let isSelected = selected.contains(movie)
                    Button {
                        toggle(movie)
                    } label: {
                        PosterView(movie: movie, width: 185)
                            .overlay(alignment: .topTrailing) {
                                if isSelected {
                                    Image(systemName: "checkmark.circle.fill")
                                        .font(.title2)
                                        .foregroundStyle(.white, Color.accentColor)
                                        .padding(6)
                                }
                            }
                            .overlay(RoundedRectangle(cornerRadius: 10).stroke(isSelected ? Color.accentColor : .clear, lineWidth: 3))
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(isSelected ? .isSelected : [])
                }
            }
            .padding(.horizontal)

            if let error {
                ErrorRetryView(message: error) { Task { await loadPage() } }
            } else if loading {
                ProgressView().padding()
            } else if !movies.isEmpty {
                Button("Show more movies") { Task { await loadPage() } }.padding()
            }
        }
        .safeAreaInset(edge: .bottom) {
            Button {
                showResults = true
            } label: {
                Text(selected.count >= minimumPicks ? "Find my movies" : "Pick \(minimumPicks - selected.count) more")
                    .font(.headline)
                    .frame(maxWidth: .infinity, minHeight: 50)
            }
            .buttonStyle(.borderedProminent)
            .disabled(selected.count < minimumPicks)
            .padding()
            .background(.bar)
        }
        .navigationTitle("\(member.avatar ?? "") \(member.name)")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: $showResults) {
            ResultsView(member: member, favorites: selected)
        }
        .task { if movies.isEmpty { await loadPage() } }
    }

    private func toggle(_ movie: Movie) {
        if let index = selected.firstIndex(of: movie) {
            selected.remove(at: index)
        } else {
            selected.append(movie)
        }
    }

    private func loadPage() async {
        guard !loading else { return }
        loading = true
        error = nil
        defer { loading = false }
        do {
            let next = try await store.call { try await $0.popularGrid(page: page, maxRating: member.effectiveMaxRating) }
            let known = Set(movies.map(\.id))
            movies.append(contentsOf: next.filter { !known.contains($0.id) })
            page += 1
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't load movies."
        }
    }
}
