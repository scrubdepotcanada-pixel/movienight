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
    private(set) var storefront: String?
    var awaitingCheckout = false
    private var membershipRequest = UUID()
    var offersCheckout: Bool {
        ResultsAds.canOfferCheckout(storefront: storefront, status: membership, email: session?.user.email)
    }

    func refreshMembership() async {
        guard let account = session?.user.id else { return }
        let request = UUID()
        membershipRequest = request
        let market = await Storefront.current?.countryCode
        for attempt in 0..<(awaitingCheckout ? 5 : 1) {
            if attempt > 0 { try? await Task.sleep(for: .seconds(2)) }
            guard !Task.isCancelled, request == membershipRequest, session?.user.id == account else { return }
            let status = try? await call { try await $0.premium() }
            guard !Task.isCancelled, request == membershipRequest, session?.user.id == account else { return }
            storefront = market
            membership = status
            if status?.isPremium == true { break }
        }
        awaitingCheckout = false
    }
    /// Streaming country detected by the website (drives which services are offered).
    private(set) var country = "US"
    private var countryLoaded = false

    init() {
        if let stored = SessionKeychain.load(), !stored.isExpired() {
            session = stored
        } else {
            SessionKeychain.clear()
        }
    }

    var client: APIClient { APIClient(session: session, language: Self.contentLanguage) }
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
        storefront = nil
        awaitingCheckout = false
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
        if let detected = try? await APIClient(language: Self.contentLanguage).country() {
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
