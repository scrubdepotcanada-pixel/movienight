import NextMovieCore
import SwiftUI
import StoreKit

struct SettingsView: View {
    @Environment(SessionStore.self) private var store
    @State private var showPlans = false
    @State private var billing: PremiumStatus?
    @State private var portalError = false
    @Environment(\.openURL) private var openURL
    @State private var confirmingDelete = false
    @State private var deleting = false
    @State private var deleteError: String?

    var body: some View {
        NavigationStack {
            List {
                Section("Account") {
                    if let user = store.session?.user {
                        LabeledContent("Signed in as", value: user.email ?? user.name ?? String(localized: "Your account"))
                    }
                    LabeledContent("Plan", value: store.membership.map { $0.isPremium ? String(localized: "Premium · Ad-free") : String(localized: "Free") } ?? "…")
                }

                Section {
                    // iOS keeps a per-app language in Settings → Next Movie → Language.
                    Button {
                        if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                    } label: {
                        LabeledContent("Language", value: currentLanguage)
                    }
                    .foregroundStyle(.primary)
                } footer: {
                    Text("Change the app’s language in iPhone Settings. Movie titles, descriptions and picks follow it too.")
                }
                if store.offersCheckout {
                    Button("All filters without ads · Premium") { showPlans = true }
                }
                if store.storefront == "USA" && billing?.canManage == true {
                    Button("Manage billing") {
                        Task {
                            do {
                                let url = try await store.call { try await $0.stripeURL(plan: nil) }
                                openURL(url)
                            } catch { portalError = true }
                        }
                    }
                }
                Button("Check Premium status") { Task { await store.refreshMembership() } }
                AdPrivacyOptions()
                Section("Help") {
                    Link("Privacy Policy", destination: URL(string: "https://www.nextmovie.app/privacy")!)
                    Link("Terms of Service", destination: URL(string: "https://www.nextmovie.app/terms")!)
                    Link("Contact support", destination: URL(string: "mailto:support@nextmovie.app")!)
                }

                Section {
                    Button("Sign out") { store.signOut() }
                }

                Section {
                    Button("Delete account", role: .destructive) { confirmingDelete = true }
                        .disabled(deleting)
                    if let deleteError {
                        Text(deleteError).font(.footnote).foregroundStyle(.red)
                    }
                } footer: {
                    Text("Permanently deletes your profiles, picks, history and saved picks on all devices. Payment records are kept as required by law.")
                }
            }
            .navigationTitle("Settings")
            .task(id: store.membership?.isPremium) {
                billing = try? await store.call { try await $0.premium(billing: true) }
            }
            .sheet(isPresented: $showPlans) { PremiumPlansView() }
            .alert("Couldn’t open billing. Please try again.", isPresented: $portalError) {
                Button("OK", role: .cancel) {}
            }
            .confirmationDialog("Delete your Next Movie account?", isPresented: $confirmingDelete, titleVisibility: .visible) {
                Button("Delete account permanently", role: .destructive) {
                    Task { await deleteAccount() }
                }
            } message: {
                Text("This can't be undone. Any website subscription is canceled.")
            }
        }
    }

    private var currentLanguage: String {
        let code = Bundle.main.preferredLocalizations.first ?? "en"
        return Locale.current.localizedString(forLanguageCode: code)?.capitalized(with: Locale.current) ?? code
    }

    private func deleteAccount() async {
        deleting = true
        deleteError = nil
        do {
            try await store.deleteAccount()
        } catch {
            deleteError = (error as? LocalizedError)?.errorDescription ?? String(localized: "Couldn't delete your account. Please try again.")
        }
        deleting = false
    }
}

struct PremiumPlansView: View {
    @Environment(SessionStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var selected: PaidPlan = .monthly
    @State private var working = false
    @State private var message: String?

    var body: some View {
        NavigationStack {
            Form {
                if store.offersCheckout {
                    Section("All four filters, every day") {
                        Text("Use runtime, rating, language and actor/director filters without ads. Keep your picks and history.")
                        Text("Account: \(store.session?.user.email ?? "")")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    Section {
                        ForEach(PaidPlan.allCases) { plan in
                            Button {
                                selected = plan
                            } label: {
                                HStack {
                                    Text(plan.localizedLabel).foregroundStyle(.primary)
                                    Spacer()
                                    Image(systemName: selected == plan ? "checkmark.circle.fill" : "circle")
                                }
                            }
                            .accessibilityAddTraits(selected == plan ? .isSelected : [])
                        }
                    } footer: {
                        Text(selected == .lifetime ? "One payment. No renewal." :
                            "Renews automatically until canceled. Cancel in Settings → Manage billing before your next payment.")
                    }
                    Section {
                        Button("Continue to Stripe") { Task { await checkout() } }
                        if working { ProgressView() }
                        if let message { Text(message).foregroundStyle(.red) }
                    } footer: {
                        Text("Payment opens in your browser. Return to Next Movie after checkout to update your plan. Currency conversion may apply.")
                    }
                } else {
                    Text(store.membership?.isPremium == true ? "Premium is active." : "Checkout is unavailable.")
                }
            }
            .disabled(working)
            .navigationTitle("Next Movie Premium")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }

    private func checkout() async {
        guard !working, store.offersCheckout else { return }
        working = true
        defer { working = false }
        guard await Storefront.current?.countryCode == "USA" else {
            message = String(localized: "Checkout is unavailable in this storefront.")
            return
        }
        do {
            let url = try await store.call { try await $0.stripeURL(plan: selected) }
            store.awaitingCheckout = true
            openURL(url) { opened in
                if opened { dismiss() }
                else {
                    store.awaitingCheckout = false
                    message = String(localized: "Couldn’t open Stripe. Try again.")
                }
            }
        } catch {
            message = (error as? LocalizedError)?.errorDescription ?? String(localized: "Checkout is unavailable. Try again.")
        }
    }
}
