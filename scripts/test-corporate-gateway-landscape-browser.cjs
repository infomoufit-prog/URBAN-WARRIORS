// Exercise the actual anonymous index.html entry with no external requests.
// A local WebM transcode may be supplied for Chromium builds lacking H.264;
// Chrome CI should use the committed MP4 (no change to production media).
const assert=require('node:assert/strict');
const path=require('node:path');
const http=require('node:http');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const WEB=path.resolve(__dirname,'../web');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg','.png':'image/png','.woff2':'font/woff2','.mp4':'video/mp4'};
const MP4='/assets/brand/kombax-corporate-123391.mp4';
const substitute=process.env.KOMBAX_VIDEO_TEST_WEBM;
let rejectMedia=false,rejectedMediaRequests=0;
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname===MP4&&rejectMedia){rejectedMediaRequests++;res.statusCode=404;res.setHeader('Cache-Control','no-store');return res.end();}
  const filename=path.resolve(WEB,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
  if(!filename.startsWith(WEB+path.sep)){res.statusCode=404;return res.end();}
  const b=await fs.readFile(pathname===MP4&&substitute?substitute:filename);
  res.setHeader('content-type',pathname===MP4&&substitute?'video/webm':types[path.extname(filename)]||'application/octet-stream');
  if(pathname===MP4){
   res.setHeader('Accept-Ranges','bytes');
   const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
   if(range){const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),b.length-1):b.length-1;
    if(end<start||start>=b.length){res.statusCode=416;res.setHeader('Content-Range','bytes */'+b.length);return res.end();}
    res.statusCode=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${b.length}`);res.setHeader('Content-Length',end-start+1);return res.end(b.subarray(start,end+1));}
  }
  res.setHeader('Content-Length',b.length);res.end(b);
 }catch{res.statusCode=404;res.end();}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const options={headless:true,args:['--no-sandbox']};
 if(process.env.KOMBAX_CHROMIUM_PATH)options.executablePath=process.env.KOMBAX_CHROMIUM_PATH;
 const browser=await chromium.launch(options);
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},locale:'es-ES'});
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')||route.request().url().startsWith('blob:')?route.continue():route.abort());
  await page.goto(origin+'/');
  await page.locator('.kombax-gateway[data-kombax-view="gateway"]').waitFor();
  const video=page.locator('.kx-corporate-cover-video');
  for(const [width,height] of [[360,800],[390,844],[430,932],[844,390],[896,414],[768,1024],[1024,768],[1024,600],[1440,900],[390,844]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>window.scrollTo(0,0));
   await video.waitFor({state:'attached'});
   await video.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v&&!v.paused&&v.readyState>=2&&v.classList.contains('kx-corporate-cover-playing');});
   const info=await page.evaluate(()=>{
    const v=document.querySelector('.kx-corporate-cover-video'),m=document.querySelector('.gateway-entry-media'),s=document.querySelector('.gateway-entry-visual'),i=document.querySelector('.gateway-intro'),t=document.querySelector('.gateway-topline'),p=document.querySelector('.gateway-paths');
    return {v:v.getBoundingClientRect().toJSON(),m:m.getBoundingClientRect().toJSON(),s:s.getBoundingClientRect().toJSON(),i:i.getBoundingClientRect().toJSON(),t:t.getBoundingClientRect().toJSON(),p:p.getBoundingClientRect().toJSON(),fit:getComputedStyle(v).objectFit,posterFit:getComputedStyle(m.querySelector('img')).objectFit,position:getComputedStyle(s).position,transform:getComputedStyle(v).transform,w:v.videoWidth,h:v.videoHeight,muted:v.muted,loop:v.loop,inline:v.playsInline,scrollWidth:document.documentElement.scrollWidth};
   });
   assert.ok(info.scrollWidth<=width+2,`No horizontal overflow ${width}x${height}`);
   assert.equal(info.w,960);assert.equal(info.h,540);
   assert.ok(info.muted&&info.loop&&info.inline,'Real controller loops silently inline');
   {
    assert.equal(info.fit,'contain');assert.equal(info.posterFit,'contain');assert.equal(info.transform,'none');assert.equal(info.position,'relative');
    assert.ok(Math.abs(info.v.width/info.v.height-16/9)<0.035,'Video geometry is 16:9');
    assert.ok(info.i.top>=info.s.bottom-1,'Approved layout B: intro below video at every width');
    assert.ok(Math.abs(info.s.left-info.p.left)<2&&Math.abs(info.s.width-info.p.width)<2,'Video spans full hero width');
    const toggle=await page.locator('.gateway-intro>.kx-corporate-cover-toggle').boundingBox();
    if(toggle)assert.ok(toggle.y>=info.s.bottom-1,'Pause control never obscures media');
    assert.ok(info.s.top>=info.t.bottom-1&&info.p.top>=Math.max(info.s.bottom,info.i.bottom)-1,'Header, stage and actions follow document flow');
    assert.ok(info.s.left>=0&&info.s.right<=width&&info.v.bottom<=info.s.bottom+1,'Entire video inside stage');
    if(width>height&&height<=700){
    assert.ok(await page.locator('#kx-usage-help-root .kx-assist-launcher-shell').isHidden(),'Duplicate floating help does not obscure video');
    await page.locator('.gateway-top-actions [data-kx-open-assist]').click();
    await page.locator('#kx-usage-help-panel').waitFor({state:'visible'});
    await page.locator('#kx-usage-help-panel [data-help-close]').click();
    await page.locator('#kx-usage-help-panel').waitFor({state:'hidden'});
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v.paused&&!v.getAttribute('src');});
    assert.ok(await page.locator('.gateway-entry-media img').isVisible(),'Static fallback remains visible');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await video.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>!document.querySelector('.kx-corporate-cover-video').paused);
   }
   await video.scrollIntoViewIfNeeded();
   await page.locator('.kx-corporate-cover-toggle').waitFor({state:'visible'});
   for(const selector of ['.kx-corporate-cover-toggle','#gateway-account-login','#gateway-club','#gateway-direct','#gateway-marketplace','#gateway-events-entry']){
    const el=page.locator(selector);await el.scrollIntoViewIfNeeded();
    assert.ok(await el.isVisible(),selector+' accessible');
    const r=await el.boundingBox();assert.ok(r&&r.x>=-1&&r.x+r.width<=width+1,selector+' no clipping or disappearing on scroll');
   }
   await video.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v&&!v.paused&&v.readyState>=2&&v.classList.contains('kx-corporate-cover-playing');});
   if(process.env.KOMBAX_GATEWAY_SCREENSHOTS)await page.screenshot({path:path.join(process.env.KOMBAX_GATEWAY_SCREENSHOTS,`gateway-${width}x${height}.png`)});
   console.log(`PASS actual public gateway ${width}x${height} (${substitute?'local WebM transcode':'committed MP4'})`);
  }
  // Internal signed-in routes are rendered without authentication or private data.
  // Home uses the actual exported renderer. The managed/club/portal fixtures
  // mirror the selectors/markup produced by managed-profile-hub,
  // dashboard-catalog and portal; the same bootstrap decorates all of them.
  for(const [width,height] of [[360,800],[390,844],[844,390],[768,1024],[1024,768],[1024,600],[1440,900]]){
   await page.setViewportSize({width,height});
   for(const kind of ['home','club','federacion','marca','competidor','profesional','espectador','media','member','family','custom','profile']){
    await page.evaluate(async kind=>{
     const src=(await import('/js/core/workspace-visuals.js')).WORKSPACE_DEFAULT_BANNER;
     const app=document.getElementById('app');
     if(kind==='home'){
      const {renderKombaxHome}=await import('/js/modules/kombax-home.js');
      await renderKombaxHome({standalone:true,contextName:'DEMO KOMBAX'});
     }else{
      const cover='<section class="kx-workspace-cover is-kombax-default"><img class="kx-workspace-banner" src="'+src+'" alt="">'+(kind==='club'?'':'<div class="kx-workspace-cover-actions"><span>ESPACIO ADMINISTRATIVO · '+kind+'</span><button type="button">Personalizar mi espacio</button></div>')+'</section>';
      const custom='<section class="kx-workspace-cover"><img class="kx-workspace-banner" src="/assets/brand-heroes/hero-social.webp" alt=""><div class="kx-workspace-cover-actions"><button>Personalizar</button></div></section>';
      app.innerHTML=kind==='member'||kind==='family'?'<main id="main-view"><div class="profile-hero"><h1>'+kind+'</h1><button>Mi perfil</button></div></main>':kind==='profile'?'<section class="kx-public-profile-hero"><img class="kx-public-banner" src="/assets/brand-heroes/hero-social.webp" alt=""><h1>Perfil público</h1></section>':kind==='custom'?'<div class="kx-managed-hub" data-profile-type="federacion">'+custom+'</div>':kind==='club'?'<main id="main-view">'+cover+'<section class="hero"><h1>Mi club</h1></section></main>':'<main class="kx-managed-hub" data-profile-type="'+kind+'">'+cover+'<section class="kx-managed-hero"><h1>'+kind+'</h1></section></main>';
     }
     window.scrollTo(0,0);
    },kind);
    if(kind==='custom'||kind==='profile'){
     await page.locator(kind==='custom'?'.kx-workspace-banner':'.kx-public-banner').waitFor();
     assert.equal(await page.locator('.kx-corporate-cover-video').count(),0,kind+' never gets corporate overlay');
     continue;
    }
    await video.waitFor({state:'attached'});
    await page.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v&&!v.paused&&v.readyState>=2&&v.classList.contains('kx-corporate-cover-playing');});
    assert.equal(await video.count(),1,kind+' one corporate media');
    const g=await page.evaluate(()=>{
     const v=document.querySelector('.kx-corporate-cover-video'),m=v.parentElement,a=document.querySelector('.kx-workspace-cover-actions,.kx-prepilot-home-stage-copy,.kx-corporate-cover-floating'),img=m.querySelector('img');
     return {v:v.getBoundingClientRect().toJSON(),m:m.getBoundingClientRect().toJSON(),a:a?.getBoundingClientRect().toJSON(),fit:getComputedStyle(v).objectFit,imgFit:img&&getComputedStyle(img).objectFit,img:img?.getBoundingClientRect().toJSON(),w:v.videoWidth,h:v.videoHeight,transform:getComputedStyle(v).transform,scrollWidth:document.documentElement.scrollWidth};
    });
    assert.ok(g.scrollWidth<=width+2,kind+' horizontal overflow '+width);
    assert.equal(g.fit,'contain',kind+' full media');assert.equal(g.transform,'none',kind+' no zoom');
    assert.equal(g.w,960);assert.equal(g.h,540);
    assert.ok(Math.abs(g.v.width/g.v.height-16/9)<0.035,kind+' 16:9 geometry '+JSON.stringify(g));
    assert.ok(g.v.left>=-1&&g.v.right<=width+1,kind+' inside viewport');
    if(g.img){assert.equal(g.imgFit,'contain');assert.ok(Math.abs(g.img.height-g.v.height)<2,'poster geometry matches '+kind);}
    if(g.a)assert.ok(g.a.bottom<=g.v.top+1||g.a.top>=g.v.bottom-1||g.a.right<=g.v.left+1||g.a.left>=g.v.right-1,kind+' no actions overlap');
    if(g.a)assert.ok(g.a.top>=g.v.bottom-1,kind+' approved video-first layout; all content/actions below the video');
    if(kind==='home') {
     const control=page.locator('.kx-prepilot-home-stage-copy>.kx-corporate-cover-toggle');
     await control.scrollIntoViewIfNeeded();
     await control.click();
     await page.waitForFunction(()=>document.querySelector('.kx-corporate-cover-video').paused);
     await control.click();
     await page.waitForFunction(()=>!document.querySelector('.kx-corporate-cover-video').paused);
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v.paused&&!v.getAttribute('src');});
    assert.ok(await page.locator(kind==='home'?'.kx-prepilot-home-stage-media':'.kx-workspace-banner').isVisible(),kind+' still stays visible');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.waitForFunction(()=>!document.querySelector('.kx-corporate-cover-video').paused);
   }
   console.log('PASS corporate route geometry (actual Home + module fixtures) '+width+'x'+height);
  }
  // Broken MP4 leaves the exact same stage geometry, no retrying or source.
  rejectMedia=true;
  const failPage=await browser.newPage({viewport:{width:844,height:390},locale:'es-ES',reducedMotion:'no-preference',serviceWorkers:'block'});
  await failPage.route('**/*',route=>route.request().url().startsWith(origin+'/')||route.request().url().startsWith('blob:')?route.continue():route.abort());
  await failPage.goto(origin+'/');
  await failPage.bringToFront();
  await failPage.locator('.gateway-entry-visual').scrollIntoViewIfNeeded();
  // Native media requests may not emit Playwright response events. Verify the
  // real HTTP server received the MP4 request and deliberately returned 404.
  for(let i=0;i<100&&rejectedMediaRequests===0;i++)await new Promise(r=>setTimeout(r,100));
  assert.ok(rejectedMediaRequests>0,'Local server received and rejected original MP4');
  await failPage.locator('.gateway-entry-media img').waitFor({state:'visible'});
  await failPage.waitForFunction(()=>{const v=document.querySelector('.kx-corporate-cover-video');return v&&!v.classList.contains('kx-corporate-cover-playing')&&!v.getAttribute('src');});
  const poster=await failPage.locator('.gateway-entry-media img').evaluate(img=>({naturalWidth:img.naturalWidth,fit:getComputedStyle(img).objectFit,transform:getComputedStyle(img).transform,r:img.getBoundingClientRect().toJSON()}));
  assert.ok(poster.naturalWidth>0);assert.equal(poster.fit,'contain');assert.equal(poster.transform,'none');assert.ok(Math.abs(poster.r.width/poster.r.height-16/9)<0.035);
  await failPage.close();
  console.log('PASS failed media fallback, full original poster');

 }finally{await browser.close();server.close();}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});
