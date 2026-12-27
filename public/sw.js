const version='tokilog-__BUILD__'
const shell=['/','/app.css','/app.js','/favicon.svg','/city.svg','/manifest.webmanifest','/icon-180.png','/icon-192.png','/icon-512.png']
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(version)
 await cache.addAll(shell.map(path=>new Request(path,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('tokilog-')&&k!==version)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(event.request.method!=='GET'||url.origin!==location.origin||!shell.includes(url.pathname))return
 event.respondWith((async()=>{
 const cached=await (await caches.open(version)).match(url.pathname)
 if(cached)return cached
 return fetch(event.request)
 })())
})
