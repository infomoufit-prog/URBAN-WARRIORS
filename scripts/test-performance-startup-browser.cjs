// Cold public startup benchmark. All requests outside the synthetic local origin are blocked.
// Timing is lab-only, not Android hardware or authenticated production performance.
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.KX_PERF_WEB_ROOT||'web');
const label=process.env.KX_PERF_LABEL||'candidate';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.mp4':'video/mp4'};
const server=http.createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,'http://localhost').pathname;
    const file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(root+path.sep))throw Error('invalid path');
    const data=await fs.readFile(file);
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    res.end(data);
  }catch{res.writeHead(404);res.end();}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    const rows=[];
    for(let i=0;i<3;i++){
      const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'es-ES',serviceWorkers:'block',reducedMotion:'reduce'});
      try{
        await context.route('**/*',r=>r.request().url().startsWith(origin+'/')||r.request().url().startsWith('blob:')?r.continue():r.abort());
        const page=await context.newPage(),cdp=await context.newCDPSession(page);
        await page.addInitScript(()=>performance.setResourceTimingBufferSize(5000));
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:625000,uploadThroughput:125000,connectionType:'cellular4g'});
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:2});
        const start=Date.now();
        await page.goto(origin+'/',{waitUntil:'commit',timeout:90000});
        await page.locator('.kombax-gateway[data-kombax-view="gateway"]').waitFor({state:'visible',timeout:90000});
        const wallMs=Date.now()-start;
        const metrics=await page.evaluate(()=>{
          const resources=performance.getEntriesByType('resource').filter(r=>r.name.startsWith(location.origin+'/'));
          const staticFiles=resources.filter(r=>{const p=new URL(r.name).pathname;return p.endsWith('.js')||p.endsWith('.css');});
          return {elapsedMs:Math.round(performance.now()),staticRequests:staticFiles.length,staticTransferBytes:staticFiles.reduce((sum,r)=>sum+(r.transferSize||0),0),bootMs:performance.getEntriesByName('kx:boot').at(-1)?.duration??null};
        });
        assert.ok(metrics.staticRequests>0&&wallMs>0,JSON.stringify({label,wallMs,...metrics}));
        rows.push({run:i+1,wallMs,...metrics});
      }finally{await context.close();}
    }
    const median=key=>rows.map(r=>r[key]).sort((a,b)=>a-b)[1];
    console.log('KX_PERF_RESULT '+JSON.stringify({label,profile:'cold public gateway; 390x844; 80ms RTT emulation; 5Mbps down; 2x CPU throttle; external blocked',rows,medianWallMs:median('wallMs'),medianStaticRequests:median('staticRequests'),medianStaticTransferBytes:median('staticTransferBytes')}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
