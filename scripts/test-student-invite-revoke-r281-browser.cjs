// Isolated UI regression: actual Mi Club > Personas > Alumnos renderer,
// real confirmation controls, synthetic repositories; no auth, mail or prod IO.
// Run with Playwright/Chromium installed, or KOMBAX_PLAYWRIGHT_PATH and KOMBAX_CHROMIUM_PATH.
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../web');
const styles=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g)||[]).join('');
const fixture=`
window.UW_CONFIG={supabase:{url:location.origin+'/auth-fixture',anonKey:'qa-only'},release:{backendCapabilities:{studentInvites:true}}};
const {state}=await import('/js/core/state.js');
const {backend}=await import('/js/core/backend.js');
const {repos}=await import('/js/core/repositories.js');
const {renderMembers}=await import('/js/modules/groups-members.js');
state.session={id:'fixture-account',club_id:'club-fixture',scope:'club',rol:'direccion'};
state.route='members';
const members=[{id:'bound-fixture',nombre:'Ficha',apellidos:'de prueba',email:'qa@fixture-kombax-mail.com',fecha_nacimiento:'1995-03-05',estado:'activo'}];
const row={id:'pending-fixture',socio_id:null,email:location.search.includes('reserved')?'alumno-futuro@example.com':'alumno-futuro@fixture-kombax-mail.com',status:'pending',expires_at:'2099-12-01'};
for(const obj of [repos.members,repos.documents,repos.catalog,repos.groups,repos.tariffs])for(const k of Object.keys(obj))if(typeof obj[k]==='function')obj[k]=async()=>[];
repos.members.list=async()=>members;
repos.accessCodes.get=async()=>({});
backend.readRpc=async name=>{if(name==='app_kombax_student_invites_list_r281')return [{...row}];throw Error('Unexpected mocked RPC '+name);};
window.qa={writes:[],switchActor(){state.session.id='other-fixture';},restoreActor(){state.session.id='fixture-account';}};
backend.writeRpc=async(name,args)=>{
 window.qa.writes.push({name,args});
 if(name==='app_kombax_student_invite_revoke_r281'&&args.p_club_id==='club-fixture'&&args.p_invitation_id===row.id){
  row.status='revoked';return {id:row.id,status:'revoked',ok:true};
 }
 throw Error('Unexpected mocked write');
};
await renderMembers();
window.qaReady=true;
`;
const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'<body><main id="main-view"></main><script type="module" src="/fixture.js"></script></body></html>';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [360,390,430,768,1280])for(const reserved of [false,true]){
   const page=await browser.newPage({viewport:{width,height:1000},locale:'es-ES',reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/*',async r=>{
    const u=new URL(r.request().url());
    // Requests can only be fulfilled from synthetic content or source assets.
    if(u.hostname!=='127.0.0.1'||r.request().method()!=='GET')return r.abort();
    if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
    if(u.pathname==='/fixture.js')return r.fulfill({contentType:'text/javascript',body:fixture});
    const f=path.resolve(root,'.'+u.pathname);
    if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
    return r.fulfill({path:f,contentType:mime[path.extname(f)]});
   });
   await page.goto('http://127.0.0.1:4189/'+(reserved?'?reserved=1':''));
   await page.waitForFunction(()=>window.qaReady);
   await page.locator('[data-student-revoke]').waitFor({state:'attached'});
   if(reserved){assert.equal(await page.locator('[data-student-copy],[data-student-mail]').count(),0);assert.match(await page.locator('body').innerText(),/Bloqueada · dirección reservada o de prueba/);assert.doesNotMatch(await page.locator('body').innerText(),/alumno-futuro@example\.com|Correo rechazado/);}
   await page.locator('details.kx-invite-actions summary').click();
   await page.locator('[data-student-revoke]').click();
   await page.locator('#modal-cancel').click();
   assert.equal(await page.evaluate(()=>window.qa.writes.length),0,'cancel must not mutate');

   // Change account while confirmation is open: must not send a stale write.
   await page.locator('[data-student-revoke]').click();
   await page.evaluate(()=>window.qa.switchActor());
   await page.locator('#modal-submit').click();
   await page.locator('#modal-error:not([hidden])').waitFor();
   assert.equal(await page.evaluate(()=>window.qa.writes.length),0,'stale actor must not mutate');
   await page.locator('#modal-cancel').click();
   await page.evaluate(()=>window.qa.restoreActor());

   await page.locator('[data-student-revoke]').click();
   await page.locator('#modal-submit').click();
   await page.locator('[data-student-renew]').waitFor({state:'attached'});
   assert.equal(await page.locator('[data-student-revoke],[data-student-copy],[data-student-mail]').count(),0);
   assert.deepEqual(await page.evaluate(()=>window.qa.writes),[{name:'app_kombax_student_invite_revoke_r281',args:{p_club_id:'club-fixture',p_invitation_id:'pending-fixture'}}]);
   await page.locator('#modal-layer').waitFor({state:'detached'});
   await page.locator('details.kx-invite-actions summary').click();
   await page.locator('[data-student-renew]').click();
   await page.locator('#modal-form').waitFor();
   const email=page.locator('#modal-form input[name=email]');
   assert.equal(await email.inputValue(),reserved?'':'alumno-futuro@fixture-kombax-mail.com','renewal must permit correction, not send old link');
   await email.fill('corrected@fixture-kombax-mail.com');
   await page.locator('#modal-cancel').click();
   assert.equal(await page.evaluate(()=>window.qa.writes.length),1,'opening renewal must not send');
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('PASS',width,reserved?'reserved':'valid','actual Alumnos renderer: cancel, stale actor blocked, revoke once and editable renewal (synthetic transport)');
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
