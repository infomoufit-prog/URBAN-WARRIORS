const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const puppeteer=require(process.env.KOMBAX_PUPPETEER_PATH||'puppeteer-core');
const root=path.resolve('web'),csp=fs.readFileSync('publish/_headers','utf8').match(/Content-Security-Policy: (.+)/)[1];
const report=fs.readFileSync('docs/qa/chus-20207/pdf-examples/3_Informe_Premium_DEMO.pdf');
(async()=>{
 const server=http.createServer((req,res)=>{
  res.setHeader('content-security-policy',csp);res.setHeader('x-content-type-options','nosniff');
  const u=new URL(req.url,'http://localhost');if(u.pathname==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main style="width:100%;max-width:760px"></main>');}
  if(u.pathname==='/fixture.pdf'){res.setHeader('content-type','application/pdf');return res.end(report);}
  const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.statusCode=404;return res.end();}
  res.setHeader('content-type','text/javascript');fs.createReadStream(f).pipe(res);
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await puppeteer.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const width of [360,430,1280]){
  const page=await browser.newPage();await page.setViewport({width,height:900,isMobile:width<500,deviceScaleFactor:1});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.evaluate(async()=>{window.violations=[];window.addEventListener('securitypolicyviolation',e=>violations.push(e.violatedDirective));const {mountPrivatePdfViewer}=await import('/js/core/private-pdf-viewer.js');const blob=await(await fetch('/fixture.pdf')).blob();window.dispose=mountPrivatePdfViewer(document.querySelector('main'),blob,{filename:'Informe-DEMO'});});
  await page.waitForSelector('canvas:not([hidden])');
  const first=await page.evaluate(()=>{const c=document.querySelector('canvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let colored=0;for(let i=0;i<p.length;i+=4)if(p[i]<210&&p[i+1]<210&&p[i+2]<210)colored++;return {colored,counter:document.querySelector('[aria-live]').textContent,download:document.querySelector('a').href,iframe:!!document.querySelector('iframe'),violations,overflow:document.documentElement.scrollWidth>innerWidth+2};});
  assert.ok(first.colored>500);assert.equal(first.counter,'1 / 2');assert.ok(first.download.startsWith('blob:'));assert.equal(first.iframe,false);assert.deepEqual(first.violations,[]);assert.equal(first.overflow,false);
  await page.click('button:last-child');await page.waitForFunction(()=>document.querySelector('[aria-live]').textContent==='2 / 2');assert.equal(await page.$eval('button:last-child',e=>e.disabled),true);
  await page.evaluate(()=>window.dispose());assert.equal(await page.$('canvas'),null);assert.equal(await page.evaluate(async u=>{try{await fetch(u);return false}catch{return true}},first.download),true);
  console.log('PASS',width,'real PDF canvas, both pages, production CSP, private download, context disposal, no iframe');
  await page.close();
 }
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
