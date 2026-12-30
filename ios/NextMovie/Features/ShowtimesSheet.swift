import CoreLocation
import MapKit
import NextMovieCore
import SafariServices
import SwiftUI

/// "Showtimes" for a movie in theaters, without leaving the app: nearby cinemas from Apple Maps
/// (each opens its own site in an in-app browser), plus Google's showtimes in the in-app browser.
struct ShowtimesSheet: View {
    let title: String
    @Environment(\.dismiss) private var dismiss
    @State private var finder = TheaterFinder()
    @State private var browsing: BrowserPage?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button {
                        browsing = BrowserPage(url: DiscoverHomeView.showtimesURL(title))
                    } label: {
                        Label("All showtimes near you", systemImage: "ticket")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    }
                    .accessibilityIdentifier("all-showtimes")
                } footer: {
                    Text("Times and tickets from Google, opened here in the app.")
                }

                Section("Theaters near you") {
                    NearbyTheaters(finder: finder, movie: title) { browsing = BrowserPage(url: $0) }
                }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .task { await finder.start() }
            .sheet(item: $browsing) { page in InAppBrowser(url: page.url).ignoresSafeArea() }
        }
    }
}

struct BrowserPage: Identifiable {
    let url: URL
    var id: String { url.absoluteString }

    /// Which movie's showtimes sheet is open.
    struct Showtimes: Identifiable {
        let title: String
        var id: String { title }
    }
}

/// Safari inside the app, with its own Done button.
struct InAppBrowser: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController {
        let controller = SFSafariViewController(url: url)
        controller.preferredControlTintColor = UIColor(Color.accentColor)
        return controller
    }
    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}

/// Theaters within 30 km, closest first, with Showtimes and Directions (Showtimes sheet and Where to watch).
struct NearbyTheaters: View {
    let finder: TheaterFinder
    let movie: String
    let open: (URL) -> Void

    var body: some View {
        switch finder.state {
        case .idle, .locating:
            HStack(spacing: 10) { ProgressView(); Text("Finding theaters near you…").foregroundStyle(.secondary) }
        case .denied:
            Text("Allow location in Settings to see theaters near you. You can still use All showtimes above.")
                .foregroundStyle(.secondary)
            if let settings = URL(string: UIApplication.openSettingsURLString) {
                Link("Open Settings", destination: settings)
            }
        case .failed:
            Text("Couldn’t find theaters near you right now. Try All showtimes above.")
                .foregroundStyle(.secondary)
        case .found(let theaters) where theaters.isEmpty:
            Text("No theaters found nearby. Try All showtimes above.").foregroundStyle(.secondary)
        case .found(let theaters):
            ForEach(theaters) { theater in
                TheaterRow(theater: theater, movie: movie, open: open)
            }
        }
    }
}

private struct TheaterRow: View {
    let theater: Theater
    let movie: String
    let open: (URL) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(theater.name).font(.headline)
                Spacer()
                if let distance = theater.distance {
                    Text(Measurement(value: distance, unit: UnitLength.meters)
                        .formatted(.measurement(width: .abbreviated, usage: .road).locale(AppLanguage.current.locale)))
                        .font(.subheadline).foregroundStyle(.secondary)
                }
            }
            if let address = theater.address { Text(address).font(.subheadline).foregroundStyle(.secondary) }
            HStack(spacing: 10) {
                Button {
                    open(theater.website ?? DiscoverHomeView.theaterShowtimesURL(theater: theater.name, movie: movie))
                } label: {
                    Label("Showtimes", systemImage: "ticket").font(.footnote.bold())
                        .padding(.horizontal, 12).padding(.vertical, 8)
                        .background(Color.accentColor.opacity(0.25), in: Capsule())
                }
                Button {
                    theater.item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: MKLaunchOptionsDirectionsModeDefault])
                } label: {
                    Label("Directions", systemImage: "arrow.triangle.turn.up.right.diamond").font(.footnote.bold())
                        .padding(.horizontal, 12).padding(.vertical, 8)
                        .background(.white.opacity(0.09), in: Capsule())
                }
            }
            .buttonStyle(.plain)
        }
        .padding(.vertical, 4)
        .accessibilityIdentifier("theater-row")
    }
}

struct Theater: Identifiable {
    let id: String
    let name: String
    let address: String?
    let distance: CLLocationDistance?
    let website: URL?
    let item: MKMapItem
}

/// Asks for location once, then looks up movie theaters around it with Apple Maps.
@MainActor @Observable
final class TheaterFinder: NSObject, CLLocationManagerDelegate {
    enum State { case idle, locating, denied, failed, found([Theater]) }
    private(set) var state: State = .idle
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<CLLocation?, Never>?

    func start() async {
        guard case .idle = state else { return }
        state = .locating
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
        guard let location = await currentLocation() else {
            let status = manager.authorizationStatus
            state = (status == .denied || status == .restricted) ? .denied : .failed
            return
        }
        let request = MKLocalSearch.Request()
        request.naturalLanguageQuery = "movie theater"
        request.pointOfInterestFilter = MKPointOfInterestFilter(including: [.movieTheater])
        request.resultTypes = .pointOfInterest
        request.region = MKCoordinateRegion(center: location.coordinate, latitudinalMeters: 30_000, longitudinalMeters: 30_000)
        do {
            let response = try await MKLocalSearch(request: request).start()
            let theaters = response.mapItems.compactMap { item -> Theater? in
                guard let name = item.name else { return nil }
                let placemark = item.placemark
                let address = [placemark.subThoroughfare.map { "\($0) \(placemark.thoroughfare ?? "")" } ?? placemark.thoroughfare,
                               placemark.locality].compactMap { $0 }.joined(separator: ", ")
                return Theater(id: "\(name)-\(placemark.coordinate.latitude)-\(placemark.coordinate.longitude)", name: name,
                               address: address.isEmpty ? nil : address,
                               distance: placemark.location?.distance(from: location),
                               website: item.url, item: item)
            }
            // Up to 30 km away, closest first.
            state = .found(Array(theaters.filter { ($0.distance ?? 0) <= 30_000 }
                .sorted { ($0.distance ?? .infinity) < ($1.distance ?? .infinity) }.prefix(15)))
        } catch {
            state = .failed
        }
    }

    private func currentLocation() async -> CLLocation? {
        // Wait for a decision if the permission prompt is showing.
        for _ in 0..<60 where manager.authorizationStatus == .notDetermined {
            try? await Task.sleep(for: .milliseconds(500))
        }
        let status = manager.authorizationStatus
        guard status == .authorizedWhenInUse || status == .authorizedAlways else { return nil }
        if let recent = manager.location, abs(recent.timestamp.timeIntervalSinceNow) < 600 { return recent }
        return await withCheckedContinuation { continuation in
            self.continuation = continuation
            manager.requestLocation()
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        let location = locations.last
        Task { @MainActor in self.continuation?.resume(returning: location); self.continuation = nil }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.continuation?.resume(returning: nil); self.continuation = nil }
    }
}
