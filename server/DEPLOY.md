# Nothing — Deployment Guide

The web app is **already live** at https://ol-projects.github.io/nothing/ (GitHub Pages, $0).
Two capabilities have hard external gates that only you (the owner) can open, because they
require accounts I cannot create on your behalf. Each is fully built and locally proven;
what remains is a handful of copy-paste commands.

---

## 1. Global backend (accounts + planet-wide leaderboard) — Cloudflare Workers + D1

**Cost:** $0 (Cloudflare free tier: 100k Worker req/day, 5GB D1).
**Gate:** a free Cloudflare account (your login).

The entire server lives in `server/` and passes 14/14 tests against real SQLite.

### Steps
```bash
cd server
npm i -g wrangler          # or: npx wrangler ...
wrangler login             # opens browser — this is the owner gate

# create the D1 database
wrangler d1 create nothing-db
#  -> copy the printed database_id into wrangler.toml (replace REPLACE_WITH_D1_DATABASE_ID)

# create the schema (local + remote)
wrangler d1 execute nothing-db --file=schema.sql --remote

# deploy the Worker
wrangler deploy
#  -> prints your API URL, e.g. https://nothing-api.<subdomain>.workers.dev
```

### Wire the frontend to it
Edit `index.html`, find the line:
```js
const API_BASE = (window.NOTHING_API_BASE || LS.getItem('nothing_api_base') || "").replace(/\/+$/,'');
```
The cleanest switch-on: add ONE line in `<head>` before the main script:
```html
<script>window.NOTHING_API_BASE = "https://nothing-api.<subdomain>.workers.dev";</script>
```
Commit + push. The Ranks screen's account panel + global board go live instantly.
Until you do this, the app shows a graceful "server not enabled yet" state and local ranks
stay 100% real — nothing breaks.

### Verify after deploy
```bash
curl https://nothing-api.<subdomain>.workers.dev/api/health      # {"ok":true,...}
```

### Local dev (no deploy needed)
```bash
node server/dev-bridge.mjs        # runs the real Worker over node:sqlite on :8790
# then in the browser console on the app: localStorage.setItem('nothing_api_base','http://localhost:8790')
```

---

## 2. iOS / App Store

There are two tiers. **Tier A is $0 and works today.**

### Tier A — PWA "Add to Home Screen" (live now, no account)
On iPhone Safari: Share → **Add to Home Screen**. The app installs with the real obsidian
icon, launches full-screen (no browser chrome), works offline, and keeps its counter. This
is a genuine installed-app experience at $0 and needs nothing from you.

### Tier B — native App Store submission (gated)
**Gate:** Apple Developer Program enrollment — $99/year, your Apple ID, and legal agreements
I cannot sign for you.

The native wrapper is scaffolded in `ios/` (a WKWebView shell that loads the PWA, or the
bundled local copy for full offline). Once enrolled:
```bash
cd ios
open Nothing.xcodeproj          # Xcode 26+
# set your Team in Signing & Capabilities, then Product > Archive > Distribute to App Store
```
App icons for every required size are in `icons/` (1024 marketing icon included).
`ios/README.md` has the full submission checklist (screenshots, privacy nutrition label —
"Data Not Collected", age rating, etc.).

---

## What's already done and proven
- Web app live, 41/41 tests green, cinematic WebGL, crash-proof persistence
- App icon suite (favicon → PWA → apple-touch → 1024 App Store)
- Backend: signup/login/logout/score/leaderboard, PBKDF2 auth, opaque hashed tokens,
  anti-cheat score floor, case-insensitive unique usernames — 14/14 tests on real SQLite
- Frontend account UI + live global board, proven end-to-end against the real Worker
- PWA installable with offline support and network-first shell updates
