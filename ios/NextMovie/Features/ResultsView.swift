import NextMovieCore
import SwiftUI
import GoogleMobileAds
import UIKit
import UserMessagingPlatform
import Observation

struct ResultsView: View {
    @Environment(SessionStore.self) private var store
    let member: Member
    let session: PickSession
    let history: PickHistory
    var onEditServices: () -> Void = {}

    @State private var savedIds: Set<Int> = []
    @State private var ratingFailed = false
    /// First picks only: checked TMDB titles shown while the AI picks (matched to this person) are coming.
    @State private var early: [Movie] = []

    private var kind: MediaKind { session.kind }
    private var busy: Bool { history.refreshing.contains(session.id) }
    private var failed: Bool { history.failed.contains(session.id) }
    private var pending: Set<Int> { history.pending[session.id] ?? [] }
    private var current: PickSession? { history.sessions.first { $0.id == session.id } }

    @State private var selectedFilter: PickFilter?
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var showLocked = false
    @State private var showPlans = false
    @State private var rewards = FilterRewards()
    @State private var filters = PickRefinements()
    @State private var metadata: [Int: TitleDetails] = [:]
    @State private var loadingDetails = false
    @Environment(\.scenePhase) private var phase

    private var premium: Bool { store.membership?.isPremium == true }
    private var eligible: Bool { ResultsAds.eligible(member: member, status: store.membership) }
    private var access: Set<PickFilter> {
        if premium { return Set(PickFilter.allCases) }
        guard eligible, let state = rewards.state, state.current else { return [] }
        return Set(state.unlocked)
    }
    private var visible: [Movie] {
        session.taste.ranked(session.movies, services: member.serviceIds).filter {
            filters.includes($0, details: metadata[$0.id], access: access)
        }
    }
    private var needsDetails: Bool {
        (access.contains(.language) && !filters.language.isEmpty) ||
        (access.contains(.runtime) && filters.minutes > 0) ||
        (access.contains(.person) && !filters.person.isEmpty)
    }

    private var basis: String {
        switch session.source {
        case .favorites(let favorites, _):
            let names = favorites.prefix(3).map(\.title)
            return String(localized: "Because you liked \(titleList(names))", bundle: .app)
        case .like(let movies):
            return String(localized: "More like \(movies.first?.title ?? "")", bundle: .app)
        case .mood(let mood):
            return String(localized: "For the mood “\(mood)”", bundle: .app)
        }
    }

    private var activeFilters: Int {
        PickFilter.allCases.filter { selectedValue($0) != nil }.count
    }

    var body: some View {
        // The fetch lives on this container, not the list: the list is swapped for the
        // loading screen while the first picks generate, which would cancel its tasks.
        Group {
            if busy && session.movies.isEmpty && !early.isEmpty {
                earlyResults
            } else if busy && session.movies.isEmpty {
                LoadingPicksView(member: member, kind: kind, source: session.source)
            } else {
                results
            }
        }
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
    }

    private func selectedValue(_ feature: PickFilter) -> String? {
        guard access.contains(feature) else { return nil }
        switch feature {
        case .runtime: return filters.minutes > 0 ? String(localized: "\(filters.minutes) min", bundle: .app) : nil
        case .rating: return filters.minimum > 0 ? "\(filters.minimum)+" : nil
        case .language:
            guard !filters.language.isEmpty else { return nil }
            return Locale.current.localizedString(forLanguageCode: filters.language) ?? filters.language
        case .person: return filters.person.isEmpty ? nil : filters.person
        }
    }

    private var filterBar: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button(action: onEditServices) {
                Label(member.serviceIds.isEmpty ? String(localized: "Your services", bundle: .app) :
                        StreamingService.names(for: member.serviceIds, region: store.country).joined(separator: ", "),
                      systemImage: "tv")
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: typeSize.isAccessibilitySize ? 1 : 2)) {
                ForEach(PickFilter.allCases) { feature in
                    let value = selectedValue(feature)
                    Button {
                        if eligible || premium { selectedFilter = feature }
                        else if store.membership == nil { Task { await store.refreshMembership() } }
                        else { showLocked = true }
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: value != nil ? "checkmark.circle.fill" :
                                    access.contains(feature) ? "slider.horizontal.3" : "lock.fill")
                                .font(.caption)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(feature.localizedLabel).fixedSize(horizontal: false, vertical: true)
                                if let value { Text(value).font(.caption).lineLimit(1) }
                            }
                        }
                        .frame(maxWidth: .infinity, minHeight: 32, alignment: .leading)
                        .multilineTextAlignment(.leading)
                    }
                    .accessibilityIdentifier("filter-\(feature.rawValue)")
                }
            }
        }
        .font(.subheadline.weight(.semibold))
        .buttonStyle(.bordered)
        .padding(.vertical, 4)
        .task(id: eligible) {
            // Restore today’s unlocks without loading an ad.
            if eligible { await rewards.sync(store, member, session.id) }
        }
    }

    /// Early picks with the top spot kept for the AI's best match.
    private var earlyResults: some View {
        List {
            VStack(alignment: .leading, spacing: 4) {
                Text("Top picks for \(member.name)").font(.title2.bold())
                    .accessibilityIdentifier("results-header")
                Text(basis).font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
            }
            // Same rows as the final screen, so nothing jumps when the AI picks arrive.
            filterBar
            VStack(alignment: .leading, spacing: 10) {
                Label("Your next watch", systemImage: "star.fill")
                    .font(.caption.weight(.bold)).textCase(.uppercase).foregroundStyle(.yellow)
                VStack(spacing: 10) {
                    Image(systemName: "sparkles").font(.system(size: 40)).foregroundStyle(Color.accentColor)
                        .symbolEffect(.pulse)
                    Text("Matching your taste…").font(.headline)
                    Text("Finding picks made for you from what you chose. The ones below are ready to browse.")
                        .font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity, minHeight: 430)
                .background(Color(white: 0.11), in: RoundedRectangle(cornerRadius: 16))
            }
            .padding(12)
            .background {
                RoundedRectangle(cornerRadius: 22)
                    .stroke(Color.yellow.opacity(0.6), lineWidth: 1.5)
            }
            .listRowSeparator(.hidden)
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("ai-pending")
            Section("More picks for you") {
                ForEach(early) { movie in
                    ResultRow(movie: movie, kind: kind, saved: savedIds.contains(movie.id),
                              onServices: movie.streams(on: member.serviceIds), pending: false,
                              onToggleSave: { Task { await toggleSave(movie) } },
                              rate: { _ in }, pass: {})
                }
            }
        }
        .listStyle(.plain)
    }

    private var results: some View {
        List {
            VStack(alignment: .leading, spacing: 4) {
                Text("Top picks for \(member.name)").font(.title2.bold())
                    .accessibilityIdentifier("results-header")
                Text(basis).font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                if busy {
                    ProgressView("Updating…").font(.footnote).padding(.top, 4)
                } else if failed {
                    HStack {
                        Text("Couldn’t refresh picks.").font(.footnote).foregroundStyle(.orange)
                        Button("Try again") { Task { await refresh() } }
                            .font(.footnote).buttonStyle(.borderless).disabled(!pending.isEmpty)
                    }
                }
            }
            // Never show a cached list produced under another age limit.
            filterBar
            if session.cap == member.effectiveMaxRating {
                if (eligible || premium) && !session.movies.isEmpty {
                    if loadingDetails {
                        ProgressView("Applying filters…")
                    } else if activeFilters > 0 {
                        HStack {
                            Text("Showing \(visible.count) of \(session.movies.count)").foregroundStyle(.secondary)
                            Spacer()
                            Button("Clear filters") { filters = PickRefinements() }
                        }.buttonStyle(.borderless)
                    }
                    if needsDetails && !loadingDetails && session.movies.contains(where: { metadata[$0.id] == nil }) {
                        Text("Some titles lack details and may be hidden. Clear filters to show all.")
                    } else if !loadingDetails && visible.isEmpty {
                        Text("No matches in these picks. Try a different filter.")
                    }
                }
                if let top = visible.first {
                    row(top, featured: true)
                        .listRowSeparator(.hidden)
                        .id("top-\(top.id)")
                }
                if visible.count > 1 {
                    Text("More picks for you")
                        .font(.headline)
                        .padding(.top, 8)
                        .listRowSeparator(.hidden)
                    ForEach(Array(visible.dropFirst().enumerated()), id: \.element.id) { index, movie in
                        row(movie, featured: false)
                        // One banner after the 3rd pick, for the same free audiences as rewarded ads.
                        if index == 1, visible.count > 3, eligible, BannerAdConfig.unit != nil {
                            ResultsBanner(member: member)
                                .listRowSeparator(.hidden)
                        }
                    }
                }
            }
            if !busy && !failed && session.taste.count > 0 {
                Button("Get fresh picks", systemImage: "arrow.clockwise") {
                    Task { await refresh() }
                }
                .disabled(!pending.isEmpty)
            }
            if !visible.isEmpty {
                JustWatchCredit()
                    .frame(maxWidth: .infinity, alignment: .center)
                    .listRowSeparator(.hidden)
            }
        }
        .listStyle(.plain)
        .alert("Filters are part of Premium", isPresented: $showLocked) {
            if store.offersCheckout { Button("See Premium") { showPlans = true } }
            Button("OK", role: .cancel) {}
        } message: {
            Text("Runtime, rating, language and actor/director filters come with Next Movie Premium.")
        }
        .sheet(isPresented: $showPlans) { PremiumPlansView() }
        .sheet(item: $selectedFilter) { feature in
            RefineSheet(feature: feature, member: member, sessionID: session.id, rewards: rewards,
                        filters: $filters, access: access)
        }
        .task(id: "\(phase)-\(rewards.state?.day ?? "")") {
            guard phase == .active else { return }
            while let state = rewards.state, state.current {
                do { try await Task.sleep(for: .seconds(30)) } catch { return }
            }
            if rewards.state?.current == false { rewards.state = nil; filters = PickRefinements() }
        }
        .task(id: needsDetails ? session.movies.map(\.id) : []) {
            loadingDetails = needsDetails
            guard needsDetails else { return }
            let client = store.client, media = kind
            let ids = session.movies.map(\.id).filter { metadata[$0] == nil }
            for start in stride(from: 0, to: ids.count, by: 4) {
                guard !Task.isCancelled else { return }
                await withTaskGroup(of: (Int, TitleDetails?).self) { group in
                    for id in ids[start...].prefix(4) {
                        group.addTask { (id, try? await client.details(for: id, kind: media)) }
                    }
                    for await (id, info) in group { metadata[id] = info }
                }
            }
            if !Task.isCancelled { loadingDetails = false }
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
                if !member.isWholeFamily {
                    try await store.call {
                        try await $0.rate(movie, liked: liked, memberId: member.id, kind: kind, category: session.source.category)
                    }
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

    private func row(_ movie: Movie, featured: Bool) -> some View {
        ResultRow(movie: movie, kind: kind, saved: savedIds.contains(movie.id),
                  onServices: movie.streams(on: member.serviceIds),
                  pending: pending.contains(movie.id),
                  onToggleSave: { Task { await toggleSave(movie) } },
                  rate: { rate(movie, liked: $0) },
                  pass: { pass(movie) },
                  featured: featured)
    }

    private func pass(_ movie: Movie) {
        withAnimation { history.pass(session.id, movie: movie) }
        if current?.movies.isEmpty == true { Task { await refresh() } }
    }

    private func refresh() async {
        guard let snapshot = history.beginRefresh(session.id) else { return }
        let cap = member.effectiveMaxRating
        let profile = member.isWholeFamily ? nil : member.id
        let familyCap = member.isWholeFamily ? cap : nil
        do {
            let response: RecommendationsResponse
            switch snapshot.source {
            case .favorites, .like:
                let favorites = snapshot.source.favorites
                let genre: Genre? = { if case .favorites(_, let genre) = snapshot.source { return genre }; return nil }()
                // First picks for this category: show checked picks early, then fold in the AI picks.
                let firstLoad = !snapshot.hasResults && kind == .movie
                var show: (@Sendable ([Movie]) async -> Void)? = nil
                if firstLoad {
                    let earlyBinding = $early
                    show = { @Sendable movies in
                        await MainActor.run { earlyBinding.wrappedValue = movies }
                    }
                }
                let fetched = try await store.call {
                    try await $0.recommendations(kind: kind, favorites: favorites, memberId: profile,
                                                 genre: genre, serviceIds: member.serviceIds,
                                                 refreshOnly: snapshot.hasResults,
                                                 shownIds: snapshot.movies.map(\.id), familyCap: familyCap,
                                                 excludeIds: snapshot.taste.excludedIDs, onEarly: show)
                }
                response = early.isEmpty ? fetched
                    : RecommendationsResponse(movies: EarlyPicks.merge(early: early, final: fetched.movies), region: fetched.region)
            case .mood(let mood):
                response = try await store.call { try await $0.moodPicks(mood: mood, kind: kind, memberId: profile,
                                                                          familyCap: familyCap, excludeIds: snapshot.taste.excludedIDs) }
            }
            early = []
            history.finishRefresh(snapshot, results: response.movies, cap: cap)
            if !history.failed.contains(snapshot.id), current?.needsRefresh == true {
                await refresh()
            }
        } catch {
            // If early picks were already showing, keep them rather than showing an error.
            let kept = early
            early = []
            history.finishRefresh(snapshot, results: kept.isEmpty ? nil : kept, cap: cap)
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
    let pass: () -> Void
    /// The top pick: large poster, "Your next watch" badge and a highlighted card.
    var featured = false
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
                Text(providers.localizedSummary).font(.footnote).foregroundStyle(.secondary)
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
                .accessibilityIdentifier("save-heart")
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
                VStack(alignment: .leading, spacing: 8) {
                    Text("Already watched it?").font(.subheadline.weight(.semibold))
                    HStack(spacing: 8) {
                        ChoiceTile(title: "Liked", icon: "hand.thumbsup.fill", color: .green) { rate(true) }
                        ChoiceTile(title: "Didn’t like", icon: "hand.thumbsdown.fill", color: .red) { rate(false) }
                        ChoiceTile(title: "Not interested", icon: "eye.slash.fill", color: .gray, action: pass)
                            .accessibilityHint("Hides it from these picks.")
                    }
                }
            }
        }
        .padding(featured ? 16 : 0)
        .background {
            if featured {
                RoundedRectangle(cornerRadius: 22)
                    .fill(Color(white: 0.11))
                    .overlay(RoundedRectangle(cornerRadius: 22).stroke(Color.accentColor.opacity(0.7), lineWidth: 1.5))
                    .shadow(color: Color.accentColor.opacity(0.35), radius: 16)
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

    @ViewBuilder private var front: some View {
        if featured { featuredFront } else { compactFront }
    }

    private var facts: String {
        [movie.year, movie.certification, details?.runtime.map { String(localized: "\($0) min", bundle: .app) },
         movie.voteAverage.map { String(format: "★ %.1f", $0) }]
            .compactMap { $0 }.joined(separator: " · ")
    }

    private var featuredFront: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label("Your next watch", systemImage: "star.fill")
                .font(.subheadline.weight(.bold))
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(Color.accentColor, in: Capsule())
                .foregroundStyle(.black)
            PosterView(movie: movie, width: 500)
                .frame(maxWidth: 260)
                .frame(maxWidth: .infinity)
                .shadow(color: .black.opacity(0.5), radius: 10, y: 6)
            Text(movie.title).font(.title2.bold())
            Text(facts).font(.subheadline).foregroundStyle(.secondary)
            if onServices {
                Label("On your services — watch tonight", systemImage: "checkmark.circle.fill")
                    .font(.subheadline.weight(.semibold)).foregroundStyle(.green)
            }
            if let reason = movie.reason {
                Text(reason).font(.body)
            }
        }
    }

    private var compactFront: some View {
        HStack(alignment: .top, spacing: 12) {
            PosterView(movie: movie, width: 185).frame(width: 90)
            VStack(alignment: .leading, spacing: 6) {
                Text(movie.title).font(.headline)
                Text([movie.year, movie.certification, details?.runtime.map { String(localized: "\($0) min", bundle: .app) },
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
                Text("Cast: \(cast.map(\.name).joined(separator: ", "))").font(.subheadline)
            }
        } else if unavailable {
            Text("More details unavailable.").foregroundStyle(.secondary)
        } else {
            ProgressView("Loading details…")
        }
        MoreLikeThisButton(movie: Movie(id: movie.id, title: movie.title, posterPath: movie.posterPath,
                                        voteAverage: movie.voteAverage, overview: movie.overview,
                                        releaseDate: movie.releaseDate, certification: movie.certification,
                                        genreIds: movie.genreIds ?? details?.genreIds),
                           kind: kind)
            .padding(.top, 4)
    }
}

private struct RefineSheet: View {
    @Environment(SessionStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let feature: PickFilter
    let member: Member
    let sessionID: UUID
    let rewards: FilterRewards
    @Binding var filters: PickRefinements
    let access: Set<PickFilter>
    @State private var plans = false
    private var eligible: Bool { ResultsAds.eligible(member: member, status: store.membership) }

    var body: some View {
        NavigationStack {
            Form {
                if eligible && !access.contains(feature) {
                    Section {
                        Text("Watch one short ad to use this filter for the rest of today, in all your picks. One unlock per filter each day. Skip ads and keep all your free picks.")
                            .font(.subheadline)
                        if rewards.busy { ProgressView("Checking unlocks…") }
                        if let issue = rewards.issue {
                            Text(issue).foregroundStyle(.secondary)
                            Button(rewards.earned == nil ? "Check availability" : "Retry unlock without another ad") {
                                Task { await rewards.sync(store, member, sessionID) }
                            }.disabled(rewards.busy)
                        }
                    }
                }
                if access.contains(feature) {
                    Section(feature.localizedLabel) { control(feature) }
                } else if eligible {
                    Button("Watch a short ad to unlock", systemImage: "play.rectangle") {
                        Task { await rewards.watch(feature, store, member, sessionID) }
                    }
                    .disabled(rewards.busy || rewards.state == nil || rewards.earned != nil)
                }
                if eligible && !access.contains(feature) && store.offersCheckout {
                    Button("Use all filters without ads · Premium") { plans = true }
                }
            }
            .navigationTitle(feature.localizedLabel)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() }.disabled(rewards.busy) }
            .interactiveDismissDisabled(rewards.busy)
            .sheet(isPresented: $plans) { PremiumPlansView() }
            .task(id: eligible) { if eligible && rewards.state == nil { await rewards.sync(store, member, sessionID) } }
            .onChange(of: rewards.state?.day) { _, day in
                if day == nil && eligible { Task { await rewards.sync(store, member, sessionID) } }
            }
        }
    }

    @ViewBuilder private func control(_ feature: PickFilter) -> some View {
        switch feature {
        case .runtime:
            Picker("Maximum", selection: $filters.minutes) {
                Text("Any length").tag(0)
                ForEach([90, 105, 120, 150], id: \.self) { Text("\($0) min").tag($0) }
            }
        case .rating:
            Picker("Score", selection: $filters.minimum) {
                Text("Any").tag(0)
                ForEach(6...9, id: \.self) { Text("\($0)+").tag($0) }
            }
        case .language:
            Picker("Original language", selection: $filters.language) {
                Text("Any").tag("")
                ForEach(Self.languages, id: \.self) { code in
                    Text(Locale.current.localizedString(forLanguageCode: code) ?? code).tag(code)
                }
            }
        case .person:
            TextField("Top cast or director name", text: $filters.person).autocorrectionDisabled()
        }
    }

    private static let languages = Locale.LanguageCode.isoLanguageCodes.map(\.identifier)
        .filter { $0.count == 2 }.sorted {
            (Locale.current.localizedString(forLanguageCode: $0) ?? $0)
                .localizedStandardCompare(Locale.current.localizedString(forLanguageCode: $1) ?? $1) == .orderedAscending
        }
}

@Observable @MainActor
private final class FilterRewards: NSObject, FullScreenContentDelegate {
    var state: RewardAccess?
    var busy = false
    var issue: String?
    var earned: PickFilter?
    private var ad: RewardedAd?

    func sync(_ store: SessionStore, _ member: Member, _ session: UUID) async {
        guard !busy, ResultsAds.eligible(member: member, status: store.membership) else { return }
        busy = true
        defer { busy = false }
        issue = nil
        do {
            let feature = earned
            let result = try await store.call {
                try await $0.rewards(member: member.id, sessionID: session, earned: feature, mode: RewardedAdConfig.mode)
            }
            state = result
            earned = nil
            if let feature, !result.unlocked.contains(feature) {
                issue = String(localized: "Couldn’t unlock this filter. Please try again.", bundle: .app)
            }
        } catch {
            issue = earned == nil ? String(localized: "Couldn’t check your unlocks.", bundle: .app) : String(localized: "Couldn’t save this unlock. Try again here.", bundle: .app)
        }
    }

    func watch(_ feature: PickFilter, _ store: SessionStore, _ member: Member, _ session: UUID) async {
        guard !busy, earned == nil else { return }
        await sync(store, member, session)
        guard issue == nil, !busy, let state, state.current,
              !state.used.contains(feature), !state.unlocked.contains(feature),
              ResultsAds.eligible(member: member, status: store.membership) else { return }
        busy = true
        do {
            let loaded = try await RewardedAdLoader.load(member: member, store: store)
            guard state.current else { throw RewardedAdLoader.Failure("Daily reset") }
            ad = loaded
            loaded.fullScreenContentDelegate = self
            // Only Google's earned-reward callback authorizes a claim. Dismissal alone never does.
            let presenter = try RewardedAdLoader.presenter()
            loaded.present(from: presenter) { [weak self] in
                guard let self else { return }
                self.earned = feature
                self.busy = false
                Task { await self.sync(store, member, session) }
            }
        } catch { unavailable(error) }
    }

    private func unavailable(_ error: Error) {
        issue = error.localizedDescription
        ad = nil
        busy = false
    }

    func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) {
        self.ad = nil
        if earned == nil { busy = false }
    }

    func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) {
        unavailable(RewardedAdLoader.Failure("Ad display", error))
    }
}

struct AdPrivacyOptions: View {
    @State private var required = false
    @State private var failed = false
    var body: some View {
        Section {
            if required {
                Button("Ad privacy choices") {
                    Task {
                        do { try await ConsentForm.presentPrivacyOptionsForm(from: nil) }
                        catch { failed = true }
                    }
                }
                if failed { Text("Privacy options unavailable. Please try again.") }
            }
        }.onAppear { required = ConsentInformation.shared.privacyOptionsRequirementStatus == .required }
    }
}

/// Equal-size choice under a pick: icon over a one-line label, tinted by meaning.
private struct ChoiceTile: View {
    let title: LocalizedStringKey
    let icon: String
    let color: Color
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 5) {
                Image(systemName: icon).font(.title3)
                Text(title)
                    .font(.footnote.weight(.semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.65)
            }
            .foregroundStyle(color)
            .frame(maxWidth: .infinity, minHeight: 60)
            .padding(.horizontal, 4)
            .background(color.opacity(0.16), in: RoundedRectangle(cornerRadius: 14))
            .contentShape(RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
    }
}
