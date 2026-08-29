#!/usr/bin/env node
// Build step: inline src/gl.js into index.html between the GL markers.
// Keeps the tested source module as the single source of truth and eliminates
// hand-sync drift for the WebGL renderer. Run: node build-inline.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const htmlPath = join(dir, 'index.html');
let html = readFileSync(htmlPath, 'utf8');
let gl = readFileSync(join(dir, 'src', 'gl.js'), 'utf8');

// strip the leading comment header + turn `export function initGL` into `function initGL`
gl = gl.replace(/^[\s\S]*?export function initGL/, 'function initGL').trimEnd();

const START = '// ===GL_INLINE_START===';
const END = '// ===GL_INLINE_END===';
const startIdx = html.indexOf(START);
const endIdx = html.indexOf(END);
if(startIdx === -1 || endIdx === -1){
  console.error('Markers not found in index.html. Add', START, 'and', END);
  process.exit(1);
}
const before = html.slice(0, startIdx + START.length);
const after = html.slice(endIdx);
html = before + '\n' + gl + '\n' + after;
writeFileSync(htmlPath, html);
console.log('Inlined src/gl.js into index.html (', gl.length, 'chars )');
