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
const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const [width,height] of (process.env.KX_PENDING_ONE?[[390,844]]:[[360,800],[390,844],[430,932],[768,1024],[844,390],[1280,900]])){
 const context=await browser.newContext({viewport:{width,height},locale:'es-ES',serviceWorkers:'block',acceptDownloads:true});
 const page=await context.newPage(),errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
 let record=null,token=null,managerWrites=[],guestWrites=[];const historical={id:'40000000-0000-4000-8000-000000000001',state:'signed',title:'Histórico firmado',member_id:member,snapshot:{...demoSnapshot,title:'Histórico firmado'},snapshot_hash:pHash,signed_at:'2026-12-27T18:00:00Z',prepared_at:'2026-12-27T17:00:00Z',evidence_hash:eHash,signer:{name:'Madre Demo',public_image:false}};const historicalJson=JSON.stringify(historical);
 const student={id:member,club_id:club,nombre:'Menor',apellidos:'Demo',fecha_nacimiento:'2015-01-01',tutor_nombre:'Madre Demo',estado:'activo',fecha_alta:'2026-12-28'};
 const respond=(r,data,status=200)=>r.fulfill({status,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'},contentType:'application/json',body:JSON.stringify(data)});
 const segment=(f)=>/app_kx_enrollment_sheet_(\w+)_2023[56]$/.exec(f)?.[1];
 async function rpc(action,x){
  if(action==='draft'){
   managerWrites.push(action);assert.equal(x.p_member,member);assert.equal(x.p_club,club);assert.equal(x.p_confirm,true);assert.equal(x.p_token_hash,undefined);assert.equal(x.p_identity_checked,undefined);assert.equal(x.p_settings.title,demoSnapshot.title);assert.equal(x.p_settings.guardian_expected,'Madre Demo');
   assert.equal(x.p_replace,record?.id??null);assert.equal(x.p_settings.public_channels,record?'KOMBAX Social · perfil público del club':'');assert.equal(x.p_settings.fee,demoSnapshot.fee_note);assert.equal(x.p_settings.terms,demoSnapshot.terms);
   record={id:x.p_id,member_id:member,state:'pending',title:demoSnapshot.title,snapshot:{...demoSnapshot,title:x.p_settings.title,fee_note:x.p_settings.fee,guardian_name:x.p_settings.guardian_expected,public_channels:x.p_settings.public_channels},snapshot_hash:hash(x.p_id),prepared_at:'2026-12-28T18:00:00Z',expires_at:'2026-12-28T18:00:00Z',link_active:false,signer:null,evidence_hash:null,signed_at:null};token=null;return record;
  }
  if(action==='resume'){managerWrites.push(action);assert.equal(x.p_club,club);assert.equal(x.p_member,member);assert.equal(x.p_id,record.id);assert.equal(x.p_snapshot_hash,record.snapshot_hash);assert.equal(x.p_identity_checked,true);assert.equal(x.p_confirm,true);assert.match(x.p_token_hash,/^[0-9a-f]{64}$/);assert.notEqual(x.p_token_hash,token);token=x.p_token_hash;record={...record,state:'pending',resumed:true,link_active:true,expires_at:new Date(Date.now()+20*60e3).toISOString()};return record;}
  if(action==='pending_list')return [record,historical].filter(Boolean).map(r=>({id:r.id,member_id:member,state:r.state,title:r.title,member_name:r.snapshot.member_name,prepared_at:r.prepared_at,signed_at:r.signed_at,link_active:r.link_active}));
  if(action==='get'){assert.equal(x.p_member,member);return x.p_id===historical.id?historical:record?.id===x.p_id?record:null;}
  throw Error('unexpected RPC '+action);
 }
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url()),a=segment(u.pathname);
  if(a&&['guest','sign'].includes(a)){
   if(r.request().method()==='OPTIONS')return respond(r,{});
   assert.equal(r.request().headers().authorization,undefined,'never reuse manager auth in guest');
   const b=r.request().postDataJSON();if(hash(b.p_token)!==token||record?.state!=='pending')return respond(r,{},403);
   if(a==='guest')return respond(r,record);
   guestWrites.push(b);assert.equal(b.p_relationship,'madre');assert.equal(b.p_internal_image,true);assert.equal(b.p_public_image,true);assert.equal(b.p_personal_signature,true);assert.equal(b.p_snapshot_hash,record.snapshot_hash);assert.ok(b.p_signature.flat().length>=2);
   record={...record,state:'signed',link_active:false,signed_at:'2026-12-28T18:05:00Z',evidence_hash:eHash,strokes:b.p_signature,signer:{name:b.p_signer_name,relationship:b.p_relationship,terms_accepted:true,privacy_read:true,internal_image:true,public_image:true}};return respond(r,record);
  }
  if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort();}
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"><div></div></main><div id="toast-container"></div></body></html>'});
  if(u.pathname==='/js/core/enrollment-sheet-pdf-20235-fixture.js')return r.fulfill({path:path.resolve(root,'scripts/fixtures/enrollment-sheet-pdf-20235.mjs'),contentType:'text/javascript'});
  const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
  return r.fulfill({path:f,contentType:mime(f)});
 });
 await page.exposeFunction('qaRpc',rpc);
 await page.goto('http://127.0.0.1:4197/');
 const bootstrap=()=>page.evaluate(async({club,member,actor,student})=>{
 window.UW_CONFIG.release.backendCapabilities.enrollmentPending20236=true;
  const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderMembers}=await import('/js/modules/groups-members.js'),{mountEnrollmentSheetArchive}=await import('/js/modules/enrollment-sheet-admin.js');
  const {renderDocuments}=await import('/js/modules/documents.js');
  const {closeModal}=await import('/js/ui/components.js');
  state.session={id:actor,club_id:club,scope:'club',rol:'secretaria',roles:['secretaria'],club:{nombre:'Club Demo',id:club}};state.route='members';client.session={user:{id:actor},access_token:'demo-only'};
  client.rpc=async(n,x)=>window.qaRpc(n.match(/app_kx_enrollment_sheet_(\w+)_2023[56]$/)?.[1],x);
  backend.select=async(table)=>table==='documentos_socios'?[{id:'00000000-0000-4000-8000-000000000099',socio_id:member,tipo:'certificado',nombre:'Certificado DEMO',estado:'vigente',ciclo_estado:'activo',firmado:true,fecha_documento:'2026-12-28',visible_familia:false}]:table==='socios'?[{...student,estado:window.qaStudentStatus??student.estado}]:table==='clubes'?[{id:club,nombre:'Club Demo',email:'demo@example.invalid',direccion:'Calle Demo',cif:'G00000000'}]:[];
  backend.globalReadRpc=async()=>[];
  for(const key of ['enrollments','claims','interests'])repos.members[key]=async()=>[];
  repos.members.list=async()=>[student];repos.members.saveBatch=async(v)=>{window.savedMember=v;return {socio_id:member}};
  repos.catalog.disciplines=async()=>[];repos.catalog.grades=async()=>[];repos.groups.list=async()=>[];repos.tariffs.list=async()=>[];repos.documents.list=async()=>[];
  window.open=(url)=>{window.handoff=url;return null;};window.confirm=()=>true;
  window.qa={state,client,renderMembers,closeModal,mountEnrollmentSheetArchive,renderDocuments};await renderMembers();
 },{club,member,actor,student});await bootstrap();
 const openMemberDoc=async()=>{const more=page.locator('.kx-member-more');if(await more.count()&&!(await more.getAttribute('open')!==null))await more.locator('summary').click();await page.locator('.enrollment-sheet-member').click();};

 await openMemberDoc();let modal=page.locator('#modal-layer');await modal.getByText('Personaliza el documento',{exact:true}).waitFor();
 const channel=modal.locator('[name=public_channels]'),suggestion=modal.locator('[data-es-suggest-channel]');
 await modal.locator('[name=title]').fill(demoSnapshot.title);await modal.locator('[name=fee]').fill(demoSnapshot.fee_note);await modal.locator('[name=terms]').fill(demoSnapshot.terms);
 assert.equal(await channel.inputValue(),'');assert.equal(await suggestion.isEnabled(),true);
 // Empty is a real option, not implicitly granted. First issue the exact empty draft.
 await channel.fill('Canal oficial propio');assert.equal(await suggestion.isDisabled(),true);await channel.fill('');assert.equal(await suggestion.isEnabled(),true);
 await modal.getByRole('button',{name:'Guardar pendiente de firma'}).click();await modal.getByText('Documento guardado · pendiente de firma',{exact:true}).waitFor();const emptyId=record.id;
 const issue=async()=>{await modal.getByRole('button',{name:'Abrir para firmar'}).click();await modal.locator('[name=checked]').check();await modal.getByRole('button',{name:'Confirmar identidad y preparar firma'}).click();await modal.getByRole('button',{name:'Pasar el móvil al firmante'}).click();return page.evaluate(()=>window.handoff);};
 const emptyLink=await issue(),guest=await context.newPage();guest.on('pageerror',e=>errors.push(String(e)));await guest.goto(emptyLink);await guest.getByRole('button',{name:'Firmar y guardar'}).waitFor();
 assert.equal(await guest.locator('[name=public][value=yes]').isDisabled(),true);assert.equal(await guest.locator('[name=public][value=no]').isEnabled(),true);assert.equal(await guest.locator('input[type=checkbox]:checked,input[type=radio]:checked').count(),0);
 assert.equal(await guest.locator('[name=public_channels]').count(),0,'guest cannot change frozen channels');
 const draw=async(p)=>{const canvas=p.locator('canvas.es-signature');await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();await p.mouse.move(box.x+box.width*.15,box.y+box.height*.3);await p.mouse.down();await p.mouse.move(box.x+box.width*.35,box.y+box.height*.75,{steps:10});await p.mouse.move(box.x+box.width*.75,box.y+box.height*.25,{steps:15});await p.mouse.up();};
 await draw(guest);assert.equal(guestWrites.length,0);
 // Manager returns to same pending record and gets the direct action rather than hunting for a new form.
 await modal.getByRole('button',{name:'Volver a documentos'}).click();
 await modal.getByRole('button',{name:'Abrir para firmar'}).click();
 await modal.getByRole('button',{name:'Editar canales antes de firmar'}).click();await suggestion.waitFor({state:'visible'});
 assert.equal(await channel.inputValue(),'');assert.equal(await modal.locator('[name=title]').inputValue(),demoSnapshot.title);assert.equal(await modal.locator('[name=fee]').inputValue(),demoSnapshot.fee_note);assert.equal(await modal.locator('[name=terms]').inputValue(),demoSnapshot.terms);
 await suggestion.click();assert.equal(await channel.inputValue(),'KOMBAX Social · perfil público del club');assert.equal(await suggestion.isDisabled(),true);assert.equal(record.id,emptyId);assert.equal(record.snapshot.public_channels,'','click not a write');
 await page.evaluate(()=>window.confirm=()=>false);await modal.getByRole('button',{name:'Guardar pendiente de firma'}).click();assert.equal(record.id,emptyId);assert.equal(managerWrites.filter(x=>x==='draft').length,1);
 await page.evaluate(()=>window.confirm=()=>true);await modal.getByRole('button',{name:'Guardar pendiente de firma'}).click();await modal.getByText('Documento guardado · pendiente de firma',{exact:true}).waitFor();assert.notEqual(record.id,emptyId);assert.equal(record.signer,null);assert.equal(record.evidence_hash,null);assert.equal(JSON.stringify(historical),historicalJson);
 const link=await issue();assert.notEqual(link,emptyLink);const replay=await context.newPage();await replay.goto(emptyLink);await replay.getByText('Enlace no disponible:',{exact:false}).waitFor();await replay.close();
 const next=await context.newPage();next.on('pageerror',e=>errors.push(String(e)));await next.goto(link);await next.getByRole('button',{name:'Firmar y guardar'}).waitFor();
 assert.equal(await next.locator('[name=public][value=yes]').isEnabled(),true);assert.equal(await next.locator('input[type=checkbox]:checked,input[type=radio]:checked').count(),0);assert.equal(await next.locator('[name=public_channels]').count(),0);assert.equal(await next.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
 await next.locator('[name=relationship]').selectOption('madre');for(const check of await next.locator('input[type=checkbox]').all())await check.check();await next.locator('[name=internal][value=yes]').check();await next.locator('[name=public][value=yes]').check();
 await next.getByRole('button',{name:'Firmar y guardar'}).click();assert.equal(guestWrites.length,0,'old drawn signature not transferred');await draw(next);
 await next.getByRole('button',{name:'Firmar y guardar'}).click();await next.getByRole('status').getByText('Firma electrónica registrada',{exact:true}).waitFor();assert.equal(guestWrites.length,1);assert.equal(record.signer.public_image,true);assert.equal(JSON.stringify(historical),historicalJson);
 assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);console.log('PASS',width,height,'actual roster, empty opt-out, explicit channel choice, old token invalid, no signature transfer, historical signed record immutable, no external traffic');await context.close();
}}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
