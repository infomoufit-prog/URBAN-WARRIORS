// historical-release-marker: const BUILD_MARKER='kombax-build-20177'; const VERSION='kombax-2.0.0-rc13-20177-r118-pilot-stabilization-1';
// historical-release-marker: kombax-build-20134 20134-r81-tap-to-pay
// historical cache marker: 20110-r60
// historical cache marker: media-r34
// historical cache marker: media-r331
// historical cache marker: media-r29
// historical cache marker: media-r28
// historical cache marker: media-r27
const BUILD_MARKER='kombax-build-20253';
const VERSION='kombax-2.0.0-rc13-20253-r307-federated-review-20261225';
// historical cache marker: media-r36
// historical cache marker: media-r37
// historical cache marker: media-r38
// historical cache marker: media-r39
const STATIC_CACHE=`${VERSION}-profiles-r120-fix15-media-r45-pwa-r270-r307-pwa-r338-arena-timer-20270101`; // historical cache marker: media-r40; media-r41; media-r42; media-r43; media-r44
const cssBuild=BUILD_MARKER.replace('kombax-build-','');
const essentialCss=[`css/app.css?v=${cssBuild}-assist-r297-reglas-pwa-r338`,`css/kombax-pwa-shell-r336.css?v=${cssBuild}-pwa-r338`,`css/kombax-assist.css?v=${cssBuild}-assist-r338`];
const isCssResponse=res=>res.ok&&/^text\/css\b/i.test(res.headers.get('content-type')||'');
async function loadVersionedCss(request){
  const cache=await caches.open(STATIC_CACHE);
  try{
    const response=await fetch(request,{cache:'no-cache'});
    if(isCssResponse(response)){try{await cache.put(request,response.clone())}catch{}return response;}
    const cached=await cache.match(request);return cached&&isCssResponse(cached)?cached:response;
  }catch(error){const cached=await cache.match(request);if(cached&&isCssResponse(cached))return cached;throw error;}
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  await Promise.allSettled(essentialCss.map(path=>loadVersionedCss(new Request(new URL(path,self.registration.scope)))));
  // Fixed public training cues only; cache complete WAVs, never private media or ranges.
  const trainingSounds=['campana-ring.wav','bocina.wav','gong.wav','silbato.wav','cuenta-atras.wav','final.wav'];
  const audioCache=await caches.open(STATIC_CACHE);
  await Promise.allSettled(trainingSounds.map(async name=>{
    const request=new Request(new URL('assets/training-timer/sounds/'+name,self.registration.scope));
    const response=await fetch(request);
    const control=response.headers.get('cache-control')||'',vary=response.headers.get('vary')||'',type=response.headers.get('content-type')||'';
    if(response.status===200&&!response.redirected&&!/^text\/html\b/i.test(type)&&!/(?:^|,)\s*(?:private|no-store)\b/i.test(control)&&!/(?:^|,)\s*(?:authorization|cookie|\*)\s*(?:,|$)/i.test(vary))await audioCache.put(request,response);
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('kombax-')&&key!==STATIC_CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
  const req=event.request;if(req.method!=='GET')return;const url=new URL(req.url);if(url.origin!==self.location.origin)return;
  // Never cache any dynamic function, bearer-authenticated response, or range.
  // Revocable public media and private event/club assets must revalidate every access.
  if(url.pathname.startsWith('/.netlify/functions/')||req.headers.has('authorization')){event.respondWith(fetch(req,{cache:'no-store'}));return;}
  // Preserve native range semantics for the intro MP4; never cache partial video responses.
  if(url.pathname.endsWith('/assets/brand/kombax-intro-r329.mp4')||url.pathname.endsWith('/assets/brand/kombax-corporate-123391.mp4')){event.respondWith(fetch(req));return;}
  // Versioned CSS keeps its exact-URL network-first fallback. Scripts never enter Cache Storage.
  if(url.pathname.startsWith(new URL('css/',self.registration.scope).pathname)&&url.pathname.endsWith('.css')&&url.searchParams.has('v')){event.respondWith(loadVersionedCss(req));return;}
  // Static source files may use the browser HTTP cache only after origin revalidation.
  // Never reuse unvalidated scripts or cache HTML, runtime config, authenticated data or range responses.
  if(req.mode!=='navigate'&&!req.headers.has('range')&&((url.pathname.startsWith(new URL('js/',self.registration.scope).pathname)&&url.pathname.endsWith('.js')&&req.destination==='script')||(url.pathname.startsWith(new URL('css/',self.registration.scope).pathname)&&url.pathname.endsWith('.css')&&req.destination==='style'))){event.respondWith(fetch(req,{cache:'no-cache'}));return;}
  if(req.mode==='navigate'||/\.(?:js|css|html)$/.test(url.pathname)||url.pathname.endsWith('/config.js')||url.pathname.endsWith('/service-worker.js')){event.respondWith(fetch(req,{cache:'no-store'}));return;}
  // Cache only bundled static assets. Image destination alone does not make an
  // authenticated endpoint public. Honor explicit response privacy directives.
  if(url.pathname.startsWith(new URL('assets/',self.registration.scope).pathname)&&!req.headers.has('range'))event.respondWith((async()=>{const cache=await caches.open(STATIC_CACHE);const hit=await cache.match(req);if(hit)return hit;const res=await fetch(req);const control=res.headers.get('cache-control')||'',vary=res.headers.get('vary')||'',type=res.headers.get('content-type')||'';if(res.status===200&&!res.redirected&&!/^text\/html\b/i.test(type)&&!/(?:^|,)\s*(?:private|no-store)\b/i.test(control)&&!/(?:^|,)\s*(?:authorization|cookie|\*)\s*(?:,|$)/i.test(vary)){try{await cache.put(req,res.clone());}catch{}}return res;})());
});


// A push contains no user, club, conversation or financial details. The app
// reauthorizes the session and its inbox after every click.
self.addEventListener('push',event=>event.waitUntil((async()=>{
  let kind='notice';try{kind=event.data?.json()?.kind==='message'?'message':'notice'}catch{}
  const copy={es:['Tienes mensajes nuevos en KOMBAX.','Tienes una nueva notificación en KOMBAX.'],en:['You have new messages in KOMBAX.','You have a new KOMBAX notification.'],fr:['Vous avez de nouveaux messages sur KOMBAX.','Vous avez une nouvelle notification KOMBAX.'],pt:['Tem novas mensagens no KOMBAX.','Tem uma nova notificação KOMBAX.'],it:['Hai nuovi messaggi in KOMBAX.','Hai una nuova notifica KOMBAX.'],de:['Du hast neue Nachrichten in KOMBAX.','Du hast eine neue KOMBAX-Mitteilung.'],th:['คุณมีข้อความใหม่ใน KOMBAX','คุณมีการแจ้งเตือนใหม่ใน KOMBAX'],fil:['May mga bagong mensahe ka sa KOMBAX.','May bagong abiso ka sa KOMBAX.']};
  const language=String(self.navigator?.language||'es').split('-')[0];
  const text=(copy[language]||copy.es)[kind==='message'?0:1];
  await self.registration.showNotification('KOMBAX',{body:text,tag:'kx-'+kind,icon:'/assets/icons/icon-192.png',data:{kind}});
})()));
self.addEventListener('notificationclick',event=>event.waitUntil((async()=>{
  event.notification.close();
  const target=new URL(event.notification.data?.kind==='message'?'#conversations':'#notifications',self.registration.scope);
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const app=clients.find(c=>new URL(c.url).origin===target.origin&&new URL(c.url).pathname===target.pathname);
  if(app){await app.navigate(target.href);await app.focus()}else await self.clients.openWindow(target.href);
})()));
