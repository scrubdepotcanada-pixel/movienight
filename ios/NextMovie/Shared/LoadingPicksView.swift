import NextMovieCore
import SwiftUI

/// Full-screen wait while a new set of picks is generated: bouncing popcorn mascot,
/// what we're doing, and what the picks are based on.
struct LoadingPicksView: View {
    let member: Member
    let kind: MediaKind
    let source: PickSource

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var bouncing = false
    @State private var line = 0

    private let lines = ["Matching your taste", "Checking ratings and where it streams", "Preparing your picks"]
    private var noun: String { kind == .show ? "shows" : "movies" }

    private var basis: String {
        switch source {
        case .favorites(let favorites, let genre):
            let names = favorites.prefix(3).map(\.title).joined(separator: ", ")
            return genre.map { "\($0.name) picks like \(names)" } ?? "Based on \(names)"
        case .mood(let mood):
            return "For the mood “\(mood)”"
        }
    }

    var body: some View {
        VStack(spacing: 18) {
            Image("PopcornMascot")
                .resizable()
                .scaledToFit()
                .frame(height: 170)
                .offset(y: bouncing ? -16 : 0)
                .accessibilityHidden(true)
            Text("Finding \(member.name)’s perfect \(noun)…")
                .font(.title2.bold())
                .multilineTextAlignment(.center)
            Text(basis)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Text(lines[line])
                .font(.callout.weight(.semibold))
                .foregroundStyle(.tint)
                .contentTransition(.opacity)
                .accessibilityAddTraits(.updatesFrequently)
            ProgressView()
        }
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.easeInOut(duration: 0.55).repeatForever(autoreverses: true)) { bouncing = true }
        }
        .task {
            while line < lines.count - 1 {
                do { try await Task.sleep(for: .seconds(4)) } catch { return }
                withAnimation { line += 1 }
            }
        }
    }
}
