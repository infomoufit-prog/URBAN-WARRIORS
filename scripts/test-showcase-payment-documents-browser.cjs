const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web');const styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const width of [360,390,430,540,768,1280]){
  const page=await browser.newPage({viewport:{width,height:1170},locale:'es-ES',serviceWorkers:'block'});const errors=[],imageRequests=[];page.on('request',r=>{if(r.url().includes('urban-warriors-guantes-integrales-elite.webp'))imageRequests.push(r.url())});page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.fulfill({status:404,body:''});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.webp')?'image/webp':u.pathname.endsWith('.png')?'image/png':undefined});});
  await page.goto('http://127.0.0.1:4197/');await page.evaluate(async()=>{
    const {state}=await import('/js/core/state.js');const {backend}=await import('/js/core/backend.js');const {openShowcasePaymentDocuments}=await import('/js/modules/showcase-payment-documents.js');const {accountContextChanged}=await import('/js/core/account-context.js');
    state.session={id:'fixture-buyer',scope:'direct'};window.calls=[];
    backend.globalReadRpc=async(name,args)=>{window.calls.push({name,args});return {available:true,formal_available:false,kind:args.p_kind,test_mode:true,order_number:'DEMO-SC-1',document_number:args.p_kind==='receipt'?'SC-DEMO-SC-1':null,seller_name:'DEMO Urban Warriors Fight Store',recipient_name:'DEMO Buyer',payment_confirmed_at:'2026-12-24T21:40:00Z',order_status:'payment_confirmed',currency:'EUR',original_amount_minor:3990,refunded_minor:0,net_paid_minor:3990,lines:[{name:'Guantes Elite DEMO',quantity:1,unit_amount_minor:3990,total_minor:3990,variant:'12 oz',image_url:'/assets/demo-showcase/urban-warriors/urban-warriors-guantes-integrales-elite.webp'}]}};
    window.invalidate=()=>{state.session={id:'other',scope:'direct'};window.dispatchEvent(new CustomEvent(accountContextChanged));};
    openShowcasePaymentDocuments('fixture-order');
  });
  await page.waitForSelector('canvas:not([hidden])',{timeout:15000});
  assert.equal(await page.locator('a[download="SC-DEMO-SC-1.pdf"]').count(),1);assert.equal(await page.locator('iframe').count(),0);
  assert.equal(await page.evaluate(()=>window.calls[0].args.p_kind),'receipt');assert.ok(imageRequests.length>0);
  const old=await page.locator('a[download]').getAttribute('href');
  await page.getByRole('button',{name:'Borrador orientativo de factura'}).click();await page.waitForSelector('a[download="KOMBAX-BORRADOR-DEMO-SC-1.pdf"]');await page.waitForSelector('canvas:not([hidden])');
  assert.equal(await page.evaluate(()=>window.calls[1].args.p_kind),'invoice_draft');assert.equal(await page.evaluate(async u=>{try{await fetch(u);return true}catch{return false}},old),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  await page.evaluate(()=>window.invalidate());assert.equal(await page.locator('canvas').count(),0);assert.equal(await page.locator('a[download]').count(),0);assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,'Showcase receipt with product image, invoice draft, private PDF and context invalidation; stubbed server');
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
