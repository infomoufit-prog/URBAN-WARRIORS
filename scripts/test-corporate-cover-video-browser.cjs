// Isolated responsive fixture, never authenticates or requests a backend.
// A silent canvas recording tests actual playback mechanics, not the missing original.
const assert=require('node:assert/strict');
const path=require('node:path');
const http=require('node:http');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const WEB=path.resolve(__dirname,'../web');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg','.png':'image/png','.woff2':'font/woff2','.mp4':'video/mp4'};
const fixture='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">'+
 ['app.css','kombax-premium.css','kombax-prepilot-r88.css','kombax-ux-r93.css','kombax-ui-stabilization-r60.css','kombax-corporate-video.css'].map(n=>'<link rel="stylesheet" href="/css/'+n+'">').join('')+
 '</head><body><div id="app"></div><div style="height:1400px" aria-hidden="true"></div></body></html>';
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/'){res.setHeader('content-type','text/html');return res.end(fixture);}
  const filename=path.resolve(WEB,'.'+decodeURIComponent(pathname));
  if(!filename.startsWith(WEB+path.sep)){res.statusCode=404;return res.end();}
  const b=await fs.readFile(filename);res.setHeader('content-type',types[path.extname(filename)]||'application/octet-stream');
  if(path.extname(filename)==='.mp4'){
   res.setHeader('Accept-Ranges','bytes');
   const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
   if(range){const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),b.length-1):b.length-1;if(start>end||start>=b.length){res.statusCode=416;res.setHeader('Content-Range','bytes */'+b.length);return res.end();}res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+b.length);res.setHeader('Content-Length',end-start+1);return res.end(b.subarray(start,end+1));}
   res.setHeader('Content-Length',b.length);
  }
  res.end(b);
 }catch{res.statusCode=404;res.end();}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const options={headless:true,args:['--no-sandbox']};
 if(process.env.KOMBAX_CHROMIUM_PATH)options.executablePath=process.env.KOMBAX_CHROMIUM_PATH;
 const browser=await chromium.launch(options);
 try{
  for(const width of [360,390,430,768,1280]){
   const page=await browser.newPage({viewport:{width,height:800}});
   await page.route('**/*',route=>route.request().url().startsWith(origin+'/')||route.request().url().startsWith('blob:')?route.continue():route.abort());
   const remoteMedia=[];
   page.on('request',req=>{if(req.url().includes('kombax-corporate-123391.mp4'))remoteMedia.push(req.url());});
   await page.goto(origin+'/');
   await page.evaluate(async()=>{
    const {CORPORATE_COVER}=await import('/js/core/corporate-video-model.js');
    const {installCorporateVideo}=await import('/js/ui/corporate-video.js');
    window.kxAsset=CORPORATE_COVER;
    window.kxStop=installCorporateVideo(document.getElementById('app'),{asset:{...CORPORATE_COVER,ready:false}});
    window.kxSetRoute=kind=>{
     const src=CORPORATE_COVER.poster;
     const cover='<section class="kx-workspace-cover is-kombax-default"><img class="kx-workspace-banner" src="'+src+'" alt=""><div class="kx-workspace-cover-actions"><span>Fixture</span></div></section>';
     const custom='<section class="kx-workspace-cover is-kombax-default"><img class="kx-workspace-banner" src="/assets/brand-heroes/hero-social.webp" alt=""></section>';
     document.getElementById('app').innerHTML=kind==='gateway'?'<main class="kombax-gateway gateway-premium"><section class="gateway-hero gateway-brand-stage"><div class="gateway-entry-visual"><div class="gateway-entry-media"><img alt="" src="'+src+'"></div></div><div class="gateway-intro"><h1>KOMBAX</h1></div></section></main>':kind==='home'?'<section class="kx-prepilot-home-stage" style="--kx-home-stage-image:url(\''+src+'\')"><div class="kx-prepilot-home-stage-media"></div><div class="kx-prepilot-home-stage-copy"><h1>Home</h1></div></section>':kind==='workspace'?'<div class="kx-managed-hub" data-profile-type="competidor">'+cover+custom+'</div>':'<div id="main-view"><div class="profile-hero"><h1>Member dashboard</h1></div></div>';
     window.scrollTo(0,0);
    };
   });
   for(const kind of ['gateway','home','workspace','member']){
    await page.evaluate(k=>window.kxSetRoute(k),kind);
    if(kind==='member')await page.waitForSelector('.kx-corporate-portal-cover img');
    assert.equal(await page.locator('video').count(),0,'No video or network before asset ready');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'No horizontal overflow '+kind+' '+width);
   }
   assert.equal(remoteMedia.length,0);
   // Create a local silent recording: no external asset or music.
   await page.evaluate(async()=>{
    window.kxStop();
    const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
    const c=canvas.getContext('2d');const stream=canvas.captureStream(12);
    const rec=new MediaRecorder(stream,{mimeType:MediaRecorder.isTypeSupported('video/webm;codecs=vp8')?'video/webm;codecs=vp8':'video/webm'});
    const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    let frame=0;const paint=()=>{c.fillStyle=frame++%2?'#151d2b':'#354956';c.fillRect(0,0,160,90);};paint();
    rec.start();const timer=setInterval(paint,80);await new Promise(r=>setTimeout(r,700));
    await new Promise(r=>{rec.onstop=r;rec.stop();});clearInterval(timer);stream.getTracks().forEach(t=>t.stop());
    if(!chunks.length)throw Error('Local silent recording unavailable');
    window.kxVideoUrl=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}));
    const {installCorporateVideo}=await import('/js/ui/corporate-video.js');
    window.kxStop=installCorporateVideo(document.getElementById('app'),{asset:{...window.kxAsset,ready:true,src:window.kxVideoUrl}});
   });
   for(const kind of ['gateway','home','workspace','member']){
    await page.evaluate(k=>window.kxSetRoute(k),kind);
    const video=page.locator('.kx-corporate-cover-video');await video.waitFor({state:'attached'});
    assert.equal(await video.count(),1,'One corporate video per screen; personalized cover excluded');
    await page.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v&&!v.paused&&v.readyState>=2&&v.classList.contains('kx-corporate-cover-playing');});
    assert.ok(await video.evaluate(v=>v.muted&&v.playsInline&&v.loop&&v.videoWidth===160),'Actual fixture playback muted inline loop');
    const toggle=page.locator('.kx-corporate-cover-toggle');await toggle.waitFor({state:'visible'});
    if(kind==='workspace')assert.equal(await page.locator('img[src="/assets/brand-heroes/hero-social.webp"]').count(),1,'Custom banner preserved');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'No width overflow '+kind+' '+width);
   }
   await page.locator('.kx-corporate-cover-toggle').click();
   await page.waitForFunction(()=>document.querySelector('.kx-corporate-cover-video').paused);
   await page.locator('.kx-corporate-cover-toggle').click();
   await page.waitForFunction(()=>!document.querySelector('.kx-corporate-cover-video').paused);
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v.paused&&!v.getAttribute('src');});
   await page.emulateMedia({reducedMotion:'no-preference'});
   await page.waitForFunction(()=>!document.querySelector('.kx-corporate-cover-video').paused);
   await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await page.waitForFunction(()=>document.querySelector('.kx-corporate-cover-video').paused);
   await page.evaluate(()=>window.kxStop());
   assert.equal(await page.locator('.kx-corporate-cover-video').count(),0);
   assert.equal(remoteMedia.length,0,'Original absent: never fetch a substitute or nonexistent asset');
   // Test the committed MP4 via the real controller, not only a synthetic recording.
   await page.evaluate(async()=>{
    const {CORPORATE_COVER}=await import('/js/core/corporate-video-model.js');
    const {installCorporateVideo}=await import('/js/ui/corporate-video.js');
    if(!CORPORATE_COVER.ready)throw Error('Committed corporate asset must be enabled in candidate');
    window.kxStop=installCorporateVideo(document.getElementById('app'));
    window.kxSetRoute('gateway');
   });
   await page.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v&&!v.paused&&v.readyState>=2&&v.currentTime>0.15;});
   const real=page.locator('.kx-corporate-cover-video');
   assert.ok(await real.evaluate(v=>v.loop&&v.muted&&v.playsInline&&Math.abs(v.duration-16)<0.15&&v.videoWidth===960&&v.videoHeight===540),'Authorized MP4 metadata and loop');
   assert.ok(remoteMedia.length>0,'Committed MP4 requested');
   if(width===390){
    await real.evaluate(v=>{v.currentTime=v.duration-0.7;});
    await page.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v&&!v.seeking&&v.currentTime<1.5&&!v.paused;},{},{timeout:20000});
   }
   await page.evaluate(()=>window.kxStop());
   await page.close();
   console.log('PASS corporate video synthetic + authorized MP4 '+width+'px');
  }
 }finally{await browser.close();server.close();}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});
