// historical-release-marker: const BUILD_MARKER='kombax-build-20177'; const VERSION='kombax-2.0.0-rc13-20177-r118-pilot-stabilization-1';
// historical-release-marker: kombax-build-20134 20134-r81-tap-to-pay
// historical cache marker: 20110-r60
// historical cache marker: media-r34
// historical cache marker: media-r331
// historical cache marker: media-r29
// historical cache marker: media-r28
// historical cache marker: media-r27
const BUILD_MARKER='kombax-build-20208';
const VERSION='kombax-2.0.0-rc13-20208-r307-premium-commerce-candidate-20261224';
// historical cache marker: media-r36
// historical cache marker: media-r37
// historical cache marker: media-r38
// historical cache marker: media-r39
const STATIC_CACHE=`${VERSION}-profiles-r120-fix15-media-r45-pwa-r270-r307-pwa-r338`; // historical cache marker: media-r40; media-r41; media-r42; media-r43; media-r44
const cssBuild=BUILD_MARKER.replace('kombax-build-','');
const essentialCss=[`css/app.css?v=${cssBuild}-assist-r297-reglas-pwa-r338`,`css/kombax-pwa-shell-r336.css?v=${cssBuild}-pwa-r338`,`css/kombax-assist.css?v=${cssBuild}-assist-r338`];
const isCssResponse=res=>res.ok&&/^text\/css\b/i.test(res.headers.get('content-type')||'');
async function loadVersionedCss(request){
  const cache=await caches.open(STATIC_CACHE);
  try{
    const response=await fetch(request,{cache:'no-store'});
    if(isCssResponse(response)){try{await cache.put(request,response.clone())}catch{}return response;}
    const cached=await cache.match(request);return cached&&isCssResponse(cached)?cached:response;
  }catch(error){const cached=await cache.match(request);if(cached&&isCssResponse(cached))return cached;throw error;}
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  await Promise.allSettled(essentialCss.map(path=>loadVersionedCss(new Request(new URL(path,self.registration.scope)))));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('kombax-')&&key!==STATIC_CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
  const req=event.request;if(req.method!=='GET')return;const url=new URL(req.url);if(url.origin!==self.location.origin)return;
  if(url.pathname==='/.netlify/functions/kx-group-images-r313'){event.respondWith(fetch(req,{cache:'no-store'}));return;}
  // Preserve native range semantics for the intro MP4; never cache partial video responses.
  if(url.pathname.endsWith('/assets/brand/kombax-intro-r329.mp4')){event.respondWith(fetch(req));return;}
  // Only versioned CSS has a network-first fallback for its exact URL; never cache HTML or scripts.
  if(url.pathname.endsWith('.css')&&url.searchParams.has('v')){event.respondWith(loadVersionedCss(req));return;}
  if(req.mode==='navigate'||/\.(?:js|css|html)$/.test(url.pathname)||url.pathname.endsWith('/config.js')||url.pathname.endsWith('/service-worker.js')){event.respondWith(fetch(req,{cache:'no-store'}));return;}
  if(req.destination==='image'||url.pathname.includes('/assets/'))event.respondWith((async()=>{const cache=await caches.open(STATIC_CACHE);const hit=await cache.match(req);if(hit)return hit;const res=await fetch(req);if(res.ok)cache.put(req,res.clone());return res;})());
});

