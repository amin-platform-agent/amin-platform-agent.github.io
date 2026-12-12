const CACHE="amin-shell-v3.9.0";
const SHELL=["/","/index.html","/styles.css?v=3.9.0","/js/amin-agents.js?v=3.9.0","/js/amin-ai.js?v=3.9.0","/js/amin-calendar-pro.js?v=3.9.0","/js/amin-cmdk.js?v=3.9.0","/js/amin-files.js?v=3.9.0","/js/amin-knowledge.js?v=3.9.0","/js/amin-notify.js?v=3.9.0","/js/amin-platform.js?v=3.9.0","/js/amin-prefs.js?v=3.9.0","/js/amin-remember.js?v=3.9.0","/js/amin-reports.js?v=3.9.0","/js/amin-security.js?v=3.9.0","/js/amin-shell.js?v=3.9.0","/js/amin-tasks.js?v=3.9.0","/js/amin-time.js?v=3.9.0","/app.js?v=3.9.0","/manifest.webmanifest","/robots.txt","/amin-profile.webp","/icon-192.png","/icon-512.png"];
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

self.addEventListener("push",e=>{
 let d={};
 try{d=e.data?e.data.json():{}}catch(err){d={title:"AMIN",body:e.data?e.data.text():""}}
 const title=d.title||"AMIN";
 e.waitUntil(self.registration.showNotification(title,{body:d.body||"",icon:"/icon-192.png",badge:"/icon-192.png",tag:d.tag||"amin",data:{url:d.url||"/"},dir:"rtl",lang:"ar"}));
});
self.addEventListener("notificationclick",e=>{
 e.notification.close();
 const url=(e.notification.data&&e.notification.data.url)||"/";
 e.waitUntil((async()=>{
  const cs=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  for(const c of cs){try{await c.focus();c.postMessage({type:"amin-nav",url});return}catch(err){}}
  await self.clients.openWindow(url);
 })());
});
