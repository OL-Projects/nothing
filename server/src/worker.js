// Nothing backend — Cloudflare Worker entry. Thin HTTP layer over D1 + pure core.
// Endpoints (all JSON, CORS-open GET for leaderboard; auth via Bearer token):
//   POST /api/signup   {username,password}         -> {token, username}
//   POST /api/login    {username,password}         -> {token, username}
//   POST /api/logout   (Bearer)                    -> {ok}
//   GET  /api/me       (Bearer)                    -> {username, clicks}
//   POST /api/score    {clicks} (Bearer)           -> {clicks, rank}
//   GET  /api/leaderboard?limit=100                -> {top:[{rank,username,clicks}], count}
//   GET  /api/health                               -> {ok, ts}
import {
  validateUsername, validatePassword, normalizeUsername,
  hashPassword, verifyPassword, newToken, hashToken,
  rankRows, reconcileScore, validateScore,
} from './core.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Max-Age': '86400',
};
const json = (obj, status=200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type':'application/json', ...CORS } });

async function readBody(req){ try{ return await req.json(); }catch(e){ return {}; } }
function bearer(req){ const h=req.headers.get('Authorization')||''; return h.startsWith('Bearer ')? h.slice(7):null; }

async function userFromToken(env, req){
  const tok = bearer(req); if(!tok) return null;
  const th = await hashToken(tok);
  const row = await env.DB.prepare(
    'SELECT u.id,u.username,u.clicks FROM tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=?'
  ).bind(th).first();
  return row || null;
}

export default {
  async fetch(req, env){
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/,'') || '/';
    if(req.method==='OPTIONS') return new Response(null,{status:204,headers:CORS});

    try{
      if(path==='/api/health') return json({ ok:true, ts:Date.now() });

      if(path==='/api/signup' && req.method==='POST'){
        const { username, password } = await readBody(req);
        const ue=validateUsername(username), pe=validatePassword(password);
        if(ue) return json({error:ue},400); if(pe) return json({error:pe},400);
        const uname = username.trim(); const norm = normalizeUsername(uname);
        const exists = await env.DB.prepare('SELECT 1 FROM users WHERE username_norm=?').bind(norm).first();
        if(exists) return json({error:'username taken'},409);
        const pwHash = await hashPassword(password);
        const now = Date.now();
        const res = await env.DB.prepare(
          'INSERT INTO users (username,username_norm,pw_hash,clicks,created,updated) VALUES (?,?,?,0,?,?)'
        ).bind(uname,norm,pwHash,now,now).run();
        const uid = res.meta.last_row_id;
        const tok = newToken();
        await env.DB.prepare('INSERT INTO tokens (token_hash,user_id,created) VALUES (?,?,?)')
          .bind(await hashToken(tok), uid, now).run();
        return json({ token:tok, username:uname, clicks:0 });
      }

      if(path==='/api/login' && req.method==='POST'){
        const { username, password } = await readBody(req);
        if(!username||!password) return json({error:'username and password required'},400);
        const norm = normalizeUsername(String(username));
        const u = await env.DB.prepare('SELECT id,username,pw_hash,clicks FROM users WHERE username_norm=?').bind(norm).first();
        if(!u) return json({error:'invalid credentials'},401);
        const ok = await verifyPassword(password, u.pw_hash);
        if(!ok) return json({error:'invalid credentials'},401);
        const tok = newToken();
        await env.DB.prepare('INSERT INTO tokens (token_hash,user_id,created) VALUES (?,?,?)')
          .bind(await hashToken(tok), u.id, Date.now()).run();
        return json({ token:tok, username:u.username, clicks:u.clicks });
      }

      if(path==='/api/logout' && req.method==='POST'){
        const tok = bearer(req);
        if(tok) await env.DB.prepare('DELETE FROM tokens WHERE token_hash=?').bind(await hashToken(tok)).run();
        return json({ ok:true });
      }

      if(path==='/api/me'){
        const u = await userFromToken(env, req);
        if(!u) return json({error:'unauthorized'},401);
        return json({ username:u.username, clicks:u.clicks });
      }

      if(path==='/api/score' && req.method==='POST'){
        const u = await userFromToken(env, req);
        if(!u) return json({error:'unauthorized'},401);
        const { clicks } = await readBody(req);
        const se = validateScore(clicks); if(se) return json({error:se},400);
        const merged = reconcileScore(u.clicks, clicks);
        await env.DB.prepare('UPDATE users SET clicks=?, updated=? WHERE id=?')
          .bind(merged, Date.now(), u.id).run();
        // compute rank
        const rk = await env.DB.prepare('SELECT COUNT(*)+1 AS r FROM users WHERE clicks>?').bind(merged).first();
        return json({ clicks:merged, rank: rk?.r ?? null });
      }

      if(path==='/api/leaderboard'){
        const limit = Math.min(200, Math.max(1, parseInt(url.searchParams.get('limit')||'100',10)));
        const { results } = await env.DB.prepare(
          'SELECT username, clicks, updated FROM users WHERE clicks>0 ORDER BY clicks DESC, updated ASC LIMIT ?'
        ).bind(limit).all();
        const top = rankRows(results||[]);
        const cnt = await env.DB.prepare('SELECT COUNT(*) AS c FROM users WHERE clicks>0').first();
        return json({ top, count: cnt?.c ?? top.length });
      }

      return json({ error:'not found' }, 404);
    }catch(e){
      return json({ error:'server error', detail:String(e&&e.message||e) }, 500);
    }
  }
};
