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

    private let lines = [String(localized: "Matching your taste", bundle: .app), String(localized: "Checking ratings and where it streams", bundle: .app), String(localized: "Preparing your picks", bundle: .app)]

    private var basis: String {
        switch source {
        case .favorites(let favorites, let genre):
            let names = titleList(favorites.prefix(3).map(\.title))
            return genre.map { String(localized: "\($0.localizedName) picks like \(names)", bundle: .app) } ?? String(localized: "Based on \(names)", bundle: .app)
        case .like(let movies):
            return String(localized: "More like \(movies.first?.title ?? "")", bundle: .app)
        case .mood(let mood):
            return String(localized: "For the mood “\(mood)”", bundle: .app)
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
            Text(kind == .show ? String(localized: "Finding \(member.name)’s perfect shows…", bundle: .app) : String(localized: "Finding \(member.name)’s perfect movies…", bundle: .app))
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
