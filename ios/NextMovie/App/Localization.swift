import Foundation
import NextMovieCore
import SwiftUI

/// The language chosen inside Next Movie (Settings → Language). `.system` follows the iPhone,
/// or the per-app language iOS keeps in Settings → Next Movie → Language.
enum AppLanguage: String, CaseIterable, Identifiable {
    case system, en, fa, es, fr

    static let storageKey = "appLanguage"
    static var current: AppLanguage {
        AppLanguage(rawValue: UserDefaults.standard.string(forKey: storageKey) ?? "") ?? .system
    }

    var id: String { rawValue }
    /// The language actually shown, e.g. "fa".
    var code: String {
        if self != .system { return rawValue }
        let first = Bundle.main.preferredLocalizations.first ?? "en"
        return first.split(separator: "-").first.map(String.init) ?? "en"
    }
    var locale: Locale { self == .system ? .autoupdatingCurrent : Locale(identifier: rawValue) }
    var isRightToLeft: Bool { code == "fa" }
    /// Each language written in itself, so it can be found whatever language is showing.
    var nativeName: String {
        switch self {
        case .system: return String(localized: "iPhone language", bundle: .app)
        case .en: return "English"
        case .fa: return "فارسی"
        case .es: return "Español"
        case .fr: return "Français"
        }
    }
}

extension Bundle {
    nonisolated(unsafe) private static var languageBundles: [String: Bundle] = [:]

    /// Strings in the language chosen in Next Movie; the app bundle when it follows the iPhone.
    static var app: Bundle {
        let language = AppLanguage.current
        guard language != .system else { return .main }
        if let cached = languageBundles[language.rawValue] { return cached }
        // English is the source language: with no en.lproj, an empty bundle returns the English keys.
        let bundle = Bundle.main.path(forResource: language.rawValue, ofType: "lproj").flatMap(Bundle.init(path:))
            ?? (language == .en ? Bundle(path: NSTemporaryDirectory()) : nil) ?? .main
        languageBundles[language.rawValue] = bundle
        return bundle
    }
}

// NextMovieCore keeps English names as identifiers; the app shows them in the
// user's language. Keys are listed in Localizable.xcstrings.

extension Genre {
    var localizedName: String { NSLocalizedString(name, bundle: .app, comment: "Genre name") }
}

extension MaxRating {
    var localizedLabel: String { NSLocalizedString(label, bundle: .app, comment: "Age rating limit") }
}

extension PickFilter {
    var localizedLabel: String { NSLocalizedString(label, bundle: .app, comment: "Premium filter name") }
}

extension PaidPlan {
    var localizedLabel: String { NSLocalizedString(label, bundle: .app, comment: "Premium plan with price") }
}

extension MediaKind {
    var pluralName: String { self == .show ? String(localized: "Shows", bundle: .app) : String(localized: "Movies", bundle: .app) }
}

extension PickSession {
    /// e.g. "Comedy · Movies", "All Shows", "cozy rainy day · Movies".
    var localizedTitle: String {
        switch source {
        case .favorites(_, let genre):
            if let genre { return "\(genre.localizedName) · \(kind.pluralName)" }
            return kind == .show ? String(localized: "All Shows", bundle: .app) : String(localized: "All Movies", bundle: .app)
        case .like(let movies):
            return String(localized: "Like \(movies.first?.title ?? "") · \(kind.pluralName)", bundle: .app)
        case .mood(let mood):
            return "\(mood) · \(kind.pluralName)"
        }
    }
}

extension WatchProviders {
    var localizedSummary: String {
        let streaming = (flatrate ?? []).map(\.providerName)
        if !streaming.isEmpty { return String(localized: "Stream on \(streaming.prefix(3).joined(separator: ", "))", bundle: .app) }
        if !(rent ?? []).isEmpty || !(buy ?? []).isEmpty { return String(localized: "Rent or buy", bundle: .app) }
        return String(localized: "Not streaming in your country", bundle: .app)
    }
}

/// "Inside Out, Up and Coco" with the current language's separators.
func titleList(_ names: [String]) -> String {
    names.formatted(.list(type: .and).locale(AppLanguage.current.locale))
}
