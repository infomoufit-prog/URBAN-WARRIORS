const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{let b=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,430,768,1280]){
  let p=await b.newPage({viewport:{width,height:1024},locale:'es-ES',serviceWorkers:'block'}),errors=[],writes=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('**/*',async r=>{let u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort(); if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});let f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined})});
  await p.goto('http://127.0.0.1:4197/');
  await p.evaluate(async()=>{
    const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{openSellerCenter}=await import('/js/modules/showcase.js'),{closeModal}=await import('/js/ui/components.js');
    state.session={id:'fixture-account',scope:'kombax',rol:'kombax'};
    window.calls=[];window.writes=[];window.currentMode=false;window.failMode=false;
    repos.marketplace.sellerCenter=async id=>({provider:{name:'DEMO',type:'club'},stripe:{status:'active',charges_enabled:true,payouts_enabled:true,livemode:true},checks:{identity_verified:true},seller_account:{active:false},commercial_access:{checkout_available:false}});
    repos.payments.paymentMethodsStatus=async(type,id)=>{window.calls.push([type,id]);if(window.failMode)throw Error('fixture');return {status:'action_required',charges_enabled:false,payouts_enabled:false,card_enabled:false,sepa_enabled:false,tap_to_pay_enabled:false,terminal_ready:false,livemode:window.currentMode}};
    for(const k of ['connectOnboarding','paymentMethodToggle','terminalToggle','terminalCreateIntent','terminalWebFallback'])repos.payments[k]=async(...a)=>{window.writes.push([k,...a]);throw Error('write not allowed')};
    window.openCenter=async()=>{closeModal();await openSellerCenter({id:'demo-provider',nombre:'DEMO',sujeto_tipo:'club'})};await window.openCenter();
  });
  const panel=p.locator('#showcase-seller-step-stripe .kx-payments-center');
  await panel.waitFor();assert.match(await panel.innerText(),/Sandbox \/ prueba/);assert.doesNotMatch(await panel.innerText(),/Stripe · Producción|Stripe · Entorno sin confirmar/);
  assert.match(await p.locator('[data-verification-count]').innerText(),/1\/4/);assert.equal(await panel.locator('[data-kx-terminal-open]').count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  await p.evaluate(async()=>{window.currentMode=true;await window.openCenter()});assert.match(await panel.innerText(),/Stripe · Producción/);
  await p.evaluate(async()=>{window.failMode=true;await window.openCenter()});assert.match(await panel.innerText(),/Stripe · Entorno sin confirmar/);
  assert.equal(await panel.locator('[data-kx-payment-toggle="card"]').isDisabled(),true);
  assert.deepEqual(await p.evaluate(()=>window.calls),Array(3).fill(['showcase_provider','demo-provider']));assert.deepEqual(await p.evaluate(()=>window.writes),[]);
  assert.deepEqual(errors,[]);await p.close();console.log('PASS',width,'seller-center sandbox/live/unknown via authorized provider snapshot; checkout disabled and no writes');
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
