const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{setAppHtml}=await import('/js/ui/components.js'),{openMyEventTickets,buyEventTickets}=await import('/js/modules/kombax-events.js'),{accountContextChanged}=await import('/js/core/account-context.js'),{captureCommerceContext,checkoutDestination,checkoutEligible}=await import('/js/core/commerce-context-guard.js');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const order=(n,name,extra={})=>({order_id:id(n),event_id:id(50+n),order_number:'DEMO-ORDER-'+n,event_name:name,organizer_name:'DEMO Organizador',event_date:'2027-01-20T20:00:00Z',venue:'DEMO Sala',quantity:1,amount_total:20,status:'paid',test_mode:false,payment_verified:true,access_allowed:true,banner_url:'/assets/public-event-art/noche-impacto-barcelona/banner.webp',ticket_logos:[{name:'KOMBAX',logo_url:'/assets/kombax-symbol.png'}],tickets:[{id:id(100+n),ticket_code:'DEMO-CODE-'+n,status:'active',ticket_index:1,ticket_token:id(200+n)}],...extra});
const rows=[order(1,'DEMO Live-format ticket'),order(2,'DEMO Sandbox ticket',{test_mode:true}),order(3,'DEMO Unverified',{payment_verified:false}),order(4,'DEMO Cancelled',{event_cancelled:true}),order(5,'DEMO Used',{tickets:[{id:id(105),status:'used',ticket_index:1,ticket_code:'DEMO-USED',ticket_token:id(205)}]})];
state.session={id:'qa-a',scope:'kombax',rol:'global'};
window.qa={calls:[],delay:false,checkoutCalls:[],proofs:[],eligible:true};
backend.globalReadRpc=async(name,args)=>{if(name==='app_kx_event_payment_document_v1'){window.qa.proofs.push(args);return {snapshot:{test_mode:true,branding:{banner:'/assets/public-event-art/noche-impacto-barcelona/banner.webp',logos:[{name:'KOMBAX',logo:'/assets/kombax-symbol.png'}]}}};}return [];};
repos.kombaxEvents.myTickets=async()=>{const old=state.session.id;window.qa.calls.push(old);if(window.qa.delay)await new Promise(r=>setTimeout(r,200));return rows;};
repos.commercialCompliance.purchaseEligibility=async()=>window.qa.eligible;
repos.kombaxEvents.ticketCategoriesPublic=async()=>[{id:id(70),label:'General DEMO',remaining:3,unit_price_minor:2000}];
repos.kombaxEvents.track=async()=>{};
repos.payments.checkout=async(...args)=>{window.qa.checkoutCalls.push(args);return {url:'https://checkout.stripe.com.evil.example/c/pay/cs_test_fixture'};};
const event={id:id(80),nombre:'DEMO checkout',organizador_nombre:'DEMO Organizador',ticketing_enabled:true,ticketing_mode:'kombax',ticketing_status:'venta',ticket_status:'venta',tickets_available:3,ticket_capacity:3,ticket_limit_per_order:3,ticket_price:20,ticket_precio_desde:20};
window.qa.buy=()=>buyEventTickets(event);
window.qa.open=()=>openMyEventTickets();
window.qa.change=(id='qa-b')=>{state.session={id,scope:'kombax',rol:'global'};window.dispatchEvent(new CustomEvent(accountContextChanged));setAppHtml('<main id="main-view"><div id="other">DEMO Other context</div></main>');};
window.qa.context=()=>{const valid=captureCommerceContext();window.dispatchEvent(new Event('kombax-identity-changed'));return valid();};
window.qa.safe=()=>({allowed:checkoutDestination('https://checkout.stripe.com/c/pay/cs_test_fixture#x'),denied:['http://checkout.stripe.com/c/pay/cs_test_fixture','https://checkout.stripe.com.evil.example/c/pay/cs_test_fixture','https://checkout.stripe.com:8080/c/pay/cs_test_fixture','https://a@checkout.stripe.com/c/pay/cs_test_fixture','https://checkout.stripe.com/other','javascript:alert(1)'].map(x=>{try{checkoutDestination(x);return false}catch{return true}}),eligibility:[checkoutEligible(null),checkoutEligible({eligible:'true'}),checkoutEligible({eligible:true})]});
window.qaReady=true;
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:1100},locale:'es-ES',serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort('blockedbyclient');if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"><div id="home">DEMO Commerce</div></main></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);assert.equal(await page.evaluate(()=>window.qa.context()),false);
  const gates=await page.evaluate(()=>window.qa.safe());assert.ok(gates.allowed.startsWith('https://checkout.stripe.com/c/pay/'));assert.ok(gates.denied.every(Boolean));assert.deepEqual(gates.eligibility,[false,false,true]);
  await page.evaluate(async()=>{window.qa.eligible={};await window.qa.buy();});assert.equal(await page.locator('#modal-submit').count(),0);
  await page.evaluate(async()=>{window.qa.eligible={eligible:true};await window.qa.buy();});
  const purchase=page.locator('#modal-submit');await purchase.waitFor();await page.locator('#f-ticket_category_id').selectOption('00000000-0000-4000-8000-000000000070');await purchase.click();await page.locator('#modal-error:not([hidden])').waitFor();assert.equal(await page.evaluate(()=>window.qa.checkoutCalls.length),1);assert.match(await page.locator('#modal-error').innerText(),/No se pudo abrir el pago seguro|No se ha podido completar/i);
  await page.evaluate(()=>window.qa.change());assert.equal(await page.locator('#modal-submit').count(),0);
  await page.evaluate(()=>window.qa.open());
  const wallet=page.locator('.kx-event-ticket-wallet');await wallet.waitFor();const tickets=wallet.locator('.kx-digital-ticket');assert.equal(await tickets.count(),5);
  assert.equal(await tickets.nth(0).locator('.kx-digital-ticket-qr svg').count(),1);
  for(const n of [1,2,3,4])assert.equal(await tickets.nth(n).locator('.kx-digital-ticket-qr svg').count(),0);
  assert.match(await tickets.nth(1).innerText(),/DEMO/);assert.doesNotMatch(await tickets.nth(1).locator('.kx-digital-ticket-access').innerText(),/DEMO-CODE-2/);
  const banner=tickets.nth(0).locator('.kx-digital-ticket-visual > img');await banner.waitFor();assert.ok(await banner.evaluate(im=>im.complete&&im.naturalWidth>0));assert.equal(await tickets.nth(0).locator('.kx-ticket-logo-strip img').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.ok(await wallet.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  if(process.env.KX_COMMERCE_CAPTURES)await page.screenshot({path:path.join(process.env.KX_COMMERCE_CAPTURES,'DEMO-Entradas-'+width+'.png'),fullPage:false});
  await tickets.nth(1).locator('[data-kx-ticket-print]').click();await page.locator('canvas:not([hidden])').waitFor({timeout:15000});assert.match(await page.locator('a[download]').getAttribute('download'),/^DEMO-kombax-ticket-/);assert.equal(await page.evaluate(()=>window.qa.proofs.length),1);
  await page.evaluate(()=>window.qa.change());assert.equal(await page.locator('.kx-digital-ticket').count(),0);assert.equal(await page.locator('canvas').count(),0);assert.equal(await page.locator('a[download]').count(),0);
  await page.evaluate(async()=>{window.qa.delay=true;void window.qa.open();await new Promise(r=>setTimeout(r,20));window.qa.change('qa-a');});await page.waitForTimeout(300);assert.equal(await page.locator('.kx-event-ticket-wallet').count(),0);assert.equal(await page.locator('#other').count(),1);assert.deepEqual(errors,[]);
  await page.close();console.log('PASS',width,'wallet QR live-format fixture only, DEMO/unverified/cancelled/used blocked, local banner/logo, context disposal, stale response, destination/age fail closed');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
