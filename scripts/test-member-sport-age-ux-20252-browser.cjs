const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height] of [[360,800],[390,844],[430,932],[844,390],[768,1024],[1280,900]]){
  const page=await browser.newPage({viewport:{width,height},locale:'es-ES',serviceWorkers:'block'});let external=0,errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view" class="main-view"></main></body></html>'});
   const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
    const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend,client}=await import('/js/core/backend.js'),portal=await import('/js/modules/portal.js'),{closeModal}=await import('/js/ui/components.js'),{mountMemberSportPublication}=await import('/js/modules/member-sport-publication.js');
    const id=n=>'85000000-0000-4000-8000-'+String(n).padStart(12,'0'),C=id(1),A=id(2),G=id(3),M=id(4),X=id(5),D=id(6);let mode='adult',eligible=true,grant=true,age=false,wrong=false,writes=0,delay=false;const calls=[];
    const member={id:M,club_id:C,nombre:'DEMO Titular',apellidos:'Cuenta',perfil_id:A,estado:'activo',kombax_acceso_estado:'activo'};
    repos.portal.visibleMembers=async()=>[mode==='guardian'?{...member,perfil_id:null}:member];
    for(const k of ['tracking','documents','graduations'])repos.portal[k]=async()=>[];repos.progress.list=async()=>[];repos.catalog.grades=async()=>[];repos.socialGeneral.status=async()=>null;repos.socialGeneral.rules=async()=>null;
    Object.assign(window.UW_CONFIG.release.backendCapabilities,{memberSportRecordHolder20238:true,memberSportPublication20237:true,memberSportRecord20237:true,clubFighterDelegationWithdrawals20220:true,clubFighterDelegation20220:true,memberSportAgeEvidence20237:true,memberSportDocumentAge20237:true,nativeSportEnrollment20247:false});
    backend.globalReadRpc=async(n,a)=>{calls.push(n);
      if(n==='kx_club_fighter_grants_mine_v1'){const result={version:'club-directory-delegation-v1-20261226',clubs:eligible&&mode==='adult'?[{club_id:wrong?X:C,socio_id:M,club_name:'DEMO Club'}]:[],grants:grant&&mode==='adult'?[{id:D,club_id:C,club_name:'DEMO Club',active:true}]:[]};if(delay)await new Promise(r=>setTimeout(r,150));return result;}
      if(n==='kx_sport_doc_age_holder_read_20237')return {account:A,grant:D,revision:0,state:'none',current:false,enabled:true,documents:[]};
      if(n==='kx_member_sport_transition_read_20237')return {member:M,revision:0,candidate:null,enabled:true,linked:true,canonical_exists:false,grant:grant?D:null,sport_document_ready:age,source_revision:1};
      if(n==='kx_member_sport_public_status_20237')return {member:M,candidate:null,publication_revision:0,enabled:true,published:false};
      if(n==='kx_club_fighter_manager_grant_v1')return {active:false,eligible:true};
      if(n==='kx_member_sport_native_scope_status_20247')return null;
      return null;
    };backend.globalWriteRpc=async()=>{writes++;throw Error('NO WRITE')};
    const set=async(m='adult')=>{closeModal();closeModal();mode=m;state.session={id:m==='guardian'?G:A,scope:'club',club_id:C,rol:m==='guardian'?'familia':'alumno',active_club_role:m==='guardian'?'familia':'alumno',support_mode:m==='support',nombre:'Cuenta DEMO'};client.session={user:{id:state.session.id},access_token:'fixture'};state.selectSocio(M);return portal.renderPortalProfile();};
    const manager=async(a=false,g=true)=>{closeModal();mode='manager';age=a;grant=g;state.session={id:X,scope:'club',club_id:C,rol:'direccion'};client.session={user:{id:X},access_token:'fixture'};document.querySelector('#main-view').innerHTML='<div id="target"></div><form id="record"></form>';await mountMemberSportPublication(document.querySelector('#target'),{args:{p_club:C,p_socio:M},record:{revision:1,record:{sporting_name:'Ficticio DEMO',discipline:'Boxeo',category_kg:65}},live:()=>mode==='manager',form:document.querySelector('#record')});};
    window.qa={set,manager,config:o=>{if('eligible'in o)eligible=o.eligible;if('grant'in o)grant=o.grant;if('wrong'in o)wrong=o.wrong;if('delay'in o)delay=o.delay;},calls,writes:()=>writes,closeModal};
    await set();
  });
  const button=page.locator('[data-portal-sport-age-access]');await button.waitFor();A.match(await page.locator('#portal-sport-age-access').innerText(),/Autorizaciones deportivas y acreditación de edad/);await button.click();await page.getByRole('button',{name:'Acreditación deportiva independiente',exact:true}).click();
  await page.locator('[data-sda-host]').getByText(/No hay documento identificativo elegible/).waitFor();A.equal(await page.locator('[data-sda-holder-form]').count(),0);A.equal(await page.evaluate(()=>qa.writes()),0);
  await page.evaluate(()=>{qa.closeModal();qa.closeModal();qa.old=document.querySelector('[data-portal-sport-age-access]');});await page.evaluate(()=>qa.set('guardian'));A.equal(await button.count(),0);await page.evaluate(()=>qa.old.click());A.equal(await page.locator('[data-delegation-list]').count(),0);
  await page.evaluate(()=>{qa.config({eligible:false});return qa.set();});await page.waitForTimeout(100);A.equal(await button.count(),0);
  await page.evaluate(()=>{qa.config({eligible:true,wrong:true});return qa.set();});await page.waitForTimeout(100);A.equal(await button.count(),0);
  await page.evaluate(()=>{qa.config({wrong:false,grant:false});return qa.set();});await page.waitForTimeout(100);A.equal(await button.count(),0);
  await page.evaluate(()=>{qa.config({grant:true,delay:true});const pending=qa.set();void pending;});await page.waitForTimeout(25);await page.evaluate(()=>qa.set('guardian'));await page.waitForTimeout(200);A.equal(await button.count(),0);
  await page.evaluate(()=>{qa.config({delay:false});return qa.manager(false,true);});A.match(await page.locator('[data-member-publication] [role=status]').innerText(),/Solo falta acreditar la mayoría de edad/);A.equal(await page.locator('[data-member-publication-checklist] details').getAttribute('open'),'');A.match(await page.locator('[data-member-publication-checklist]').innerText(),/Mi perfil → Autorizaciones deportivas y acreditación de edad/);A.equal(await page.locator('[data-member-publish],[data-member-publication-attest]').count(),0);
  A.match(await page.locator('[data-member-publication]').innerText(),/ficha básica puede publicarse sin foto/);
  if(process.env.KX_AGE_UX_CAPTURES)await page.screenshot({path:path.join(process.env.KX_AGE_UX_CAPTURES,'age-only-'+width+'.png'),fullPage:true});
  await page.evaluate(()=>qa.manager(true,true));await page.locator('[data-member-publish]').waitFor();A.equal(await page.locator('[data-member-publish]').isDisabled(),true);await page.locator('[data-member-publish-confirm]').check();A.equal(await page.locator('[data-member-publish]').isEnabled(),true);
  await page.evaluate(()=>qa.manager(false,false));A.equal(await page.locator('[data-member-publish]').count(),0);A.doesNotMatch(await page.locator('[data-member-publication] [role=status]').innerText(),/Solo falta/);A.equal(await page.evaluate(()=>qa.writes()),0);A.equal(external,0);A.deepEqual(errors,[]);A.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  console.log('PASS',width,'holder without Competidor direct age review, empty evidence, guardian/foreign/revoked/stale denial, manager exact missing age, existing grant and optional portrait');
  await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
