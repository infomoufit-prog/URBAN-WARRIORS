const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {setLocale}=await import('/js/i18n/index.js');
const {paymentCenterSummaryHtml,bindPaymentCenter,PAYMENTS_GUIDE_URL}=await import('/js/modules/payments-center.js');
const {humanError}=await import('/js/core/utils.js');
const panel=document.querySelector('#qa');
window.open=(url)=>{window.guideOpened=url;};
window.draw=(locale,mode)=>{setLocale(locale,{allowSupported:true,persist:false});panel.innerHTML=paymentCenterSummaryHtml({status:'not_configured',livemode:mode,backend_pending:true,payouts_enabled:false});bindPaymentCenter(panel,{subjectType:'club',subjectId:'demo-fixture',valid:()=>true});};window.draw('es',false);
window.qaReady=true;
window.qaError=()=>humanError(Error('No se pudo completar kx_internal_write_20239'));
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:900},locale:'es-ES'}),errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="qa"></main><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.pdf')?'application/pdf':undefined});});
  await page.goto('http://127.0.0.1/');await page.waitForFunction(()=>window.qaReady);
  for(const locale of ['es','en','fr','pt','it','de','fil','th']){
   await page.evaluate(locale=>window.draw(locale,false),locale);
   const body=await page.locator('#qa').innerText();assert(!/\b(?:backend|frontend|webhook|sandbox|Supabase|UUID|RLS|RPC)\b/i.test(body),locale+': '+body);
   assert.equal(await page.locator('[data-kx-payment-toggle]:disabled').count(),3,'unavailable methods must remain disabled');
  }
  await page.evaluate(()=>window.draw('es',false));
  assert.match(await page.locator('#qa').innerText(),/Métodos de cobro aún no disponibles/);
  assert.match(await page.locator('#qa').innerText(),/Stripe · Modo de prueba/);
  assert.match(await page.evaluate(()=>window.qaError()),/No se ha podido completar/);
  await page.locator('[data-kx-payments-guide]').click();assert.equal(await page.evaluate(()=>window.guideOpened),'./assets/docs/GUIA_KOMBAX_COBROS_TAP_TO_PAY_IPHONE_R81.pdf');
  for(const file of ['GUIA_KOMBAX_COBROS_TAP_TO_PAY_IPHONE_R81.pdf','GUIA_KOMBAX_COBROS_STRIPE_SEPA_R80.pdf']){
   assert.equal(await page.evaluate(async file=>{const r=await fetch('./assets/docs/'+file);return r.ok&&r.headers.get('content-type')==='application/pdf'&&(await r.text()).startsWith('%PDF-');},file),true);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);console.log('PASS payment center '+width+'px, 8 languages, both public PDF links and disabled methods');
  await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
