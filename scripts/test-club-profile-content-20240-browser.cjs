const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,430,768,844,1280]){
 const page=await browser.newPage({viewport:{width,height:width===844?390:1170},locale:'es-ES',serviceWorkers:'block'});let network=0;
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){network++;return r.fulfill({status:200,contentType:'application/json',body:'[]'});}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderClubStaffProfile,renderClubKombaxHub}=await import('/js/modules/club-kombax-hub.js'),{openSportId}=await import('/js/ui/sport-id.js'),{sportIdContextOptions}=await import('/js/core/sport-id-model.js'),{closeModal}=await import('/js/ui/components.js');
  const id='00000000-0000-4000-8000-000000000001',token='00000000-0000-4000-8000-000000000002',profile={id:'00000000-0000-4000-8000-000000000003',tipo:'competidor',estado:'activo',verificacion_estado:'verificado',nombre_publico:'QA Competitor'},org={id:'00000000-0000-4000-8000-000000000004',tipo:'marca',estado:'activo',nombre_publico:'QA Organization'};
  state.session={id,club_id:org.id,club:{id:org.id,nombre:'QA Club'},scope:'club',rol:'direccion',nombre:'QA Account',apellidos:'Person'};
  repos.clubPublic.one=async()=>({nombre_publico:'QA Club'});repos.clubPublic.album=async()=>[];repos.kombaxSocial.myProfiles=async()=>[];
  repos.kombaxProfiles.mine=async()=>[org,profile];repos.kombaxMemberships.active=async()=>[];
  let card=null;window.actions=[];window.sidEligible=true;backend.globalReadRpc=async n=>n==='kx_sport_id_mine_v1'?card:n==='kx_sport_id_eligibility_v1'?{can_request:window.sidEligible,reason:window.sidEligible?null:'identity',profiles:window.sidEligible?[profile]:[]}:null;
  backend.globalWriteRpc=async(n,p)=>{window.actions.push([n,p]);if(n!=='kx_sport_id_request_v1')throw Error(n);return card={id,token,profile_id:p.p_profile,role:p.p_role,tier:'sport',requested_tier:p.p_tier,name:p.p_profile?profile.nombre_publico:'QA Account Person',discipline:p.p_discipline,club:p.p_club,federation:p.p_federation,share_name:p.p_share_name,show_badge:false,state:'active',expires_at:'2099-01-01',updated_at:'2026-01-01'};};
  window.qa={state,openSportId,sportIdContextOptions,closeModal,org,profile,renderClubStaffProfile};
  await renderClubKombaxHub();
 });
 assert.equal(await page.locator('[data-kx-hub="personal-sport-id"]').count(),1);assert.equal(await page.locator('.kx-hub-grid .kx-hub-card').first().locator('[data-kx-hub="personal-sport-id"]').count(),1);

 const ids=await page.locator('[data-kx-hub]').evaluateAll(es=>es.map(e=>e.dataset.kxHub));
 assert.equal(ids.length,18); assert.equal(new Set(ids).size,18);
 assert.deepEqual(await page.locator('[data-kx-profile-primary] [data-kx-hub]').evaluateAll(es=>es.map(e=>e.dataset.kxHub)),['personal-sport-id','public','album','personal']);
 assert.equal(await page.locator('.kx-profile-secondary[open]').count(),0);
 assert.equal(await page.locator('[data-kx-hub]:visible').count(),4);
 const before=await page.locator('.kx-club-hub').boundingBox();
 await page.locator('.kx-profile-secondary summary').first().click();
 assert.equal(await page.locator('[data-kx-hub]:visible').count(),14);
 assert.equal(await page.locator('[data-kx-hub="permissions"]').isVisible(),true);
 assert.ok((await page.locator('.kx-club-hub').boundingBox()).height>before.height);
 assert.equal(await page.locator('[data-kx-hub="showcase"]').isVisible(),true);
 await page.locator('.kx-profile-secondary summary').last().click();
 assert.equal(await page.locator('[data-kx-hub]:visible').count(),18);
 assert.equal(await page.locator('[data-kx-hub="security"]').isVisible(),true);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.locator('.kx-profile-secondary summary').last().click();
 await page.locator('.kx-profile-secondary summary').first().click();
  await page.locator('[data-kx-hub="personal-sport-id"]').click();
 const role=page.locator('select[name="role"]');await role.waitFor();assert.equal(await role.inputValue(),'manager');assert.equal(await role.locator('option').count(),9);
 assert.equal(await page.locator('select[name="profile"] option').count(),2);assert.equal(await page.locator('select[name="profile"]').inputValue(),'');
 assert.equal(await page.locator('select[name="tier"] option[value="advanced"]').evaluate(e=>e.disabled),true);
 assert.equal(await page.locator('select[name="tier"] option[value="pro"]').evaluate(e=>e.disabled),true);
 assert.match(await page.locator('.kx-sid-holder').innerText(),/QA Account Person/);assert.doesNotMatch(await page.locator('.kx-sid-holder').innerText(),/QA Club|QA Organization/);
 assert.equal(await page.locator('[data-sid-preset],[data-sid-quick-design]').count(),0);await page.evaluate(()=>localStorage.setItem('kx-sid-design-v1:10000000-0000-4000-8000-000000000001:account',JSON.stringify({primary:'#ff0000',secondary:'#000000'})));await role.selectOption('athlete');await page.locator('input[name="club"]').fill('Declared QA club');await page.locator('input[name="federation"]').fill('Declared QA federation');
 assert.equal(await page.locator('[data-kx-sid-print]').isDisabled(),true);assert.equal(await page.locator('.kx-sid-watermark').count(),2);
 await page.locator('[data-kx-sid-save]').click();await page.waitForFunction(()=>!document.querySelector('[data-kx-sid-print]').disabled);
 const request=(await page.evaluate(()=>window.actions)).at(-1);assert.equal(request[1].p_profile,null);assert.equal(request[1].p_role,'athlete');assert.equal(request[1].p_club,'Declared QA club');
 assert.match(await page.locator('.kx-sid-role').innerText(),/declarad|DECLARE/i);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 // Organizations cannot become holders. Existing personal credential persists across context.
 await page.evaluate(async()=>{window.qa.closeModal();await window.qa.openSportId(window.qa.sportIdContextOptions(window.qa.org));});
 await role.waitFor();assert.equal(await role.inputValue(),'athlete');assert.equal(await page.locator('select[name="profile"]').inputValue(),'');assert.equal(await page.locator('[data-sid-preset],[data-sid-custom]').count(),0);assert.deepEqual(await page.locator('.kx-sid-face').evaluateAll(es=>es.map(e=>getComputedStyle(e).getPropertyValue('--sid-accent').trim())),['#a8e943','#a8e943']);
 await page.evaluate(async()=>{window.qa.closeModal();await window.qa.openSportId(window.qa.sportIdContextOptions(window.qa.profile));});
 await role.waitFor();assert.equal(await role.inputValue(),'competitor');assert.equal(await page.locator('[data-sid-custom]').count(),0);assert.equal(await page.locator('select[name="tier"] option[value="pro"]').evaluate(e=>e.disabled),false);assert.equal(await page.locator('[data-kx-sid-print]').isDisabled(),true);for(const tier of ['sport','advanced','pro']){await page.locator('select[name="tier"]').selectOption(tier);assert.equal(await page.locator('.kx-sid-face[data-tier="'+tier+'"]').count(),2);assert.deepEqual(await page.locator('.kx-sid-face').evaluateAll(es=>es.map(e=>getComputedStyle(e).getPropertyValue('--sid-accent').trim())),['#a8e943','#a8e943']);}
 await page.evaluate(async()=>{window.qa.closeModal();window.qa.state.session.support_mode=true;await window.qa.renderClubStaffProfile();});assert.equal(await page.locator('[data-kx-hub="staff-sport-id"]').count(),0);
 await page.evaluate(async()=>{window.qa.state.session.support_mode=false;window.qa.closeModal();await window.qa.openSportId(window.qa.sportIdContextOptions({tipo:'espectador'}));});assert.equal(await page.locator('.kx-sid-form').count(),0);
 await page.evaluate(async()=>{window.sidEligible=false;await window.qa.openSportId();});await page.waitForSelector('[data-kx-sid-save]');assert.equal(await page.locator('[data-kx-sid-save]').isDisabled(),true);assert.equal(await page.locator('[data-kx-sid-print]').isDisabled(),true);
 assert.equal((await page.evaluate(()=>window.actions)).length,1);assert.equal(network,0);
 console.log('PASS',width,'club staff entry, personal holder/roles, organization separation, draft/issue, Owner tiers, support deny, zero external requests');await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
