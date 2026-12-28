const CACHE_NAME = 'basiirat-ayah-v4.0-verse-numbers01';
const ASSETS = ['./direct-mp4.js','./codec.js','./checkpoint.js','./recitation-export.js?v=verse-numbers01','./','./index.html','./mp4-finalizer.js?v=mp4-silence1','./manifest.json','./icon-192.png','./icon-512.png','./assets/nature/clouds.webp','./assets/nature/rain.webp','./assets/nature/sea.webp','./assets/nature/mountains.webp','./assets/nature/forest.webp','./assets/nature/sunrise.webp'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('basiirat-ayah-')&&k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  if(e.request.mode==='navigate'){
    e.respondWith(fetch(e.request).then(response=>{if(!response.ok)throw Error('navigation unavailable');return response;}).catch(async()=>{const cache=await caches.open(CACHE_NAME);return await cache.match('./index.html')||Response.error();}));
  }else{
    e.respondWith(caches.open(CACHE_NAME).then(async cache=>await cache.match(e.request)||fetch(e.request)));
  }
});
