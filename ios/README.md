# Nothing — iOS (App Store) wrapper

`NothingApp.swift` is a SwiftUI + WKWebView shell that loads the PWA full-screen. The web
app is the product; this exists only to distribute on the App Store.

## Prerequisites (owner gate)
- **Apple Developer Program** — $99/year, your Apple ID, signed agreements. I cannot enroll for you.
- Xcode 26+ (already installed on this Mac).

## Build & submit
1. Create an iOS App project in Xcode (App template, SwiftUI, name "Nothing"), or add
   `NothingApp.swift` to a new target and delete the template's `App` struct.
2. **Signing & Capabilities** → select your Team (requires the enrollment above).
3. **Assets**: drag `../icons/icon-1024.png` into `Assets.xcassets` → AppIcon (1024 marketing
   slot). Xcode 15+ generates the smaller sizes automatically from the 1024. The remaining
   PNGs in `../icons/` are provided if you prefer to fill slots manually.
4. Set **Deployment Target** iOS 16+, **Display Name** "Nothing", bundle id e.g.
   `com.<you>.nothing`.
5. Info settings: Portrait + Landscape as desired; "Requires full screen" = YES; status bar
   hidden (handled in SwiftUI).
6. **Product → Archive → Distribute App → App Store Connect**.

## App Store Connect checklist
- **Privacy nutrition label:** *Data Not Collected* (the app stores clicks locally; the optional
  global account is username + password only, no email/PII — declare accordingly if you enable it).
- **Age rating:** 4+.
- **Screenshots:** required sizes (6.7" + 6.5" + 5.5" + 12.9" iPad if universal). Capture the
  live app in the iOS Simulator.
- **Description / keywords:** reuse the meta description from `index.html`.
- **Support URL / Privacy Policy URL:** the GitHub Pages site works for both.

## Offline binary (optional)
To ship a build that runs with no network: add `index.html`, `icon.svg`, and `icons/` to the
app target as bundle resources, then in `WebView.makeUIView` load
`Bundle.main.url(forResource: "index", withExtension: "html")` via `loadFileURL(_:allowingReadAccessTo:)`
instead of the remote URL. All app logic already works from `file://` (verified).

## Note on App Review
A pure WebView wrapper of a website can draw App Review scrutiny (guideline 4.2 "minimum
functionality"). Nothing's native-feeling full-screen WebGL, offline support, home-screen
identity, and the account/leaderboard system push it past a bare web-page wrapper, but be
prepared to emphasize the offline + installed experience in the review notes.
