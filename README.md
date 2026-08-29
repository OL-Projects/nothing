# Nothing.

A button that does nothing. The world presses it anyway.

**Live:** https://ol-projects.github.io/nothing/

A cinematic, interstellar clicker. Tap a dark obsidian sphere floating in deep space;
bioluminescent ripples travel across it from the exact point you touch. Your clicks are
saved forever (crash-proof, local-first); the world's total is live and real.

## Features
- **WebGL2 renderer** — PBR obsidian sphere, environment reflections, HDR bloom, ACES
  filmic grade, film grain. Custom GLSL (no Three.js), ~single self-contained file.
- **Physics** — momentum/flick orbit with inertia + damping, damped ripple wave-trains,
  jelly impact response, idle drift. Adaptive quality auto-tunes to the display.
- **Zero-latency clicks** — click path measured at p50 0ms / p95 0.5ms; sound + haptics.
- **Crash-proof persistence** — IndexedDB + localStorage, bidirectional self-healing,
  `navigator.storage.persist()`. Survives crash, reboot, offline, storage eviction.
- **Stats** — hour-of-day + 14-day charts, peak hour, personal bests.
- **Profile** — optional local nickname + avatar. No email, no tracking, no PII.
- **Global leaderboard + accounts** — username/password, PBKDF2 auth, anti-cheat score
  floor. Runs on Cloudflare Workers + D1 ($0). See `server/DEPLOY.md`.
- **PWA** — installable, offline, full app icon suite, network-first shell updates.
- **iOS** — PWA "Add to Home Screen" now ($0); native App Store wrapper scaffolded in `ios/`.

## Layout
```
index.html        self-contained app (WebGL inlined from src/gl.js via build-inline.mjs)
src/              logic.js, persist.js, gl.js, icons.js  (tested source of truth)
test/             client unit + parity tests
icon.svg          master app icon; icons/ = generated raster suite (build-icons.mjs)
manifest.webmanifest, sw.js   PWA
server/           Cloudflare Worker backend (accounts + leaderboard) + DEPLOY.md
ios/              native App Store wrapper + submission checklist
```

## Develop
```bash
npm test                    # 41 tests (client + backend, real SQLite)
node build-inline.mjs       # re-inline src/gl.js into index.html (run after editing gl.js)
node build-icons.mjs        # regenerate icon suite from icon.svg
node server/dev-bridge.mjs  # run the real backend locally on :8790
```

## Cost & privacy
$0 to run (GitHub Pages + Cloudflare free tier + free counter API). No ads, no third-party
tracking, no personal data collected. Optional global account is username + password only.

MIT.
