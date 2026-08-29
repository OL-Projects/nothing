# Nothing.

**Live:** https://ol-projects.github.io/nothing/

A button. It does nothing. People all over the world press it anyway — and the counter is **real**.

No account. No ads. No tracking. Nothing is collected. Just you, a button, and a genuine live tally of everyone on the planet who couldn't resist.

## What it is

- A cinematic, mysterious one-button page. The button is honestly labelled — it does nothing.
- Press it and you learn you are the **Nth human** to do so. That number is a **real global counter** (shared across every visitor worldwide), not a fake.
- A private, on-device journey: your personal press count, your first-ever rank, self-earned "titles" — stored only in *your* browser (`localStorage`), never sent anywhere.
- Shareable: brag about your nothing.
- Installable PWA, works after first load.

## Why

There is no why. That is the point. Everything online wants your attention, your data, your money. This wants nothing and gives it back in full.

## Tech

- 100% static — a single `index.html`, deployable on GitHub Pages.
- **Performance-first click loop:** the click handler does *zero* network work — it's a pure counter bump plus a compositor-only ripple and a throttled haptic. A `requestAnimationFrame` render pump paints your running total at the display's native refresh (120Hz on ProMotion). Measured: ~0.16 ms per click, so clicking is limited only by how fast *you* physically click.
- **Real world counter, batched:** your clicks accumulate locally and sync to a shared global integer in the background (debounced), via the free, CORS-open [abacus](https://abacus.jasoncameron.dev) counter — one POST per batch, never on the click path.
- Pure logic (`src/logic.js`) is unit-tested: `npm test` (`node --test`).

## Honesty

- Your personal click count lives only in your browser (`localStorage`). No account, no cookies, no analytics, no personal data ever leaves your device.
- The **world counter is real** — a genuine shared integer that starts at zero. The one caveat, stated plainly: because this app has *no backend* (to keep it free), the token that increments the world counter ships in the client. A determined person could therefore inflate the *world* total. That does not affect your own local count, and it's the honest cost of a $0, no-server design. If this ever mattered enough, the fix is a tiny serverless proxy — which would need hosting the project intentionally does without.

## License

MIT © 2026 OL-Projects.
