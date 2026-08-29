// Parity guard: the code inlined into index.html must stay in sync with the tested
// src/ modules. We don't re-run WebGL in node (no GL context), but we assert that the
// critical logic/shader constants present in src/ also appear verbatim in index.html,
// so a future edit to one that forgets the other is caught by `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(__dir, '..', 'index.html'), 'utf8');
const gl   = readFileSync(join(__dir, '..', 'src', 'gl.js'), 'utf8');
const icons= readFileSync(join(__dir, '..', 'src', 'icons.js'), 'utf8');

test('index.html is self-contained (no ES module imports — works on file://)', () => {
  assert.ok(!/\bimport\s+\{/.test(html), 'index.html must not use ES module imports');
  assert.ok(!/type=["']module["']/.test(html), 'index.html script must not be type=module');
});

test('index.html inlines the tested display helpers (formatCount, fitFontPx)', () => {
  assert.ok(html.includes('function formatCount'), 'formatCount must be inlined');
  assert.ok(html.includes('function fitFontPx'), 'fitFontPx must be inlined');
});

test('inlined WebGL shader matches src/gl.js key constants', () => {
  // camera + FOV + sphere size + new physics/graphics markers
  for (const marker of ['0.0,0.0,7.0', 'p*1.35', 'hitSphere', 'envColor(rdR)',
                         'ripT[i]', 'bioCol', 'applyRot', 'shadeSphere', 'fresnelSchlick',
                         'beginDrag', 'release', 'iPulse', 'iGlow', 'iQual']) {
    assert.ok(gl.includes(marker), `src/gl.js should contain ${marker}`);
    assert.ok(html.includes(marker), `index.html inlined GL should contain ${marker}`);
  }
});

test('inlined icon set matches src/icons.js (same icon keys)', () => {
  const keysFrom = (src, obj) => {
    const m = src.match(new RegExp(obj + '\\s*=\\s*\\{([\\s\\S]*?)\\n\\}'));
    if(!m) return [];
    return [...m[1].matchAll(/(\w+):/g)].map(x=>x[1]).sort();
  };
  const srcIcons = keysFrom(icons, 'icons');
  const htmlIcons = keysFrom(html, 'const icons');
  assert.deepEqual(htmlIcons, srcIcons, 'icon keys must match between src and inlined');
  const srcAv = keysFrom(icons, 'avatarIcons');
  const htmlAv = keysFrom(html, 'const avatarIcons');
  assert.deepEqual(htmlAv, srcAv, 'avatar keys must match between src and inlined');
});
