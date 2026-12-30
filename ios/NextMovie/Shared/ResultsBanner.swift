import GoogleMobileAds
import NextMovieCore
import SwiftUI
import UserMessagingPlatform

enum BannerAdConfig {
    static let unit = ResultsAds.bannerUnit(
        configured: Bundle.main.object(forInfoDictionaryKey: "NextMovieBannerUnit") as? String,
        useTestAds: RewardedAdConfig.useTestAds)
}

/// One AdMob banner among the results, for the same free audiences as rewarded ads (never kids, teens or Premium).
struct ResultsBanner: View {
    let member: Member
    @Environment(SessionStore.self) private var store
    @State private var ready = false
    @State private var failed = false
    @State private var loaded = false
    /// Why the banner didn't show (read by the UI test; invisible).
    @State private var problem = ""

    /// The list row's width (screen minus the list's side insets).
    private var adSize: AdSize { currentOrientationAnchoredAdaptiveBanner(width: UIScreen.main.bounds.width - 40) }

    var body: some View {
        // Never an empty view: SwiftUI doesn't run `.task` on one, so the banner would never load.
        ZStack {
            Color.clear.frame(height: 1)
                .accessibilityElement()
                .accessibilityIdentifier("results-banner-status")
                .accessibilityLabel(problem.isEmpty ? (ready ? "requested" : "waiting") : problem)
            if ready, !failed, let unit = BannerAdConfig.unit {
                BannerRepresentable(unit: unit, size: adSize, onLoad: { loaded = true }) { error in
                    problem = "load failed: \((error as NSError).code) \(error.localizedDescription)"
                    failed = true
                }
                    .frame(width: adSize.size.width, height: adSize.size.height)
                    // Marked only once Google has delivered an ad (checked by the UI test).
                    .accessibilityIdentifier(loaded ? "results-banner" : "results-banner-loading")
            }
        }
        .frame(maxWidth: .infinity)
        .task {
            ready = await prepare()
            if !ready { problem = "not ready (eligibility, consent or SDK start)" }
        }
    }

    @MainActor private func prepare() async -> Bool {
        guard ResultsAds.eligible(member: member, status: store.membership) else { return false }
        let config = MobileAds.shared.requestConfiguration
        config.publisherPrivacyPersonalizationState = .disabled
        config.maxAdContentRating = .general
        config.coarseLocationCollectionEnabled = false
        config.ageRestrictedTreatment = member.isWholeFamily ? .child : .unspecified
        // Google's privacy message comes first, as for rewarded ads.
        let consent = ConsentInformation.shared
        let error: Error? = await withCheckedContinuation { c in
            consent.requestConsentInfoUpdate(with: RequestParameters()) { c.resume(returning: $0) }
        }
        guard error == nil else { return false }
        if let host = try? RewardedAdLoader.presenter() { try? await ConsentForm.loadAndPresentIfRequired(from: host) }
        guard consent.canRequestAds else { return false }
        if !RewardedAdLoader.started {
            _ = await MobileAds.shared.start()
            RewardedAdLoader.started = true
        }
        return ResultsAds.eligible(member: member, status: store.membership)
    }
}

private struct BannerRepresentable: UIViewRepresentable {
    let unit: String
    let size: AdSize
    let onLoad: () -> Void
    let onFail: (Error) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onLoad: onLoad, onFail: onFail) }

    func makeUIView(context: Context) -> BannerView {
        let view = BannerView(adSize: size)
        view.adUnitID = unit
        view.delegate = context.coordinator
        view.rootViewController = try? RewardedAdLoader.presenter()
        view.load(Request())
        return view
    }

    func updateUIView(_ view: BannerView, context: Context) {}

    final class Coordinator: NSObject, BannerViewDelegate {
        let onLoad: () -> Void
        let onFail: (Error) -> Void
        init(onLoad: @escaping () -> Void, onFail: @escaping (Error) -> Void) { self.onLoad = onLoad; self.onFail = onFail }
        func bannerViewDidReceiveAd(_ bannerView: BannerView) { onLoad() }
        func bannerView(_ bannerView: BannerView, didFailToReceiveAdWithError error: Error) { onFail(error) }
    }
}
