// Nothing — layered, crash-resistant persistence.
// Strategy (defense in depth, "never lose a click"):
//   1) IndexedDB is the primary store (survives crashes; eligible for persistent-storage
//      protection from eviction via navigator.storage.persist()).
//   2) localStorage is a synchronous mirror (survives crashes; instant write on unload).
//   3) On load we READ BOTH and MERGE by taking the max/union — a store that somehow
//      lost or lagged data is healed from the other. We never trust a single store.
//   4) Writes are write-through on every sync tick AND on visibilitychange/pagehide,
//      so a crash loses at most the clicks since the last tick (~2.5s).
//
// The click COUNT is derived from an hour-bucket map { "YYYY-MM-DD|HH": n }.
// Merge rule for buckets: per-key MAX (a click only ever increments, so the larger
// value is the more-complete one). Total is the sum of merged buckets.

const DB_NAME='nothing_db';
const STORE='state';
const LS_KEY='nothing_buckets';       // mirror of the bucket map
const LS_KEY_TOTAL='nothing_total';   // redundant scalar mirror (belt & suspenders)

// ---- pure merge logic (tested) ----
export function mergeBuckets(a, b){
  const out={};
  const keys=new Set([...Object.keys(a||{}), ...Object.keys(b||{})]);
  for(const k of keys){
    const av=(a&&a[k])||0, bv=(b&&b[k])||0;
    out[k]=Math.max(av, bv);
  }
  return out;
}
export function sumBuckets(b){ let t=0; for(const k in b) t+=b[k]; return t; }

// Reconcile a freshly-loaded pair of stores plus a redundant scalar total.
// If the merged bucket sum is somehow LESS than a persisted scalar total (e.g. buckets
// were partially cleared but the scalar survived), we preserve the higher number by
// crediting the difference to a recovery bucket so the user's lifetime total is never lost.
export function reconcile(idbBuckets, lsBuckets, scalarTotal, recoveryKey){
  const merged=mergeBuckets(idbBuckets||{}, lsBuckets||{});
  let total=sumBuckets(merged);
  const scalar=Number(scalarTotal)||0;
  if(scalar>total){
    merged[recoveryKey]=(merged[recoveryKey]||0)+(scalar-total);
    total=scalar;
  }
  return { buckets: merged, total };
}

// ---- IndexedDB wrapper (async, tiny) ----
function openDB(){
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in globalThis)) return reject(new Error('no-idb'));
    const r=indexedDB.open(DB_NAME,1);
    r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error||new Error('idb-open-failed'));
  });
}
export async function idbGet(key){
  try{
    const db=await openDB();
    return await new Promise((resolve)=>{
      const tx=db.transaction(STORE,'readonly');
      const g=tx.objectStore(STORE).get(key);
      g.onsuccess=()=>{ db.close(); resolve(g.result); };
      g.onerror=()=>{ db.close(); resolve(undefined); };
    });
  }catch(e){ return undefined; }
}
export async function idbSet(key,val){
  try{
    const db=await openDB();
    return await new Promise((resolve)=>{
      const tx=db.transaction(STORE,'readwrite');
      tx.objectStore(STORE).put(val,key);
      tx.oncomplete=()=>{ db.close(); resolve(true); };
      tx.onerror=()=>{ db.close(); resolve(false); };
    });
  }catch(e){ return false; }
}

export const KEYS={ DB_NAME, STORE, LS_KEY, LS_KEY_TOTAL };
