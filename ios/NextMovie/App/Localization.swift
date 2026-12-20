import Foundation
import NextMovieCore

// NextMovieCore keeps English names as identifiers; the app shows them in the
// user's language. Keys are listed in Localizable.xcstrings.

extension Genre {
    var localizedName: String { NSLocalizedString(name, comment: "Genre name") }
}

extension MaxRating {
    var localizedLabel: String { NSLocalizedString(label, comment: "Age rating limit") }
}

extension PickFilter {
    var localizedLabel: String { NSLocalizedString(label, comment: "Premium filter name") }
}

extension PaidPlan {
    var localizedLabel: String { NSLocalizedString(label, comment: "Premium plan with price") }
}

extension MediaKind {
    var pluralName: String { self == .show ? String(localized: "Shows") : String(localized: "Movies") }
}

extension PickSession {
    /// e.g. "Comedy · Movies", "All Shows", "cozy rainy day · Movies".
    var localizedTitle: String {
        switch source {
        case .favorites(_, let genre):
            if let genre { return "\(genre.localizedName) · \(kind.pluralName)" }
            return kind == .show ? String(localized: "All Shows") : String(localized: "All Movies")
        case .mood(let mood):
            return "\(mood) · \(kind.pluralName)"
        }
    }
}

extension WatchProviders {
    var localizedSummary: String {
        let streaming = (flatrate ?? []).map(\.providerName)
        if !streaming.isEmpty { return String(localized: "Stream on \(streaming.prefix(3).joined(separator: ", "))") }
        if !(rent ?? []).isEmpty || !(buy ?? []).isEmpty { return String(localized: "Rent or buy") }
        return String(localized: "Not streaming in your country")
    }
}

/// "Inside Out, Up and Coco" with the current language's separators.
func titleList(_ names: [String]) -> String {
    names.formatted(.list(type: .and))
}
