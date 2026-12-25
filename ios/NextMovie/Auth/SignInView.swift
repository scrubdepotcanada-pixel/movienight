import AuthenticationServices
import GoogleSignIn
import NextMovieCore
import SwiftUI

struct SignInView: View {
    @Environment(SessionStore.self) private var store
    @State private var working = false

    var body: some View {
        VStack(spacing: 20) {
            HStack { Spacer(); LanguageMenu() }
            Spacer()
            Text("🍿").font(.system(size: 72))
            Text("Next Movie").font(.largeTitle.bold())
            Text("AI movie picks for the whole family, with age-safe filters and where to stream.")
                .font(.body)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
            Spacer()

            Button("Start as guest") {
                working = true
                Task { await store.startGuest(); working = false }
            }
            .accessibilityIdentifier("start-guest")
            .buttonStyle(.borderedProminent)
            .disabled(working)

            SignInWithAppleButton(.signIn) { request in
                request.requestedScopes = [.fullName, .email]
            } onCompletion: { result in
                handleApple(result)
            }
            .signInWithAppleButtonStyle(.white)
            .frame(height: 52)

            Button(action: signInWithGoogle) {
                HStack {
                    Text("G").font(.title3.bold())
                    Text("Sign in with Google").font(.headline)
                }
                .frame(maxWidth: .infinity, minHeight: 52)
            }
            .buttonStyle(.borderedProminent)
            .tint(Color(white: 0.2))

            if working { ProgressView() }
            if let error = store.signInError {
                Text(error).font(.footnote).foregroundStyle(.red).multilineTextAlignment(.center)
            }

            Text("By continuing you agree to our [Terms](https://www.nextmovie.app/terms) and [Privacy Policy](https://www.nextmovie.app/privacy).")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .padding(24)
        .disabled(working)
    }

    private func handleApple(_ result: Result<ASAuthorization, Error>) {
        guard case .success(let authorization) = result,
              let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = credential.identityToken,
              let token = String(data: tokenData, encoding: .utf8) else {
            if case .failure(let error) = result, (error as? ASAuthorizationError)?.code == .canceled { return }
            store.signInError = String(localized: "Sign in with Apple didn't complete. Please try again.", bundle: .app)
            return
        }
        // Apple only shares the name on the very first sign-in.
        let name = credential.fullName.map { PersonNameComponentsFormatter().string(from: $0) }.flatMap { $0.isEmpty ? nil : $0 }
        working = true
        Task {
            await store.signIn(provider: .apple, identityToken: token, fullName: name)
            working = false
        }
    }

    private func signInWithGoogle() {
        guard let clientID = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String,
              !clientID.contains("REPLACE_ME"), !clientID.isEmpty else {
            store.signInError = "Google sign-in is not configured for this build."
            return
        }
        guard let presenter = UIApplication.shared.connectedScenes
            .compactMap({ ($0 as? UIWindowScene)?.keyWindow?.rootViewController })
            .first else { return }
        working = true
        Task {
            defer { working = false }
            do {
                let result = try await GIDSignIn.sharedInstance.signIn(withPresenting: presenter)
                guard let token = result.user.idToken?.tokenString else {
                    store.signInError = String(localized: "Google didn't return a sign-in token. Please try again.", bundle: .app)
                    return
                }
                await store.signIn(provider: .google, identityToken: token, fullName: result.user.profile?.name)
            } catch {
                if (error as NSError).code == GIDSignInError.canceled.rawValue { return }
                store.signInError = String(localized: "Google sign-in didn't complete. Please try again.", bundle: .app)
            }
        }
    }
}
