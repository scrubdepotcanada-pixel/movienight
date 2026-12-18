import NextMovieCore
import SwiftUI

struct SettingsView: View {
    @Environment(SessionStore.self) private var store
    @State private var premium: PremiumStatus?
    @State private var confirmingDelete = false
    @State private var deleting = false
    @State private var deleteError: String?

    var body: some View {
        NavigationStack {
            List {
                Section("Account") {
                    if let user = store.session?.user {
                        LabeledContent("Signed in as", value: user.email ?? user.name ?? "Your account")
                    }
                    LabeledContent("Plan", value: premium.map { $0.isPremium ? "Premium" : "Free" } ?? "…")
                }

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
            .task { premium = try? await store.call { try await $0.premium() } }
            .confirmationDialog("Delete your Next Movie account?", isPresented: $confirmingDelete, titleVisibility: .visible) {
                Button("Delete account permanently", role: .destructive) {
                    Task { await deleteAccount() }
                }
            } message: {
                Text("This can't be undone. Any website subscription is canceled.")
            }
        }
    }

    private func deleteAccount() async {
        deleting = true
        deleteError = nil
        do {
            try await store.deleteAccount()
        } catch {
            deleteError = (error as? LocalizedError)?.errorDescription ?? "Couldn't delete your account. Please try again."
        }
        deleting = false
    }
}
