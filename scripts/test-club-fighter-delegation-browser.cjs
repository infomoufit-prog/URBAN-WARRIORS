const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const width of [360,390,430,768,1280]){
 const page=await browser.newPage({viewport:{width,height:1000},locale:'es-ES',serviceWorkers:'block'});let external=0;
 const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="mount"></main><p>DEMO · FIXTURE QA</p></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
 await page.goto('http://127.0.0.1:4189/');

 await page.evaluate(async()=>{
 const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{openClubFighterDrafts,openClubFighterPublication,openClubFighterDelegation}=await import('/js/modules/sport-card-organizations.js');
 const {clubCardOnboardingFields,mountClubCardOnboardingNotice}=await import('/js/ui/club-card-onboarding.js'),{clubCardOnboardingArgs}=await import('/js/core/club-card-onboarding.js'),{openForm,closeModal}=await import('/js/ui/components.js');
 const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');state.session={id:id(4),scope:'club',rol:'direccion',club_id:id(1)};
 window.UW_CONFIG.release.backendCapabilities.clubFighterDelegation20220=true;window.UW_CONFIG.release.backendCapabilities.clubFighterDelegationWithdrawals20220=true;
 let active=false,writes=[];const version='club-directory-delegation-v1-20261226';
 backend.globalReadRpc=async n=>n==='kx_club_fighter_roster_v1'?[{id:id(2),display_name:'DEMO nombre',status:'none',eligibility:'eligible',can_propose:true},{id:id(3),display_name:'DEMO menor',status:'none',eligibility:'minor',can_propose:false}]:n==='kx_club_fighter_manager_grant_v1'?{active,eligible:true,ready:true,id:id(9),revision:3,name:'DEMO nombre',level:'amateur',disciplines:['Boxeo'],weight:70}:n==='kx_club_fighter_documents_v1'?[{id:id(8),kind:'autorizacion',date:'2026-12-26'}]:n==='kx_club_fighter_grants_mine_v1'?{version,clubs:[{club_id:id(1),socio_id:id(2),club_name:'DEMO club'}],grants:active?[{id:id(9),active:true,club_name:'DEMO club'}]:[]}:null;
 backend.globalWriteRpc=async(n,a)=>{writes.push({n,a});if(n==='kx_club_fighter_attest_v1'||n==='kx_club_fighter_external_attest_v1'||n==='kx_club_fighter_grant_v1'){active=true;return id(9);}if(n==='kx_club_fighter_publish_v1')return {published:true};if(n==='kx_club_fighter_revoke_v1'){active=false;return true;}return false;};
 window.qa={writes,reset(){closeModal();active=false;writes.length=0;},async manager(){closeModal();state.session={id:id(4),scope:'club',rol:'direccion',club_id:id(1)};await openClubFighterPublication(id(1),id(2));},async holder(off=false){closeModal();state.session={id:id(7),scope:'kombax',rol:'kombax'};window.UW_CONFIG.release.backendCapabilities.clubFighterDelegation20220=!off;await openClubFighterDelegation();},onboarding(mode='adult'){closeModal();window.UW_CONFIG.release.backendCapabilities.clubFighterDelegation20220=true;const info={mode,canChoose:true,notice_version:'DEMO-v1',policy_version:'DEMO-card-v1',notice_text:'DEMO',policy_text:'DEMO',club_privacy:{id:id(3),version:'DEMO',digest:'a'.repeat(64)}};const f=openForm({title:'DEMO',fields:clubCardOnboardingFields(info),onSubmit:async v=>{writes.push({n:'invitation',a:clubCardOnboardingArgs(info,v)});}});mountClubCardOnboardingNotice(f.form,info,()=>{});}};
 await openClubFighterDrafts(id(1));
 });
 assert.equal(await page.locator('[data-fighter-publication]').count(),1,'underage row has no public CTA');
 assert.equal(await page.locator('[data-fighter-publication]').textContent(),'Guardar y publicar en Descubrir');
 await page.locator('[data-fighter-publication]').click();
 let modal=page.locator('#modal-form');await modal.waitFor();
 await modal.getByRole('button',{name:'Acreditar documento externo sin subirlo'}).click();await modal.locator('[name=reference]').waitFor();
 assert.equal(await modal.locator('[name=confirm]').isChecked(),false);assert.equal(await modal.locator('[name=reference]').inputValue(),'');
 await modal.getByRole('button',{name:'Generar referencia'}).click();assert.match(await modal.locator('[name=reference]').inputValue(),/^[a-f0-9-]{36}$/i);
 await modal.locator('[name=signed]').fill('2026-12-26');await modal.locator('#modal-submit').click();assert.equal((await page.evaluate(()=>window.qa.writes)).length,0);
 await modal.locator('[name=confirm]').check();await modal.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.writes.length===1);await modal.waitFor({state:'detached'});
 assert.equal((await page.evaluate(()=>window.qa.writes))[0].n,'kx_club_fighter_external_attest_v1');assert.equal((await page.evaluate(()=>window.qa.writes))[0].a.p_until,null);
 await page.evaluate(async()=>{window.qa.reset();await window.qa.manager();});await modal.waitFor();assert.equal(await modal.locator('[name=confirm]').isChecked(),false);await modal.locator('[name=document]').selectOption('10000000-0000-4000-8000-000000000008');
 await modal.locator('#modal-submit').click();assert.equal((await page.evaluate(()=>window.qa.writes)).length,0);
 await modal.locator('[name=confirm]').check();await modal.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.writes.length===1);await modal.waitFor({state:'detached'});
 await page.evaluate(()=>window.qa.manager());assert.equal(await modal.locator('#modal-submit').textContent(),'Guardar y publicar en Descubrir');await modal.locator('[name=name]').fill('DEMO editado');assert.equal(await modal.locator('[name=weight]').inputValue(),'70');await modal.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.writes.length===2);await modal.waitFor({state:'detached'});
 assert.equal((await page.evaluate(()=>window.qa.writes))[1].a.p_revision,3);
 await page.evaluate(()=>window.qa.holder(true));await page.getByRole('button',{name:'Retirar autorización'}).click();await modal.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.writes.length===3);await modal.waitFor({state:'detached'});
 await page.evaluate(()=>window.qa.onboarding('adult'));await modal.locator('[name=noticeRead]').check();assert.equal(await modal.locator('[name=directoryAllow]').isChecked(),false);await modal.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.writes.length===4);assert.equal((await page.evaluate(()=>window.qa.writes))[3].a.p_directory_authorize,false);await modal.waitFor({state:'detached'});
 await page.evaluate(()=>window.qa.onboarding('adult'));await modal.locator('[name=noticeRead]').check();await modal.locator('[name=directoryAllow]').check();await modal.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.writes.length===5);assert.equal((await page.evaluate(()=>window.qa.writes))[4].a.p_directory_authorize,true);assert.equal((await page.evaluate(()=>window.qa.writes))[4].a.p_authorize,false);await modal.waitFor({state:'detached'});
 await page.evaluate(()=>window.qa.onboarding('guardian'));assert.equal(await modal.locator('[name=directoryAllow]').count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.equal(external,0);
 console.log('PASS',width,'document attestation unchecked, grant+revision+weight exact, independent withdrawal, invitation opt-in separate and optional, guardian no publication');await page.close();
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
