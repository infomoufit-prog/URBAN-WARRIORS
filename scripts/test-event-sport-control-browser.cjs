const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web');const styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const width of [360,390,430,768,1280]){
 const page=await browser.newPage({viewport:{width,height:1170},locale:'es-ES',serviceWorkers:'block'});let requests=[],failNext=false,consentRevision=0,consentGranted=false,row={id:id(50),name:'QA Athlete – fixture',category:'QA Category',revision:0,declared_weight_kg:68,official_weight_kg:null,official_weighed_at:null,weight_outside:false,arrived_at:null,arrival_method:null,license_review:'pending',weight_review:'pending',document_review:'pending',incident_code:'none',decision:'pending',federation_license_ready:true,federation_policy_ready:true,federation_apt_ready:true};
 const base={event_id:id(40),source:'kombax_event',actor_type:'perfil_directo',actor_id:id(20),can_write:true,docs_required:true,federation_required:true,classification_known:true,total:1,has_more:false};
 const cors={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname.startsWith('/rest/v1/rpc/app_kx_event_sport_')){
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const a=r.request().postDataJSON();requests.push({path:u.pathname,a,authorization:r.request().headers().authorization});
   if(failNext){failNext=false;return r.fulfill({status:401,headers:cors,body:'{}'});}
   if(r.request().headers().authorization!=='Bearer synthetic-fixture')return r.fulfill({status:401,headers:cors,body:'{}'});
   let out;
   if(u.pathname.endsWith('_roster_v1'))out={...base,rows:[row]};
   else if(u.pathname.endsWith('_control_v1')){
    assert.equal(a.p_actor_id,id(20));assert.equal(a.p_registration,id(50));assert.equal(a.p_expected_revision,row.revision);
    if(a.p_action==='arrive'&&a.p_payload.method==='sport_id'){out={ok:false,error:'credential_unavailable'};}
    else{if(a.p_action==='arrive')row={...row,arrived_at:'2027-01-01T10:00:00Z',arrival_method:'manual'};if(a.p_action==='weigh')row={...row,official_weight_kg:a.p_payload.weight_kg,official_weighed_at:'2027-01-01T11:00:00Z'};if(a.p_action==='review')row={...row,...a.p_payload,decision:'pending'};if(a.p_action==='decision')row={...row,decision:a.p_payload.decision};row={...row,revision:row.revision+1};out={ok:true,row};}
   }else if(u.pathname.endsWith('_withdraw_all_v1'))out=true;
   else if(u.pathname.endsWith('_qr_consent_v1')){if(a.p_action!=='read'){assert.equal(a.p_expected_revision,consentRevision);consentRevision++;consentGranted=a.p_action==='grant';}out={revision:consentRevision,granted:consentGranted,can_grant:true,can_withdraw:consentGranted};}
   return r.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(out)});
  }if(u.hostname!=='127.0.0.1')return r.fulfill({status:200,contentType:'application/json',headers:cors,body:'[]'});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async({actor,event,profile,other})=>{
  const {state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{setPersonalWorkspaceNavigation}=await import('/js/ui/personal-navigation.js'),{openEventSportControl,openSportControlConsent,withdrawAllSportControlConsents}=await import('/js/modules/event-sport-control.js');const {eventSportControlCopy,eventSportControlKeys}=await import('/js/i18n/event-sport-control-copy.js');const {openSupportPrivacyCenter}=await import('/js/modules/support-privacy.js');
  const flags=window.UW_CONFIG.release.backendCapabilities;flags.eventSportControl=true;flags.eventSportControlWithdrawals=true;
  const session={id:actor,scope:'kombax',rol:'kombax',nombre:'QA Organizer'};state.session={...session};client.session={user:{id:actor},access_token:'synthetic-fixture'};client.fresh=async()=>client.session;
  const nav=(p,type='federacion')=>setPersonalWorkspaceNavigation({profileId:p,profileType:type,verified:true,name:'QA Federation'});
  nav(profile);let online=true;Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>online});
  const scope={source:'kombax_event',event,actorType:'perfil_directo',actorId:profile};
  window.qa={open:()=>openEventSportControl(scope),wrong:()=>openEventSportControl({...scope,actorId:other}),offline:v=>{online=!v;window.dispatchEvent(new Event(v?'offline':'online'));},nav,profile,other,delay:()=>{client.fresh=()=>new Promise(res=>{window.qa.resume=()=>res(client.session)});},restore:()=>{client.fresh=async()=>client.session;},flagOff:()=>{flags.eventSportControl=false;},withdraw:withdrawAllSportControlConsents,consent:(p=profile)=>openSportControlConsent({event,registration:'00000000-0000-4000-8000-000000000050',profile:p}),privacy:()=>openSupportPrivacyCenter({subjectType:'account',subjectId:actor,canAuthorize:false})};
  for(const lang of ['es','en','fr','pt','it','de','th','fil'])for(const key of eventSportControlKeys)if(!eventSportControlCopy(key,lang))throw Error(lang+' '+key);
  await window.qa.wrong();await window.qa.open();
 },{actor:id(1),event:id(40),profile:id(20),other:id(21)});
 await page.waitForSelector('[data-sc-select]');assert.equal(requests.length,1);assert.equal(await page.locator('.kx-sc-person').count(),1);
 // Credential is typed into password-like local field and cleared before server call. Wrong registered QR response never marks arrival.
 await page.locator('[name=sc-token]').fill('https://kombax.es/sport-id.html#'+id(100));page.once('dialog',d=>d.accept());await page.locator('[data-sc-qr]').click();await page.waitForFunction(()=>document.querySelector('[data-sc-status]')?.textContent.includes('Credencial'));assert.equal(row.arrived_at,null);assert.equal(await page.locator('[name=sc-token]').inputValue(),'');
 assert.equal(requests.at(-1).a.p_payload.token,id(100));assert.ok(await page.evaluate(token=>![...Object.values(localStorage),...Object.values(sessionStorage)].some(x=>String(x).includes(token)),id(100)));
 page.once('dialog',d=>d.accept());await page.locator('[data-sc-arrive]').click();await page.waitForSelector('[data-sc-weigh]');assert.equal(row.arrival_method,'manual');
 await page.locator('[name=sc-weight]').fill('69.5');page.once('dialog',d=>d.accept());await page.locator('[data-sc-weigh]').click();await page.waitForFunction(()=>document.querySelector('.kx-sc-metrics')?.textContent.includes('69.5'));assert.equal(row.official_weight_kg,69.5);assert.equal(row.declared_weight_kg,68);
 await page.locator('[name=sc-license]').selectOption('pass');await page.locator('[name=sc-weight-review]').selectOption('pass');await page.locator('[name=sc-docs]').selectOption('pass');await page.locator('[data-sc-review]').click();await page.waitForFunction(()=>[...document.querySelector('[name=sc-decision]').options].some(o=>o.value==='apt'));
 await page.locator('[name=sc-decision]').selectOption('apt');page.once('dialog',d=>d.accept());await page.locator('[data-sc-decision]').click();await page.waitForFunction(()=>document.querySelector('[name=sc-decision]')?.value==='apt');assert.equal(row.decision,'apt');
 // Previous recorded apt from stale policy must not render as current; old
 // server response without explicit 20212 policy readiness fails closed.
 row={...row,decision_recorded:'apt',decision:'apt',federation_policy_ready:false,federation_apt_ready:false};
 await page.locator('[data-sc-refresh]').click();await page.waitForFunction(()=>document.querySelector('.kx-sc-review')?.textContent.includes('Aptitud anterior registrada'));
 assert.equal(await page.locator('[name=sc-decision] option[value=apt]').count(),0);
 delete row.federation_apt_ready;delete row.federation_policy_ready;
 await page.locator('[data-sc-refresh]').click();await page.waitForFunction(()=>document.querySelector('.kx-sc-review')?.textContent.includes('Aptitud anterior registrada'));assert.equal(await page.locator('[name=sc-decision] option[value=apt]').count(),0);
 row={...row,decision_recorded:'apt',decision:'apt',federation_policy_ready:true,federation_apt_ready:true};
 await page.locator('[data-sc-refresh]').click();await page.waitForFunction(()=>document.querySelector('[name=sc-decision]')?.value==='apt');
 const before=requests.length;await page.evaluate(()=>window.qa.offline(true));assert.equal(await page.locator('.kx-sc-person').count(),0);assert.equal(await page.locator('[name=sc-token]').count(),0);await page.locator('[data-sc-tally]').click();assert.ok((await page.locator('.kx-sc-local').textContent()).includes('1'));assert.equal(requests.length,before);
 await page.evaluate(()=>window.qa.offline(false));assert.equal(await page.locator('.kx-sc-person').count(),0);assert.equal(requests.length,before);await page.locator('[data-sc-refresh]').click();await page.waitForSelector('.kx-sc-person');assert.equal(requests.length,before+1);assert.equal(row.revision,4);assert.ok((await page.locator('.kx-sc-local').textContent()).includes('1'));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2&&document.querySelector('.detail-modal-body').scrollWidth<=document.querySelector('.detail-modal-body').clientWidth+2));
 // 401 never retried with another user's token.
 failNext=true;const pre401=requests.length;await page.locator('[data-sc-refresh]').click();await page.waitForFunction(()=>document.querySelector('[data-sc-status]')?.textContent.includes('no disponible'));assert.equal(requests.length,pre401+1);await page.locator('[data-sc-refresh]').click();await page.waitForSelector('.kx-sc-person');
 // A→B→A while refreshing authentication must never send a stale action.
 const prior=requests.length;await page.evaluate(()=>window.qa.delay());await page.locator('[data-sc-refresh]').click();await page.waitForFunction(()=>typeof window.qa.resume==='function');await page.evaluate(()=>{window.qa.nav(window.qa.other);window.qa.nav(window.qa.profile);window.qa.resume();window.qa.restore();});await page.waitForFunction(()=>!document.querySelector('[data-sc-host]'));assert.equal(requests.length,prior);
 await page.evaluate(()=>{window.qa.nav(window.qa.other,'competidor');return window.qa.consent(window.qa.other)});await page.waitForSelector('[data-sc-grant]');page.once('dialog',d=>d.accept());await page.locator('[data-sc-grant]').click();await page.waitForSelector('[data-sc-withdraw]');assert.equal(consentGranted,true);assert.equal(requests.at(-1).a.p_policy,'event-sport-id-qr-v1');await page.locator('#modal-close').click();
 await page.evaluate(()=>{window.qa.flagOff();return window.qa.privacy()});await page.waitForSelector('#kx-event-qr-withdraw-all');page.once('dialog',d=>d.accept());await page.locator('#kx-event-qr-withdraw-all').click();await page.waitForFunction(()=>document.querySelector('[data-kx-event-qr-withdraw-status]')?.textContent.includes('retiradas'));assert.equal(requests.at(-1).path.endsWith('_withdraw_all_v1'),true);assert.deepEqual(requests.at(-1).a,{});
 console.log('PASS',width,'real browser: credential failure, manual arrival, official vs declared, apt, offline anonymous only, no auto replay, ABA blocked, withdrawal flag independent, 8 locales');await page.close();
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
