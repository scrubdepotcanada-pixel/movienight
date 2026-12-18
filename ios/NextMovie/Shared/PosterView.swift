import NextMovieCore
import SwiftUI

struct PosterView: View {
    let movie: Movie
    var width: Int = 342

    var body: some View {
        AsyncImage(url: movie.posterURL(width: width)) { phase in
            switch phase {
            case .success(let image):
                image.resizable().aspectRatio(2 / 3, contentMode: .fill)
            default:
                ZStack {
                    Color(white: 0.15)
                    Text(movie.title)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .padding(6)
                }
                .aspectRatio(2 / 3, contentMode: .fit)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .accessibilityLabel("\(movie.title) poster")
    }
}

struct ErrorRetryView: View {
    let message: String
    let retry: () -> Void

    var body: some View {
        VStack(spacing: 12) {
            Text(message).multilineTextAlignment(.center).foregroundStyle(.secondary)
            Button("Try again", action: retry).buttonStyle(.bordered)
        }
        .padding()
    }
}
