const SHELL='otzrot-shell-v1', TEXTS='otzrot-texts-v1';
const ASSETS=['./','./index.html','./styles.css','./app.js','./data.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(SHELL).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>![SHELL,TEXTS].includes(k)).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  if(u.hostname.endsWith('sefaria.org')||u.hostname.endsWith('hebcal.com')){
    e.respondWith(caches.open(TEXTS).then(async c=>{
      try{const r=await fetch(e.request); if(r.ok)c.put(e.request,r.clone()); return r;}
      catch(err){const hit=await c.match(e.request); if(hit)return hit; throw err;}
    })); return;
  }
  if(u.origin===location.origin){
    e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||fetch(e.request).then(r=>{const cp=r.clone();caches.open(SHELL).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match('./index.html'))));
  }
});
