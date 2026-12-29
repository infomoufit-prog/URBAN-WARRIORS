const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),actor=id(1),club=id(2),event=id(3),other=id(4),token=id(5),clubToken='ab'.repeat(32);
const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
async function fixture(browser,{width=390,height=844,role='direccion',signed=true,allowed=true,delay=false}={}){
 const context=await browser.newContext({viewport:{width,height},locale:'es-ES',permissions:['camera'],serviceWorkers:'block'}),page=await context.newPage(),requests=[],external=[];
 let release;const blocker=new Promise(r=>release=r);
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url()),method=r.request().method();
  if(u.pathname.startsWith('/rest/v1/rpc/')){
   if(method==='OPTIONS')return r.fulfill({status:204,headers});
   const name=u.pathname.split('/').pop(),a=r.request().postDataJSON();requests.push({name,a});
   let out;
   if(name==='kx_sport_id_verify_v1'){assert.equal(a.p_token,token);out={valid:true,name:'must not appear'};}
   else if(name==='kx_club_card_scan_member_20234'){assert.equal(r.request().headers().authorization,'Bearer synthetic-fixture');assert.equal(a.p_club,club);assert.equal(a.p_token,clubToken);assert.equal(a.p_role,role);out={valid:true,club_id:club,state:'active',expires_on:'2027-01-30',member_id:id(7),member_name:'DEMO ALUMNO',member_state:'activo',can_open_record:role!=='monitor',finance:{status:'overdue',amounts_visible:role!=='monitor',overdue_minor:1500,pending_minor:2500,reported_count:1},federation_seal:{status:'convalidated',federation_name:'FEDERACIÓN DEMO',expires_on:'2027-01-30',checked_on:'2026-12-29'}};}
   else if(name==='app_kombax_event_ticket_access_status_r6252'){if(delay)await blocker;out={can_checkin:allowed,event_id:a.p_event_id};}
   else if(name==='app_kombax_event_ticket_dashboard_r6252')out={used:0};
   else if(name==='app_kombax_event_ticket_checkin_r6252'){assert.equal(a.p_event_id,event);assert.equal(a.p_code,'KXEVT:'+token);out={outcome:'valid',ok:true,status:'used',ticket_id:id(6),used_at:'2027-01-01T10:00:00Z'};}
   else throw Error('unexpected RPC '+name);
   return r.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(out)});
  }
  if(u.hostname!=='127.0.0.1'){external.push(u.origin+u.pathname);return r.fulfill({status:404,headers,body:''});}
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',headers:{'Permissions-Policy':'camera=(self), geolocation=(), microphone=()'},body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div></body></html>'});
  const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});
 });
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async({actor,club,event,other,role,signed})=>{
  const {state}=await import('/js/core/state.js'),{client,backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{setAppHtml,shell}=await import('/js/ui/components.js');
  Object.assign(window.UW_CONFIG.release.backendCapabilities,{privateClubCards:true,privateClubCardWithdrawals:true,credentialCamera20233:true,eventTicketCamera20212:true,privateClubCardFederationSeal20238:true});
  state.session=signed?(role==='personal'?{id:actor,scope:'kombax',rol:'kombax',nombre:'QA'}:{id:actor,scope:'club',rol:role,club_id:club,nombre:'QA',club:{nombre:'Club demo'}}):null;
  client.session=signed?{user:{id:actor},access_token:'synthetic-fixture'}:null;client.fresh=async()=>client.session;
  const calls=[];repos.kombaxEvents.myManagedEventsLifecycle=async(_,scope)=>{calls.push(scope);return [{id:event,nombre:'Evento demo'}];};
  backend.publicRpc=async(name,args)=>{calls.push({name,args});return {event:{id:other,nombre:'Evento público demo'}};};
  const member='10000000-0000-4000-8000-000000000007';
 const reads=[];
 backend.select=async(table,query)=>{reads.push({table,query});if(table==='socios'){if(!query.includes('id=eq.'+member)||!query.includes('club_id=eq.'+club))throw Error('wrong scope');return [{id:member,club_id:club,nombre:'DEMO',apellidos:'ALUMNO',estado:'activo',fecha_alta:'2026-01-01'}];}if(table==='socio_disciplinas')return [];throw Error('unexpected select '+table);};
 repos.catalog.disciplines=async()=>[];repos.catalog.grades=async()=>[];repos.groups.list=async()=>[];repos.tariffs.list=async()=>[];
 const streams=[];let raw='';const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async c=>{const s=await gum(c);streams.push(s);return s;};
  globalThis.BarcodeDetector=class{static getSupportedFormats(){return ['qr_code'];}detect(){return raw?[{rawValue:raw}]:[];}};
  window.qa={streams,calls,reads,setRaw:v=>raw=v};
  setAppHtml(role==='personal'||!signed?'<main id="qa">Test</main>':shell([], 'dashboard', []));
 },{actor,club,event,other,role,signed});
 return {context,page,requests,external,release};
}
const mutations=t=>t.requests.filter(x=>x.name==='app_kombax_event_ticket_checkin_r6252');
async function open(t){const p=t.page;const toggle=p.locator('#menu-btn,#kx-personal-menu').first();if(await toggle.isVisible()){if(await p.locator('.app-shell').count())await p.evaluate(()=>{document.querySelector('.app-shell').classList.add('sidebar-open');document.querySelector('#sidebar').classList.add('open');document.querySelector('#sidebar-scrim').classList.add('open');document.querySelector('#sidebar-scrim').addEventListener('click',()=>{document.querySelector('.app-shell').classList.remove('sidebar-open');document.querySelector('#sidebar').classList.remove('open');document.querySelector('#sidebar-scrim').classList.remove('open');});});else await toggle.click();}await p.locator('[data-kx-qr-reader-entry]').click();await p.waitForSelector('[data-kx-qr-mode]');}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 try{
 for(const [width,height] of [[360,800],[390,844],[430,932],[844,390],[768,1024],[1280,800]]){
  const t=await fixture(browser,{width,height});const p=t.page;await open(t);
  assert.equal(await p.evaluate(()=>qa.streams.length),0);assert.equal(t.requests.length,0);
  await p.locator('[data-kx-qr-mode="sport_id"]').click();await p.evaluate(token=>qa.setRaw('https://kombax.es/sport-id.html#'+token),token);
  await p.locator('[data-credential-start]').click();await p.waitForFunction(t=>document.querySelector('[data-kx-qr-check] input')?.value===t,token);
  assert.equal(t.requests.length,0);await p.locator('[data-kx-qr-check] [type=submit]').click();await p.waitForFunction(()=>document.querySelector('[data-kx-qr-result]')?.textContent.length>0);
  await p.waitForFunction(()=>!document.querySelector('[data-kx-qr-check] [type=submit]').disabled);
  assert.equal(t.requests.filter(x=>x.name==='kx_sport_id_verify_v1').length,1);assert.ok(!(await p.locator('[data-kx-qr-result]').textContent()).includes('must not appear'));
  await p.locator('[data-kx-qr-mode="club_card"]').click();await p.evaluate(t=>qa.setRaw(t),clubToken);await p.locator('[data-credential-start]').click();await p.waitForFunction(()=>document.querySelector('[data-kx-qr-result]')?.textContent.includes('2027-01-30'));assert.equal(t.requests.filter(x=>x.name==='kx_club_card_scan_member_20234').length,1);await p.waitForFunction(()=>document.querySelector('[data-kx-qr-result]')?.textContent.includes('2027-01-30'));await p.waitForSelector('[data-kx-qr-open-member]');assert.ok((await p.locator('[data-kx-qr-member]').textContent()).includes('DEMO ALUMNO'));assert.ok((await p.locator('[data-kx-qr-member]').textContent()).includes('15,00'));assert.ok(await p.locator('[data-kx-qr-federation-seal]').textContent().then(x=>x.includes('FEDERACIÓN DEMO')&&x.includes('No es una licencia oficial')));
  await p.locator('[data-kx-qr-mode="event_ticket"]').click();await p.locator('select[name=event]').selectOption(event);await p.locator('[data-kx-qr-event-form] [type=submit]').click();
  await p.waitForSelector('#kx-checkin-camera-start');assert.equal(mutations(t).length,0);
  await p.evaluate(t=>qa.setRaw('KXEVT:'+t),token);await p.locator('#kx-checkin-camera-start').click();await p.waitForFunction(t=>document.querySelector('#kx-checkin-code')?.value==='KXEVT:'+t,token);assert.equal(mutations(t).length,0);await p.locator('#kx-checkin-manual').click();await p.waitForFunction(()=>document.querySelector('#kx-checkin-result')?.textContent.includes('ACCESO REGISTRADO'));assert.equal(mutations(t).length,1);
  assert.ok(await p.evaluate(()=>qa.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))));assert.equal(t.external.length,0);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2&&document.querySelector('.detail-modal-body').scrollWidth<=document.querySelector('.detail-modal-body').clientWidth+2));
  await p.locator('#modal-back').click();assert.ok(await p.locator('[data-kx-qr-event-form] [type=submit]').isEnabled());await p.locator('#modal-close').click();assert.equal(await p.locator('[data-kx-qr-mode]').count(),0);
  await t.context.close();console.log('PASS',width,height,'sidebar → explicit camera → three credential modes → confirmation → return');
 }
 const staff=await fixture(browser,{role:'personal',allowed:false});await open(staff);assert.equal(await staff.page.locator('[data-kx-qr-mode="club_card"]').count(),0);await staff.page.locator('[data-kx-qr-mode="event_ticket"]').click();await staff.page.locator('input[name=link]').fill('https://kombax.es/?event=velada-demo');await staff.page.locator('[data-kx-qr-event-form] [type=submit]').click();await staff.page.waitForFunction(()=>qa.calls.some(x=>x.name==='app_kombax_evento_slug_v253'));await staff.page.waitForFunction(()=>!document.querySelector('[data-kx-qr-event-form] [type=submit]').disabled);assert.equal(await staff.page.locator('#kx-checkin-camera-start').count(),0);assert.equal(mutations(staff).length,0);await staff.context.close();console.log('PASS personal menu and denied assigned event');
 const coach=await fixture(browser,{role:'monitor'});await open(coach);await coach.page.locator('[data-kx-qr-mode="club_card"]').click();await coach.page.locator('[data-kx-qr-check] input').fill(clubToken);await coach.page.locator('[data-kx-qr-check] [type=submit]').click();await coach.page.waitForFunction(()=>document.querySelector('[data-kx-qr-member]')?.textContent.includes('DEMO ALUMNO'));assert.equal(await coach.page.locator('[data-kx-qr-open-member]').count(),0);assert.ok(!(await coach.page.locator('[data-kx-qr-member]').textContent()).includes('15,00'));await coach.context.close();
 const sec=await fixture(browser,{role:'secretaria'});await open(sec);await sec.page.locator('[data-kx-qr-mode="club_card"]').click();await sec.page.locator('[data-kx-qr-check] input').fill(clubToken);await sec.page.locator('[data-kx-qr-check] [type=submit]').click();await sec.page.waitForSelector('[data-kx-qr-open-member]');await sec.page.locator('[data-kx-qr-open-member]').click();await sec.page.waitForFunction(()=>document.querySelector('input[name=nombre]')?.value==='DEMO');assert.equal(await sec.page.locator('input[name=apellidos]').inputValue(),'ALUMNO');assert.equal(await sec.page.evaluate(()=>qa.reads.filter(r=>r.table==='socios').length),1);assert.equal(mutations(sec).length,0);await sec.context.close();console.log('PASS secretary opens canonical exact member form; coach limited status, no mutation');
 const late=await fixture(browser,{delay:true});await open(late);await late.page.locator('[data-kx-qr-mode="event_ticket"]').click();await late.page.locator('select[name=event]').selectOption(event);await late.page.locator('[data-kx-qr-event-form] [type=submit]').click();await late.page.waitForTimeout(300);await late.page.locator('#modal-close').click();late.release();await late.page.waitForTimeout(300);assert.equal(await late.page.locator('#kx-checkin-camera-start').count(),0);assert.equal(mutations(late).length,0);await late.context.close();console.log('PASS late permission response cannot reopen closed reader');
 const anon=await fixture(browser,{signed:false});assert.equal(await anon.page.locator('[data-kx-qr-reader-entry]').count(),0);await anon.context.close();console.log('PASS anonymous without private reader entry');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
