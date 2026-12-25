import NextMovieCore
import SwiftUI

/// "More movies/shows like this": opens Pick 3 in the title's category with the title already picked.
struct MoreLikeThisButton: View {
    @Environment(SessionStore.self) private var store
    let movie: Movie
    let kind: MediaKind

    var body: some View {
        Button {
            store.startPicks(like: movie, kind: kind)
        } label: {
            Label(kind == .show ? "More shows like this" : "More movies like this", systemImage: "sparkles")
                .font(.headline)
                .frame(maxWidth: .infinity, minHeight: 46)
        }
        .buttonStyle(.borderedProminent)
        .accessibilityIdentifier("more-like-this")
    }
}
