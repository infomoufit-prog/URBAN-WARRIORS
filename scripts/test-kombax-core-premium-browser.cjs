const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),styles=fs.readFileSync(path.join(root,'web/index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [390,768,1280]){
  const page=await browser.newPage({viewport:{width,height:900},locale:'es-ES',serviceWorkers:'block'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.fulfill({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div></body></html>'});const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
   const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend,client}=await import('/js/core/backend.js');
   const {renderDirectProfileHub}=await import('/js/modules/gateway.js'),{renderManagedProfileHub}=await import('/js/modules/managed-profile-hub.js');
   state.session={id:'qa-account',scope:'kombax',rol:'kombax',nombre:'Cuenta QA',email:'qa@example.invalid'};
   const profiles=['competidor','profesional','marca','federacion','media','espectador'].map(tipo=>({id:'qa-'+tipo,tipo,nombre_publico:'QA '+tipo,estado:'activo',workflow_estado:'approved',verificacion_estado:'verificado',servicio_estado:'activa',disciplinas:[],social_profile_id:'social-'+tipo}));
   const club={club_id:'qa-club',slug:'qa-club',nombre_publico:'Club QA',activo:true};
   backend.accountClubs=async()=>[{club_id:'qa-club',club:{id:'qa-club',slug:'qa-club',nombre:'Club QA',activo:true},roles:['direccion','familia','alumno']},{club_id:'qa-other',club:{id:'qa-other',slug:'qa-other',nombre:'Segundo Club',activo:true},roles:['monitor','familia']}];
   repos.kombaxProfiles.mine=async()=>profiles;repos.kombaxProfiles.applications=async()=>[];repos.kombaxProfiles.clubs=async()=>[club];repos.kombaxProfiles.workspaceSettings=async()=>profiles.map(p=>({profile_id:p.id,can_edit:true,can_archive:true}));
   repos.kombaxSocial.myProfiles=async()=>[];repos.kombaxIdentity.memberPublicProfile=async()=>({});repos.kombaxMemberships.active=async()=>[{club_id:'qa-club',club_slug:'qa-club',club_nombre:'Club QA',socio_id:'child',alumno_nombre:'Menor QA',modo:'tutor',estado:'activo'},{club_id:'qa-other',club_slug:'qa-other',club_nombre:'Segundo Club',socio_id:'other-child',alumno_nombre:'Otro menor QA',modo:'tutor',estado:'activo'}];repos.kombaxMemberships.myLinkRequests=async()=>[];repos.federationLicenses.pendingInvitations=async()=>[];
   repos.commercial.context=async(type,id)=>({subject_type:type,subject_id:id,plan_code:id==='qa-club'?'club':null,pending_plan_requests:[],commerce_active:false});repos.kombaxProfiles.capabilities=async()=>[];backend.globalReadRpc=async(name,args)=>name==='app_kombax_federation_team_has_capability_v200'&&args?.p_federation_profile_id==='qa-federacion'?true:[];
   repos.kombaxProfiles.workspace=async id=>({profile:profiles.find(p=>p.id===id),capabilities:[{clave:'showcase.read'},{clave:'events.public.read'},{clave:'profile.self.read'},{clave:'social.read'}],managers:[],modules:['overview','public_profile','social','events','showcase','privacy_support','resources']});
   repos.payments.paymentMethodsStatus=async()=>null;repos.brandBusiness.workspace=async()=>({analytics:{campaigns_total:0,campaigns_active:0,proposals_total:0,proposals_pending:0}});repos.federationLicenses.federationContext=async id=>({profile:{id},kpis:{federates_active:0,licenses_pending:0,licenses_expiring:0,clubs_active:0}});repos.kombaxProfiles.professionalWorkspace=async()=>({clients:[],sessions:[],credentials:[]});
   window.qa={state,profiles,renderDirectProfileHub,renderManagedProfileHub,route:[]};
   await renderDirectProfileHub({onBack:()=>{}});
  });
  await page.waitForSelector('.kx-space-overview');assert.equal(await page.locator('.kx-hub-header').isVisible(),false);assert.equal(await page.locator('.kx-space-overview').count(),1);assert.equal(await page.locator('.kx-account-panel').count(),5);assert.equal(await page.locator('.kx-account-panel[open]').count(),0);assert.equal(await page.locator('.kx-space-group-compact[open]').count(),1);assert.equal(await page.locator('.kx-space-group-compact[open] [aria-current="true"]').count(),1);if(process.env.KOMBAX_QA_SCREENSHOTS)await page.screenshot({path:path.join(process.env.KOMBAX_QA_SCREENSHOTS,`account-${width}-initial.png`),fullPage:true});assert.ok(await page.locator('[data-kx-membership-socio]').count()===2);await page.waitForSelector('[data-kx-identity-services]',{state:'attached'});
  const noOverflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  await noOverflow();
  await page.locator('[data-kx-space-manage]').click();assert.equal(await page.locator('.kx-space-overview').isVisible(),false);
  await page.locator('[data-account-panel="billing"] summary').first().click();assert.equal(await page.locator('.kx-account-panel[open]').count(),1);await page.locator('[data-account-panel="identities"] summary').first().click();assert.equal(await page.locator('.kx-account-panel[open]').count(),1);assert.equal(await page.locator('[data-kx-membership-socio]').count(),2);await page.locator('[data-account-panel="billing"] summary').first().click();
  const serviceDetails=page.locator('.kx-identity-service-details');if(await serviceDetails.getAttribute('open')===null)await serviceDetails.locator('summary').click();
  await page.locator('[data-service-check="0"]').click();await page.waitForFunction(()=>document.querySelector('[data-service-status="0"]')?.textContent.includes('club'));
  if(process.env.KOMBAX_QA_SCREENSHOTS)await page.screenshot({path:path.join(process.env.KOMBAX_QA_SCREENSHOTS,`account-${width}.png`),fullPage:true});
  if(width<821){await page.locator('#kx-personal-menu').click();assert.equal(await page.locator('#kx-personal-menu').getAttribute('aria-expanded'),'true');await page.keyboard.press('Escape');assert.equal(await page.locator('#kx-personal-menu').getAttribute('aria-expanded'),'false');}
  for(const type of ['competidor','profesional','marca','federacion','media','espectador']){
   await page.evaluate(async type=>{window.qa.route=[];await window.qa.renderManagedProfileHub('qa-'+type,{onBack:()=>{},onSocial:()=>window.qa.route.push('social'),onShowcase:()=>window.qa.route.push('showcase'),onEvents:()=>window.qa.route.push('events'),onProfessionalOps:()=>{}})},type);
   await page.waitForSelector(`.kx-managed-hub[data-profile-type="${type}"]`);await noOverflow();
   if(width<821)await page.locator('#kx-personal-menu').click();
   const nav=page.locator('#kx-personal-sidebar');assert.equal(await nav.locator('[data-kx-workspace-select]').count(),1);assert.equal(await nav.locator('[data-module="identity_profile"]').count(),1);assert.equal(await nav.locator('[data-kx-open-messaging]').count(),1);assert.equal(await nav.locator('[data-module="public_profile"],[data-kx-personal-nav="workspace"]').count(),0);assert.equal(await page.locator('[data-kx-account-header]').count(),1);
   await nav.locator('[data-module="identity_profile"]').click();await page.waitForSelector('.kx-identity-profile-panel');assert.match(await page.locator('.kx-identity-profile-panel').innerText(),/QA|KOMBAX/i);await page.evaluate(async()=>{const {closeModal}=await import('/js/ui/components.js');closeModal()});
   if(width<821)await page.locator('#kx-personal-menu').click();
   for(const kind of ['events','showcase']){const detail=nav.locator(`details.${kind}-product-nav`);if(await detail.count())await detail.locator('summary').click();}
   const metrics=await nav.evaluate(n=>({client:n.clientWidth,scroll:n.scrollWidth,buttons:[...n.querySelectorAll('button,summary')].filter(e=>e.getClientRects().length).map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,scroll:e.scrollWidth,client:e.clientWidth,label:e.textContent.trim().slice(0,40)}))}));
   assert.ok(metrics.scroll<=metrics.client+2,JSON.stringify({width,type,metrics}));assert.ok(metrics.buttons.every(b=>b.w>0&&b.h>=30),JSON.stringify({width,type,metrics}));
   if(type==='competidor'&&process.env.KOMBAX_QA_SCREENSHOTS)await page.screenshot({path:path.join(process.env.KOMBAX_QA_SCREENSHOTS,`premium-${width}.png`),fullPage:true});
   await nav.locator('[data-module="social"]').click();assert.deepEqual(await page.evaluate(()=>window.qa.route),['social']);
   await noOverflow();console.log('PASS',width,type,'contextual profile, workspace selector, messaging, accordions, routes, no overflow');
  }
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
