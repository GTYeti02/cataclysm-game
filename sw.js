const V='goc-78ed6149',CORE=["./", "index.html", "gate.js", "ai-shim.js", "manifest.webmanifest", "icon.svg", "god.js", "tabledm.js", "data/CC.json", "data/GD.json", "data/GS.json", "data/HH.json", "data/PG.json", "data/PP.json", "data/RM.json", "data/SE.json", "data/TG.json", "data/TK.json", "data/TN.json", "data/TP.json", "data/art.json"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.endsWith('invites.json'))return;
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{if(n.ok){const c=n.clone();caches.open(V).then(x=>x.put(e.request,c))}return n})))});
