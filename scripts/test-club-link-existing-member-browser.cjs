// Actual Personas / Consultas de acceso renderer; all I/O synthetic; no production network.
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../web');
const styles=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g)||[]).join('');
const fixture=`
window.UW_CONFIG={supabase:{url:location.origin+'/auth-fixture',anonKey:'qa-only'},release:{backendCapabilities:{studentInvites:false}}};
const {state}=await import('/js/core/state.js');
const {repos}=await import('/js/core/repositories.js');
const {accountContextChanged}=await import('/js/core/account-context.js');
const {renderMembers}=await import('/js/modules/groups-members.js');
const u=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=u(1),actor=u(2),thread=u(3),student=u(4);
state.session={id:actor,club_id:club,scope:'club',rol:'direccion'};
state.route='members';
const members=[{id:student,nombre:'DEMO alumno',apellidos:'Histórico',telefono:'+34000000123',email:'',fecha_nacimiento:null,estado:'activo',kombax_acceso_estado:'sin_activar'}];
for(const obj of [repos.members,repos.documents,repos.catalog,repos.groups,repos.tariffs])for(const k of Object.keys(obj))if(typeof obj[k]==='function')obj[k]=async()=>[];
repos.members.list=async()=>members;
repos.accessCodes.get=async()=>({});
repos.members.interests=async()=>[{thread_id:thread,request_kind:'member',account_name:'DEMO solicitante',account_email:'person@fixture-kombax.invalid',message:'DEMO'}];
window.qa={u,club,thread,student,writes:[],reads:[],saves:[],fail:false,wrongScope:false,reset:async()=>{state.session={id:actor,club_id:club,scope:'club',rol:'direccion'};window.qa.fail=false;window.qa.wrongScope=false;await renderMembers()},switchActor(){state.session.id=u(6);window.dispatchEvent(new CustomEvent(accountContextChanged));}};
repos.members.saveBatch=async(member,enrollments)=>{window.qa.saves.push({member,enrollments});return {ok:true}};
repos.kombaxMemberships.memberLinkCandidates=async(id,query,offset)=>{
 window.qa.reads.push({id,query,offset});
 if(window.qa.wrongScope)return {thread_id:thread,club_id:u(99),total:0,items:[]};
 if(id!==thread)throw Error('wrong thread');
 const all=Array.from({length:51},(_,i)=>({id:u(100+i),nombre:'DEMO',apellidos:'Alternativo '+i,telefono_fin:'0123',nombre_coincide:false,email_coincide:null}));
 all.unshift({id:student,nombre:'DEMO alumno',apellidos:'Histórico',telefono_fin:'0123',nombre_coincide:true,email_coincide:null});
 const matched=query?all.filter(x=>(x.nombre+' '+x.apellidos+' '+x.telefono_fin).toLowerCase().includes(query.toLowerCase())):all;
 return {club_id:club,thread_id:thread,total:matched.length,items:matched.slice(offset,offset+50)}
};
repos.kombaxMemberships.resolveMemberClubLink=async(id,target)=>{
 window.qa.writes.push({id,target});
 if(window.qa.fail)throw Error('KOMBAX_SELECTED_STUDENT_NOT_FOUND');
 return {ok:true,estado:'aprobada',club_id:club,thread_id:id,socio_id:target||u(50),membership_created:!target};
};
await renderMembers();window.qaReady=true;
`;
const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'<body><main id="main-view"></main><script type="module" src="/fixture.js"></script></body></html>';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const [width,height] of [[360,800],[390,844],[430,932],[844,390],[768,1024],[1280,900]]){
   const page=await browser.newPage({viewport:{width,height},locale:'es-ES',reducedMotion:'reduce'}),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/*',async r=>{
     const u=new URL(r.request().url());
     if(u.hostname!=='127.0.0.1'||r.request().method()!=='GET')return r.abort();
     if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
     if(u.pathname==='/fixture.js')return r.fulfill({contentType:'text/javascript',body:fixture});
     const f=path.resolve(root,'.'+u.pathname);
     if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
     return r.fulfill({path:f,contentType:mime[path.extname(f)]});
   });
   await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
   const open=async()=>{await page.getByRole('button',{name:'Autorizar miembro'}).click();await page.locator('#modal-form').waitFor();await page.locator('[data-member-link-status]').filter({hasText:'Fichas encontradas'}).waitFor();};
   const choice=page.locator('#modal-form [name=decision]'),target=page.locator('#modal-form [name=socio_id]'),confirm=page.locator('#modal-form [name=identity_confirmed]'),submit=page.locator('#modal-submit'),query=page.locator('#modal-form [name=query]');
   const student=await page.evaluate(()=>window.qa.student);
   await open();assert.ok(await submit.isDisabled());assert.ok(await target.isDisabled());
   await choice.selectOption('existing');assert.ok(await submit.isDisabled());
   assert.equal(await target.locator('option').count(),51);
   await page.locator('[data-member-link-next]').click();await page.waitForFunction(()=>document.querySelector('[data-member-link-status]')?.textContent.includes('51–52'));
   assert.equal(await target.locator('option').count(),3);
   await page.locator('[data-member-link-previous]').click();await page.waitForFunction(()=>document.querySelector('[data-member-link-status]')?.textContent.includes('1–50'));
   await query.fill('Histórico');assert.ok(await submit.isDisabled());await page.locator('[data-member-link-search]').click();await page.waitForFunction(()=>document.querySelector('[data-member-link-status]')?.textContent.includes('1–1'));
   assert.equal(await target.locator('option').count(),2);await target.selectOption(student);assert.ok(await submit.isDisabled());
   await confirm.check();assert.equal(await submit.isEnabled(),true);
   assert.ok(await page.locator('.modal').evaluate(x=>x.scrollWidth<=x.clientWidth+2),'modal horizontal overflow');
   await submit.click();await page.waitForFunction(()=>window.qa.writes.length===1);await page.locator('#modal-layer').waitFor({state:'detached'});
   assert.deepEqual(await page.evaluate(()=>window.qa.writes[0]),{id:await page.evaluate(()=>window.qa.thread),target:student});

   await open();await choice.selectOption('new');assert.ok(await target.isDisabled());assert.ok(await submit.isDisabled());await confirm.check();await submit.click();await page.waitForFunction(()=>window.qa.writes.length===2);await page.locator('#modal-layer').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.qa.writes[1].target),null);

   await open();await choice.selectOption('existing');await target.selectOption(student);await confirm.check();await page.evaluate(()=>window.qa.fail=true);await submit.click();await page.locator('#modal-error:not([hidden])').waitFor();assert.match(await page.locator('#modal-error').innerText(),/ficha seleccionada/);assert.ok(await submit.isDisabled());assert.equal(await page.evaluate(()=>window.qa.writes.length),3);
   await page.locator('#modal-close').click();await page.evaluate(()=>window.qa.reset());

   await open();await choice.selectOption('existing');await target.selectOption(student);await confirm.check();await page.evaluate(()=>window.qa.switchActor());assert.ok(await submit.isDisabled());assert.equal(await target.locator('option').count(),1);assert.equal(await page.evaluate(()=>window.qa.writes.length),3);await page.locator('#modal-close').click();await page.evaluate(()=>window.qa.reset());

   await page.evaluate(()=>window.qa.wrongScope=true);await page.getByRole('button',{name:'Autorizar miembro'}).click();await page.locator('[data-member-link-status]').filter({hasText:'No se pudo comprobar'}).waitFor();assert.ok(await submit.isDisabled());await page.locator('#modal-close').click();await page.evaluate(()=>window.qa.reset());
   // Existing flexible administrative creation remains available with no email/group/DOB.
   await page.getByRole('button',{name:'Nuevo alumno'}).click();
   await page.locator('#modal-form [name=nombre]').fill('DEMO');
   await page.locator('#modal-form [name=apellidos]').fill('Alta rápida');
   await page.locator('#modal-form [name=telefono]').fill('+34000000123');
   assert.equal(await page.locator('#modal-form [name=email]').isVisible(),true);assert.equal(await page.locator('#modal-form [name=email]').evaluate(x=>x.required),false);
   await page.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.saves.length===1);
   const saved=await page.evaluate(()=>window.qa.saves[0]);assert.equal(saved.member.email,'');assert.equal(saved.member.fecha_nacimiento,'');assert.deepEqual(saved.enrollments,[]);
   assert.deepEqual(errors,[]);await page.close();
   console.log('PASS',width+'x'+height,'actual member route explicit link/new, search/paging, scope/errors, quick alta unchanged');
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
