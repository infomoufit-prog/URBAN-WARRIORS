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

async function setup(browser,{kind='club_card',width=390,policy='camera=(self), geolocation=(), microphone=()',flag=true,denied=false}={}){
 const context=await browser.newContext({viewport:{width,height:900},locale:'es-ES',permissions:['camera'],serviceWorkers:'block'}),page=await context.newPage();
 const calls=[],external=[],club=id(1),user=id(2);
 await context.addInitScript(()=>{const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.qa={gum:[],streams:[],deny:null,delay:false};navigator.mediaDevices.getUserMedia=async c=>{qa.gum.push(c);if(qa.deny)throw new DOMException('fixture',qa.deny);if(qa.delay)await new Promise(resolve=>qa.release=resolve);const stream=await original(c);qa.streams.push(stream);return stream;};});
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url()),method=r.request().method();
  if(u.pathname.endsWith('/rest/v1/rpc/kx_sport_id_verify_v1')){
   if(method==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const a=r.request().postDataJSON();calls.push(a);assert.deepEqual(a,{p_token:uuid});
   return r.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify({valid:true,role:'miembro',number:'SYNTHETIC-DEMO',expires_at:'2027-01-01',tier:'green'})});
  }
  if(u.hostname!=='127.0.0.1'){external.push(u.origin+u.pathname);return r.fulfill({status:404,headers:cors,body:''});}
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',headers:{'Permissions-Policy':policy},body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="mount" style="max-width:950px;margin:auto;padding:12px"></main></body></html>'});
  if(u.pathname==='/config.js'){let s=fs.readFileSync(path.join(root,'config.js'),'utf8');s+=';window.UW_CONFIG.release.backendCapabilities.credentialCamera20233='+JSON.stringify(flag)+';';return r.fulfill({contentType:'text/javascript',body:s});}
  const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
  const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
  return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream',headers:{'Permissions-Policy':policy}});
 });
 if(kind==='sport_id')await page.goto('http://127.0.0.1:4197/sport-id.html');
 else{
  await page.goto('http://127.0.0.1:4197/');
  await page.evaluate(async({club,user,denied})=>{
   const {mountClubCards}=await import('/js/ui/club-card.js'),{state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{accountContextChanged}=await import('/js/core/account-context.js');
   window.UW_CONFIG.release.backendCapabilities.privateClubCards=true;window.UW_CONFIG.release.backendCapabilities.privateClubCardWithdrawals=true;
   state.session={id:user,scope:'kombax',rol:denied?'alumno':'direccion',active_club_role:denied?'alumno':'direccion',club_id:club,club:{id:club,nombre:'DEMO',logo_url:''}};client.session={access_token:'fixture-no-network',user:{id:user}};
   qa.calls=[];qa.rpc=async(name,args)=>{qa.calls.push({name,args});if(name==='kx_club_cards_list_v1')return {club_id:club,total:0,items:[]};if(name==='kx_club_card_verify_v1')return {valid:true,club_id:club,state:'active',expires_on:'2027-01-01'};throw Error('unexpected RPC');};
   qa.ctrl=mountClubCards(document.getElementById('mount'),{mode:'manager',rpc:qa.rpc});qa.switch=()=>{state.session={...state.session,id:'00000000-0000-4000-8000-000000000099'};window.dispatchEvent(new CustomEvent(accountContextChanged));};
  },{club,user,denied});
  if(!denied){await page.waitForSelector('.kxcc-qr-secondary');await page.locator('.kxcc-qr-secondary summary').click();await page.locator('[data-cc-action="verify"]').click();await page.waitForSelector('[data-cc-verify]');}
 }
 return {context,page,calls,external,club};
}
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kx-credentials-camera-'));let browser;try{
 const clubFile=path.join(dir,'club.y4m'),sportFile=path.join(dir,'sid.y4m');await fixture(clubFile,clubToken);await fixture(sportFile,'https://kombax.es/sport-id.html#'+uuid);
 browser=await launch(clubFile);
 for(const width of [360,390,430,1280]){
  const t=await setup(browser,{width});const p=t.page;assert.equal(await p.evaluate(()=>qa.gum.length),0);assert.equal(await p.evaluate(()=>qa.calls.length),1);
  await p.locator('[data-credential-start]').click();await p.waitForFunction(token=>document.querySelector('[data-cc-verify] input').value===token,clubToken,{timeout:20000});
  assert.equal(await p.evaluate(()=>qa.gum.length),1);assert.equal(await p.evaluate(()=>qa.gum[0].audio),false);assert.equal(await p.evaluate(()=>qa.gum[0].video.facingMode.ideal),'environment');assert.equal(await p.evaluate(()=>qa.calls.length),1);assert.ok(await p.evaluate(()=>qa.streams.every(s=>s.getTracks().every(x=>x.readyState==='ended'))));
  await p.locator('[data-cc-verify] [type=submit]').click();await p.waitForFunction(()=>document.querySelector('[data-cc-msg]').textContent.includes('vigente'));assert.deepEqual(await p.evaluate(()=>qa.calls.at(-1)),{name:'kx_club_card_verify_v1',args:{p_club:t.club,p_token:clubToken}});
  assert.equal(await p.locator('[data-cc-verify] input').inputValue(),'');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.equal(t.external.length,0);await t.context.close();console.log('PASS club',width,'genuine QR, scoped explicit verification and tracks stopped');
 }
 const off=await setup(browser,{flag:false});assert.equal(await off.page.locator('[data-credential-start]').count(),0);await off.context.close();
 const noRole=await setup(browser,{denied:true});assert.equal(await noRole.page.locator('[data-credential-start]').count(),0);await noRole.context.close();
 const blocked=await setup(browser,{policy:'camera=(), geolocation=(), microphone=()'});await blocked.page.locator('[data-credential-start]').click();await blocked.page.waitForFunction(()=>document.querySelector('[data-credential-status]').textContent.includes('denegado'));assert.equal(await blocked.page.evaluate(()=>qa.gum.length),0);assert.equal(await blocked.page.locator('[data-cc-verify] input').isEnabled(),true);await blocked.context.close();
 for(const error of ['NotAllowedError','NotFoundError']){
  const t=await setup(browser);await t.page.evaluate(n=>qa.deny=n,error);await t.page.locator('[data-credential-start]').click();
  await t.page.waitForFunction(()=>document.querySelector('[data-credential-status]').textContent.length>0&&document.querySelector('[data-credential-stop]').disabled);
  assert.equal(await t.page.evaluate(()=>qa.gum.length),1);assert.equal(await t.page.evaluate(()=>qa.calls.length),1);assert.equal(await t.page.locator('[data-cc-verify] input').isEditable(),true);await t.context.close();
 }
 const late=await setup(browser);await late.page.evaluate(()=>qa.delay=true);await late.page.locator('[data-credential-start]').click();await late.page.waitForFunction(()=>typeof qa.release==='function');await late.page.evaluate(()=>{qa.switch();qa.release();});await late.page.waitForFunction(()=>qa.streams.length>0&&qa.streams.every(s=>s.getTracks().every(x=>x.readyState==='ended')));assert.equal(await late.page.evaluate(()=>qa.calls.length),1);await late.context.close();
 const twice=await setup(browser);await twice.page.locator('[data-credential-start]').click();await twice.page.waitForFunction(token=>document.querySelector('[data-cc-verify] input').value===token,clubToken);await twice.page.locator('[data-credential-start]').click();await twice.page.waitForFunction(token=>qa.streams.length===2&&document.querySelector('[data-cc-verify] input').value===token,clubToken);assert.equal(await twice.page.evaluate(()=>qa.calls.length),1);assert.ok(await twice.page.evaluate(()=>qa.streams.every(s=>s.getTracks().every(x=>x.readyState==='ended'))));await twice.context.close();
 const change=await setup(browser);await change.page.locator('[data-credential-start]').click();await change.page.waitForFunction(()=>qa.streams.length>0);await change.page.evaluate(()=>qa.switch());await change.page.waitForFunction(()=>qa.streams.every(s=>s.getTracks().every(x=>x.readyState==='ended')));assert.equal(await change.page.locator('[data-credential-start]').count(),0);assert.equal(await change.page.evaluate(()=>qa.calls.length),1);await change.context.close();
 await browser.close();browser=await launch(sportFile);
 for(const width of [360,390,430,1280]){
  const t=await setup(browser,{kind:'sport_id',width});const p=t.page;await p.waitForSelector('#sport-id-reader input');assert.equal(t.calls.length,0);assert.equal(await p.locator('[data-credential-start],video').count(),0);
  await p.locator('#sport-id-reader input').fill(uuid);await p.locator('#sport-id-reader [type=submit]').click();await p.waitForSelector('#sport-id-status[data-valid="true"]');assert.equal(t.calls.length,1);assert.equal(await p.locator('#sport-id-reader input').inputValue(),'');
  await p.goto('http://127.0.0.1:4197/sport-id.html#'+uuid);await p.waitForSelector('#sport-id-status[data-valid="true"]');assert.equal(t.calls.length,2);assert.equal(await p.locator('[data-credential-start],video').count(),0);assert.equal(await p.evaluate(()=>qa.gum.length),0);assert.equal(t.external.length,0);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await t.context.close();console.log('PASS Sport ID',width,'public URL and manual token still verify, no camera');

 }
 const wrong=await setup(browser);await wrong.page.locator('[data-credential-start]').click();await wrong.page.waitForFunction(()=>qa.streams.length>0);await wrong.page.waitForTimeout(1000);assert.equal(await wrong.page.locator('[data-cc-verify] input').inputValue(),'');assert.equal(await wrong.page.evaluate(()=>qa.calls.length),1);await wrong.page.locator('[data-credential-stop]').click();assert.ok(await wrong.page.evaluate(()=>qa.streams.every(s=>s.getTracks().every(x=>x.readyState==='ended'))));await wrong.context.close();
 console.log('RESULT 8 responsive cases + 9 role/flag/policy/context/permission/late/repeated/wrong QR; club fake camera genuine pixels, public verifier no camera, synthetic credentials only.');
}finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
