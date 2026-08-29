import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/worker.js';
import { makeD1 } from './d1shim.js';
import {
  validateUsername, validatePassword, hashPassword, verifyPassword,
  rankRows, reconcileScore, validateScore, newToken, hashToken,
} from '../src/core.js';

const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
function freshEnv(){ return { DB: makeD1(schema) }; }
const REQ = (path, {method='GET', body=null, token=null}={}) => {
  const headers = {};
  if(body) headers['Content-Type']='application/json';
  if(token) headers['Authorization']='Bearer '+token;
  return new Request('https://api.test'+path, { method, headers, body: body?JSON.stringify(body):null });
};
const call = (env, path, opts) => worker.fetch(REQ(path, opts), env);

// ---------- pure core ----------
test('username validation', () => {
  assert.equal(validateUsername('ab'), 'username too short (min 3)');
  assert.equal(validateUsername('has space'), 'letters, numbers, underscore only');
  assert.equal(validateUsername('good_name9'), null);
  assert.equal(validateUsername('x'.repeat(21)), 'username too long (max 20)');
});
test('password validation', () => {
  assert.equal(validatePassword('short'), 'password too short (min 8)');
  assert.equal(validatePassword('longenough'), null);
});
test('password hash round-trips and rejects wrong', async () => {
  const h = await hashPassword('correct horse');
  assert.ok(h.startsWith('pbkdf2$'));
  assert.equal(await verifyPassword('correct horse', h), true);
  assert.equal(await verifyPassword('wrong', h), false);
});
test('token hashing is deterministic + tokens unique', async () => {
  const t1=newToken(), t2=newToken();
  assert.notEqual(t1,t2);
  assert.equal(await hashToken(t1), await hashToken(t1));
});
test('rankRows sorts desc with tie-break', () => {
  const r = rankRows([{username:'a',clicks:5,updated:2},{username:'b',clicks:9,updated:1},{username:'c',clicks:5,updated:1}]);
  assert.deepEqual(r.map(x=>x.username), ['b','c','a']);
  assert.deepEqual(r.map(x=>x.rank), [1,2,3]);
});
test('reconcileScore only moves up; validateScore guards', () => {
  assert.equal(reconcileScore(100, 90), 100);
  assert.equal(reconcileScore(100, 150), 150);
  assert.equal(reconcileScore(0, 7), 7);
  assert.equal(validateScore(-1), 'invalid score');
  assert.equal(validateScore(1e13), 'score out of range');
  assert.equal(validateScore(42), null);
});

// ---------- worker end-to-end (real SQLite) ----------
test('health', async () => {
  const r = await call(freshEnv(), '/api/health');
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ok, true);
});
test('signup -> me -> score -> leaderboard full flow', async () => {
  const env = freshEnv();
  const s = await call(env,'/api/signup',{method:'POST',body:{username:'Nova',password:'password123'}});
  assert.equal(s.status,200);
  const { token, username } = await s.json();
  assert.equal(username,'Nova'); assert.ok(token);

  const me = await (await call(env,'/api/me',{token})).json();
  assert.equal(me.username,'Nova'); assert.equal(me.clicks,0);

  const sc = await (await call(env,'/api/score',{method:'POST',token,body:{clicks:1234}})).json();
  assert.equal(sc.clicks,1234); assert.equal(sc.rank,1);

  // anti-cheat: submitting a LOWER score does not lower the stored value
  const sc2 = await (await call(env,'/api/score',{method:'POST',token,body:{clicks:5}})).json();
  assert.equal(sc2.clicks,1234);

  const lb = await (await call(env,'/api/leaderboard')).json();
  assert.equal(lb.count,1);
  assert.equal(lb.top[0].username,'Nova');
  assert.equal(lb.top[0].clicks,1234);
  assert.equal(lb.top[0].rank,1);
});
test('duplicate username rejected (case-insensitive)', async () => {
  const env = freshEnv();
  await call(env,'/api/signup',{method:'POST',body:{username:'Alice',password:'password123'}});
  const dup = await call(env,'/api/signup',{method:'POST',body:{username:'ALICE',password:'password123'}});
  assert.equal(dup.status,409);
});
test('login works and wrong password rejected', async () => {
  const env = freshEnv();
  await call(env,'/api/signup',{method:'POST',body:{username:'Bob',password:'password123'}});
  const good = await call(env,'/api/login',{method:'POST',body:{username:'bob',password:'password123'}});
  assert.equal(good.status,200);
  const bad = await call(env,'/api/login',{method:'POST',body:{username:'bob',password:'nope'}});
  assert.equal(bad.status,401);
});
test('me/score without token -> 401', async () => {
  const env = freshEnv();
  assert.equal((await call(env,'/api/me')).status,401);
  assert.equal((await call(env,'/api/score',{method:'POST',body:{clicks:1}})).status,401);
});
test('logout invalidates token', async () => {
  const env = freshEnv();
  const { token } = await (await call(env,'/api/signup',{method:'POST',body:{username:'Cara',password:'password123'}})).json();
  assert.equal((await call(env,'/api/me',{token})).status,200);
  await call(env,'/api/logout',{method:'POST',token});
  assert.equal((await call(env,'/api/me',{token})).status,401);
});
test('leaderboard ranks multiple users correctly', async () => {
  const env = freshEnv();
  for(const [u,c] of [['Red',300],['Blue',900],['Green',600]]){
    const { token } = await (await call(env,'/api/signup',{method:'POST',body:{username:u,password:'password123'}})).json();
    await call(env,'/api/score',{method:'POST',token,body:{clicks:c}});
  }
  const lb = await (await call(env,'/api/leaderboard')).json();
  assert.deepEqual(lb.top.map(x=>x.username), ['Blue','Green','Red']);
  assert.deepEqual(lb.top.map(x=>x.rank), [1,2,3]);
  assert.equal(lb.count,3);
});
test('invalid score rejected', async () => {
  const env = freshEnv();
  const { token } = await (await call(env,'/api/signup',{method:'POST',body:{username:'Dax',password:'password123'}})).json();
  assert.equal((await call(env,'/api/score',{method:'POST',token,body:{clicks:-5}})).status,400);
});
