// Keeps saved copies of graduation books readable offline.
// Only saved copies ask to be stored; the live book keeps working exactly as before.
const CACHE="grad-archive-v1";
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));

self.addEventListener("message",event=>{
 if(event.data?.type!=="keep")return;
 const port=event.ports[0];
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  let stored=0;
  const pending=event.data.urls.values();
  async function storeFiles(){
   for(const url of pending){
    try{
     const res=await fetch(url);
     if(res.ok){await cache.put(url,res);stored++;}
    }catch{}
   }
  }
  await Promise.all([storeFiles(),storeFiles(),storeFiles()]);
  port?.postMessage({stored,total:event.data.urls.length});
 })());
});

const immutable=url=>url.pathname.startsWith("/api/book/archive/")||url.pathname.startsWith("/api/book/image/cover/");
const savedPage=url=>(url.pathname==="/book.html"||url.pathname.startsWith("/b/"))&&url.searchParams.has("archive");
const staticFile=url=>/\.(js|css|woff2|webp|png|svg|jpg)$/.test(url.pathname)&&!url.pathname.endsWith("archive-sw.js");

// On the server, every update gives the page's scripts and styles new names under /build/. Store those first and
// only then the new page, so a saved copy never points at files this device does not have.
async function refreshSavedPage(request,res){
 const cache=await caches.open(CACHE);
 const html=await res.clone().text();
 for(const path of new Set([...html.matchAll(/(?:src|href)="(\/build\/[^"]+)"/g)].map(m=>m[1]))){
  if(await cache.match(path))continue;
  const file=await fetch(path).catch(()=>null);
  if(!file?.ok)return;            // keep the old page: its own files are still stored
  await cache.put(path,file);
 }
 await cache.put(request,res);
}

self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=="GET"||url.origin!==location.origin)return;
 if(immutable(url)){            // a copy and its photos never change: the device copy wins
  // Photos are asked for at screen size (?w=960). Offline, any stored size of the same photo will do.
  event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request).catch(()=>
   caches.match(event.request,{ignoreSearch:true}).then(other=>other||Response.error()))));
  return;
 }
 if(savedPage(url)||staticFile(url)){   // stay fresh when online, fall back to the device copy offline
  event.respondWith(fetch(event.request).then(res=>{
   if(res.ok&&savedPage(url))event.waitUntil(refreshSavedPage(event.request,res.clone()));
   return res;
  }).catch(()=>caches.match(event.request,{ignoreVary:true}).then(hit=>hit||caches.match(event.request,{ignoreSearch:staticFile(url)}))));
 }
});
