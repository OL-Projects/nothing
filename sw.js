const CACHE='nothing-v14';
const ASSETS=['./','./index.html','./manifest.webmanifest','./icon.svg',
  './icons/icon-192.png','./icons/icon-512.png','./icons/apple-touch-icon.png',
  './icons/favicon-32.png','./icons/favicon-16.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.hostname.includes('abacus'))return; // never touch the live counter
  const isDoc = e.request.mode==='navigate' || u.pathname.endsWith('/index.html') || u.pathname.endsWith('/');
  if(isDoc){
    // NETWORK-FIRST for the app shell: returning users always get the newest version;
    // cache is the offline fallback only.
    e.respondWith(fetch(e.request).then(resp=>{
      const copy=resp.clone(); caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});
      return resp;
    }).catch(()=>caches.match(e.request).then(r=>r||caches.match('./index.html'))));
  } else {
    // cache-first for static assets (icon, manifest)
    e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(resp=>{
      const copy=resp.clone(); caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});
      return resp;
    }).catch(()=>caches.match('./index.html'))));
  }
});
