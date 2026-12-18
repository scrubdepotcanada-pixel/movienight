// swift-tools-version:5.9
import PackageDescription

// Platform-independent app logic: models, API client and rating rules.
// Builds and tests on Linux too (`swift test`), so it can be checked without Xcode.
let package = Package(
    name: "NextMovieCore",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "NextMovieCore", targets: ["NextMovieCore"]),
    ],
    targets: [
        .target(name: "NextMovieCore"),
        .testTarget(name: "NextMovieCoreTests", dependencies: ["NextMovieCore"]),
    ]
)
