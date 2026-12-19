import NextMovieCore
import SwiftUI

/// Describe a vibe instead of picking favorites.
struct MoodSearchView: View {
    let member: Member
    @State var kind: MediaKind

    @State private var mood = ""
    @State private var submitted: String?
    @FocusState private var focused: Bool

    private let examples = ["Funny but not dumb", "Cozy rainy day", "Edge-of-your-seat thriller",
                            "Feel-good family adventure", "Mind-bending sci-fi"]

    init(member: Member, kind: MediaKind) {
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
        .navigationDestination(item: $submitted) { text in
            ResultsView(member: member, kind: kind, source: .mood(text))
        }
        .onAppear { focused = true }
    }

    private var trimmed: String { mood.trimmingCharacters(in: .whitespacesAndNewlines) }

    private func search() {
        guard !trimmed.isEmpty else { return }
        focused = false
        submitted = String(trimmed.prefix(200))
    }
}
