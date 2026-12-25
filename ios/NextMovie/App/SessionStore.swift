import Foundation
import GoogleSignIn
import NextMovieCore
import Observation
import StoreKit

/// App-wide sign-in state. Every screen gets the API client from here, so a
/// 401 anywhere signs the user out and returns them to the sign-in screen.
@MainActor
@Observable
final class SessionStore {
    private(set) var session: SessionToken?
    var signInError: String?
    private(set) var membership: PremiumStatus?
    private var membershipRequest = UUID()
    var guest: Bool { session?.cookieName == "guest_family_id" }
    var offersCheckout: Bool { isSignedIn && !guest && membership?.isPremium == false }

    func refreshMembership() async {
        guard let account = session?.user.id else { return }
        let request = UUID()
        membershipRequest = request
        let status = try? await call { try await $0.premium() }
        guard request == membershipRequest, session?.user.id == account else { return }
        membership = status
    }

    func startGuest() async {
        do {
            let guest = try await APIClient().guestSession()
            SessionKeychain.save(guest)
            session = guest
        } catch { signInError = error.localizedDescription }
    }

    func deliver(_ result: VerificationResult<Transaction>) async throws {
        guard case let .verified(transaction) = result, !guest, session != nil,
              PaidPlan.allCases.contains(where: { $0.productID == transaction.productID }) else {
            throw APIError.invalidResponse
        }
        try await call { try await $0.validatePurchase(result.jwsRepresentation) }
        await transaction.finish()
        await refreshMembership()
    }

    func syncPurchases() async {
        guard !guest, session != nil else { return }
        for await result in Transaction.currentEntitlements {
            try? await deliver(result)
        }
        await refreshMembership()
    }

    func listenForPurchases() async {
        for await result in Transaction.updates {
            guard !Task.isCancelled else { return }
            try? await deliver(result)
        }
    }

    /// Streaming country detected by the website (drives which services are offered).
    private(set) var country = "US"

    /// "More like this": a title to start picks from, and the tab the app should switch to.
    struct LikeThis: Equatable {
        let movie: Movie
        let kind: MediaKind
        /// The profile it's for, once known (tapped in Who's watching, or the only profile).
        var memberID: Int?
    }
    var likeThis: LikeThis?
    var requestedTab: Int?

    /// Opens the Pick tab and starts recommendations seeded with this title.
    func startPicks(like movie: Movie, kind: MediaKind) {
        likeThis = LikeThis(movie: movie, kind: kind)
        requestedTab = 1
    }
    private var countryLoaded = false

    init() {
        if let stored = SessionKeychain.load(), !stored.isExpired() {
            session = stored
        } else {
            SessionKeychain.clear()
        }
    }

    var client: APIClient {
        var api = APIClient(session: session, language: Self.contentLanguage)
        api.region = UserDefaults.standard.string(forKey: "watch-region")
        return api
    }

    func selectRegion(_ region: String) {
        guard ["US", "CA"].contains(region) else { return }
        UserDefaults.standard.set(region, forKey: "watch-region")
        country = region
        countryLoaded = true
    }
    /// Movie content follows the app's language: the one chosen in Next Movie's Settings, or the iPhone's.
    static var contentLanguage: String? { APIClient.contentLanguage(for: [AppLanguage.current.code]) }
    var isSignedIn: Bool { session != nil }

    func signIn(provider: IdentityProvider, identityToken: String, fullName: String?) async {
        signInError = nil
        do {
            let newSession = try await APIClient(language: Self.contentLanguage).exchangeIdentity(provider: provider, identityToken: identityToken, fullName: fullName)
            SessionKeychain.save(newSession)
            session = newSession
        } catch {
            signInError = (error as? LocalizedError)?.errorDescription ?? String(localized: "Sign-in failed. Please try again.", bundle: .app)
        }
    }

    @ObservationIgnored private var histories = [Int: PickHistory]()

    func history(for member: Member) -> PickHistory {
        if let existing = histories[member.id] { return existing }
        let history = PickHistory(account: session?.user.id ?? "signed-out", member: member.id)
        histories[member.id] = history
        return history
    }

    func deleteProfile(_ member: Member) async throws {
        let saved = history(for: member)
        try await call { try await $0.deleteMember(id: member.id) }
        saved.erase()
        histories.removeValue(forKey: member.id)
    }

    func signOut() {
        membershipRequest = UUID()
        membership = nil
        if guest, let id = session?.user.id {
            UserDefaults.standard.removeObject(forKey: "guest-saves-" + id)
            PickHistory.eraseAccount(id)
        }
        histories.removeAll()
        GIDSignIn.sharedInstance.signOut()
        SessionKeychain.clear()
        session = nil
    }

    /// Runs an API call; a 401 means the session expired, so return to sign-in.
    func call<T>(_ work: (APIClient) async throws -> T) async throws -> T {
        do {
            return try await work(client)
        } catch APIError.unauthorized {
            signOut()
            throw APIError.unauthorized
        }
    }

    func loadCountryIfNeeded() async {
        guard !countryLoaded else { return }
        if let region = UserDefaults.standard.string(forKey: "watch-region") { selectRegion(region); return }
        if let detected = try? await APIClient(language: Self.contentLanguage).country() {
            guard !countryLoaded else { return }
            country = detected
            countryLoaded = true
        }
    }

    func deleteAccount() async throws {
        try await call { try await $0.deleteAccount() }
        for history in histories.values { history.erase() }
        if let account = session?.user.id { PickHistory.eraseAccount(account) }
        signOut()
    }
}
