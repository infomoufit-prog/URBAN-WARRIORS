// Actual seller dashboard and buyer history, local fixtures; no real contact or payment.
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../web'),styles=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g)||[]).join('');
const fixture=`
window.UW_CONFIG={supabase:{url:location.origin+'/auth-fixture',anonKey:'qa-only'},release:{backendCapabilities:{}}};
const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{renderMyShowcase,renderShowcase}=await import('/js/modules/showcase.js');
const {backend,client}=await import('/js/core/backend.js');
const brand={id:'fixture-seller',nombre:'Vendedor de prueba',sujeto_tipo:'club',limite_visible:15};
state.session={id:'fixture-account',club_id:'fixture-club',scope:'club',rol:'direccion'};
client.session={user:{id:state.session.id},access_token:'fixture-no-network',expires_at:Math.floor(Date.now()/1000)+3600};client.fresh=async()=>client.session;
window.qa={reads:[],writes:[],renderMyShowcase,renderShowcase,state};
const read=async id=>{if(id!==brand.id)throw Error('wrong provider');qa.reads.push(id);return {provider:{name:brand.nombre,type:'club',subject_type:'club',subject_id:'fixture-club'},checks:{identity_verified:true,seller_verified:false,policies_accepted:false,stripe_ready:false},application:{},policies:[],seller_account:{active:false},commercial_access:{commerce_allowed:false,checkout_available:false,plan_code:'club'}}};
repos.marketplace.sellerCenter=read;repos.payments.paymentMethodsStatus=async()=>({backend_pending:true,livemode:null});
repos.kombaxShowcase.providerInquiries=async id=>{if(id!==brand.id)throw Error('wrong provider');qa.reads.push('inquiries');return []};
repos.kombaxShowcase.myBrands=async()=>[brand];repos.kombaxShowcase.myItems=async()=>[];repos.kombaxShowcase.categories=async()=>[];repos.kombaxShowcase.sellerDashboard=async()=>({});repos.kombaxShowcase.capacity=async()=>({total_limit:15});repos.kombaxShowcase.analytics=async()=>null;repos.commercial.context=async()=>({});
repos.kombaxShowcase.list=async()=>[];backend.publicRpc=async()=>[];repos.payments.myOrders=async()=>[];repos.marketplace.buyerTrust=async()=>null;
for(const method of ['sellerApplication','acceptSellerPolicy'])repos.marketplace[method]=async()=>{qa.writes.push(method);throw Error('no real writes')};repos.commercial.requestActivation=async()=>{qa.writes.push('activation');throw Error('no real writes')};
await renderMyShowcase();window.qaReady=true;
`;
const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'<body><main id="main-view"></main><script type="module" src="/fixture.js"></script></body></html>';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html'};
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height] of [[360,800],[390,844],[844,390],[768,1024],[1280,900]]){
  const page=await browser.newPage({viewport:{width,height},locale:'es-ES',serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'||r.request().method()!=='GET')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});if(u.pathname==='/fixture.js')return r.fulfill({contentType:'text/javascript',body:fixture});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
  assert.equal(await page.locator('[data-verification-count]').innerText(),'1/4');
  const inquiry=page.locator('[data-seller-tool="inquiries"]');assert.equal(await inquiry.getAttribute('data-lock-reason'),null);await inquiry.click();await page.getByText('Sin solicitudes pendientes').waitFor();assert.ok((await page.evaluate(()=>qa.reads)).includes('inquiries'));await page.locator('#modal-close').click();
  const next=page.locator('[data-kx-seller-open-center="application"]');await next.click();await page.locator('.kx-seller-center-modal').waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'seller-application-edit');assert.equal(await page.locator('#modal-form').count(),0);assert.equal(await page.locator('.kx-seller-center-modal [data-verification-count]').innerText(),'1/4');
  await page.locator('#seller-application-edit').click();await page.locator('#modal-form').waitFor();assert.equal(await page.locator('#modal-submit').innerText(),'Enviar solicitud');assert.equal(await page.evaluate(()=>qa.writes.length),0);
  await page.evaluate(async()=>{const {closeModal}=await import('/js/ui/components.js');closeModal();closeModal();});
  await page.locator('[data-showcase-nav="orders"]').click();await page.locator('.kx-seller-center-modal').waitFor();assert.equal(await page.locator('.kx-seller-center-modal [data-verification-count]').innerText(),'1/4');await page.locator('#modal-close').click();
  await page.evaluate(()=>qa.renderShowcase());await page.locator('#showcase-orders').click();await page.getByText('Los productos DEMO son solo escaparate de prueba:',{exact:false}).waitFor();assert.equal(await page.locator('.showcase-order-card').count(),0);
  assert.deepEqual(await page.evaluate(()=>qa.writes),[]);assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,height,'1/4 next step, real application form no submission, locked orders routes to seller verification, DEMO order notice');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
