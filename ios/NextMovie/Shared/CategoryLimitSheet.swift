import GoogleMobileAds
import AppTrackingTransparency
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
    /// Today's ad unlock for one more category (server-recorded, until local midnight).
    @Binding var extraToday: Bool
    /// Called once there is room for a new category.
    let onRoom: () -> Void
    @State private var ad = RewardedUnlock()
    @State private var claiming = false

    private var adsAllowed: Bool { ResultsAds.eligible(member: member, status: store.membership) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    Image("PopcornMascot").resizable().scaledToFit().frame(height: 90).accessibilityHidden(true)
                    Text("\(member.name) has \(history.sessions.count) categories")
                        .font(.title2.bold()).multilineTextAlignment(.center)
                    Group {
                        if extraToday {
                            Text("You’ve used today’s extra category. Remove one you don’t need, or watch an ad again tomorrow.")
                        } else if adsAllowed {
                            Text("Free profiles keep 2 categories. Watch a short ad to keep one more for the rest of today, or remove one you don’t need.")
                        } else {
                            Text("Free profiles keep 2 categories. Remove one you don’t need to start a new one.")
                        }
                    }
                    .font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)

                    if adsAllowed && !extraToday {
                        Button {
                            Task { await ad.watch(member: member, store: store) }
                        } label: {
                            Group {
                                if ad.busy || claiming {
                                    ProgressView()
                                } else {
                                    Label("Watch an ad for 1 more category", systemImage: "play.rectangle.fill")
                                }
                            }
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 52)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(ad.busy || claiming)
                        Text("Unlocks for today. One ad per day.").font(.caption).foregroundStyle(.secondary)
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
            Task { await claim() }
        }
    }

    /// Records today's unlock on the server; only then is there room for one more category.
    private func claim() async {
        claiming = true
        defer { claiming = false }
        do {
            let access = try await store.call {
                try await $0.rewards(member: member.id, sessionID: UUID(), extraCategory: true)
            }
            extraToday = access.current && access.extraCategory
            roomMade()
        } catch {
            ad.issue = String(localized: "Couldn’t save this unlock. Please try again.", bundle: .app)
        }
    }

    private func roomMade() {
        guard history.canStartCategory(premium: false, extraToday: extraToday) else { return }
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
            if !member.isWholeFamily, let age = member.age, age >= 18,
               ATTrackingManager.trackingAuthorizationStatus == .notDetermined {
                _ = await ATTrackingManager.requestTrackingAuthorization()
            }
            let loaded = try await RewardedAd.load(with: ResultsAds.testUnit, request: Request())
            ad = loaded
            loaded.fullScreenContentDelegate = self
            loaded.present(from: nil) { [weak self] in
                self?.rewarded = true
            }
        } catch { unavailable() }
    }

    private func unavailable() {
        issue = String(localized: "Ad unavailable right now. Please try again in a moment.", bundle: .app)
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
