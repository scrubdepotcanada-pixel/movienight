import SwiftUI

/// First-launch introduction, shown once before sign-in.
struct WelcomeView: View {
    let onFinish: () -> Void
    @State private var page = 0

    private struct Page: Identifiable {
        let id: Int
        let icon: String?
        let title: LocalizedStringKey
        let text: LocalizedStringKey
    }

    private let pages = [
        Page(id: 0, icon: nil, title: "Welcome to Next Movie",
             text: "Stop scrolling. Find something everyone will enjoy in about a minute."),
        Page(id: 1, icon: "hand.tap.fill", title: "Pick 3 favorites",
             text: "Tap 3 movies or shows you love and get personal recommendations for what to watch next."),
        Page(id: 2, icon: "tv.fill", title: "See where it’s streaming",
             text: "Every pick shows if it’s on Netflix, Disney+, Prime Video and more. Search any title too."),
        Page(id: 3, icon: "figure.2.and.child.holdinghands", title: "Safe for the whole family",
             text: "Give each person a profile with their own age limit, so kids only see what’s right for them."),
    ]

    private var isLast: Bool { page == pages.count - 1 }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                LanguageMenu().padding(.leading)
                Spacer()
                if !isLast {
                    Button("Skip", action: onFinish)
                        .foregroundStyle(.secondary)
                        .padding()
                }
            }
            .frame(height: 52)

            TabView(selection: $page) {
                ForEach(pages) { item in
                    VStack(spacing: 22) {
                        Spacer()
                        if let icon = item.icon {
                            Image(systemName: icon)
                                .font(.system(size: 64))
                                .foregroundStyle(Color.accentColor)
                                .frame(width: 140, height: 140)
                                .background(Color.accentColor.opacity(0.15), in: Circle())
                                .accessibilityHidden(true)
                        } else {
                            Image("PopcornMascot")
                                .resizable().scaledToFit()
                                .frame(height: 180)
                                .accessibilityHidden(true)
                        }
                        Text(item.title)
                            .font(.largeTitle.bold())
                            .multilineTextAlignment(.center)
                        Text(item.text)
                            .font(.title3)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                        Spacer()
                        Spacer()
                    }
                    .padding(.horizontal, 28)
                    .tag(item.id)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .always))
            .indexViewStyle(.page(backgroundDisplayMode: .always))

            Button {
                if isLast { onFinish() } else { withAnimation { page += 1 } }
            } label: {
                Text(isLast ? "Get started" : "Next")
                    .font(.headline)
                    .frame(maxWidth: .infinity, minHeight: 54)
            }
            .buttonStyle(.borderedProminent)
            .padding(.horizontal, 24)
            .padding(.bottom, 24)
        }
    }
}
