const CACHE="amin-shell-v3.6.7";
const SHELL=["/","/index.html","/styles.css?v=3.6.7","/js/amin-agents.js?v=3.6.7","/js/amin-ai.js?v=3.6.7","/js/amin-calendar-pro.js?v=3.6.7","/js/amin-files.js?v=3.6.7","/js/amin-knowledge.js?v=3.6.7","/js/amin-platform.js?v=3.6.7","/js/amin-reports.js?v=3.6.7","/js/amin-security.js?v=3.6.7","/js/amin-tasks.js?v=3.6.7","/js/amin-time.js?v=3.6.7","/app.js?v=3.6.7","/manifest.webmanifest","/robots.txt","/amin-profile.webp","/icon-192.png","/icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
 const keys=await caches.keys();
 const upgrade=keys.some(k=>k!==CACHE);
 await Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
 if(upgrade){
  const cs=await self.clients.matchAll({type:"window"});
  cs.forEach(c=>{try{c.navigate(c.url)}catch(err){}});
 }
})()));
self.addEventListener("fetch",e=>{
 const req=e.request,u=new URL(req.url);
 if(req.method!=="GET"||u.origin!==location.origin)return;
 e.respondWith((async()=>{
  try{
   const fresh=await fetch(req,{cache:"reload"});
   if(fresh&&fresh.ok){const copy=fresh.clone();caches.open(CACHE).then(c=>c.put(req,copy))}
   return fresh;
  }catch(err){
   const hit=(await caches.match(req))||(await caches.match(u.origin+u.pathname));
   if(hit)return hit;
   if(req.mode==="navigate"){const shell=await caches.match("/index.html");if(shell)return shell}
   return Response.error();
  }
 })());
});
