// Nothing backend — PURE core logic (no Cloudflare bindings).
// Runs identically in Node 22 (tests) and Cloudflare Workers (globalThis.crypto).
// Auth: PBKDF2-SHA256 password hashing; opaque random bearer tokens (hashed at rest).

const enc = new TextEncoder();

function b64(bytes){ return btoa(String.fromCharCode(...new Uint8Array(bytes))); }
function fromB64(s){ return Uint8Array.from(atob(s), c=>c.charCodeAt(0)); }

// ---------- validation ----------
export function validateUsername(name){
  if(typeof name!=='string') return 'username required';
  const n=name.trim();
  if(n.length<3) return 'username too short (min 3)';
  if(n.length>20) return 'username too long (max 20)';
  if(!/^[a-zA-Z0-9_]+$/.test(n)) return 'letters, numbers, underscore only';
  return null;
}
export function validatePassword(pw){
  if(typeof pw!=='string') return 'password required';
  if(pw.length<8) return 'password too short (min 8)';
  if(pw.length>200) return 'password too long';
  return null;
}
export function normalizeUsername(name){ return name.trim().toLowerCase(); }

// ---------- password hashing (PBKDF2-SHA256, 120k iters) ----------
const PBKDF2_ITERS = 120000;
export async function hashPassword(password, saltBytes){
  const salt = saltBytes || crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name:'PBKDF2', salt, iterations:PBKDF2_ITERS, hash:'SHA-256' }, key, 256);
  return `pbkdf2$${PBKDF2_ITERS}$${b64(salt)}$${b64(bits)}`;
}
export async function verifyPassword(password, stored){
  try{
    const [scheme, iters, saltB64, hashB64] = stored.split('$');
    if(scheme!=='pbkdf2') return false;
    const salt = fromB64(saltB64);
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name:'PBKDF2', salt, iterations:Number(iters), hash:'SHA-256' }, key, 256);
    return timingSafeEqual(b64(bits), hashB64);
  }catch(e){ return false; }
}
export function timingSafeEqual(a, b){
  if(a.length!==b.length) return false;
  let r=0; for(let i=0;i<a.length;i++) r|= a.charCodeAt(i)^b.charCodeAt(i);
  return r===0;
}

// ---------- tokens: random opaque, stored hashed ----------
export function newToken(){ return b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g,c=>({'+':'-','/':'_','=':''}[c])); }
export async function hashToken(token){
  const d = await crypto.subtle.digest('SHA-256', enc.encode(token));
  return b64(d);
}

// ---------- leaderboard ranking (pure) ----------
export function rankRows(rows){
  // rows: [{username, clicks, updated}] -> sorted desc by clicks, ties by earliest updated
  return [...rows]
    .sort((a,b)=> b.clicks-a.clicks || (a.updated||0)-(b.updated||0))
    .map((r,i)=> ({ rank:i+1, username:r.username, clicks:r.clicks }));
}
// A submitted score only ever moves UP (anti-cheat floor: never overwrite a higher stored value)
export function reconcileScore(stored, submitted){
  const s = Math.max(0, Math.floor(Number(submitted)||0));
  return Math.max(Number(stored)||0, s);
}
export function validateScore(n){
  const v = Number(n);
  if(!Number.isFinite(v) || v<0) return 'invalid score';
  if(v>1e12) return 'score out of range';
  return null;
}
