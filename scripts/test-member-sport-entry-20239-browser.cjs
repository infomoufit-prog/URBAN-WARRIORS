const cp=require('node:child_process');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=process.cwd(),club='20000000-0000-4000-8000-000000000001',member='30000000-0000-4000-8000-000000000001',actor='10000000-0000-4000-8000-000000000001';
const demoSnapshot={version:'ES-20235.2',title:'Asociación club · DEMO 20235',club_name:'Club Demo',club_logo:'/assets/kombax-symbol.png',club_cif:'G00000000',controller:'Club Demo',contact:'demo@example.invalid',address:'Calle Demo',terms:'Condiciones de inscripción de prueba y normas del club.',fee_note:'Cuota acordada: 25 € al mes, sin alterar la tarifa.',retention:'Durante la relación con el club y plazos aplicables.',recipients:'Personal autorizado del club.',member_name:'Menor Demo',dob:'2015-01-01',enrolled_on:'2026-12-28',phone:null,email:null,guardian_name:'Madre Demo',emergency_name:null,emergency_phone:null,minor:true,activities:'Kickboxing / Grupo A',tariff_name:'Cuota Club',tariff_amount:25,tariff_period:'mensual',entry_fee:10,purpose:'Gestionar inscripción y relación con el club.',basis:'Relación solicitada y obligaciones legales; imagen opcional.',rights:'Acceso, rectificación, supresión y retirada; contactar con el club y la AEPD.',private_image_notice:'Foto identificación interna, sin publicación.',public_image_notice:'Fotos y vídeos en web y redes públicas del club.',public_channels:'https://demo.invalid/club',signature_notice:'Firma electrónica simple realizada por el firmante; no cualificada. Identidad comprobada presencialmente por el club.'};
const pHash='a'.repeat(64),eHash='b'.repeat(64);
const styles='<link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/enrollment-sheet.css">';
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const mime=f=>f.endsWith('.mjs')||f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':f.endsWith('.png')?'image/png':f.endsWith('.svg')?'image/svg+xml':f.endsWith('.woff2')?'font/woff2':undefined;
(async()=>{
const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const [width,height] of (process.env.KX_PENDING_ONE?[[390,844]]:[[360,800],[390,844],[430,932],[768,1024],[844,390],[1280,900]])){
 const context=await browser.newContext({viewport:{width,height},locale:'es-ES',serviceWorkers:'block',acceptDownloads:true});
 const page=await context.newPage(),errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
 let record=null,token=null,pdfBytes=null,managerWrites=[],guestWrites=[],registered=0;
 const other='30000000-0000-4000-8000-000000000002',group='40000000-0000-4000-8000-000000000003';
 const student={id:member,club_id:club,nombre:'Menor',apellidos:'Demo',fecha_nacimiento:'2015-01-01',tutor_nombre:'Madre Demo',estado:'activo',fecha_alta:'2026-12-28'};
 const respond=(r,data,status=200)=>r.fulfill({status,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'},contentType:'application/json',body:JSON.stringify(data)});
 const segment=(f)=>/app_kx_enrollment_sheet_(\w+)_2023[56]$/.exec(f)?.[1];
 async function rpc(action,x){
  if(action==='draft'){
   managerWrites.push(action);assert.equal(x.p_member,member);assert.equal(x.p_club,club);assert.equal(x.p_confirm,true);assert.equal(x.p_token_hash,undefined);assert.equal(x.p_identity_checked,undefined);assert.equal(x.p_settings.title,demoSnapshot.title);assert.equal(x.p_settings.guardian_expected,'Madre Demo');assert.equal(x.p_replace,null);
   assert.equal(record,null,'no duplicate draft');record={id:x.p_id,member_id:member,state:'pending',title:demoSnapshot.title,snapshot:{...demoSnapshot,title:x.p_settings.title,fee_note:x.p_settings.fee,guardian_name:x.p_settings.guardian_expected},snapshot_hash:pHash,prepared_at:'2026-12-28T18:00:00Z',expires_at:'2026-12-28T18:00:00Z',link_active:false,signer:null,evidence_hash:null,signed_at:null};return record;
  }
  if(action==='resume'){managerWrites.push(action);assert.equal(x.p_club,club);assert.equal(x.p_member,member);assert.equal(x.p_id,record.id);assert.equal(x.p_snapshot_hash,pHash);assert.equal(x.p_identity_checked,true);assert.equal(x.p_confirm,true);assert.match(x.p_token_hash,/^[0-9a-f]{64}$/);assert.notEqual(x.p_token_hash,token);token=x.p_token_hash;record={...record,state:'pending',resumed:true,link_active:true,expires_at:new Date(Date.now()+20*60e3).toISOString()};return record;}
  if(action==='pending_list')return record?[{id:record.id,member_id:member,state:record.state,title:record.title,member_name:record.snapshot.member_name,prepared_at:record.prepared_at,signed_at:record.signed_at,pdf_hash:record.pdf_hash,link_active:record.link_active}]:[];
  if(action==='list')throw Error('wrong gated read');
  if(action==='get'){assert.equal(x.p_id,record.id);assert.equal(x.p_member,member);return record;}
  if(action==='archive_pdf'){managerWrites.push(action);assert.equal(x.p_evidence_hash,eHash);pdfBytes=Buffer.from(x.p_pdf_base64,'base64');assert.equal(pdfBytes.subarray(0,5).toString(),'%PDF-');record.pdf_hash=hash(pdfBytes);return {id:record.id,pdf_hash:record.pdf_hash,created:true};}
  if(action==='pdf')return {id:record.id,pdf_hash:record.pdf_hash,pdf_base64:pdfBytes.toString('base64')};
  if(action==='cancel'){record.state='cancelled';return true;}
  throw Error('unexpected RPC '+action);
 }
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url()),a=segment(u.pathname);
  if(a&&['guest','sign'].includes(a)){
   if(r.request().method()==='OPTIONS')return respond(r,{});
   assert.equal(r.request().headers().authorization,undefined,'never reuse manager auth in guest');
   const b=r.request().postDataJSON();if(hash(b.p_token)!==token||record?.state!=='pending')return respond(r,{},403);
   if(a==='guest')return respond(r,record);
   guestWrites.push(b);assert.equal(b.p_relationship,'madre');assert.equal(b.p_internal_image,true);assert.equal(b.p_public_image,false);assert.equal(b.p_personal_signature,true);assert.equal(b.p_snapshot_hash,pHash);assert.ok(b.p_signature.flat().length>=2);
   record={...record,state:'signed',link_active:false,signed_at:'2026-12-28T18:05:00Z',evidence_hash:eHash,strokes:b.p_signature,signer:{name:b.p_signer_name,relationship:b.p_relationship,terms_accepted:true,privacy_read:true,internal_image:true,public_image:false}};return respond(r,record);
  }
  if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort();}
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"><div></div></main><div id="toast-container"></div></body></html>'});
  if(u.pathname==='/js/core/enrollment-sheet-pdf-20235-fixture.js')return r.fulfill({path:path.resolve(root,'scripts/fixtures/enrollment-sheet-pdf-20235.mjs'),contentType:'text/javascript'});
  const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
  return r.fulfill({path:f,contentType:mime(f)});
 });
 await page.exposeFunction('qaRpc',rpc);
 await page.goto('http://127.0.0.1:4197/');
 const bootstrap=()=>page.evaluate(async({club,member,actor,student,other,group})=>{
 window.UW_CONFIG.release.backendCapabilities.enrollmentPending20236=true;window.UW_CONFIG.release.backendCapabilities.memberSportRecord20237=true;window.UW_CONFIG.release.backendCapabilities.memberSportPublication20237=false;
  const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderMembers}=await import('/js/modules/groups-members.js'),{mountEnrollmentSheetArchive}=await import('/js/modules/enrollment-sheet-admin.js');
  const {closeModal}=await import('/js/ui/components.js');
  state.session={id:actor,club_id:club,scope:'club',rol:'secretaria',roles:['secretaria'],club:{nombre:'Club Demo',id:club}};state.route='members';client.session={user:{id:actor},access_token:'demo-only'};
  client.rpc=async(n,x)=>window.qaRpc(n.match(/app_kx_enrollment_sheet_(\w+)_2023[56]$/)?.[1],x);
  backend.select=async(table)=>table==='socios'?[student]:table==='clubes'?[{id:club,nombre:'Club Demo',email:'demo@example.invalid',direccion:'Calle Demo'}]:[];
  const records=new Map(),reads=[],writes=[];const canonical=other,foreign='40000000-0000-4000-8000-000000000009',inactive='40000000-0000-4000-8000-000000000008';
  const dto=id=>({member:id,name:id===member?'DEMO menor':'DEMO adulto',private:true,canonical:id===canonical,editable:id!==canonical,revision:records.get(id)?.revision||0,record:records.get(id)?.record||null});
  backend.globalReadRpc=async(n,a)=>{if(n==='kx_club_member_sport_record_read_20237'){if(a.p_club!==club||![member,other].includes(a.p_socio))throw Error('wrong member');reads.push(a);return dto(a.p_socio);}return [];};
  backend.globalWriteRpc=async(n,a,guard)=>{if(n!=='kx_club_member_sport_record_save_20237'||a.p_club!==club||a.p_socio!==member||!guard()||a.p_revision!==dto(member).revision)throw Error('forbidden');writes.push(a);await new Promise(resolve=>setTimeout(resolve,400));records.set(member,{revision:a.p_revision+1,record:{sporting_name:a.p_name,discipline:a.p_discipline,category_kg:a.p_weight,fights:a.p_fights,wins:a.p_wins,losses:a.p_losses,draws:a.p_draws,no_contests:a.p_nc,level:'amateur'}});return dto(member);};
  for(const key of ['enrollments','claims','interests'])repos.members[key]=async()=>[];
  repos.members.list=async()=>[student,{...student,id:other,nombre:'Adulto',fecha_alta:'2026-12-01',fecha_nacimiento:'1990-01-01'},{...student,id:inactive,estado:'baja'},{...student,id:foreign,club_id:'40000000-0000-4000-8000-000000000007'}];repos.members.enrollments=async()=>[{socio_id:other,grupo_id:group,activa:true}];repos.members.saveBatch=async(v)=>{window.savedMember=v;return {socio_id:member}};
  repos.catalog.disciplines=async()=>[];repos.catalog.grades=async()=>[];repos.accessCodes.get=async()=>null;repos.groups.list=async()=>[{id:group,nombre:'Grupo Demo',activo:true}];repos.tariffs.list=async()=>[];repos.documents.list=async()=>[];
  window.open=(url)=>{window.handoff=url;return null;};window.confirm=()=>true;
  window.qa={state,client,renderMembers,closeModal,mountEnrollmentSheetArchive,reads,writes,foreign,inactive};await renderMembers();
 },{club,member,actor,student,other,group});await bootstrap();
 // The canonical Competitor path is separate from the adult member publication path.
 await page.evaluate(async()=>{window.UW_CONFIG.release.backendCapabilities.clubFighterDelegation20220=true;window.UW_CONFIG.release.backendCapabilities.memberSportPublication20237=true;await qa.renderMembers();});
 const heading=page.locator('section.card').filter({has:page.locator('#club-fighter-drafts')}).locator('p');
 assert.match(await heading.textContent(),/No requiere identidad Competidor/);assert.match(await heading.textContent(),/mayoría de edad acreditada/);assert.match(await heading.textContent(),/menores siguen privadas/);
 await page.evaluate(async()=>{window.UW_CONFIG.release.backendCapabilities.memberSportPublication20237=false;await qa.renderMembers();});
 assert.match(await heading.textContent(),/identidad Competidor verificada/,'legacy path unchanged with member publication off');
 const entry=page.locator('.member-sport-record');await entry.first().waitFor();assert.equal(await entry.count(),2);assert.deepEqual((await entry.evaluateAll(es=>es.map(e=>e.dataset.id))).sort(),[member,other].sort());
 assert.equal(await entry.first().evaluate(el=>!el.closest('.kx-member-more')),true,'direct visible button');
 await page.locator('.member-sport-record[data-id="'+member+'"]').click();await page.locator('[data-msr-form]').waitFor();assert.equal(await page.locator('[name=sporting_name]').inputValue(),'DEMO menor');assert.equal(await page.evaluate(()=>qa.writes.length),0);
 await page.locator('[name=discipline]').fill('Boxeo');await page.locator('[name=sporting_name]').fill('DEMO nombre deportivo');await page.locator('[name=category_kg]').fill('72.5');await page.locator('[name=fights]').fill('3');await page.locator('[name=wins]').fill('2');await page.locator('[name=losses]').fill('1');await page.locator('[data-msr-form] button[type=submit]').click();assert.equal(await page.locator('[name=sporting_name]').isDisabled(),true,'no unsaved input during write');await page.waitForFunction(()=>document.querySelector('[data-msr-status]')?.textContent.includes('Guardada y comprobada'));assert.equal(await page.evaluate(()=>qa.writes.length),1);assert.match(await page.locator('[data-msr-host] > h3').textContent(),/DEMO nombre deportivo/,'confirmed sporting name must replace old roster name');
 assert.equal(await page.locator('[data-member-publish]').count(),0);await page.evaluate(()=>qa.closeModal());
 await page.locator('.member-sport-record[data-id="'+other+'"]').click();await page.locator('[data-msr-form]').waitFor();assert.equal(await page.locator('[name=sporting_name]').isDisabled(),true);assert.equal(await page.locator('[data-msr-form] button[type=submit]').count(),0);assert.equal(await page.evaluate(()=>qa.writes.length),1);await page.evaluate(()=>qa.closeModal());
 await page.locator('.edit-member[data-id="'+member+'"]').click();await page.locator('[data-member-sport-edit]').waitFor();await page.locator('[data-member-sport-edit]').click();await page.locator('[data-msr-form]').waitFor();assert.equal(await page.locator('[name=discipline]').inputValue(),'Boxeo');assert.equal(await page.locator('[name=sporting_name]').inputValue(),'DEMO nombre deportivo');assert.equal(await page.locator('[name=category_kg]').inputValue(),'72.5');assert.equal(await page.locator('[name=fights]').inputValue(),'3');assert.equal(await page.locator('[name=wins]').inputValue(),'2');assert.equal(await page.locator('[name=losses]').inputValue(),'1');assert.match(await page.locator('[data-msr-host] > h3').textContent(),/DEMO nombre deportivo/);assert.equal(await page.evaluate(()=>window.savedMember),undefined);await page.locator('[name=sporting_name]').fill('DEMO nombre actualizado');await page.locator('[name=discipline]').fill('Kickboxing');await page.locator('[name=fights]').fill('4');await page.locator('[name=wins]').fill('3');await page.locator('[data-msr-form] button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('[data-msr-status]')?.textContent.includes('Guardada y comprobada'));assert.match(await page.locator('[data-msr-host] > h3').textContent(),/DEMO nombre actualizado/);assert.equal(await page.locator('[name=discipline]').inputValue(),'Kickboxing');assert.equal(await page.locator('[name=wins]').inputValue(),'3');assert.equal(await page.evaluate(()=>qa.writes.length),2);await page.evaluate(()=>qa.closeModal());await page.locator('.member-sport-record[data-id="'+member+'"]').click();await page.locator('[data-msr-form]').waitFor();assert.equal(await page.locator('[name=sporting_name]').inputValue(),'DEMO nombre actualizado');assert.equal(await page.locator('[name=discipline]').inputValue(),'Kickboxing');assert.equal(await page.locator('[name=category_kg]').inputValue(),'72.5');assert.equal(await page.locator('[name=fights]').inputValue(),'4');assert.equal(await page.locator('[name=wins]').inputValue(),'3');assert.match(await page.locator('[data-msr-host] > h3').textContent(),/DEMO nombre actualizado/);
 await page.evaluate(()=>{qa.state.session={...qa.state.session,rol:'coordinacion',roles:['coordinacion']};window.dispatchEvent(new Event('kombax-account-context-changed'));});await page.locator('[data-msr-form]').waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>qa.writes.length),2);await page.evaluate(async()=>{qa.closeModal();qa.closeModal();await qa.renderMembers();});assert.equal(await entry.count(),0);
 await page.evaluate(async()=>{qa.state.session={...qa.state.session,rol:'secretaria',roles:['secretaria']};window.UW_CONFIG.release.backendCapabilities.memberSportRecord20237=false;await qa.renderMembers();});assert.equal(await entry.count(),0);
 // Adult member without Competidor: the private editor may record an existing public authorisation, without invoking canonical publication.
 await page.evaluate(async({club,other})=>{
  const {backend}=await import('/js/core/backend.js');const originalRead=backend.globalReadRpc,originalWrite=backend.globalWriteRpc;
  window.UW_CONFIG.release.backendCapabilities.memberSportRecord20237=true;window.UW_CONFIG.release.backendCapabilities.memberSportPublication20237=true;window.UW_CONFIG.release.backendCapabilities.clubFighterDelegation20220=true;
  const grant='30000000-0000-4000-8000-000000000033',documentId='30000000-0000-4000-8000-000000000034',candidate='30000000-0000-4000-8000-000000000035',slug='km-'+('1'.repeat(32));
  window.qaMemberGrant={active:false,eligible:false,ageReady:false,candidate:null,revision:0,publicationRevision:0,published:false,writes:[]};
  const dto={member:other,name:'DEMO adulto',private:true,canonical:false,editable:true,revision:1,record:{sporting_name:'DEMO adulto',discipline:'Boxeo',category_kg:null,fights:null,wins:null,losses:null,draws:null,no_contests:null}};
  backend.globalReadRpc=async(n,a)=>{
   if(a?.p_club!==club||a?.p_socio!==other)return originalRead(n,a);
   if(n==='kx_club_member_sport_record_read_20237')return dto;
   if(n==='kx_member_sport_transition_read_20237')return {member:other,revision:qaMemberGrant.revision,source_revision:1,candidate:qaMemberGrant.candidate,enabled:true,linked:true,canonical_exists:false,grant:qaMemberGrant.active?grant:null,ready:qaMemberGrant.ageReady&&!!qaMemberGrant.candidate,source_current:qaMemberGrant.ageReady&&!!qaMemberGrant.candidate,source_kind:qaMemberGrant.candidate?'sport_document':null,sport_document_ready:qaMemberGrant.ageReady,prior_verified_age_ready:false};
   if(n==='kx_member_sport_public_status_20237')return {member:other,candidate:qaMemberGrant.candidate,candidate_revision:qaMemberGrant.revision,publication_revision:qaMemberGrant.publicationRevision,enabled:true,ready:qaMemberGrant.ageReady&&!!qaMemberGrant.candidate,published:qaMemberGrant.published,slug:qaMemberGrant.published?slug:null};
   if(n==='kx_club_fighter_manager_grant_v1')return {eligible:qaMemberGrant.eligible,active:qaMemberGrant.active,ready:false,id:qaMemberGrant.active?grant:null};
   if(n==='kx_club_fighter_documents_v1')return [{id:documentId,kind:'DEMO',date:'2026-12-01'}];
   throw Error('unexpected member read '+n);
  };
  backend.globalWriteRpc=async(n,a,guard)=>{
   if(a?.p_club!==club||a?.p_socio!==other)return originalWrite(n,a,guard);
   if(a.p_confirm!==true||!guard()||!qaMemberGrant.eligible)throw Error('wrong member write');
   if(n==='kx_club_fighter_attest_v1'&&a.p_document===documentId&&!qaMemberGrant.active){qaMemberGrant.writes.push(n);qaMemberGrant.active=true;return grant;}
   if(n==='kx_member_sport_transition_prepare_20237'&&qaMemberGrant.active&&qaMemberGrant.ageReady&&a.p_grant===grant&&a.p_source==='sport_document'&&a.p_revision===0&&a.p_source_revision===1){qaMemberGrant.writes.push(n);qaMemberGrant.candidate=candidate;qaMemberGrant.revision=1;return {candidate,revision:1};}
   if(n==='kx_member_sport_public_set_20237'&&qaMemberGrant.ageReady&&a.p_candidate===candidate&&a.p_candidate_revision===1&&a.p_publication_revision===qaMemberGrant.publicationRevision&&typeof a.p_publish==='boolean'){qaMemberGrant.writes.push(n);qaMemberGrant.published=a.p_publish;qaMemberGrant.publicationRevision++;return {slug:a.p_publish?slug:null,publication_revision:qaMemberGrant.publicationRevision};}
   throw Error('unexpected operation');
  };
  await qa.renderMembers();
 },{club,other});
 await page.locator('.member-sport-record[data-id="'+other+'"]').click();await page.locator('[data-member-publication] p[role=status]').waitFor();await page.waitForFunction(()=>document.querySelector('[data-member-publication] p[role=status]')?.textContent.includes('mayoría de edad'));
 assert.equal(await page.locator('[data-member-publication-attest]').count(),0,'ineligible subject cannot attest');assert.equal(await page.locator('[data-member-publish]').count(),0);
 await page.evaluate(()=>{qa.closeModal();qaMemberGrant.eligible=true;});
 await page.locator('.member-sport-record[data-id="'+other+'"]').click();await page.locator('[data-member-publication-attest]').waitFor();assert.equal(await page.locator('[data-member-publish]').count(),0);await page.locator('[data-member-publication-attest]').click();
 const attestForm=page.locator('form').filter({has:page.locator('select[name=document]')});await attestForm.waitFor();await attestForm.locator('select[name=document]').selectOption("30000000-0000-4000-8000-000000000034");await attestForm.locator('input[name=confirm]').check();await attestForm.locator('button[type=submit]').click();
 await page.waitForFunction(()=>qaMemberGrant.active===true);await page.locator('[data-member-publication-attest]').waitFor({state:'detached'});
 assert.deepEqual(await page.evaluate(()=>qaMemberGrant.writes),['kx_club_fighter_attest_v1']);assert.equal(await page.locator('[data-member-publish]').count(),0,'age evidence remains required');await page.evaluate(()=>{qa.closeModal();qaMemberGrant.ageReady=true;});
 await page.locator('.member-sport-record[data-id="'+other+'"]').click();await page.locator('[data-member-publish]').waitFor();assert.equal(await page.locator('[data-member-publish]').isDisabled(),true);await page.locator('[data-member-publish-confirm]').check();await page.locator('[data-member-publish]').click();await page.locator('[data-member-withdraw]').waitFor();assert.equal(await page.evaluate(()=>qaMemberGrant.published),true);assert.match(await page.locator('[data-member-publication] a').getAttribute('href'),/^\/directorio-deportivo\?carnet=km-[a-f0-9]{32}$/);await page.locator('[data-member-publication] input[type=checkbox]').check();await page.locator('[data-member-withdraw]').click();await page.locator('[data-member-publish]').waitFor();assert.equal(await page.evaluate(()=>qaMemberGrant.published),false);assert.deepEqual(await page.evaluate(()=>qaMemberGrant.writes),['kx_club_fighter_attest_v1','kx_member_sport_transition_prepare_20237','kx_member_sport_public_set_20237','kx_member_sport_public_set_20237']);await page.evaluate(()=>qa.closeModal());
 console.log('PASS member authorization route without Competitor',width+'x'+height,'eligible adult-only attestation, missing age blocks public, no canonical write');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);await context.close();console.log('PASS direct same-member sport editor',width+'x'+height,'active exact row, minor private, canonical no duplicate, form shortcut, scope change, OFF, no extra member');
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
