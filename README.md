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
- Global counter via the free, open [abacus](https://abacus.jasoncameron.dev) hit-counter API (CORS-open, no account). This is the one external call; it stores only an integer, no user data.
- Pure logic (`src/logic.js`) is unit-tested: `npm test` (`node --test`).

## Privacy

No analytics, no cookies, no accounts, no personal data. Your press count lives in your own browser. The only thing that leaves your device is an anonymous increment to a global integer.

## License

MIT © 2026 OL-Projects.
