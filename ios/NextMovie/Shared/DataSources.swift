import SwiftUI

/// TMDB attribution required by TMDB's API terms, plus the JustWatch credit for streaming data.
struct DataSourcesSection: View {
    var body: some View {
        Section {
            VStack(alignment: .leading, spacing: 10) {
                Image("TMDBLogo")
                    .resizable()
                    .scaledToFit()
                    .frame(height: 14)
                    .accessibilityLabel(Text(verbatim: "The Movie Database (TMDB)"))
                // TMDB's required notice, kept word for word in every language.
                Text(verbatim: "This product uses the TMDB API but is not endorsed or certified by TMDB.")
                    .font(.footnote)
                Text("Movie and TV details and posters come from TMDB. Streaming availability data is provided by JustWatch.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            .padding(.vertical, 4)
            Link(destination: URL(string: "https://www.themoviedb.org")!) {
                Text(verbatim: "themoviedb.org")
            }
            Link(destination: URL(string: "https://www.justwatch.com")!) {
                Text(verbatim: "justwatch.com")
            }
            if let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String {
                LabeledContent("Version", value: version)
            }
        } header: {
            Text("About & data sources")
        }
    }
}

/// Shown next to streaming/rent/buy listings: that data comes from JustWatch via TMDB.
struct JustWatchCredit: View {
    var body: some View {
        Link(destination: URL(string: "https://www.justwatch.com")!) {
            Text("Streaming data: JustWatch")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
    }
}
