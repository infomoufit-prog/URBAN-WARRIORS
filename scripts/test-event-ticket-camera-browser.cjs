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
const demoEvent=id(40),paid='KXEVT:'+uuid,free='KXFREE:'+uuid;
async function setup(browser,{width=390,camera=true,outcomes=[],denied=false}={}){
 const context=await browser.newContext({viewport:{width,height:900},locale:'es-ES',permissions:['camera'],serviceWorkers:'block'}),page=await context.newPage();
 const calls=[],external=[];let deniedBackend=denied;
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url()),method=r.request().method();
  if(u.pathname.startsWith('/rest/v1/rpc/')){
   if(method==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const name=u.pathname.split('/').pop(),a=r.request().postDataJSON();calls.push({name,a});
   assert.equal(r.request().headers().authorization,'Bearer synthetic-fixture');
   let out;
   if(name==='app_kombax_event_ticket_access_status_r6252')out={can_checkin:!deniedBackend};
   else if(name==='app_kombax_event_ticket_dashboard_r6252')out={capacity:10,used:0};
   else if(['app_kombax_event_ticket_checkin_r6252','kx_free_event_checkin_v1'].includes(name)){
    assert.equal(a.p_event_id||a.p_event,demoEvent);const outcome=outcomes.shift()||'valid';
    out={outcome,ok:outcome==='valid',status:outcome==='valid'?'used':'active',ticket_id:id(50),ticket_code:'KXT-00000000-01',used_at:outcome==='valid'?'2026-12-25T10:00:00Z':null};
   }else throw Error('unexpected RPC '+name);
   return r.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(out)});
  }
  if(u.hostname!=='127.0.0.1'){external.push(u.origin+u.pathname);return r.fulfill({status:404,headers:cors,body:''});}
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',headers:{'Permissions-Policy':'camera=(self), geolocation=(), microphone=()'},body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});
  const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});
 });
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async({event,actor,camera})=>{
  const {state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{openTicketAccessReader}=await import('/js/modules/event-ticket-access-reader.js');
  window.UW_CONFIG.release.backendCapabilities.eventTicketCamera20212=camera;
  const session={id:actor,scope:'kombax',rol:'kombax',nombre:'QA Organizer',club_id:null};state.session=session;client.session={user:{id:actor},access_token:'synthetic-fixture'};client.fresh=async()=>client.session;
  Object.defineProperty(globalThis,'BarcodeDetector',{configurable:true,value:undefined});
  const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);const streams=[];navigator.mediaDevices.getUserMedia=async c=>{const s=await gum(c);streams.push(s);return s;};window.qa={streams,close:()=>{window.dispatchEvent(new Event('kx-workspace-identity-changed'));}};
  await openTicketAccessReader({eventId:event,eventName:'EVENTO DEMO',dashboardHtml:()=>'<p>Dashboard de prueba</p>'});
 },{event:demoEvent,actor:id(1),camera});
 return {context,page,calls,external};
}
const mutations=t=>t.calls.filter(c=>c.name==='app_kombax_event_ticket_checkin_r6252'||c.name==='kx_free_event_checkin_v1');
(async()=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'kx-ticket-camera-'));let browser;try{
 const pp=path.join(d,'paid.y4m'),ff=path.join(d,'free.y4m'),ss=path.join(d,'sport.y4m');await fixture(pp,paid);await fixture(ff,free);await fixture(ss,'https://kombax.es/sport-id.html#'+uuid);
 browser=await launch(pp);
 for(const width of [360,390,430,768,1280]){
  const t=await setup(browser,{width,outcomes:['valid','already_used']});const p=t.page;await p.waitForSelector('#kx-checkin-camera-start');
  assert.equal(await p.evaluate(()=>qa.streams.length),0);assert.equal(mutations(t).length,0);
  await p.locator('#kx-checkin-camera-start').click();await p.waitForFunction(token=>document.querySelector('#kx-checkin-code')?.value===token,paid,{timeout:20000});
  assert.equal(mutations(t).length,0);assert.ok(await p.evaluate(()=>qa.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))));
  assert.equal(await p.locator('video').isHidden(),true);
  await p.locator('#kx-checkin-manual').click();await p.waitForFunction(()=>document.querySelector('#kx-checkin-result')?.textContent.includes('ACCESO REGISTRADO'));
  assert.equal(mutations(t).length,1);assert.deepEqual(mutations(t)[0].a,{p_event_id:demoEvent,p_code:paid});
  await p.locator('#kx-checkin-camera-start').click();await p.waitForFunction(token=>document.querySelector('#kx-checkin-code')?.value===token,paid,{timeout:20000});assert.equal(mutations(t).length,1);
  await p.locator('#kx-checkin-manual').click();await p.waitForFunction(()=>document.querySelector('#kx-checkin-result')?.textContent.includes('YA UTILIZADA'));
  assert.equal(mutations(t).length,2);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2&&document.querySelector('.detail-modal-body').scrollWidth<=document.querySelector('.detail-modal-body').clientWidth+2));assert.equal(t.external.length,0);await t.context.close();console.log('PASS',width,'camera decodes ticket, explicit access, duplicate blocked, no external traffic');
 }
 const noCamera=await setup(browser,{camera:false});assert.equal(await noCamera.page.locator('#kx-checkin-camera-start').count(),0);await noCamera.page.locator('#kx-checkin-code').fill(paid);await noCamera.page.locator('#kx-checkin-manual').click();await noCamera.page.waitForFunction(()=>document.querySelector('#kx-checkin-result')?.textContent.includes('ACCESO REGISTRADO'));assert.equal(mutations(noCamera).length,1);await noCamera.context.close();console.log('PASS manual fallback with camera flag off');
 const forbidden=await setup(browser,{denied:true});assert.equal(await forbidden.page.locator('#kx-checkin-camera-start').count(),0);assert.equal(mutations(forbidden).length,0);await forbidden.context.close();console.log('PASS unauthorized reader closed');
 const change=await setup(browser);await change.page.locator('#kx-checkin-camera-start').click();await change.page.waitForFunction(token=>document.querySelector('#kx-checkin-code')?.value===token,paid,{timeout:20000});await change.page.evaluate(()=>qa.close());await change.page.waitForFunction(()=>!document.querySelector('#kx-checkin-code'));assert.equal(mutations(change).length,0);await change.context.close();console.log('PASS identity change clears code before mutation');
 await browser.close();browser=await launch(ff);const f=await setup(browser);await f.page.locator('#kx-checkin-camera-start').click();await f.page.waitForFunction(token=>document.querySelector('#kx-checkin-code')?.value===token,free,{timeout:20000});await f.page.locator('#kx-checkin-manual').click();await f.page.waitForFunction(()=>document.querySelector('#kx-checkin-result')?.textContent.includes('ACCESO REGISTRADO'));assert.deepEqual(mutations(f)[0],{name:'kx_free_event_checkin_v1',a:{p_event:demoEvent,p_token:uuid}});await f.context.close();console.log('PASS free ticket routed separately');
 await browser.close();browser=await launch(ss);const s=await setup(browser);await s.page.locator('#kx-checkin-camera-start').click();await s.page.waitForFunction(()=>qa.streams.length===1);await s.page.waitForTimeout(1400);assert.equal(await s.page.locator('#kx-checkin-code').inputValue(),'');assert.equal(mutations(s).length,0);await s.page.locator('#kx-checkin-camera-stop').click();assert.ok(await s.page.evaluate(()=>qa.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))));await s.context.close();console.log('PASS Sport ID not accepted as ticket');
 console.log('RESULT 10 PASS; actual pixel decoder + virtual camera, mocked API; no physical hardware or payment.');
}finally{await browser?.close();fs.rmSync(d,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
