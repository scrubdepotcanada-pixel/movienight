import NextMovieCore
import SwiftUI

/// Pick tab: choose who's watching, then pick favorites.
struct HomeView: View {
    @Environment(SessionStore.self) private var store
    @State private var members: [Member] = []
    @State private var loading = true
    @State private var error: String?
    @State private var showingNewProfile = false
    @State private var showingLimit = false
    @State private var showingPlans = false
    @State private var selectedForDeletion: Member?
    @State private var deletingID: Int?
    @State private var deletionFailed = false
    @State private var loadID = UUID()
    @State private var path: [Member] = []

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                if loading {
                    ProgressView("Loading profiles…")
                } else if let error {
                    ErrorRetryView(message: error) { Task { await load() } }
                } else if members.isEmpty {
                    ContentUnavailableView {
                        Label("Who's watching?", systemImage: "person.2")
                    } description: {
                        Text("Create a profile for each family member so picks fit their age.")
                    } actions: {
                        familyLink
                        Button("Create a profile") { addProfile() }.buttonStyle(.borderedProminent)
                    }
                } else {
                    List {
                        // "More like this" from Home or Search: say which movie it's for until a profile is opened.
                        if let like = store.likeThis, like.memberID == nil, members.count > 1 {
                            Section {
                                HStack(alignment: .top, spacing: 12) {
                                    PosterView(movie: like.movie, width: 92)
                                        .frame(width: 46, height: 69)
                                        .clipShape(RoundedRectangle(cornerRadius: 6))
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text("More like \(like.movie.title)").font(.headline)
                                        Text("Tap who's watching to pick 2 more with it.")
                                            .font(.subheadline).foregroundStyle(.secondary)
                                    }
                                    Spacer(minLength: 0)
                                    Button {
                                        store.likeThis = nil
                                    } label: {
                                        Image(systemName: "xmark.circle.fill").font(.title3).foregroundStyle(.secondary)
                                    }
                                    .buttonStyle(.borderless)
                                    .accessibilityLabel(Text("Cancel"))
                                }
                                .padding(.vertical, 4)
                                .accessibilityIdentifier("like-banner")
                            }
                            .listRowBackground(Color.accentColor.opacity(0.18))
                        }
                        Section("Who's watching?") {
                            familyLink
                            ForEach(members) { member in
                                NavigationLink(value: member) {
                                    HStack(spacing: 12) {
                                        Text(member.avatar ?? "🙂").font(.largeTitle)
                                        VStack(alignment: .leading) {
                                            Text(member.name).font(.headline)
                                            Text(member.effectiveMaxRating.localizedLabel).font(.subheadline).foregroundStyle(.secondary)
                                        }
                                    }
                                    .padding(.vertical, 4)
                                    .accessibilityIdentifier("profile-\(member.name)")
                                    .overlay(alignment: .trailing) {
                                        if deletingID == member.id { ProgressView() }
                                    }
                                }
                                .disabled(deletingID != nil)
                                .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                                    Button {
                                        selectedForDeletion = member
                                    } label: {
                                        Label("Delete", systemImage: "trash")
                                    }
                                    .tint(.red)
                                    .disabled(deletingID != nil)
                                }
                            }
                        }
                        Section {
                            if store.membership?.isPremium == true {
                                NavigationLink("Family Swipe") { FamilyRoundView(members: members) }
                            }
                            Button("Add a profile", systemImage: "plus") { addProfile() }
                        }
                    }
                }
            }
            .navigationTitle("Next Movie")
            .confirmationDialog("Delete \(selectedForDeletion?.name ?? "profile")?",
                                isPresented: Binding(get: { selectedForDeletion != nil },
                                                     set: { if !$0 { selectedForDeletion = nil } }),
                                titleVisibility: .visible, presenting: selectedForDeletion) { member in
                Button("Delete profile", role: .destructive) { Task { await remove(member) } }
                Button("Cancel", role: .cancel) {}
            } message: { _ in
                Text("This permanently deletes this profile, its recommendations and ratings. Your account, heart saves and other profiles stay.")
            }
            .alert("Couldn’t delete profile", isPresented: $deletionFailed) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("Refresh the list and try again.")
            }
            .navigationDestination(for: Member.self) { member in
                ProfilePicks(member: member, history: store.history(for: member)) { updated in
                    if let index = members.firstIndex(where: { $0.id == updated.id }) { members[index] = updated }
                }
            }
            .sheet(isPresented: $showingNewProfile) {
                NewProfileView { created in
                    members.append(created)
                }
            }
            .profileLimitAlert(isPresented: $showingLimit, showingPlans: $showingPlans)
            .sheet(isPresented: $showingPlans) { PremiumPlansView() }
            .task { await load() }
            .refreshable { await load() }
            // "More like this" from Home or Search: open the right profile, which starts the picks.
            .onChange(of: store.likeThis) { _, _ in routeLikeThis() }
            .onChange(of: members.count) { _, _ in routeLikeThis() }
            .onChange(of: loading) { _, _ in routeLikeThis() }
            // The profile tapped while "More like …" is waiting is the one it's for.
            .onChange(of: path) { _, newPath in
                if let open = newPath.last, store.likeThis != nil, store.likeThis?.memberID == nil {
                    store.likeThis?.memberID = open.id
                }
            }
        }
    }

    private func routeLikeThis() {
        guard let like = store.likeThis, like.memberID == nil, !loading, !members.isEmpty else { return }
        // One profile: open it with the title. Several: back to Who's watching, where a
        // "More like …" banner stays until a profile is tapped.
        if members.count == 1 {
            store.likeThis?.memberID = members[0].id
            path = [members[0]]
        } else if !path.isEmpty {
            path = []
        }
    }

    /// Free accounts have a profile limit; explain it up front instead of letting the form fail.
    private func addProfile() {
        if let limit = store.membership?.memberLimit, members.count >= limit {
            showingLimit = true
        } else {
            showingNewProfile = true
        }
    }

    private var familyLink: some View {
        NavigationLink(value: Member.wholeFamily(members)) {
            Label("Whole Family", systemImage: "person.3.fill").font(.headline)
        }
    }

    private func remove(_ member: Member) async {
        guard deletingID == nil else { return }
        deletingID = member.id
        loadID = UUID()
        defer { deletingID = nil }
        do {
            try await store.deleteProfile(member)
            members.removeAll { $0.id == member.id }
        } catch {
            deletionFailed = true
        }
    }

    private func load() async {
        guard deletingID == nil else { return }
        let token = UUID()
        loadID = token
        error = nil
        do {
            let updated = try await store.call { try await $0.members() }
            guard token == loadID else { return }
            members = updated
        } catch {
            guard token == loadID else { return }
            self.error = (error as? LocalizedError)?.errorDescription ?? String(localized: "Couldn't load profiles.", bundle: .app)
        }
        loading = false
    }
}

struct NewProfileView: View {
    @Environment(SessionStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let onCreate: (Member) -> Void

    @State private var name = ""
    @State private var avatar = "🦊"
    @State private var hasAge = false
    @State private var age = 10
    @State private var rating: MaxRating = .pg
    @State private var ratingTouched = false
    @State private var saving = false
    @State private var error: String?
    @State private var limitReached = false
    @State private var showingPlans = false

    private let avatars = ["🦊", "🐼", "🐸", "🦁", "🐨", "🐙", "🦄", "🐶", "🐱", "🐯"]

    var body: some View {
        NavigationStack {
            Form {
                Section("Name") {
                    TextField("Name", text: $name).textInputAutocapitalization(.words)
                }
                Section("Avatar") {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack {
                            ForEach(avatars, id: \.self) { emoji in
                                Text(emoji)
                                    .font(.largeTitle)
                                    .padding(6)
                                    .background(emoji == avatar ? Color.accentColor.opacity(0.35) : .clear, in: Circle())
                                    .onTapGesture { avatar = emoji }
                                    .accessibilityAddTraits(emoji == avatar ? .isSelected : [])
                            }
                        }
                    }
                }
                Section("Age") {
                    Toggle("Set an age", isOn: $hasAge)
                    if hasAge {
                        Stepper("\(age) years old", value: $age, in: 1...99)
                    }
                }
                Section {
                    Picker("Highest rating", selection: Binding(get: { rating }, set: { rating = $0; ratingTouched = true })) {
                        ForEach(MaxRating.allCases.filter { $0 != .nc17 }, id: \.self) { Text($0.localizedLabel).tag($0) }
                    }
                } footer: {
                    Text("Picks for this profile never go above this rating.")
                }
                if let error {
                    Text(error).foregroundStyle(.red)
                }
            }
            .profileLimitAlert(isPresented: $limitReached, showingPlans: $showingPlans) { dismiss() }
            .sheet(isPresented: $showingPlans) { PremiumPlansView() }
            .navigationTitle("New profile")
            .navigationBarTitleDisplayMode(.inline)
            .onChange(of: age) { if !ratingTouched { rating = MaxRating.default(forAge: age) } }
            .onChange(of: hasAge) { if !ratingTouched { rating = hasAge ? MaxRating.default(forAge: age) : .pg } }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { Task { await save() } }
                        .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty || saving)
                }
            }
        }
    }

    private func save() async {
        saving = true
        defer { saving = false }
        let member = NewMember(name: name.trimmingCharacters(in: .whitespaces), avatar: avatar, age: hasAge ? age : nil, maxRating: rating)
        do {
            let created = try await store.call { try await $0.addMember(member) }
            onCreate(created)
            dismiss()
        } catch APIError.premiumRequired {
            limitReached = true
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? String(localized: "Couldn't save the profile.", bundle: .app)
        }
    }
}

/// Picker and results occupy the same navigation level. Back always returns to profiles.
struct ProfilePicks: View {
    @Environment(SessionStore.self) private var store
    @State var member: Member
    let history: PickHistory
    let onMemberChange: (Member) -> Void
    @State private var choosing = false
    @State private var reset = false
    @State private var editingServices = false
    @State private var importFailed = false
    @State private var initialKind: MediaKind = .movie
    @State private var initialGenre: Genre?
    @State private var initialMood = false
    /// "More like this": the title already picked as 1 of 3.
    @State private var initialPick: Movie?
    /// Set once the user picks a category this visit (or there's only one to continue).
    @State private var chosen = false
    @State private var limitReached = false
    /// What to do once the limit sheet makes room (an ad unlock or a removed category).
    @State private var afterRoom: (() -> Void)?
    /// Today's rewarded unlock for one more category, shared with the website.
    @State private var extraToday = false

    private var premium: Bool { store.membership?.isPremium == true }

    var body: some View {
        Group {
            if history.needsImport {
                if importFailed {
                    VStack(spacing: 16) {
                        ErrorRetryView(message: String(localized: "Couldn’t restore picks.", bundle: .app)) { Task { await restore() } }
                        Button("Continue without importing older picks") { history.importOnce([]) }
                    }
                } else {
                    ProgressView("Checking saved picks…")
                }
            } else if history.sessions.count > 1, !chosen, !choosing {
                CategoryChooser(member: member, sessions: history.sessions) { entry in
                    open(entry.kind, entry.source)
                } onNew: { mood in
                    startNew(history.sessions.first?.kind ?? .movie, mood: mood)
                } onRemove: { entry in
                    history.startOver(entry.id)
                }
            } else if let current = history.sessions.first, !choosing {
                ResultsView(member: member, session: current, history: history,
                            onEditServices: { editingServices = true })
                    .id(current.id)
                    .toolbar {
                        if history.sessions.count > 1 {
                            ToolbarItem(placement: .topBarTrailing) {
                                Button("Categories") { chosen = false }
                            }
                        }
                        ToolbarItem(placement: .topBarTrailing) {
                            Menu {
                                Button("New category", systemImage: "plus") {
                                    startNew(current.kind, mood: false)
                                }
                                Button("Streaming services", systemImage: "tv") { editingServices = true }
                                Button("Start over", role: .destructive) { reset = true }
                                    .disabled(history.refreshing.contains(current.id) || !(history.pending[current.id] ?? []).isEmpty)
                            } label: {
                                if history.sessions.count > 1 {
                                    Label("New category", systemImage: "ellipsis.circle").labelStyle(.iconOnly)
                                } else {
                                    Label("Categories", systemImage: "list.bullet").labelStyle(.titleOnly)
                                }
                            }
                        }
                    }
                    .confirmationDialog("Start over with \(current.localizedTitle)?", isPresented: $reset, titleVisibility: .visible) {
                        Button("Delete these picks and start over", role: .destructive) {
                            initialPick = nil
                            initialKind = current.kind
                            switch current.source {
                            case .favorites(_, let genre):
                                initialGenre = genre
                                initialMood = false
                            case .like:
                                initialGenre = nil
                                initialMood = false
                            case .mood:
                                initialGenre = nil
                                initialMood = true
                            }
                            choosing = true
                            history.startOver(current.id)
                        }
                        Button("Cancel", role: .cancel) {}
                    } message: {
                        Text("Removes this category’s starting picks and results from this device. Your other categories, ratings and heart saves stay.")
                    }
            } else {
                PickerView(member: member, history: history, kind: initialKind, genre: initialGenre,
                           showMood: initialMood, preselected: initialPick, onOpen: open, onMemberChange: update)
                    .id("picker-\(initialKind.rawValue)-\(initialGenre?.id ?? 0)-\(initialPick?.id ?? 0)")
                    .toolbar {
                        if let last = history.sessions.first {
                            ToolbarItem(placement: .topBarTrailing) {
                                if history.sessions.count > 1 {
                                    Button("Categories") {
                                        choosing = false
                                        chosen = false
                                    }
                                } else {
                                    Button("Resume picks") { open(last.kind, last.source) }
                                }
                            }
                        }
                    }
            }
        }
        .safeAreaInset(edge: .top) {
            if history.storageError {
                Text("Couldn’t save picks on this device.").font(.caption).foregroundStyle(.orange)
            }
        }
        .sheet(isPresented: $editingServices) {
            ServicesSheet(member: member, onSave: update)
        }
        .sheet(isPresented: $limitReached, onDismiss: { afterRoom = nil }) {
            CategoryLimitSheet(member: member, history: history, extraToday: $extraToday) {
                let next = afterRoom
                afterRoom = nil
                next?()
            }
        }
        .task { await restore() }
        .task(id: "\(history.needsImport)-\(store.likeThis?.movie.id ?? 0)-\(store.likeThis?.memberID ?? 0)") { await startLikeThis() }
        .task { await loadExtraToday() }
    }

    private func update(_ updated: Member) {
        member = updated
        onMemberChange(updated)
    }

    /// Starts the picker for a new category, or explains the limit first.
    private func startNew(_ kind: MediaKind, mood: Bool) {
        let go = {
            initialKind = kind
            initialGenre = nil
            initialMood = mood
            initialPick = nil
            chosen = true
            choosing = true
        }
        if history.canStartCategory(premium: premium, extraToday: extraToday) {
            go()
        } else {
            afterRoom = go
            limitReached = true
        }
    }

    private func open(_ kind: MediaKind, _ source: PickSource) {
        if history.isNewCategory(kind: kind, source: source), !history.canStartCategory(premium: premium, extraToday: extraToday) {
            afterRoom = { open(kind, source) }
            limitReached = true
            return
        }
        history.open(kind: kind, source: source, cap: member.effectiveMaxRating)
        chosen = true
        choosing = false
    }

    /// Today's extra-category unlock. Kids' profiles and Premium never have one (the server refuses them).
    private func loadExtraToday() async {
        guard !premium, ResultsAds.eligible(member: member, status: store.membership),
              let access = try? await store.call({ try await $0.rewards(member: member.id, sessionID: UUID()) }) else { return }
        extraToday = access.current && access.extraCategory
    }

    /// "More like this": Pick 3 in the title's category with the title already picked as 1 of 3.
    private func startLikeThis() async {
        // Only the profile it's for takes it, so a profile closing in the background can't use it up.
        guard let like = store.likeThis, like.memberID == member.id, !history.needsImport else { return }
        store.likeThis = nil
        initialKind = like.kind
        initialGenre = Genre.primary(of: like.movie.genreIds, kind: like.kind)
        initialMood = false
        initialPick = like.movie
        chosen = true
        choosing = true
    }

    private func restore() async {
        await store.loadCountryIfNeeded()
        guard history.needsImport else { return }
        if member.isWholeFamily { history.importOnce([]); return }
        importFailed = false
        do {
            let previous = try await store.call { try await $0.previousPicks(member: member) }
            history.importOnce(previous)
        } catch {
            if !Task.isCancelled { importFailed = true }
        }
    }
}

/// Shown when a profile has several saved categories: continue one, or start a new one.
struct CategoryChooser: View {
    let member: Member
    let sessions: [PickSession]
    let onContinue: (PickSession) -> Void
    let onNew: (_ mood: Bool) -> Void
    let onRemove: (PickSession) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(member.avatar ?? "🍿").font(.system(size: 44))
                    Text("Welcome back, \(member.name)").font(.title2.bold())
                    Text("Pick up where you left off, or start something new.")
                        .font(.subheadline).foregroundStyle(.secondary)
                }

                Text("CONTINUE WHERE YOU LEFT OFF")
                    .font(.caption.weight(.semibold)).foregroundStyle(.secondary)

                VStack(spacing: 12) {
                    ForEach(sessions) { entry in
                        Button { onContinue(entry) } label: { CategoryCard(entry: entry) }
                            .buttonStyle(.plain)
                            .contextMenu {
                                Button("Remove category", systemImage: "trash", role: .destructive) { onRemove(entry) }
                            }
                    }
                }

                VStack(spacing: 10) {
                    Button { onNew(false) } label: {
                        Label("Start a new category", systemImage: "plus")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 50)
                    }
                    .buttonStyle(.borderedProminent)

                    Button { onNew(true) } label: {
                        Label("Describe a mood", systemImage: "sparkles")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 50)
                    }
                    .buttonStyle(.bordered)
                    .tint(.white)
                }
                .padding(.top, 4)
            }
            .padding()
        }
        .navigationTitle(member.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}

private struct CategoryCard: View {
    let entry: PickSession

    /// Posters the category is based on (favorites), or its first picks for a mood.
    private var posters: [Movie] {
        switch entry.source {
        case .favorites(let favorites, _), .like(let favorites): return Array(favorites.prefix(3))
        case .mood: return Array(entry.movies.prefix(3))
        }
    }

    private var basis: String {
        switch entry.source {
        case .favorites(let favorites, _): return String(localized: "Like \(titleList(favorites.prefix(2).map(\.title)))", bundle: .app)
        case .like(let movies): return String(localized: "Like \(movies.first?.title ?? "")", bundle: .app)
        case .mood(let mood): return String(localized: "Mood: \(mood)", bundle: .app)
        }
    }

    var body: some View {
        HStack(spacing: 14) {
            ZStack(alignment: .leading) {
                ForEach(Array(posters.enumerated()).reversed(), id: \.offset) { index, movie in
                    PosterView(movie: movie, width: 92)
                        .frame(width: 44, height: 66)
                        .clipShape(RoundedRectangle(cornerRadius: 6))
                        .shadow(color: .black.opacity(0.5), radius: 3, x: 2)
                        .offset(x: CGFloat(index) * 16)
                }
                if posters.isEmpty {
                    Image(systemName: "sparkles").font(.title2).frame(width: 44, height: 66)
                }
            }
            .frame(width: 44 + CGFloat(max(posters.count - 1, 0)) * 16, alignment: .leading)

            VStack(alignment: .leading, spacing: 5) {
                Text(entry.localizedTitle).font(.headline).foregroundStyle(.white).lineLimit(1)
                Text(basis).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                if !entry.movies.isEmpty {
                    Text("\(entry.movies.count) picks waiting")
                        .font(.caption.weight(.semibold))
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .background(Color.green.opacity(0.18), in: Capsule())
                        .foregroundStyle(.green)
                }
            }
            Spacer(minLength: 0)
            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
        }
        .padding(14)
        .background(Color(white: 0.11), in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.white.opacity(0.06)))
        .contentShape(RoundedRectangle(cornerRadius: 16))
        .accessibilityElement(children: .combine)
        .accessibilityHint("Continue this category")
    }
}

private extension View {
    /// "Free accounts include 2 profiles", with Premium when checkout is available here.
    func profileLimitAlert(isPresented: Binding<Bool>, showingPlans: Binding<Bool>,
                           onClose: @escaping () -> Void = {}) -> some View {
        modifier(ProfileLimitAlert(isPresented: isPresented, showingPlans: showingPlans, onClose: onClose))
    }
}

private struct ProfileLimitAlert: ViewModifier {
    @Environment(SessionStore.self) private var store
    @Binding var isPresented: Bool
    @Binding var showingPlans: Bool
    let onClose: () -> Void

    func body(content: Content) -> some View {
        content.alert("You’ve reached 2 profiles", isPresented: $isPresented) {
            if store.offersCheckout {
                Button("See Premium") { showingPlans = true }
            }
            Button("OK", role: .cancel) { onClose() }
        } message: {
            Text("Free accounts include 2 family profiles. Premium adds unlimited profiles, each with its own age limit and picks.")
        }
    }
}

private struct FamilyRoundView: View {
    @Environment(SessionStore.self) private var store
    let members: [Member]
    @State private var participants = Set<Int>()
    @State private var round: APIClient.Round?
    @State private var turn = 0
    @State private var index = 0
    @State private var ready = false
    @State private var busy = false
    @State private var error: String?
    @State private var matches: [String]?
    private var players: [Member] { members.filter { participants.contains($0.id) } }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                if let matches {
                    Text(matches.isEmpty ? "No unanimous picks this time" : "Everyone liked").font(.title2.bold())
                    ForEach(matches.indices, id: \.self) { Text(matches[$0]) }
                } else if let round {
                    if turn >= players.count {
                        Button("Show matches") { Task { await tally(round) } }
                    } else if !ready {
                        Text("Pass the phone to \(players[turn].name)").font(.title2)
                        Button("Ready") { ready = true }
                    } else if round.candidates.indices.contains(index) {
                        let movie = round.candidates[index]
                        Text("\(players[turn].name) · \(index + 1) / \(round.candidates.count)")
                        PosterView(movie: movie).frame(width: 185)
                            .gesture(DragGesture(minimumDistance: 35).onEnded { value in
                                let delta = value.translation
                                guard abs(delta.width) > abs(delta.height) else { return }
                                Task { await vote(round, movie, delta.width > 0) }
                            })
                        Text(movie.title).font(.headline)
                        Text(movie.certification ?? "")
                        HStack {
                            Button("← Nope") { Task { await vote(round, movie, false) } }
                            Button("Like →") { Task { await vote(round, movie, true) } }
                        }
                        Text(movie.overview ?? "").font(.callout)
                    }
                } else {
                    Text("Choose at least two profiles. Take turns voting on the same movies, then see which ones everyone likes.")
                    ForEach(members) { member in
                        Toggle(member.name, isOn: Binding(get: { participants.contains(member.id) }, set: { value in
                            if value { participants.insert(member.id) } else { participants.remove(member.id) }
                        }))
                    }
                    Button("Start Family Swipe") { Task { await start() } }.disabled(players.count < 2)
                }
                if busy { ProgressView() }
                if let error { Text(error).foregroundStyle(.red) }
            }.padding().disabled(busy).buttonStyle(.borderedProminent)
        }.navigationTitle("Family Swipe")
    }

    private func start() async {
        guard !busy else { return }
        busy = true; error = nil
        defer { busy = false }
        do {
            let value = try await store.call { try await $0.startRound(players.map(\.id)) }
            if value.candidates.isEmpty { error = "No matches for these profiles." }
            else { round = value }
        } catch { self.error = error.localizedDescription }
    }

    private func vote(_ round: APIClient.Round, _ movie: Movie, _ yes: Bool) async {
        guard !busy, ready, turn < players.count, round.candidates[index].id == movie.id else { return }
        busy = true; error = nil
        defer { busy = false }
        do {
            try await store.call { try await $0.vote(round.sessionId, member: players[turn].id, movie: movie.id, yes: yes) }
            index += 1
            if index == round.candidates.count { index = 0; ready = false; turn += 1 }
        } catch { self.error = error.localizedDescription }
    }

    private func tally(_ round: APIClient.Round) async {
        busy = true; error = nil
        defer { busy = false }
        do { matches = try await store.call { try await $0.matches(round.sessionId) } }
        catch { self.error = error.localizedDescription }
    }
}
