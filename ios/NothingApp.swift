import SwiftUI
import WebKit

// Nothing — native iOS wrapper. A full-screen WKWebView that loads the live PWA
// (or the bundled offline copy). The web app carries all logic, graphics, and
// persistence; this shell exists only to ship on the App Store.

@main
struct NothingApp: App {
    var body: some Scene {
        WindowGroup {
            WebView()
                .ignoresSafeArea()
                .statusBarHidden(true)
                .preferredColorScheme(.dark)
        }
    }
}

struct WebView: UIViewRepresentable {
    // Load the live site. To ship a fully offline binary instead, bundle index.html
    // + assets into the target and load from Bundle.main.url(forResource:...).
    private let url = URL(string: "https://ol-projects.github.io/nothing/?src=ios")!

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        wv.backgroundColor = UIColor(red: 0.016, green: 0.020, blue: 0.043, alpha: 1) // #040406
        wv.scrollView.isScrollEnabled = false
        wv.scrollView.bounces = false
        wv.load(URLRequest(url: url))
        return wv
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
