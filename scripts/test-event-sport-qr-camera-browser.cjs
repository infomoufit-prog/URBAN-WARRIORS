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
 const context=await browser.newContext({viewport:{width,height:1170},locale:'es-ES',permissions:['camera'],serviceWorkers:'block'});const page=await context.newPage();
 const source=kind==='club_card'?'club_event':'kombax_event',actorType=kind==='club_card'?'club':'perfil_directo',actorId=id(20);
 const base={event_id:id(40),source,actor_type:actorType,actor_id:actorId,can_write:true,docs_required:false,federation_required:false,classification_known:true,total:1,has_more:false};
 let row={id:id(50),name:'QA Sport Athlete – demo ficticia',category:'QA Category',revision:0,declared_weight_kg:68,official_weight_kg:null,official_weighed_at:null,weight_outside:false,arrived_at:null,arrival_method:null,license_review:'pending',weight_review:'pending',document_review:'pending',incident_code:'none',decision:'pending',federation_license_ready:false};
 const requests=[],outgoing=[],workerRequests=[];
 let denyServer=false;
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url()),method=r.request().method();
  if(u.pathname.startsWith('/rest/v1/rpc/app_kx_event_sport_')){
   if(method==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const a=r.request().postDataJSON();requests.push({path:u.pathname,a,authorization:r.request().headers().authorization});
   if(r.request().headers().authorization!=='Bearer synthetic-fixture')return r.fulfill({status:401,headers:cors,body:'{}'});
   let out;
   if(u.pathname.endsWith('_roster_v1'))out={...base,rows:[row]};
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
  const flags=window.UW_CONFIG.release.backendCapabilities;flags.eventSportControl=true;flags.eventSportControlWithdrawals=true;flags.eventSportCamera20212=flag;flags.privateClubCards=true;flags.privateClubCardWithdrawals=true;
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
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kx-sport-qr-camera-'));let browser;try{
 const sport=path.join(dir,'sport.y4m'),club=path.join(dir,'club.y4m'),other=path.join(dir,'other.y4m');
 await fixture(sport,'https://kombax.es/sport-id.html#'+uuid);await fixture(club,clubToken);await fixture(other,'https://kombax.es/event-ticket.html#'+uuid);
 if(evidence)fs.mkdirSync(evidence,{recursive:true});
 browser=await launch(sport);
 for(const width of [360,390,430,768,1280]){
  const t=await pageFixture(browser,{width,nativeFailure:width===1280}),p=t.page;
  assert.equal(await p.evaluate(()=>window.qa.gum.length),0);assert.equal(t.requests.length,1);
  // User starts camera; no image/network upload and no arrival before explicit confirmation.
  await p.locator('[data-sc-camera]').click();await p.waitForFunction(()=>document.querySelector('[name=sc-token]')?.value==='00000000-0000-4000-8000-000000000100',{},{timeout:20000});
  assert.equal(await p.evaluate(()=>window.qa.gum.length),1);assert.equal(await p.evaluate(()=>window.qa.gum[0].audio),false);assert.ok(await p.evaluate(()=>window.qa.allStopped()));assert.equal(t.requests.length,1);assert.ok(t.workerRequests.some(x=>x.endsWith('/event-sport-qr-worker.js')));assert.ok(t.workerRequests.some(x=>x.endsWith('/jsQR.js')));assert.ok((await p.locator('[data-sc-camera-status]').textContent()).includes('todavía no se ha registrado'));assert.ok(await p.locator('video').isHidden());assert.ok(await p.locator('[data-sc-qr]').evaluate(el=>document.activeElement===el));
  assert.ok(await p.evaluate(token=>![...Object.values(localStorage),...Object.values(sessionStorage)].some(x=>String(x).includes(token)),uuid));
  if(evidence&&[390,1280].includes(width)){await p.screenshot({path:path.join(evidence,'sport-qr-read-'+width+'.png')});await p.locator('.kx-sc-fields').screenshot({path:path.join(evidence,'sport-qr-panel-'+width+'.png')});}
  p.once('dialog',d=>d.accept());await p.locator('[data-sc-qr]').click();await p.waitForSelector('[data-sc-weigh]');assert.equal(t.requests.length,2);assert.equal(t.requests.at(-1).a.p_payload.token,uuid);assert.ok(!t.outgoing.length,JSON.stringify(t.outgoing));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2&&document.querySelector('.detail-modal-body').scrollWidth<=document.querySelector('.detail-modal-body').clientWidth+2));console.log('PASS',width,'genuine QR raster via virtual camera and actual worker; explicit online confirmation, no upload/storage; tracks stopped'+(width===1280?' after native failure fallback':''));
  await t.context.close();
 }
 // Policy below actually blocks camera. No getUserMedia call allowed, manual path intact.
 const blocked=await pageFixture(browser,{policy:'camera=(), geolocation=(), microphone=()'});assert.equal(await blocked.page.evaluate(()=>document.featurePolicy.allowsFeature('camera')),false);await blocked.page.locator('[data-sc-camera]').click();await blocked.page.waitForFunction(()=>document.querySelector('[data-sc-camera-status]').textContent.includes('denegado'));assert.equal(await blocked.page.evaluate(()=>window.qa.gum.length),0);assert.ok(await blocked.page.locator('[name=sc-token]').isEnabled());assert.equal(blocked.requests.length,1);await blocked.context.close();console.log('PASS Permissions-Policy camera=() blocks actual capture and preserves manual');
 const denied=await pageFixture(browser,{denied:true});await denied.page.locator('[data-sc-camera]').click();await denied.page.waitForFunction(()=>document.querySelector('[data-sc-camera-status]').textContent.includes('denegado'));assert.equal(denied.requests.length,1);assert.ok(await denied.page.locator('[name=sc-token]').isEnabled());await denied.context.close();console.log('PASS explicit permission refusal never confirms arrival');
 const off=await pageFixture(browser,{flag:false});assert.equal(await off.page.locator('[data-sc-camera]').count(),0);assert.ok(await off.page.locator('[name=sc-token]').isEnabled());assert.equal(await off.page.evaluate(()=>window.qa.gum.length),0);await off.page.locator('[name=sc-token]').fill(uuid);off.page.once('dialog',d=>d.accept());await off.page.locator('[name=sc-token]').press('Enter');await off.page.waitForSelector('[data-sc-weigh]');assert.equal(off.requests.length,2);await off.context.close();console.log('PASS camera release flag independent, manual keyboard QR submits only after confirmation');
 const revoked=await pageFixture(browser);revoked.deny();await revoked.page.locator('[data-sc-camera]').click();await revoked.page.waitForFunction(()=>document.querySelector('[name=sc-token]')?.value==='00000000-0000-4000-8000-000000000100');revoked.page.once('dialog',d=>d.accept());await revoked.page.locator('[data-sc-qr]').click();await revoked.page.waitForFunction(()=>document.querySelector('[data-sc-status]').textContent.includes('Credencial'));assert.equal(await revoked.page.locator('[data-sc-weigh]').count(),0);assert.equal(await revoked.page.locator('[name=sc-token]').inputValue(),'');assert.equal(revoked.requests.length,2);await revoked.context.close();console.log('PASS decoded QR revoked at online confirmation is denied, candidate cleared');
 const cancel=await pageFixture(browser);await cancel.page.locator('[data-sc-camera]').click();await cancel.page.waitForFunction(()=>document.querySelector('[name=sc-token]')?.value==='00000000-0000-4000-8000-000000000100');cancel.page.once('dialog',d=>d.dismiss());await cancel.page.locator('[data-sc-qr]').click();assert.equal(cancel.requests.length,1);assert.equal(await cancel.page.locator('[name=sc-token]').inputValue(),'');await cancel.context.close();console.log('PASS explicit cancellation no RPC');
 const late=await pageFixture(browser);await late.page.evaluate(()=>window.qa.delay());await late.page.locator('[data-sc-camera]').click();await late.page.waitForFunction(()=>typeof window.qa.releasePermission==='function');await late.page.evaluate(()=>{window.qa.change();window.qa.releasePermission();});await late.page.waitForFunction(()=>window.qa.allStopped(),{},{timeout:10000});assert.equal(late.requests.length,1);await late.context.close();console.log('PASS late camera permission after identity change stops acquired track and sends no RPC');
 const stop=await pageFixture(browser);await stop.page.evaluate(()=>window.qa.delay());await stop.page.locator('[data-sc-camera]').click();await stop.page.waitForFunction(()=>typeof window.qa.releasePermission==='function');await stop.page.locator('[data-sc-camera-stop]').click();await stop.page.evaluate(()=>window.qa.releasePermission());await stop.page.waitForFunction(()=>window.qa.allStopped(),{},{timeout:10000});assert.equal(stop.requests.length,1);assert.ok(await stop.page.locator('[name=sc-token]').isEnabled());await stop.context.close();console.log('PASS explicit stop during pending permission prevents late stream leak');
 const bg=await pageFixture(browser);await bg.page.locator('[data-sc-camera]').click();await bg.page.waitForFunction(()=>document.querySelector('[name=sc-token]')?.value==='00000000-0000-4000-8000-000000000100');await bg.page.evaluate(()=>window.qa.hide(true));assert.equal(await bg.page.locator('[name=sc-token]').inputValue(),'');assert.equal(bg.requests.length,1);await bg.context.close();console.log('PASS background clears even locally decoded credential');
 await browser.close();browser=await launch(club);
 const c=await pageFixture(browser,{kind:'club_card'});await c.page.locator('[data-sc-camera]').click();await c.page.waitForFunction(token=>document.querySelector('[name=sc-token]')?.value===token,clubToken,{timeout:20000});assert.ok(await c.page.evaluate(()=>window.qa.allStopped()));assert.equal(c.requests.length,1);c.page.once('dialog',d=>d.accept());await c.page.locator('[data-sc-qr]').click();await c.page.waitForSelector('[data-sc-weigh]');assert.equal(c.requests.at(-1).a.p_payload.method,'club_card');assert.equal(c.requests.at(-1).a.p_source,'club_event');await c.context.close();console.log('PASS genuine 256-bit club credential raster decoded by same worker, exact club control RPC');
 await browser.close();browser=await launch(other);
 const wrong=await pageFixture(browser);await wrong.page.locator('[data-sc-camera]').click();await wrong.page.waitForFunction(()=>document.querySelector('[data-sc-camera-status]').textContent.includes('Cámara activa'));await wrong.page.waitForTimeout(1500);assert.equal(await wrong.page.locator('[name=sc-token]').inputValue(),'');assert.equal(wrong.requests.length,1);await wrong.page.evaluate(()=>window.qa.offline(true));assert.equal(await wrong.page.locator('[name=sc-token]').count(),0);assert.ok(await wrong.page.evaluate(()=>window.qa.allStopped()));assert.equal(wrong.requests.length,1);await wrong.context.close();console.log('PASS real unrelated ticket QR raster ignored, offline stops camera without synchronization/confirmation');
 console.log('RESULT successful 5 widths + 10 additional camera/permission/privacy cases; real pixel decoder, synthetic video source, server RPC mock, NO physical hardware or remote network.');
}finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
