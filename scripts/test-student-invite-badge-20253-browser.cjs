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
const now=Date.parse('2027-01-01T00:00:00+01:00');
Date.now=()=>now;
const member=id=>({id,nombre:id,apellidos:'Prueba',email:'shared@fixture-kombax-mail.com',fecha_nacimiento:id==='tutor'?'2014-03-05':'1995-03-05',estado:'activo',kombax_acceso_estado:'invitacion_pendiente',...(id==='tutor'?{kombax_acceso_modo:'tutor'}:{})});
const members=['expired','revoked','live','tutor','blocked','accepted','unknown','future_only','active','other_member'].map(member);
members.find(m=>m.id==='active').kombax_acceso_estado='activo';
const inv=(id,socio_id,status,expires_at,email='shared@fixture-kombax-mail.com')=>({id,socio_id,status,expires_at,email});
const rows=[
 inv('past','expired','pending','2026-12-31T23:59:59+01:00'),
 inv('exact','expired','sent','2026-12-31T23:00:00Z'),
 inv('rev','revoked','revoked','2027-01-04T00:00:00Z'),
 inv('new','live','sent','2027-01-01T00:00:01+01:00'),
 inv('older','live','expired','2026-12-25T00:00:00Z'),
 inv('guardian','tutor','sent','2027-01-04T00:00:00Z'),
 inv('reserved','blocked','pending','2027-01-04T00:00:00Z','student@example.com'),
 inv('accepted','accepted','accepted','2026-12-25T00:00:00Z'),
 inv('bad','unknown','pending','invalid'),
 inv('future',null,'pending','2027-01-04T00:00:00Z'),
 inv('other','unrelated','sent','2027-01-04T00:00:00Z')
];
for(const obj of [repos.members,repos.documents,repos.catalog,repos.groups,repos.tariffs])for(const k of Object.keys(obj))if(typeof obj[k]==='function')obj[k]=async()=>[];
repos.members.list=async()=>members;
repos.accessCodes.get=async()=>({});
window.qa={writes:0,club:'club-fixture',mode:'complete',async refresh(mode){this.mode=mode;await renderMembers();},async switchTenant(){this.club='other-fixture';state.session={...state.session,club_id:this.club};await renderMembers();}};
backend.readRpc=async (name,args)=>{
 if(args?.p_club_id!==window.qa.club)throw Error('wrong tenant');
 if(window.qa.club==='other-fixture')return [];
 if(window.qa.mode==='unavailable')throw Error('not available');
 if(window.qa.mode==='old'&&name==='app_kombax_student_invites_list_r281')throw Object.assign(Error('old'),{code:'42883'});
 if(['app_kombax_student_invites_list_r281','app_kombax_student_invites_list_r280'].includes(name)){
  if(window.qa.mode==='truncated')return [...rows,...Array.from({length:100-rows.length},(_,i)=>inv('external'+i,null,'expired','2026-12-01T00:00:00Z'))];
  return rows;
 }
 throw Error('Unexpected mocked RPC '+name);
};
backend.writeRpc=async()=>{window.qa.writes++;throw Error('unexpected write');};
await renderMembers();
window.qaReady=true;
`;
const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'<body><main id="main-view"></main><script type="module" src="/fixture.js"></script></body></html>';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [360,390,844,1280]){
   const page=await browser.newPage({viewport:{width,height:width===844?390:960},locale:'es-ES',reducedMotion:'reduce'}),errors=[];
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
   await page.goto('http://127.0.0.1:4189/');
   await page.waitForFunction(()=>window.qaReady);
   const badge=async id=>page.locator('[data-member-row]').filter({has:page.locator('.activate-kombax-member[data-id="'+id+'"],.edit-member[data-id="'+id+'"]')}).locator('td:nth-child(4) .badge').innerText();
   assert.equal(await badge('expired'),'Caducada');
   assert.equal(await badge('revoked'),'Revocada');
   assert.equal(await badge('live'),'Invitación pendiente');
   assert.equal(await badge('tutor'),'Invitación pendiente');
   assert.match(await badge('blocked'),/Bloqueada/);
   for(const id of ['accepted','unknown','future_only','other_member'])assert.equal(await badge(id),'Estado de acceso sin confirmar');
   assert.equal(await badge('active'),'Activo en KOMBAX');
   assert.equal(await page.locator('[data-student-renew]').count(),4,'history preserved');
   for(const mode of ['truncated','old','unavailable']){
    await page.evaluate(m=>window.qa.refresh(m),mode);
    assert.equal(await badge('expired'),'Estado de acceso sin confirmar');
    assert.equal(await badge('revoked'),'Estado de acceso sin confirmar');
    assert.equal(await badge('live'),mode==='unavailable'?'Estado de acceso sin confirmar':'Invitación pendiente');
   }
   await page.evaluate(()=>window.qa.switchTenant());
   assert.equal(await badge('live'),'Estado de acceso sin confirmar');
   assert.equal(await page.evaluate(()=>window.qa.writes),0);
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('PASS',width,'Alumnos invitation status: year boundary, exact pupil or tutor binding, blocked/accepted/direct, complete vs truncated/failed legacy and tenant change; zero writes');
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
