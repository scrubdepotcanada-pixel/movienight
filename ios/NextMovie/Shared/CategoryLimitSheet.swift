import GoogleMobileAds
import NextMovieCore
import Observation
import SwiftUI
import UserMessagingPlatform

/// Shown when a free profile already has its categories: watch an ad for one more, or remove one.
struct CategoryLimitSheet: View {
    @Environment(SessionStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let member: Member
    let history: PickHistory
    /// Called once there is room for a new category.
    let onRoom: () -> Void
    @State private var ad = RewardedUnlock()

    private var adsAllowed: Bool { ResultsAds.eligible(member: member, status: store.membership) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    Image("PopcornMascot").resizable().scaledToFit().frame(height: 90).accessibilityHidden(true)
                    Text("\(member.name) has \(history.sessions.count) categories")
                        .font(.title2.bold()).multilineTextAlignment(.center)
                    Text("Free profiles keep \(history.categoryLimit) categories. Watch a short ad to unlock one more, or remove one you don’t need.")
                        .font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)

                    if adsAllowed {
                        Button {
                            Task { await ad.watch(member: member, store: store) }
                        } label: {
                            Group {
                                if ad.busy {
                                    ProgressView()
                                } else {
                                    Label("Watch an ad for 1 more category", systemImage: "play.rectangle.fill")
                                }
                            }
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 52)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(ad.busy)
                    } else {
                        Text("Ads aren’t shown on kids’ profiles. Remove a category below to start a new one.")
                            .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    }
                    if let issue = ad.issue {
                        Text(issue).font(.footnote).foregroundStyle(.orange).multilineTextAlignment(.center)
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        Text("OR REMOVE ONE").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                        ForEach(history.sessions) { entry in
                            HStack {
                                Text(entry.localizedTitle).font(.headline).lineLimit(1)
                                Spacer()
                                Button(role: .destructive) {
                                    history.startOver(entry.id)
                                    roomMade()
                                } label: {
                                    Label("Remove", systemImage: "trash").labelStyle(.iconOnly)
                                }
                                .disabled(history.refreshing.contains(entry.id) || !(history.pending[entry.id] ?? []).isEmpty)
                                .accessibilityLabel(Text("Remove \(entry.localizedTitle)"))
                            }
                            .padding(14)
                            .background(Color(white: 0.11), in: RoundedRectangle(cornerRadius: 14))
                        }
                    }
                    .padding(.top, 6)

                    Text("Premium includes unlimited categories.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                .padding()
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Not now") { dismiss() } }
            }
        }
        .onChange(of: ad.rewarded) { _, rewarded in
            guard rewarded else { return }
            ad.rewarded = false
            history.unlockCategory()
            roomMade()
        }
    }

    private func roomMade() {
        guard history.canStartCategory(premium: false) else { return }
        dismiss()
        onRoom()
    }
}

/// Presents one Google rewarded test ad. `rewarded` turns true only on Google's earned-reward callback.
@Observable @MainActor
final class RewardedUnlock: NSObject, FullScreenContentDelegate {
    var busy = false
    var issue: String?
    var rewarded = false
    private var ad: RewardedAd?

    func watch(member: Member, store: SessionStore) async {
        guard !busy, ResultsAds.eligible(member: member, status: store.membership) else { return }
        busy = true
        issue = nil
        let config = MobileAds.shared.requestConfiguration
        config.publisherPrivacyPersonalizationState = .disabled
        config.maxAdContentRating = .general
        config.coarseLocationCollectionEnabled = false
        config.ageRestrictedTreatment = member.isWholeFamily ? .child : .unspecified
        do {
            let updated: Bool = await withCheckedContinuation { continuation in
                ConsentInformation.shared.requestConsentInfoUpdate(with: RequestParameters()) { error in
                    continuation.resume(returning: error == nil)
                }
            }
            guard updated else { unavailable(); return }
            try await ConsentForm.loadAndPresentIfRequired(from: nil)
            guard ConsentInformation.shared.canRequestAds else { unavailable(); return }
            let loaded = try await RewardedAd.load(with: ResultsAds.testUnit, request: Request())
            ad = loaded
            loaded.fullScreenContentDelegate = self
            loaded.present(from: nil) { [weak self] in
                self?.rewarded = true
            }
        } catch { unavailable() }
    }

    private func unavailable() {
        issue = String(localized: "Ad unavailable right now. Please try again in a moment.")
        ad = nil
        busy = false
    }

    func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) {
        self.ad = nil
        busy = false
    }

    func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) {
        unavailable()
    }
}
