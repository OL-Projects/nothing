// LOCAL dev bridge: runs the Cloudflare Worker over node:http with the SQLite D1 shim,
// so the frontend can be exercised end-to-end without deploying. NOT shipped to prod.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import worker from './src/worker.js';
import { makeD1 } from './test/d1shim.js';

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
const env = { DB: makeD1(schema) };
const PORT = process.env.PORT || 8790;

createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const url = 'http://localhost:' + PORT + req.url;
  const request = new Request(url, {
    method: req.method,
    headers: req.headers,
    body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : body,
  });
  const resp = await worker.fetch(request, env);
  res.statusCode = resp.status;
  resp.headers.forEach((v, k) => res.setHeader(k, v));
  const buf = Buffer.from(await resp.arrayBuffer());
  res.end(buf);
}).listen(PORT, () => console.log('nothing-api dev bridge on http://localhost:' + PORT));
