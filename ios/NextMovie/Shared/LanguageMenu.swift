import SwiftUI

/// A globe button that switches Next Movie's language, for screens shown before Settings is reachable.
struct LanguageMenu: View {
    @AppStorage(AppLanguage.storageKey) private var language = AppLanguage.system.rawValue

    var body: some View {
        Menu {
            Picker("Language", selection: $language) {
                ForEach(AppLanguage.allCases) { option in
                    Text(verbatim: option.nativeName).tag(option.rawValue)
                }
            }
        } label: {
            Label {
                Text(verbatim: (AppLanguage(rawValue: language) ?? .system).nativeName)
            } icon: {
                Image(systemName: "globe")
            }
            .font(.subheadline)
            .foregroundStyle(.secondary)
        }
        .accessibilityLabel(Text("Language"))
    }
}
