const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const {pathToFileURL}=require('node:url');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),uuid=id(100),clubToken='ab'.repeat(32);
const pin='bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859',licensePin='c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08';
const digest=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
assert.equal(digest(path.join(root,'assets/vendor/jsqr-1.4.0/jsQR.js')),pin);assert.equal(digest(path.join(root,'assets/vendor/jsqr-1.4.0/LICENSE')),licensePin);
const evidence=process.env.KX_QR_CAMERA_EVIDENCE_DIR||null;
const cors={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
async function fixture(file,text){
 const {qrMatrix}=await import(pathToFileURL(path.join(root,'js/modules/kombax-event-visuals.js')));
 const matrix=qrMatrix(text),width=640,height=480,scale=8,originX=Math.floor((width-matrix.length*scale)/2),originY=Math.floor((height-matrix.length*scale)/2);
 const y=Buffer.alloc(width*height,235),uv=Buffer.alloc(width*height/4*2,128);
 for(let r=0;r<matrix.length;r++)for(let c=0;c<matrix.length;c++)if(matrix[r][c])for(let dy=0;dy<scale;dy++)y.fill(16,(originY+r*scale+dy)*width+originX+c*scale,(originY+r*scale+dy)*width+originX+(c+1)*scale);
 const frame=Buffer.concat([Buffer.from('FRAME\n'),y,uv]);
 const fd=fs.openSync(file,'w');try{fs.writeSync(fd,Buffer.from('YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420\n'));for(let i=0;i<30;i++)fs.writeSync(fd,frame);}finally{fs.closeSync(fd);}
}
const launch=video=>chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture='+video]});
async function pageFixture(browser,{width=390,kind='sport_id',policy='camera=(self), geolocation=(), microphone=()',nativeFailure=false,denied=false,flag=true}={}){
 const context=await browser.newContext({viewport:{width,height:width===844?390:1170},locale:'es-ES',permissions:['camera'],serviceWorkers:'block'});const page=await context.newPage();
 const source=kind==='club_card'?'club_event':'kombax_event',actorType=kind==='club_card'?'club':'perfil_directo',actorId=id(20);
 const base={event_id:id(40),source,actor_type:actorType,actor_id:actorId,can_write:true,docs_required:false,federation_required:true,classification_known:true,total:1,has_more:false};
 let row={id:id(50),name:'QA Sport Athlete – demo ficticia',category:'QA Category',revision:0,declared_weight_kg:68,official_weight_kg:null,official_weighed_at:null,weight_outside:false,arrived_at:null,arrival_method:null,license_review:'pending',weight_review:'pending',document_review:'pending',incident_code:'none',decision:'pending',federation_license_ready:false};
 const requests=[],outgoing=[],workerRequests=[];
 let denyServer=false;
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url()),method=r.request().method();
  if(u.pathname.startsWith('/rest/v1/rpc/app_kx_event_sport_')||u.pathname.endsWith('/app_kx_event_federation_credential_check_20239')){
   if(method==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const a=r.request().postDataJSON();requests.push({path:u.pathname,a,authorization:r.request().headers().authorization});
   if(r.request().headers().authorization!=='Bearer synthetic-fixture')return r.fulfill({status:401,headers:cors,body:'{}'});
   let out;
   if(u.pathname.endsWith('_roster_v1'))out={...base,rows:[row]};
   else if(u.pathname.endsWith('_credential_check_20239')){assert.equal(a.p_actor_id,actorId);assert.equal(a.p_registration,row.id);out=(a.p_kind==='federation_card'&&a.p_token===uuid||a.p_kind==='club_seal'&&a.p_token===clubToken)&&!denyServer?{valid:true,kind:a.p_kind,expires_on:'2099-12-31',discipline:'Boxeo',category:'Senior',federation_name:'DEMO Federación',public_record_slug:null}:{valid:false};}
   else if(u.pathname.endsWith('_control_v1')){
    assert.equal(a.p_actor_id,actorId);assert.equal(a.p_actor_type,actorType);assert.equal(a.p_registration,row.id);assert.equal(a.p_event,id(40));assert.equal(a.p_expected_revision,0);
    assert.deepEqual(a.p_payload,{method:kind,token:kind==='club_card'?clubToken:uuid});
    if(denyServer)out={ok:false,error:'credential_unavailable'};
    else {row={...row,revision:1,arrived_at:'2027-01-01T10:00:00Z',arrival_method:kind};out={ok:true,row};}
   }else throw Error('unexpected RPC '+u.pathname);
   return r.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(out)});
  }
  if(u.hostname!=='127.0.0.1'){outgoing.push(u.origin+u.pathname);return r.fulfill({status:404,headers:cors,body:''});}
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',headers:{'Permissions-Policy':policy},body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});
  if(/event-sport-qr-worker\.js|vendor\/jsqr-1\.4\.0\/jsQR\.js/.test(u.pathname))workerRequests.push(u.pathname);
  const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});
 });
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async({actor,event,subject,source,actorType,nativeFailure,denied,flag})=>{
  const {state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{setPersonalWorkspaceNavigation}=await import('/js/ui/personal-navigation.js'),{openEventSportControl}=await import('/js/modules/event-sport-control.js');const {eventSportControlCopy,eventSportControlKeys}=await import('/js/i18n/event-sport-control-copy.js');
  const flags=window.UW_CONFIG.release.backendCapabilities;flags.eventSportControl=true;flags.eventSportControlWithdrawals=true;flags.eventSportCamera20212=flag;flags.eventFederationCredential20239=true;flags.privateClubCards=true;flags.privateClubCardWithdrawals=true;
  const session={id:actor,scope:'kombax',rol:actorType==='club'?'direccion':'kombax',nombre:'QA Organizer',club_id:actorType==='club'?subject:null};state.session={...session};client.session={user:{id:actor},access_token:'synthetic-fixture'};client.fresh=async()=>client.session;
  if(actorType!=='club')setPersonalWorkspaceNavigation({profileId:subject,profileType:'profesional',verified:true,name:'QA Organizer'});
  // Do not simulate decoder output. Worker receives genuine camera pixels.
  if(nativeFailure)window.BarcodeDetector=class{static getSupportedFormats(){return Promise.resolve(['qr_code']);}detect(){return Promise.reject(Error('native unsupported'));}};
  else Object.defineProperty(globalThis,'BarcodeDetector',{configurable:true,value:undefined});
  let online=true,visibility='visible',delayPermission=false;Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>online});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>visibility});
  const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const qa={gum:[],streams:[],open:()=>openEventSportControl({source,event,actorType,actorId:subject}),offline:v=>{online=!v;window.dispatchEvent(new Event(v?'offline':'online'));},hide:v=>{visibility=v?'hidden':'visible';document.dispatchEvent(new Event('visibilitychange'));},delay:()=>{delayPermission=true},change:()=>{setPersonalWorkspaceNavigation({profileId:'00000000-0000-4000-8000-000000000099',profileType:'profesional',verified:true});},allStopped:()=>qa.streams.length>0&&qa.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))};
  navigator.mediaDevices.getUserMedia=async constraints=>{qa.gum.push(constraints);if(denied)throw new DOMException('fixture denied','NotAllowedError');if(delayPermission)await new Promise(resolve=>{qa.releasePermission=resolve});const stream=await original(constraints);qa.streams.push(stream);return stream;};
  window.qa=qa;
  for(const lang of ['es','en','fr','pt','it','de','th','fil'])for(const key of eventSportControlKeys)if(!eventSportControlCopy(key,lang))throw Error(lang+' '+key);
  await qa.open();
 },{actor:id(1),event:id(40),subject:actorId,source,actorType,nativeFailure,denied,flag});
 await page.waitForSelector('[data-sc-select]');return {page,context,requests,outgoing,workerRequests,deny:()=>{denyServer=true;}};
}
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kx-fed-event-qr-'));let browser;try{
 const video=path.join(dir,'federal.y4m');await fixture(video,'https://kombax.es/federation-card.html#'+uuid);browser=await launch(video);
 for(const width of [360,390,430,768,844,1280]){
  const t=await pageFixture(browser,{width,kind:'federation_card',nativeFailure:width===1280}),p=t.page;
  await p.locator('[data-fed-event-camera]').waitFor();assert.equal(t.requests.length,1);assert.equal(await p.evaluate(()=>window.qa.gum.length),0);
  await p.locator('[data-fed-event-camera]').click();await p.waitForFunction(token=>document.querySelector('[data-fed-event-token]')?.value===token,uuid,{timeout:20000});
  assert.equal(t.requests.length,1);assert.ok(await p.evaluate(()=>window.qa.allStopped()));assert.ok(t.workerRequests.some(x=>x.endsWith('/event-sport-qr-worker.js')));
  await p.locator('[data-fed-event-verify]').click();await p.waitForFunction(()=>document.querySelector('[data-fed-event-result]')?.textContent.includes('Vigente para esta inscripción'));
  assert.equal(t.requests.length,2);assert.equal(t.requests.at(-1).a.p_token,uuid);assert.equal(t.requests.at(-1).a.p_kind,'federation_card');assert.equal(await p.locator('[data-fed-event-token]').inputValue(),'');
  assert.equal(await p.locator('[data-sc-arrive]').count(),1);assert.equal(t.requests.some(x=>x.path.endsWith('_control_v1')),false);
  await p.locator('[data-fed-event-kind]').selectOption('club_seal');await p.locator('[data-fed-event-token]').fill(clubToken);await p.locator('[data-fed-event-verify]').click();await p.waitForFunction(()=>document.querySelector('[data-fed-event-result]')?.textContent.includes('Vigente para esta inscripción'));
  assert.equal(t.requests.at(-1).a.p_kind,'club_seal');assert.equal(t.requests.at(-1).a.p_token,clubToken);t.deny();await p.locator('[data-fed-event-token]').fill(clubToken);await p.locator('[data-fed-event-verify]').click();await p.waitForFunction(()=>document.querySelector('[data-fed-event-result]')?.textContent.includes('No confirmado'));
  assert.equal(await p.locator('[data-sc-arrive]').count(),1);assert.equal(t.requests.some(x=>x.path.endsWith('_control_v1')),false);
  assert.ok(await p.evaluate(token=>![...Object.values(localStorage),...Object.values(sessionStorage)].some(x=>String(x).includes(token)),uuid));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await p.evaluate(()=>window.qa.offline(true));assert.equal(await p.locator('[data-fed-event-token]').count(),0);assert.ok(!t.outgoing.length,JSON.stringify(t.outgoing));
  await t.context.close();console.log('PASS',width,'federal QR real pixel, issuer-recognized seal, no automatic arrival, revocation denied, offline cleanup');
 }
}finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
