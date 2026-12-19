import NextMovieCore
import SwiftUI

/// Pick tab: choose who's watching, then pick favorites.
struct HomeView: View {
    @Environment(SessionStore.self) private var store
    @State private var members: [Member] = []
    @State private var loading = true
    @State private var error: String?
    @State private var showingNewProfile = false

    var body: some View {
        NavigationStack {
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
                        Button("Create a profile") { showingNewProfile = true }.buttonStyle(.borderedProminent)
                    }
                } else {
                    List {
                        Section("Who's watching?") {
                            ForEach(members) { member in
                                NavigationLink(value: member) {
                                    HStack(spacing: 12) {
                                        Text(member.avatar ?? "🙂").font(.largeTitle)
                                        VStack(alignment: .leading) {
                                            Text(member.name).font(.headline)
                                            Text(member.effectiveMaxRating.label).font(.subheadline).foregroundStyle(.secondary)
                                        }
                                    }
                                    .padding(.vertical, 4)
                                }
                            }
                        }
                        Section {
                            Button("Add a profile", systemImage: "plus") { showingNewProfile = true }
                        }
                    }
                }
            }
            .navigationTitle("Next Movie")
            .navigationDestination(for: Member.self) { member in
                PickerView(member: member) { updated in
                    if let index = members.firstIndex(where: { $0.id == updated.id }) { members[index] = updated }
                }
            }
            .sheet(isPresented: $showingNewProfile) {
                NewProfileView { created in
                    members.append(created)
                }
            }
            .task { await load() }
            .refreshable { await load() }
        }
    }

    private func load() async {
        error = nil
        do {
            members = try await store.call { try await $0.members() }
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't load profiles."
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
                        ForEach(MaxRating.allCases.filter { $0 != .nc17 }, id: \.self) { Text($0.label).tag($0) }
                    }
                } footer: {
                    Text("Picks for this profile never go above this rating.")
                }
                if let error {
                    Text(error).foregroundStyle(.red)
                }
            }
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
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't save the profile."
        }
    }
}
