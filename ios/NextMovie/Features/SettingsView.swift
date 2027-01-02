import NextMovieCore
import SwiftUI
import StoreKit

struct SettingsView: View {
    @Environment(\.dismiss) private var dismissSettings
    @Environment(SessionStore.self) private var store
    @State private var showPlans = false
    @AppStorage(AppLanguage.storageKey) private var language = AppLanguage.system.rawValue
    @State private var subscriptions = false
    @State private var confirmGuestExit = false
    @State private var restoring = false
    @State private var restoreMessage: String?
    @State private var confirmingDelete = false
    @State private var deleting = false
    @State private var deleteError: String?
    @State private var weeklyEmail: Bool?

    var body: some View {
        NavigationStack {
            List {
                Section("Account") {
                    if let user = store.session?.user {
                        LabeledContent("Signed in as", value: user.email ?? user.name ?? String(localized: "Your account", bundle: .app))
                    }
                    LabeledContent("Plan", value: store.membership.map { $0.isPremium ? String(localized: "Premium · Ad-free", bundle: .app) : String(localized: "Free", bundle: .app) } ?? "…")
                }

                Section {
                    Picker("Language", selection: $language) {
                        ForEach(AppLanguage.allCases) { option in
                            Text(verbatim: option.nativeName).tag(option.rawValue)
                        }
                    }
                } footer: {
                    Text("Movie titles, descriptions and picks change to this language too.")
                }
                if store.offersCheckout {
                    Button("All filters without ads · Premium") { showPlans = true }
                }
                if !store.guest {
                    Button("Restore Purchases") {
                        restoring = true
                        Task {
                            defer { restoring = false }
                            do {
                                try await AppStore.sync()
                                await store.syncPurchases()
                                restoreMessage = store.membership?.isPremium == true ? "Premium is active." : "No active purchase confirmed for this account. Try the original Next Movie sign-in."
                            } catch { restoreMessage = error.localizedDescription }
                        }
                    }.disabled(restoring)
                    if let restoreMessage { Text(restoreMessage) }
                    Button("Manage Apple subscriptions") { subscriptions = true }
                }
                if !store.guest, let enabled = weeklyEmail {
                    Section {
                        Toggle("Weekly movie email", isOn: Binding(get: { enabled }, set: { value in
                            weeklyEmail = value
                            Task {
                                do { try await store.call { try await $0.setWeeklyEmail(value) } }
                                catch { weeklyEmail = !value }
                            }
                        }))
                        .accessibilityIdentifier("weekly-email")
                    } footer: {
                        Text("Every Friday: your pick of the week, new in theaters, coming soon and new on your services. Family-safe for your profiles. Unsubscribe anytime.")
                    }
                }
                Picker("Streaming country", selection: Binding(get: { store.country }, set: { store.selectRegion($0) })) {
                    if !["US", "CA"].contains(store.country) { Text(store.country).tag(store.country) }
                    Text("United States").tag("US")
                    Text("Canada").tag("CA")
                }
                Button("Check Premium status") { Task { await store.refreshMembership() } }
                AdPrivacyOptions()
                Section("Help") {
                    Link("Privacy Policy", destination: URL(string: "https://www.nextmovie.app/privacy")!)
                    Link("Terms of Service", destination: URL(string: "https://www.nextmovie.app/terms")!)
                    Link("Contact support", destination: URL(string: "mailto:support@nextmovie.app")!)
                }
                DataSourcesSection()

                Section {
                    if store.guest {
                        Button("Leave guest session") { confirmGuestExit = true }
                    } else { Button("Sign out") { store.signOut() } }
                }

                if !store.guest {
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
            }
            .navigationTitle("Settings")
            .task {
                guard !store.guest else { return }
                if let value = try? await store.call({ try await $0.weeklyEmail() }), value.available { weeklyEmail = value.enabled }
            }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismissSettings() } } }
            .manageSubscriptionsSheet(isPresented: $subscriptions)
            .sheet(isPresented: $showPlans) { PremiumPlansView() }
            .confirmationDialog("Leave guest session? Local picks and saves will be cleared.", isPresented: $confirmGuestExit, titleVisibility: .visible) {
                Button("Clear guest session", role: .destructive) { store.signOut() }
            }
            .confirmationDialog("Delete your Next Movie account?", isPresented: $confirmingDelete, titleVisibility: .visible) {
                Button("Delete account permanently", role: .destructive) {
                    Task { await deleteAccount() }
                }
            } message: {
                Text("This can't be undone. Manage Apple subscriptions separately before deleting your account.")
            }
        }
    }

    private func deleteAccount() async {
        deleting = true
        deleteError = nil
        do {
            try await store.deleteAccount()
        } catch {
            deleteError = (error as? LocalizedError)?.errorDescription ?? String(localized: "Couldn't delete your account. Please try again.", bundle: .app)
        }
        deleting = false
    }
}

struct PremiumPlansView: View {
    @Environment(SessionStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var products: [Product] = []
    @State private var working = false
    @State private var message: String?

    var body: some View {
        NavigationStack {
            List {
                Section("Next Movie Premium") {
                    Text("All filters, Family Swipe and streaming alerts. No rewarded ads.")
                    if store.membership?.isPremium == true {
                        Label("Premium active", systemImage: "checkmark.circle.fill")
                    } else if store.guest && !ScreenshotMode.plans {
                        Text("Sign in with Apple or Google to subscribe.")
                    } else {
                        ForEach(products, id: \.id) { product in
                            Button { Task { await purchase(product) } } label: {
                                VStack(alignment: .leading) {
                                    Text(product.displayName).font(.headline)
                                    Text(product.displayPrice + period(product))
                                }
                            }.disabled(working || !(store.offersCheckout || ScreenshotMode.plans))
                        }
                    }
                    if working { ProgressView() }
                    if let message { Text(message) }
                    if !working && products.isEmpty && store.offersCheckout {
                        Button("Reload products") { Task { await load() } }
                    }
                }
                Section {
                    Text("Monthly and yearly plans renew automatically until canceled. Cancel in Apple subscriptions at least 24 hours before renewal. Lifetime is a one-time purchase.")
                    Link("Privacy policy", destination: URL(string: "https://www.nextmovie.app/privacy")!)
                    Link("Terms of use", destination: URL(string: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")!)
                }
            }
            .navigationTitle("Premium")
            .toolbar { Button("Done") { dismiss() } }
            .task { await load() }
        }
    }

    private func period(_ product: Product) -> String {
        switch product.id {
        case PaidPlan.monthly.productID: return " / month"
        case PaidPlan.yearly.productID: return " / year"
        default: return " once"
        }
    }

    private func load() async {
        guard store.offersCheckout || ScreenshotMode.plans else { return }
        working = true
        defer { working = false }
        do {
            let available = try await Product.products(for: PaidPlan.allCases.map(\.productID))
            products = PaidPlan.allCases.compactMap { plan in available.first { $0.id == plan.productID } }
            message = products.isEmpty ? "Apple products are currently unavailable." : nil
        } catch { message = error.localizedDescription }
    }

    private func purchase(_ product: Product) async {
        guard !working, store.offersCheckout else { return }
        working = true
        message = nil
        defer { working = false }
        do {
            let token = try await store.call { try await $0.purchaseToken() }
            switch try await product.purchase(options: [.appAccountToken(token)]) {
            case .success(let verified):
                do { try await store.deliver(verified) }
                catch { message = "Purchase awaiting verification. Use Restore Purchases in Settings. Do not purchase again." }
            case .pending: message = "Waiting for Apple approval."
            case .userCancelled: break
            @unknown default: message = "Check your purchase status in Settings."
            }
        } catch { message = error.localizedDescription }
    }
}
