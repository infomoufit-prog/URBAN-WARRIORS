const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sw=fs.readFileSync(path.resolve('web/service-worker.js'));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Y5sAAAAASUVORK5CYII=','base64');
const counts=new Map();let revoked=false;
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');counts.set(u.pathname,(counts.get(u.pathname)||0)+1);
 if(u.pathname==='/service-worker.js'){res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'});return res.end(sw)}
 if(u.pathname.endsWith('.css')){res.writeHead(200,{'content-type':'text/css','cache-control':'public,max-age=60'});return res.end('body{background:#121820}')}
 if(u.pathname==='/'){res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});return res.end('<html><body>QA local</body></html>')}
 if(u.pathname.startsWith('/.netlify/functions/')||u.pathname==='/private-image'){
  if(revoked){res.writeHead(404,{'cache-control':'private,no-store'});return res.end()}
  res.writeHead(200,{'content-type':'image/png','cache-control':'private,no-store'});return res.end(png);
 }
 if(u.pathname.startsWith('/assets/')){res.writeHead(200,{'content-type':'image/png','cache-control':u.pathname.includes('private')?'private, no-store':'public,max-age=60'});return res.end(png)}
 res.writeHead(404);res.end();
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try {const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'}),page=await context.newPage();await page.goto(base);
 await page.evaluate(async()=>{await caches.open('kombax-old-test');await navigator.serviceWorker.register('/service-worker.js');await navigator.serviceWorker.ready;});
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
 assert.ok(!(await page.evaluate(()=>caches.keys())).includes('kombax-old-test'));
 const load=async p=>page.evaluate(url=>new Promise(resolve=>{const im=new Image();im.onload=()=>{im.remove();resolve(true)};im.onerror=()=>{im.remove();resolve(false)};im.src=url;document.body.appendChild(im)}),p);
 const cached=async()=>page.evaluate(async()=>{const names=await caches.keys();return (await Promise.all(names.map(async n=>(await (await caches.open(n)).keys()).map(r=>new URL(r.url).pathname)))).flat()});
 const protectedPaths=['/.netlify/functions/kx-public-explorer-media-r316?id=fixture','/.netlify/functions/kx-event-media-r324?token=fixture','/.netlify/functions/kx-group-images-r313?id=fixture','/private-image'];
 // Browser-level cache check and second online fetch actual server-side revocation.
 for(const p of protectedPaths)assert.equal(await load(p),true,p);
 assert.ok((await cached()).every(x=>!x.startsWith('/.netlify/functions/')&&x!=='/private-image'));
 assert.equal(await load('/assets/public.png'),true);assert.equal(await load('/assets/public.png'),true);assert.ok((await cached()).includes('/assets/public.png'));
 assert.equal(await load('/assets/private.png'),true);assert.ok(!(await cached()).includes('/assets/private.png'));
 revoked=true;for(const p of protectedPaths)assert.equal(await load(p),false,'revoked '+p);
 await context.setOffline(true);assert.equal(await load('/assets/public.png'),true);assert.equal(await load('/assets/private.png'),false);for(const p of protectedPaths)assert.equal(await load(p),false,'offline private '+p);
 assert.ok((await cached()).every(x=>!x.includes('private')&&!x.startsWith('/.netlify/functions/')));
 console.log('PASS real Chromium service worker: version cache, public static offline, no private/revocable media cache, online revocation and offline deny; local HTTP fixture only');
 await context.close();
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(err=>{console.error(err);process.exitCode=1;});
