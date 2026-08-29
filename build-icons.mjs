// Generate the full app-icon suite from icon.svg using sharp (prebuilt, offline).
// Outputs to icons/ : favicon, PWA (192/512 + maskable), apple-touch, and the iOS
// AppIcon set sizes needed for an Xcode app.
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SVG = readFileSync(new URL('./icon.svg', import.meta.url));
mkdirSync(new URL('./icons/', import.meta.url), { recursive: true });

// Web/PWA set (name -> px)
const web = {
  'favicon-16.png': 16,
  'favicon-32.png': 32,
  'icon-48.png': 48,
  'icon-96.png': 96,
  'icon-120.png': 120,
  'icon-152.png': 152,
  'icon-167.png': 167,
  'apple-touch-icon.png': 180,   // iOS home-screen
  'icon-192.png': 192,
  'icon-256.png': 256,
  'icon-384.png': 384,
  'icon-512.png': 512,
  'icon-1024.png': 1024,         // App Store marketing
};

async function render(px, dest) {
  await sharp(SVG, { density: 384 }).resize(px, px, { fit: 'cover' }).png().toFile(dest);
}

const out = new URL('./icons/', import.meta.url);
for (const [name, px] of Object.entries(web)) {
  await render(px, new URL(name, out).pathname);
}

// Maskable icon: same art but with safe-zone padding (icon art at ~80% so platform
// masks don't clip the sphere). Composite the 512 render onto a padded dark canvas.
const inner = await sharp(SVG, { density: 384 }).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: { r: 4, g: 5, b: 11, alpha: 1 } } })
  .composite([{ input: inner, gravity: 'center' }])
  .png().toFile(new URL('icon-maskable-512.png', out).pathname);

// favicon.ico (multi-size) — sharp can't write .ico; emit a 32px png named favicon
// (browsers accept png favicons via <link>). Keep a 32 copy at root name.
await render(32, new URL('favicon.png', out).pathname);

console.log('icon suite generated:', Object.keys(web).length + 2, 'files');
