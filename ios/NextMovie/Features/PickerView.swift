import NextMovieCore
import SwiftUI

/// Pick 3+ favorites; posters respect the profile's age cap. Movies/Shows, genre and
/// streaming services shape the results.
struct PickerView: View {
    @Environment(SessionStore.self) private var store
    @State private var member: Member
    let onMemberChange: (Member) -> Void

    @State private var kind: MediaKind = .movie
    @State private var genre: Genre?
    @State private var movies: [Movie] = []
    @State private var selected: [Movie] = []
    @State private var page = 1
    @State private var loading = false
    @State private var error: String?
    let history: PickHistory
    let onOpen: (MediaKind, PickSource) -> Void
    @State private var showMood = false
    @State private var editingServices = false
    @State private var lastKind: MediaKind = .movie
    @State private var loadToken = UUID()

    private let columns = [GridItem(.adaptive(minimum: 104), spacing: 10)]
    private let minimumPicks = 3

    /// "More like this": a title already chosen as 1 of 3 and shown first in the grid.
    let preselected: Movie?

    init(member: Member, history: PickHistory, kind: MediaKind, genre: Genre?, showMood: Bool, preselected: Movie? = nil,
         onOpen: @escaping (MediaKind, PickSource) -> Void, onMemberChange: @escaping (Member) -> Void) {
        self.history = history
        self.onOpen = onOpen
        self.preselected = preselected
        _selected = State(initialValue: preselected.map { [$0] } ?? [])
        _lastKind = State(initialValue: kind)
        _kind = State(initialValue: kind)
        _genre = State(initialValue: genre)
        _showMood = State(initialValue: showMood)
        _member = State(initialValue: member)
        self.onMemberChange = onMemberChange
    }


    private var existing: PickSession? {
        history.find(kind: kind, source: .favorites([], genre))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if existing == nil { pickBanner }
                Picker("Type", selection: Binding(get: { kind }, set: { newKind in
                    // Movie and TV genre ids differ; drop a genre the other type doesn't have.
                    if let current = genre, !Genre.all(for: newKind).contains(current) { genre = nil }
                    kind = newKind
                })) {
                    Text("Movies").tag(MediaKind.movie)
                    Text("Shows").tag(MediaKind.show)
                }
                .pickerStyle(.segmented)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        GenreChip(title: String(localized: "All", bundle: .app), selected: genre == nil) { genre = nil }
                        ForEach(Genre.all(for: kind)) { item in
                            GenreChip(title: item.localizedName, selected: genre == item) { genre = item }
                        }
                    }
                }

                Button {
                    editingServices = true
                } label: {
                    HStack {
                        Image(systemName: "tv")
                        Text(servicesSummary).lineLimit(1)
                        Spacer()
                        Text(member.serviceIds.isEmpty ? "Add" : "Edit").foregroundStyle(.tint)
                    }
                    .font(.subheadline)
                    .padding(12)
                    .background(Color(white: 0.12), in: RoundedRectangle(cornerRadius: 12))
                }
                .buttonStyle(.plain)

                Button {
                    showMood = true
                } label: {
                    Label("Describe a mood instead", systemImage: "sparkles")
                        .font(.subheadline.weight(.semibold))
                }

            }
            .padding(.horizontal)
            if let existing {
                Button(String(localized: "Continue \(existing.localizedTitle)", bundle: .app)) { onOpen(kind, existing.source) }
                    .buttonStyle(.borderedProminent).padding()
            } else {
                newPicks
            }
        }
        .safeAreaInset(edge: .bottom) {
            if existing == nil { findButton }
        }
        .navigationTitle("\(member.avatar ?? "") \(member.name)")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showMood) {
            NavigationStack {
                MoodSearchView(member: member, kind: kind) { type, text in
                    showMood = false
                    onOpen(type, .mood(text))
                }
            }
        }
        .sheet(isPresented: $editingServices) {
            ServicesSheet(member: member) { updated in
                member = updated
                onMemberChange(updated)
            }
        }
        .task { await store.loadCountryIfNeeded() }
        .task(id: "\(kind.rawValue)-\(genre?.id ?? 0)") { if existing == nil { await reload() } }
    }

    private var ready: Bool { selected.count >= minimumPicks }

    private var progressDots: some View {
        HStack(spacing: 6) {
            ForEach(0..<minimumPicks, id: \.self) { index in
                Circle()
                    .fill(index < selected.count ? Color.accentColor : Color.white.opacity(0.25))
                    .frame(width: 10, height: 10)
            }
        }
        .accessibilityElement()
        .accessibilityLabel(String(localized: "\(min(selected.count, minimumPicks)) of 3 picked", bundle: .app))
    }

    /// Step 1, shown first: what to do and how far along you are.
    private var pickBanner: some View {
        HStack(spacing: 14) {
            Image("PopcornMascot").resizable().scaledToFit().frame(width: 46, height: 64).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 6) {
                Text(kind == .show ? String(localized: "Pick 3 shows \(member.name) loves", bundle: .app) :
                        String(localized: "Pick 3 movies \(member.name) loves", bundle: .app))
                    .font(.title3.bold())
                Text("Tap the posters below. We’ll find what to watch next.")
                    .font(.subheadline).foregroundStyle(.secondary)
                progressDots
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.accentColor.opacity(0.18), in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.accentColor.opacity(0.6), lineWidth: 1.5))
    }

    private var findButton: some View {
        VStack(spacing: 8) {
            if !ready {
                HStack(spacing: 10) {
                    progressDots
                    Text(String(localized: "Pick \(minimumPicks - selected.count) more", bundle: .app))
                        .font(.headline)
                }
                .frame(maxWidth: .infinity, minHeight: 50)
                .background(Color.accentColor.opacity(0.22), in: Capsule())
                .overlay(Capsule().stroke(Color.accentColor, lineWidth: 1.5))
                .accessibilityElement(children: .combine)
            } else {
                if selected.count < 5 {
                    Text(selected.count == 3 ? "Add up to 2 more for better picks — optional" : "Add one more if you like")
                        .font(.footnote).foregroundStyle(.secondary)
                } else {
                    Text("5 of 5 picked").font(.footnote)
                }
                Button {
                    onOpen(kind, .favorites(selected, genre))
                } label: {
                    Text(String(localized: "Get \(member.name)’s recommendations", bundle: .app))
                        .font(.headline)
                        .frame(maxWidth: .infinity, minHeight: 50)
                }
                .buttonStyle(.borderedProminent)
                .accessibilityIdentifier("find-recommendations")
            }
        }
        .padding()
        .background(.bar)
    }

    @ViewBuilder private var newPicks: some View {
        // "More like this": say which title these picks start from.
        if let preselected, kind == lastKind, selected.contains(where: { $0.id == preselected.id }) {
            Label(String(localized: "More like \(preselected.title)", bundle: .app), systemImage: "sparkles")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color.accentColor)
                .padding(.horizontal)
                .accessibilityIdentifier("like-header")
            Text(String(localized: "\(preselected.title) is already picked. Pick 2 more you love.", bundle: .app))
                .font(.subheadline).foregroundStyle(.secondary)
                .padding(.horizontal)
        }
        Text(kind == .show ? String(localized: "Tap 3 to 5 shows \(member.name) loves.", bundle: .app) : String(localized: "Tap 3 to 5 movies \(member.name) loves.", bundle: .app))
            .font(.headline)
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
                .accessibilityIdentifier("poster-tile")
                .disabled(!isSelected && selected.count >= 5)
                .accessibilityAddTraits(isSelected ? .isSelected : [])
            }
        }
        .padding(.horizontal)

        if let error {
            ErrorRetryView(message: error) { Task { await loadPage() } }
        } else if loading {
            ProgressView().padding()
        } else if !movies.isEmpty {
            Button(kind == .show ? String(localized: "Show more shows", bundle: .app) : String(localized: "Show more movies", bundle: .app)) { Task { await loadPage() } }.padding()
        }
    }

    private var servicesSummary: String {
        let names = StreamingService.names(for: member.serviceIds, region: store.country)
        return names.isEmpty ? String(localized: "Your streaming services", bundle: .app) : names.joined(separator: ", ")
    }

    private func toggle(_ movie: Movie) {
        if let index = selected.firstIndex(of: movie) {
            selected.remove(at: index)
        } else if selected.count < 5 {
            selected.append(movie)
        }
    }

    /// Switching Movies/Shows starts a fresh pick; changing genre keeps picks made so far.
    private func reload() async {
        if kind != lastKind {
            selected = []
            lastKind = kind
        }
        movies = []
        page = 1
        loading = false
        await loadPage()
    }

    private func loadPage() async {
        guard !loading else { return }
        // Only the latest request may update the grid; a filter change makes older ones stale.
        let token = UUID()
        loadToken = token
        loading = true
        error = nil
        do {
            let next = try await store.call {
                try await $0.popularGrid(kind: kind, page: page, maxRating: member.effectiveMaxRating, genre: genre)
            }
            guard token == loadToken else { return }
            let known = Set(movies.map(\.id))
            movies.append(contentsOf: next.filter { !known.contains($0.id) })
            // Keep the pre-selected title first in this category's grid, even if the category lists it further down.
            if let preselected, kind == lastKind, movies.first?.id != preselected.id {
                movies.removeAll { $0.id == preselected.id }
                movies.insert(preselected, at: 0)
            }
            page += 1
        } catch {
            guard token == loadToken, !Task.isCancelled else { return }
            self.error = (error as? LocalizedError)?.errorDescription ?? (kind == .show ? String(localized: "Couldn't load shows.", bundle: .app) : String(localized: "Couldn't load movies.", bundle: .app))
        }
        if token == loadToken { loading = false }
    }
}

struct GenreChip: View {
    let title: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.subheadline.weight(selected ? .semibold : .regular))
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(selected ? Color.accentColor : Color(white: 0.15), in: Capsule())
                .foregroundStyle(selected ? Color.black : Color.primary)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Choose the streaming services this profile pays for; picks on them rank first.
struct ServicesSheet: View {
    @Environment(SessionStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let member: Member
    let onSave: (Member) -> Void

    @State private var chosen: Set<Int> = []
    @State private var saving = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(StreamingService.available(in: store.country)) { service in
                        Button {
                            if chosen.contains(service.id) { chosen.remove(service.id) } else { chosen.insert(service.id) }
                        } label: {
                            HStack {
                                Text(service.name).foregroundStyle(.primary)
                                Spacer()
                                if chosen.contains(service.id) {
                                    Image(systemName: "checkmark").foregroundStyle(.tint)
                                }
                            }
                        }
                        .accessibilityAddTraits(chosen.contains(service.id) ? .isSelected : [])
                    }
                } footer: {
                    Text(member.isWholeFamily ? "These services come first for this visit." : "Picks you can watch tonight on these services show first. Also used on nextmovie.app.")
                }
                if let error {
                    Text(error).foregroundStyle(.red)
                }
            }
            .navigationTitle("Your services")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { Task { await save() } }.disabled(saving)
                }
            }
            .onAppear { chosen = Set(member.serviceIds) }
        }
    }

    private func save() async {
        saving = true
        defer { saving = false }
        let ids = StreamingService.available(in: store.country).map(\.id).filter { chosen.contains($0) }
        do {
            if !member.isWholeFamily {
                try await store.call { try await $0.updateServices(memberId: member.id, serviceIds: ids) }
            }
            onSave(member.withServices(ids))
            dismiss()
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? String(localized: "Couldn't save your services.", bundle: .app)
        }
    }
}
