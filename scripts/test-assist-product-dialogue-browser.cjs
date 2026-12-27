const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height] of [[360,800],[390,844],[430,900],[768,1024],[1280,900]]){
 const page=await browser.newPage({viewport:{width,height},locale:'es-ES'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.hostname);return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<main id="app"><div id="main-view"><button id="native-page">Native page</button></div></main>'});
 if(u.pathname==='/rest/v1/rpc/tiene_rol_club'){A.equal(r.request().headers().authorization,'Bearer fixture-token');return r.fulfill({contentType:'application/json',body:'true'});}
 if(/^\/rest\/v1\/(disciplinas|grupos|tarifas)$/.test(u.pathname))return r.fulfill({contentType:'application/json',body:'[]'});
 if(u.pathname.startsWith('/rest/v1/')){external.push(u.pathname);return r.abort();}
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({status:200,path:f});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{client,backend}=await import('/js/core/backend.js'),{setLocale}=await import('/js/i18n/index.js');setLocale('es',{persist:false});const {installUsageHelp}=await import('/js/ui/usage-help.js');const actor='11111111-1111-4111-8111-111111111111',club='22222222-2222-4222-8222-222222222222';state.route='home';state.session={id:actor,club_id:club,rol:'direccion',active_club_role:'direccion',scope:'club',club:{nombre:'Club test'}};client.url=location.origin;client.key='fixture-key';client.session={user:{id:actor},access_token:'fixture-token'};client.fresh=async()=>{};
 window.qa={state,actor,club,reads:[],writes:[],tickets:[],chats:[],resume:[],chargeReads:[],routes:[],paid:true};window.addEventListener('kx-club-route',e=>qa.routes.push(e.detail.route));
 Object.assign(repos.customerOps,{usageHelpStatus:async()=>({audience:{userId:actor,kind:'club',type:'club',role:state.session.rol,paid:qa.paid,premium:qa.paid,verified:true}}),freeHelpStatus:async()=>({}),guideAccess:async()=>({allowed:true}),managementRead:async(ref,kind,period)=>{qa.reads.push({ref,kind,period});return {ok:true,tenant_ref:ref,user_id:actor,query_kind:kind,provider_used:false,data:{people:{active_members:5,active_groups:2}},sources:[{label:'Personas',as_of:'2026-12-27'}]};},managementResume:async(ref,token)=>{qa.resume.push({ref,token});return {ok:true,tenant_ref:ref,user_id:actor,role:state.session.rol,ticket_id:'KX-OWN'};},managementStatus:async(ref,ticket=null)=>({ok:true,management:'20231',user_id:actor,tenant_ref:ref,ai_configured:true,management_allowed:true,management_can_create:true,management_can_continue:Boolean(ticket),ticket_id:ticket}),dashboard:async()=>({assistance:{remaining:5}}),aiCredits:async ref=>({tenant_ref:ref,available:50,plan_total:100,trial:false}),createTicket:async p=>{qa.tickets.push(p);return {ticket_id:'KX-OWN'}},chat:async(...a)=>{qa.chats.push({args:a.slice(0,5),token:a[5]?.resume_token});if(qa.stale)throw Object.assign(Error('resume_stale'),{status:409});return {ok:true,ticket_id:'KX-OWN',resume_token:'opaque-signed-fixture-token-20232',message:'Análisis sintético',sources:[{label:'Finanzas',as_of:'2026-12-27'}]};}});
 backend.globalReadRpc=async(n,a)=>{if(n!=='app_kx_assist_charge_read_v1')throw Error('unexpected RPC '+n);qa.chargeReads.push(a);return {club_id:club,status:'ok',kind:a.p_kind,order:a.p_order,year:a.p_year,limit:a.p_limit,total:18,rows:[{id:'33333333-3333-4333-8333-333333333333',kind:'quota',concept:'Cuota DEMO de diciembre',amount_minor:3000,state:'pagada',created_at:'2026-12-01T10:00:00Z',reference:'33333333-3333-4333-8333-333333333333',demo:true}]};};
 repos.communications.save=async payload=>{qa.writes.push(payload);return {id:'33333333-3333-4333-8333-333333333333',club_id:club};};
 installUsageHelp({clubRoutes:()=>['communications','members','finance','migrations','plans-services']});});
 await page.locator('.kx-usage-help-launcher').click();await page.waitForSelector('#kx-help-question');
 const panel=page.locator('#kx-usage-help-panel'),thread=page.locator('.kx-help-thread');
 const ask=async text=>{await page.locator('#kx-help-question').fill(text);await page.locator('[data-help-composer] button[type=submit]').click();await page.waitForFunction(()=>!document.querySelector('[data-help-composer] button[type=submit]').disabled);};
 await page.evaluate(async()=>{const {repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js');const old=backend.globalReadRpc,provider='33333333-3333-4333-8333-333333333333',cat='44444444-4444-4444-8444-444444444444';window.qa.productWrites=0;window.qa.productUpload=0;backend.globalReadRpc=async(n,a)=>n==='app_kx_assist_club_showcase_provider_v1'?{id:provider,club_id:qa.club,sujeto_tipo:'club',estado:'publicada',verificada:true,nombre:'Club autorizado'}:old(n,a);Object.assign(repos.kombaxShowcase,{categories:async()=>[{id:cat,nombre:'Material',slug:'material'}],saveItem:async()=>{qa.productWrites++;throw Error('must not save on review')},uploadImage:async()=>{qa.productUpload++;throw Error('must not upload before confirm')}});});
 await ask('Crea un producto');
 const latest=()=>thread.locator('.kx-help-message.assistant').last();
 A.match(await latest().innerText(),/Nombre/);
 const photo=await page.evaluate(async()=>{const canvas=document.createElement('canvas');canvas.width=2;canvas.height=3;canvas.getContext('2d').fillRect(0,0,2,3);const b=await new Promise(r=>canvas.toBlob(r,'image/jpeg'));return [...new Uint8Array(await b.arrayBuffer())];});
 await page.locator('[data-help-files]').setInputFiles({name:'guante.jpg',mimeType:'image/jpeg',buffer:Buffer.from(photo)});
 await page.waitForFunction(()=>document.querySelector('[data-help-file-list]')?.textContent.includes('guante.jpg'));
 await ask('adjunta esta foto');A.match(await latest().innerText(),/Nombre/);
 await ask('Guantes de prueba');A.match(await latest().innerText(),/Resumen/);
 await ask('Guantes de entrenamiento');A.match(await latest().innerText(),/Descripción/);
 await ask('Cuero sintético');A.match(await latest().innerText(),/Categoría/);
 await ask('La categoría Material');A.match(await latest().innerText(),/Modalidad prevista/);
 await ask('quiero vender');A.match(await latest().innerText(),/Precio orientativo/);
 await ask('25 euros');
 await page.getByRole('button',{name:'Confirmar y guardar borrador'}).waitFor();
 const form=page.locator('.kx-assist-product-form');A.match(await form.locator('.kx-assist-product-preview').innerText(),/Guantes de prueba/);A.match(await form.locator('.kx-assist-product-preview').innerText(),/25,00/);A.equal(await form.locator('details').getAttribute('open'),null);A.equal(await form.locator('.kx-assist-product-previews img').count(),1);
 A.equal(await page.evaluate(()=>qa.productWrites+qa.productUpload),0);A.equal(await page.evaluate(()=>qa.chats.length),0);
 await page.locator('[data-help-new]').click();
 await ask('Crea un producto llamado Guantes Elite; resumen: Guantes; descripción: Cuero sintético; categoría: Material; tipo: Boxeo; modalidad: venta; precio: 39,90');
 await page.getByRole('button',{name:'Confirmar y guardar borrador'}).waitFor();
 A.match(await page.locator('.kx-assist-product-preview').innerText(),/Guantes Elite/);A.match(await page.locator('.kx-assist-product-preview').innerText(),/39,90/);
 A.equal(await page.evaluate(()=>qa.productWrites+qa.productUpload),0);A.equal(await page.evaluate(()=>qa.chats.length),0);
 await page.locator('[data-help-new]').click();await ask('Crea un producto llamado Escudo; resumen: Escudo; descripción: Material sólido; categoría: Material; modalidad: escaparate');await page.getByRole('button',{name:'Confirmar y guardar borrador'}).waitFor();A.match(await page.locator('.kx-assist-product-preview').innerText(),/Escudo/);A.equal(await page.evaluate(()=>qa.productWrites+qa.productUpload),0);A.equal(await page.evaluate(()=>qa.chats.length),0);
 A.deepEqual(errors,[]);A.deepEqual(external,[]);A.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));console.log('PASS',width,'all product fields dialogue, full prefill no repeated questions, editable review, no write/upload/provider');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
