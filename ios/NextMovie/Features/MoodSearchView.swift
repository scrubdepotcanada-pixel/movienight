import NextMovieCore
import SwiftUI

/// Describe a vibe instead of picking favorites.
struct MoodSearchView: View {
    let member: Member
    @State var kind: MediaKind

    @State private var mood = ""
    let onSubmit: (MediaKind, String) -> Void
    @FocusState private var focused: Bool

    private let examples = [String(localized: "Funny but not dumb", bundle: .app), String(localized: "Cozy rainy day", bundle: .app), String(localized: "Edge-of-your-seat thriller", bundle: .app),
                            String(localized: "Feel-good family adventure", bundle: .app), String(localized: "Mind-bending sci-fi", bundle: .app)]

    init(member: Member, kind: MediaKind, onSubmit: @escaping (MediaKind, String) -> Void) {
        self.onSubmit = onSubmit
        self.member = member
        _kind = State(initialValue: kind)
    }

    var body: some View {
        Form {
            Section {
                Picker("Type", selection: $kind) {
                    Text("Movies").tag(MediaKind.movie)
                    Text("Shows").tag(MediaKind.show)
                }
                .pickerStyle(.segmented)
            }
            Section("What are you in the mood for?") {
                TextField("e.g. a cozy movie for a rainy night", text: $mood, axis: .vertical)
                    .lineLimit(2...4)
                    .focused($focused)
                    .submitLabel(.search)
                    .onSubmit(search)
            }
            Section("Ideas") {
                ForEach(examples, id: \.self) { example in
                    Button(example) { mood = example; search() }
                }
            }
        }
        .navigationTitle("Describe a mood")
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            Button(action: search) {
                Text("Find picks").font(.headline).frame(maxWidth: .infinity, minHeight: 50)
            }
            .buttonStyle(.borderedProminent)
            .disabled(trimmed.isEmpty)
            .padding()
            .background(.bar)
        }
        .onAppear { focused = true }
    }

    private var trimmed: String { mood.trimmingCharacters(in: .whitespacesAndNewlines) }

    private func search() {
        guard !trimmed.isEmpty else { return }
        focused = false
        onSubmit(kind, String(trimmed.prefix(200)))
    }
}
