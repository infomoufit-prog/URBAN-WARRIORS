const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderManagedProfileHub}=await import('/js/modules/managed-profile-hub.js'),{closeModal}=await import('/js/ui/components.js');
state.session={id:'demo-fixture-account',scope:'kombax',rol:'kombax',nombre:'DEMO · cuenta aislada'};
Object.assign(window.UW_CONFIG.release.backendCapabilities,{federationAffiliations:true,federationRenewals:true,federationCompetitions:true,federationFinanceOffers:true,federationCoordination:true,federationFinanceWorkspace:true});
const all=['federation.federates.read','federation.licenses.read','federation.licenses.review','federation.licenses.approve','federation.clubs.read','federation.clubs.manage','federation.team.manage','federation.team.communications','federation.team.finance'];
const profiles=['f1','f2'].map((id,i)=>({id,tipo:'federacion',nombre_publico:i?'DEMO · Federación Sur':'DEMO · Federación Norte',estado:'activo',workflow_estado:'verified',verificacion_estado:'verificado',servicio_estado:'activa',disciplinas:['Boxeo','Kickboxing'],social_profile_id:'demo-social-'+id}));
const modules=['overview','public_profile','social','events','showcase','discover','resources','privacy_support','payments','organizer_events','profile_team'];
let permissions=new Set(all);
window.qa={calls:[],routes:[],mutations:[],permissions,archiveAllowed:true,financeAllowed:true,delay:false,wrong:false,workspaceWrong:false,closeModal,state};
repos.kombaxProfiles.workspace=async id=>({profile:profiles.find(p=>p.id===(window.qa.workspaceWrong?'f2':id)),capabilities:[],managers:[],modules});
repos.kombaxProfiles.workspaceSettings=async()=>profiles.map(p=>({profile_id:p.id,can_edit:true,can_archive:true}));
repos.kombaxProfiles.workspaceMediaUrl=async()=>null;
repos.kombaxProfiles.operationsAccess=async id=>({profile_id:id,type:'federacion',read_finance:window.qa.financeAllowed});
repos.payments.paymentMethodsStatus=async(type,id)=>{window.qa.calls.push(['paymentsStatus',type,id]);if(window.qa.delayPayment)await new Promise(r=>setTimeout(r,300));return {status:'not_configured',livemode:false,backend_pending:false};};
for(const method of ['connectOnboarding','paymentMethodToggle','terminalToggle','terminalCreateIntent','terminalWebFallback'])repos.payments[method]=async(...args)=>{window.qa.mutations.push([method,...args]);throw Error('Read-only fixture')};
repos.federationLicenses.federationContext=async id=>{
 if(window.qa.delay&&id==='f1')await new Promise(r=>setTimeout(r,200));
 const suffix=id==='f1'?'Norte':'Sur';
 return {profile:{id:window.qa.wrong?'f2':id,name:'DEMO · Federación '+suffix,verification:'verificado'},kpis:{federates_active:1,licenses_pending:0,licenses_expiring:null,clubs_active:1},
  licenses:[{id:'lic-'+id,holder_name:'DEMO Adulto '+suffix,club_id:'club-'+id,club_name:'DEMO Club '+suffix,discipline:'Boxeo',season:'2027',status:'active',license_number:'DEMO-'+id,expires_at:'2027-01-15',updated_at:'2026-12-24',shared_documents:0}],
  federates:[{holder_name:'DEMO Adulto '+suffix,club_names:['DEMO Club '+suffix],active_licenses:1,total_licenses:1}],clubs:[{club_id:'club-'+id,relationship_id:'relationship-'+id,club_name:'DEMO Club '+suffix,status:'active',federates:1}],team:[],invitations:[]};
};
backend.globalReadRpc=async(n,p)=>{
 window.qa.calls.push([n,p]);
 if(n==='app_kombax_federation_team_has_capability_v200')return window.qa.permissions.has(p.p_capability);
 if(n==='app_kx_profile_docs_allowed')return window.qa.archiveAllowed;
 if(n==='app_kx_profile_docs_list')return [{id:'demo-doc-'+p.p_profile_id,nombre:'DEMO Documento '+p.p_profile_id,estado:'vigente',category:'federativas',metadata:{},creado_en:'2026-12-24'}];
 if(n==='app_kx_org_finance_v1'){
  if(!window.qa.financeAllowed)throw Error('denied');
  return {profile_id:p.p_profile_id,profile_type:'federacion',name:'DEMO Federación',source:'manual_r120',can_write:false,total:0,offset:p.p_offset,limit:p.p_limit,totals:[],monthly:[],monthly_limited:[],breakdown:[],rows:[],categories:[],campaigns:[]};
 }
 return [];
};
backend.globalWriteRpc=async(n,p)=>{window.qa.mutations.push([n,p]);throw Error('Fixture is read-only');};
window.qa.render=id=>renderManagedProfileHub(id,{onBack:()=>window.qa.routes.push(['home']),onSocial:()=>window.qa.routes.push(['social',id]),onShowcase:(mode,pid)=>window.qa.routes.push(['showcase',mode,pid]),onEvents:()=>window.qa.routes.push(['events',id]),onDiscover:()=>window.qa.routes.push(['discover',id])});
await window.qa.render('f1');window.qaReady=true;
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:1100},locale:'es-ES',serviceWorkers:'block'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin);return r.abort('blockedbyclient');}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
  const primary=()=>page.locator('[data-fed-home-primary] button');
  const sideClick=async id=>{if(await page.locator('#kx-personal-menu').isVisible())await page.locator('#kx-personal-menu').click();const target=page.locator('.kx-personal-sidebar [data-module="'+id+'"]').first();for(const disclosure of await target.locator('xpath=ancestor::details').all())if(await disclosure.getAttribute('open')===null)await disclosure.locator('summary').first().click();await target.click();};
  const check=async()=>{assert.equal(await primary().count(),5);assert.deepEqual(await primary().evaluateAll(a=>a.map(x=>x.dataset.module)),['federation_admin','federates','licenses','affiliated_clubs','organization_finance']);assert.equal(await page.locator('.kx-managed-hub [data-module]').count(),5);assert.equal(await page.locator('[data-fed-home-more]').count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));};
  const goBack=async()=>{await page.locator('.kx-fed-top button').first().click();await page.waitForSelector('[data-fed-home-primary]');await check();};
  await check();assert.equal(await page.locator('[data-fed-home-summary] .metric strong').evaluateAll(a=>a.map(x=>x.textContent.trim())).then(a=>a.includes('0')&&a.includes('Sin datos aún')),true);
  assert.ok(await primary().evaluateAll(a=>a.every(b=>b.dataset.fedHomeStatus==='ready')));
  if(process.env.KOMBAX_FED_HOME_CAPTURES)await page.screenshot({path:path.join(process.env.KOMBAX_FED_HOME_CAPTURES,'DEMO-federacion-inicio-'+width+'.png'),fullPage:true});
  await primary().filter({hasText:'Administración federativa'}).click();await page.waitForSelector('.kx-fed-dashboard-hero');assert.deepEqual(await page.locator('[data-fed-phase]').evaluateAll(a=>a.map(x=>x.dataset.fedPhase)),['affiliations','renewals','competitions','finance','coord-inbox','statistics']);await goBack();
  await primary().filter({hasText:'Mis federados'}).click();await page.waitForSelector('[data-fed-panel="federates"]:not([hidden])');assert.match(await page.locator('#kx-fed-federate-results').innerText(),/DEMO Adulto Norte/);await goBack();
  await primary().filter({hasText:'Licencias'}).click();await page.waitForSelector('[data-fed-panel="licenses"]:not([hidden])');assert.equal(await page.locator('[data-fed-panel-phase="renewals"]').count(),1);await goBack();
  await primary().filter({hasText:'Clubes afiliados'}).click();await page.waitForSelector('[data-fed-panel="affiliated_clubs"]:not([hidden])');assert.match(await page.locator('#kx-fed-club-results').innerText(),/DEMO Club Norte/);assert.equal(await page.locator('[data-fed-panel-phase="affiliations"]').count(),1);assert.equal(await page.locator('[data-fed-panel-phase="coord-inbox"]').count(),1);await goBack();
  await primary().filter({hasText:'Finanzas de mi organización'}).click();await page.waitForSelector('.kx-brand-finance .kx-bf-records');assert.equal(await page.locator('[data-bf-new]').count(),0);await page.locator('[data-bf-back]').click();await page.waitForSelector('[data-fed-home-primary]');await check();
  for(const id of ['social','discover','showcase','seller_center','profile_archive','payments','assist_management','migration_guide','migration_preparation','account_licenses','identity_admin','profile_team','privacy_support'])assert.equal(await page.locator('.kx-personal-sidebar [data-module="'+id+'"]').count(),1,id);
  await sideClick('social');await sideClick('discover');await sideClick('showcase');assert.deepEqual(await page.evaluate(()=>window.qa.routes.slice(-3)),[['social','f1'],['discover','f1'],['showcase','explore','f1']]);
  await sideClick('profile_archive');await page.waitForSelector('.kx-fed-archive-view [data-doc-card]');assert.match(await page.locator('#entity-doc-results').innerText(),/DEMO Documento f1/);await page.locator('[data-fed-archive-back]').click();await page.waitForSelector('[data-fed-home-primary]');await check();
  await sideClick('payments');await page.locator('.kx-payments-modal [data-kx-payments-center]').waitFor();assert.match(await page.locator('.kx-payments-modal [data-kx-payments-center] h2').innerText(),/Cobros y Stripe/);assert.deepEqual(await page.evaluate(()=>window.qa.calls.filter(x=>x[0]==='paymentsStatus')),[['paymentsStatus','federation','f1']]);await page.evaluate(()=>window.qa.closeModal());await check();
  // Read returns after switching identity: discard old modal; an old toggle
  // must not issue its mutation, even if its status request was already sent.
  await page.evaluate(()=>window.qa.delayPayment=true);await sideClick('payments');await page.evaluate(()=>window.qa.render('f2'));await page.waitForTimeout(400);assert.equal(await page.locator('.kx-payments-modal').count(),0);
  await page.evaluate(async()=>{window.qa.delayPayment=false;await window.qa.render('f1');});await sideClick('payments');await page.locator('.kx-payments-modal').waitFor();
  await page.evaluate(()=>{window.qa.delayPayment=true;window.qa.stalePaymentButton=document.querySelector('[data-kx-connect]');});await page.locator('.kx-payments-modal [data-kx-payment-toggle="card"]').click();
  await page.evaluate(()=>window.qa.render('f2'));await page.waitForTimeout(400);assert.equal(await page.locator('.kx-payments-modal').count(),0);await page.evaluate(()=>window.qa.stalePaymentButton.click());assert.deepEqual(await page.evaluate(()=>window.qa.mutations),[]);
  await page.evaluate(async()=>{window.qa.delayPayment=false;await window.qa.render('f1');});await check();
  // Revocation after home load must block exact destination, not silently choose another tab.
  await page.evaluate(()=>window.qa.permissions.delete('federation.licenses.read'));await primary().filter({hasText:'Licencias'}).click();await page.waitForSelector('[data-fed-denied-focus]');assert.equal(await page.locator('#kx-fed-licenses').count(),0);await goBack();
  assert.equal(await primary().filter({hasText:'Licencias'}).getAttribute('data-fed-home-status'),'denied');await primary().filter({hasText:'Licencias'}).click();await page.waitForSelector('.kx-module-preview');await page.evaluate(()=>window.qa.closeModal());
  await page.evaluate(()=>{window.qa.archiveAllowed=false});await sideClick('profile_archive');await page.waitForSelector('.kx-module-preview');assert.equal(await page.locator('#entity-doc-results').count(),0);await page.evaluate(()=>window.qa.closeModal());
  await page.evaluate(async()=>{window.qa.financeAllowed=false;await window.qa.render('f1');});assert.equal(await primary().filter({hasText:'Finanzas de mi organización'}).getAttribute('data-fed-home-status'),'denied');
  // Delay in old identity may never overwrite new identity.
  await page.evaluate(async()=>{window.qa.delay=true;const pending=window.qa.render('f1');await window.qa.render('f2');await pending;});assert.match(await page.locator('.kx-managed-hero h1').innerText(),/Federación Sur/);assert.doesNotMatch(await page.locator('.kx-managed-hero h1').innerText(),/Norte/);
  const before=await page.evaluate(()=>window.qa.calls.length);
  await page.evaluate(async()=>{window.qa.workspaceWrong=true;await window.qa.render('f1');});assert.equal(await page.locator('[data-fed-home-primary]').count(),0);assert.equal(await page.evaluate(()=>window.qa.calls.length),before);
  assert.deepEqual(await page.evaluate(()=>window.qa.mutations),[]);assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,'five routes, sidebar only, zero/unknown, direct destination and return, revocation, exact profile; fixture, no real writes; blocked external origins',new Set(external).size);
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
