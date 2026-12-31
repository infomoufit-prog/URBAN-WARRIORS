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
 let record=null,token=null,pdfBytes=null,managerWrites=[],guestWrites=[],registered=0,failPostSave=width===390;
 const student={id:member,club_id:club,nombre:'Menor',apellidos:'Demo',fecha_nacimiento:'2015-01-01',tutor_nombre:'Madre Demo',estado:'activo',fecha_alta:'2026-12-28'};
 const respond=(r,data,status=200)=>r.fulfill({status,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'},contentType:'application/json',body:JSON.stringify(data)});
 const segment=(f)=>/app_kx_enrollment_sheet_(\w+)_2023[56]$/.exec(f)?.[1];
 async function rpc(action,x){
  if(action==='draft'){
   managerWrites.push(action);assert.equal(x.p_member,member);assert.equal(x.p_club,club);assert.equal(x.p_confirm,true);assert.equal(x.p_token_hash,undefined);assert.equal(x.p_identity_checked,undefined);assert.equal(x.p_settings.title,demoSnapshot.title);assert.equal(x.p_settings.guardian_expected,'Madre Demo');assert.equal(x.p_replace,null);
   assert.equal(record,null,'no duplicate draft');record={id:x.p_id,member_id:member,state:'pending',title:demoSnapshot.title,snapshot:{...demoSnapshot,title:x.p_settings.title,fee_note:x.p_settings.fee,guardian_name:x.p_settings.guardian_expected},snapshot_hash:pHash,prepared_at:'2026-12-28T18:00:00Z',expires_at:'2026-12-28T18:00:00Z',link_active:false,signer:null,evidence_hash:null,signed_at:null};return record;
  }
  if(action==='resume'){managerWrites.push(action);assert.equal(x.p_club,club);assert.equal(x.p_member,member);assert.equal(x.p_id,record.id);assert.equal(x.p_snapshot_hash,pHash);assert.equal(x.p_identity_checked,true);assert.equal(x.p_confirm,true);assert.match(x.p_token_hash,/^[0-9a-f]{64}$/);assert.notEqual(x.p_token_hash,token);token=x.p_token_hash;record={...record,state:'pending',resumed:true,link_active:true,expires_at:new Date(Date.now()+20*60e3).toISOString()};return record;}
  if(action==='pending_list'&&record&&failPostSave){failPostSave=false;throw Error('simulated list reconnect');}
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
 const bootstrap=()=>page.evaluate(async({club,member,actor,student})=>{
 window.UW_CONFIG.release.backendCapabilities.enrollmentPending20236=true;
  const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderMembers}=await import('/js/modules/groups-members.js'),{mountEnrollmentSheetArchive}=await import('/js/modules/enrollment-sheet-admin.js');
  const {renderDocuments}=await import('/js/modules/documents.js');
  const {closeModal}=await import('/js/ui/components.js');
  state.session={id:actor,club_id:club,scope:'club',rol:'secretaria',roles:['secretaria'],club:{nombre:'Club Demo',id:club}};state.route='members';client.session={user:{id:actor},access_token:'demo-only'};
  client.rpc=async(n,x)=>window.qaRpc(n.match(/app_kx_enrollment_sheet_(\w+)_2023[56]$/)?.[1],x);
  backend.select=async(table)=>table==='documentos_socios'?[{id:'00000000-0000-4000-8000-000000000099',socio_id:member,tipo:'certificado',nombre:'Certificado DEMO',estado:'vigente',ciclo_estado:'activo',firmado:true,fecha_documento:'2026-12-28',visible_familia:false}]:table==='socios'?[{...student,estado:window.qaStudentStatus??student.estado}]:table==='clubes'?[{id:club,nombre:'Club Demo',email:'demo@example.invalid',direccion:'Calle Demo'}]:[];
  backend.globalReadRpc=async()=>[];
  for(const key of ['enrollments','claims','interests'])repos.members[key]=async()=>[];
  repos.members.list=async()=>[student];repos.members.saveBatch=async(v)=>{window.savedMember=v;return {socio_id:member}};
  repos.catalog.disciplines=async()=>[];repos.catalog.grades=async()=>[];repos.groups.list=async()=>[];repos.tariffs.list=async()=>[];repos.documents.list=async()=>[];
  window.open=(url)=>{window.handoff=url;return null;};window.confirm=()=>true;
  window.qa={state,client,renderMembers,closeModal,mountEnrollmentSheetArchive,renderDocuments};await renderMembers();
 },{club,member,actor,student});await bootstrap();
 const openMemberDoc=async()=>{const more=page.locator('.kx-member-more');if(await more.count()&&!(await more.getAttribute('open')!==null))await more.locator('summary').click();await page.locator('.enrollment-sheet-member').click();};
 // Reproduction: a real roster row can have estado=baja even while the manager may read it.
 await page.evaluate(()=>window.qaStudentStatus='baja');await openMemberDoc();
 await page.getByText('Esta ficha no está activa ni en prealta.',{exact:false}).waitFor();
 assert.equal(await page.locator('[data-es-form]').count(),0,'inactive pupil cannot offer a new draft');
 assert.equal(managerWrites.length,0);await page.evaluate(()=>{qa.closeModal();window.qaStudentStatus='activo';});
 await openMemberDoc();await page.getByText('Personaliza el documento',{exact:true}).waitFor();
 await page.evaluate(()=>window.qaStudentStatus='suspendido');
 await page.getByRole('button',{name:'Guardar pendiente de firma'}).click();
 await page.getByText('Esta ficha no está activa ni en prealta.',{exact:false}).waitFor();
 assert.equal(managerWrites.length,0,'fresh same-club status recheck blocks stale form');
 await page.evaluate(()=>{qa.closeModal();window.qaStudentStatus='activo';});
 const newButton=page.locator('#new-member');await newButton.waitFor();
 await newButton.click();await page.locator('#f-nombre').fill('Menor');await page.locator('#f-apellidos').fill('Demo');await page.locator('#f-fecha_nacimiento').fill('2015-01-01');
 await page.locator('[name=enrollment_sheet_after]').check();await page.locator('#modal-submit').click();await page.getByText('Personaliza el documento',{exact:true}).waitFor();
 let modal=page.locator('#modal-layer');await modal.locator('[name=title]').fill(demoSnapshot.title);await modal.locator('[name=fee]').fill(demoSnapshot.fee_note);assert.equal(await modal.locator('[data-es-club-details]').getAttribute('open'),null,'prefilled advanced details closed');assert.equal(await modal.locator('[name=address]').isVisible(),false);assert.equal(await modal.locator('[name=controller]').inputValue(),'Club Demo');assert.equal(await modal.locator('[name=contact]').inputValue(),'demo@example.invalid');assert.equal(await modal.locator('[name=public_channels]').inputValue(),'');await modal.locator('[data-es-club-details] summary').click();await modal.locator('[name=public_channels]').fill(demoSnapshot.public_channels);await modal.locator('[data-es-club-details] summary').click();
 assert.equal(await modal.locator('[name=identity]').count(),0,'no identity attestation to store unsigned draft');
 await modal.getByRole('button',{name:'Guardar pendiente de firma'}).click();if(width===390){await modal.getByText('Documento guardado y comprobado. No se pudo actualizar la lista; pulsa Actualizar estado. No vuelvas a crearlo.',{exact:true}).waitFor();assert.equal(await modal.locator('[data-es-form]').isVisible(),false);await modal.getByRole('button',{name:'Actualizar estado'}).click();await modal.getByRole('button',{name:'Abrir para firmar'}).waitFor();}else await modal.getByText('Documento guardado · pendiente de firma',{exact:true}).waitFor();const persistentId=record.id;
 assert.equal(record.state,'pending');assert.equal(record.link_active,false);assert.equal(record.signer,null);assert.equal(token,null);assert.equal(guestWrites.length,0);
 assert.equal(await modal.locator('[data-es-form]').isVisible(),false);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
 if(width===390&&process.env.KX_PENDING_CAPTURES){await page.locator('.toast').first().waitFor({state:'detached',timeout:12000});await page.screenshot({path:path.join(process.env.KX_PENDING_CAPTURES,'pending-ficha-390.png')});}
 // Historical draft remains viewable, but may not be resumed on an inactive pupil.
 await page.evaluate(()=>{qa.closeModal();window.qaStudentStatus='baja';});await openMemberDoc();
 await page.getByText('Esta ficha no está activa ni en prealta.',{exact:false}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Abrir para firmar'}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Vista previa PDF'}).count(),1);
 assert.equal(await page.locator('[data-es-action=new-version]').isHidden(),true);
 assert.equal(managerWrites.filter(x=>x==='draft').length,1);
 await page.evaluate(()=>{qa.closeModal();window.qaStudentStatus='activo';});await openMemberDoc();
 // Actual browser reload: persisted document, no local link recovery or repeated settings.
 await page.reload();await bootstrap();await openMemberDoc();modal=page.locator('#modal-layer');await modal.getByRole('button',{name:'Abrir para firmar'}).waitFor();assert.equal(await modal.locator('[data-es-form]').isVisible(),false);
 await modal.getByRole('button',{name:'Vista previa PDF'}).click();const draftView=page.locator('#modal-layer .kx-private-pdf-viewer a[download]');await draftView.waitFor({state:'visible'});
 const pendingDownload=page.waitForEvent('download');await draftView.click();const pendingPdf=await pendingDownload,pendingPath=await pendingPdf.path();
 const pendingBytes=fs.readFileSync(pendingPath);assert.equal(pendingBytes.subarray(0,5).toString(),'%PDF-');assert.equal(pendingBytes.includes(Buffer.from('%KOMBAX-EVIDENCE:')),false,'draft has no signed evidence marker');
 if(width===390){const txt=cp.execFileSync('pdftotext',['-layout',pendingPath,'-'],{encoding:'utf8'});assert.match(txt,/BORRADOR ADMINISTRATIVO · PENDIENTE DE FIRMA/);assert.match(txt,/Sin decisión/);assert.match(txt,/todavía no realizada/);assert.doesNotMatch(txt,/declara haber comprobado presencialmente/);assert.match(txt,/Cuota acordada: 25 € al mes/);if(process.env.KX_PENDING_CAPTURES)fs.copyFileSync(pendingPath,path.join(process.env.KX_PENDING_CAPTURES,'KOMBAX-inscripcion-pendiente-DEMO.pdf'));}
 await page.evaluate(()=>qa.closeModal());await openMemberDoc();modal=page.locator('#modal-layer');await modal.getByRole('button',{name:'Abrir para firmar'}).click();await modal.getByText('Retomar la firma manuscrita',{exact:true}).waitFor();assert.equal(await modal.locator('[data-es-form]').isVisible(),false);assert.equal(await modal.locator('[data-es-history]').isVisible(),false);
 const issue=modal.getByRole('button',{name:'Confirmar identidad y preparar firma'});await issue.click();assert.equal(managerWrites.filter(x=>x==='resume').length,0,'explicit identity required');
 await modal.locator('[name=checked]').check();await issue.click();await modal.getByRole('button',{name:'Pasar el móvil al firmante'}).waitFor();await modal.getByRole('button',{name:'Pasar el móvil al firmante'}).click();const oldLink=await page.evaluate(()=>window.handoff);
 assert.match(oldLink,/enrollment-sheet.html#[a-f0-9]{64}$/);assert.equal(record.id,persistentId);
 // Simulate expiry and reopen from archive. Old bearer never persists or revives.
 record={...record,state:'expired',link_active:false};await page.evaluate(()=>qa.closeModal());await page.evaluate(async()=>{qa.state.route='documents';await qa.renderDocuments();});
 await page.getByText('Inscripciones y documentos pendientes',{exact:true}).waitFor();await page.getByText('Pendiente de firma · enlace caducado',{exact:false}).waitFor();
 const archive=page.locator('#enrollment-sheet-archive');
 const archiveRecord=archive.locator('.es-record');
 assert.equal(await page.locator('#doc-count').innerText(),'2 archivos','native registration counted once with uploaded certificate');
 assert.equal(await page.locator('#doc-total').innerText(),'2');assert.equal(await page.locator('#doc-signed').innerText(),'1','pending registration does not count as signed');assert.equal(await page.locator('#doc-members').innerText(),'1','both records refer to one student');
 await page.locator('#doc-type').selectOption('inscripcion_asociacion');
 assert.equal(await archiveRecord.isVisible(),true,'registration belongs to Inscripción asociación');
 assert.equal(await page.locator('tr[data-doc-row]').isVisible(),false,'other document does not belong to registration category');
 assert.equal(await page.locator('#doc-count').innerText(),'1 archivos');
 await page.locator('#doc-type').selectOption('certificado');
 assert.equal(await archiveRecord.isVisible(),false,'registration excluded by unrelated category');
 assert.equal(await page.locator('tr[data-doc-row]').isVisible(),true);
 await page.locator('#doc-type').selectOption('');
 await page.locator('#doc-search').fill('certificado');
 assert.equal(await archiveRecord.isVisible(),false,'search excludes unmatched registration');
 await page.locator('#doc-search').fill('menor demo');
 assert.equal(await archiveRecord.isVisible(),true,'registration searchable by member');
 await page.locator('#doc-search').fill('');
 await page.locator('#doc-status').selectOption('archivado');
 assert.equal(await archiveRecord.isVisible(),false);
 await page.locator('#doc-status').selectOption('vigente');
 assert.equal(await archiveRecord.isVisible(),true);
 if(width===390&&process.env.KX_PENDING_CAPTURES)await page.screenshot({path:path.join(process.env.KX_PENDING_CAPTURES,'pending-archive-390.png')});
 await page.getByRole('button',{name:'Abrir para firmar'}).click();modal=page.locator('#modal-layer');await modal.getByText('Retomar la firma manuscrita',{exact:true}).waitFor();assert.equal(await modal.locator('[data-es-form]').isVisible(),false);assert.equal(await modal.locator('[data-es-history]').isVisible(),false);
 if(width===390&&process.env.KX_PENDING_CAPTURES)await page.screenshot({path:path.join(process.env.KX_PENDING_CAPTURES,'pending-resume-390.png')});
 await modal.locator('[name=checked]').check();await modal.getByRole('button',{name:'Confirmar identidad y preparar firma'}).click();await modal.getByRole('button',{name:'Pasar el móvil al firmante'}).waitFor();await modal.getByRole('button',{name:'Pasar el móvil al firmante'}).click();const link=await page.evaluate(()=>window.handoff);assert.notEqual(link,oldLink);assert.equal(record.id,persistentId);assert.equal(managerWrites.filter(x=>x==='draft').length,1);assert.equal(managerWrites.filter(x=>x==='resume').length,2);
 const expired=await context.newPage();await expired.goto(oldLink);await expired.getByText('Enlace no disponible:',{exact:false}).waitFor();await expired.close();
 const guest=await context.newPage();guest.on('pageerror',e=>errors.push(String(e)));await guest.goto(link);await guest.getByRole('button',{name:'Firmar y guardar'}).waitFor();assert.equal(new URL(guest.url()).hash,'');assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.equal(await guest.getByRole('button',{name:'Revisar documento completo'}).count(),1);
 assert.ok(await guest.evaluate(()=>scrollY>0),'resume goes to signature area');assert.equal(await guest.locator('input[type=checkbox]:checked,input[type=radio]:checked').count(),0,'no automatic acceptance or image decision');if(width===390&&process.env.KX_PENDING_CAPTURES){await guest.locator('canvas.es-signature').scrollIntoViewIfNeeded();await guest.screenshot({path:path.join(process.env.KX_PENDING_CAPTURES,'pending-signature-blank-390.png')});}await guest.getByRole('button',{name:'Revisar documento completo'}).click();assert.equal(await guest.evaluate(()=>scrollY),0);
 await guest.locator('[name=relationship]').selectOption('madre');for(const check of await guest.locator('input[type=checkbox]').all())await check.check();await guest.locator('[name=internal][value=yes]').check();await guest.locator('[name=public][value=no]').check();
 const canvas=guest.locator('canvas.es-signature');await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();
 if(width===390&&process.env.KX_PENDING_CAPTURES)await guest.screenshot({path:path.join(process.env.KX_PENDING_CAPTURES,'pending-signature-390.png')});
 await guest.mouse.move(box.x+box.width*.15,box.y+box.height*.3);await guest.mouse.down();await guest.mouse.move(box.x+box.width*.35,box.y+box.height*.75,{steps:10});await guest.mouse.move(box.x+box.width*.75,box.y+box.height*.25,{steps:15});await guest.mouse.up();
 await guest.getByRole('button',{name:'Firmar y guardar'}).click();await guest.getByRole('status').getByText('Firma electrónica registrada',{exact:true}).waitFor();assert.equal(guestWrites.length,1);assert.equal(record.id,persistentId);
 const d=guest.waitForEvent('download');await guest.getByRole('button',{name:'Descargar PDF'}).click();const download=await d;const tmp=await download.path();assert.ok(fs.readFileSync(tmp).includes(Buffer.from('%KOMBAX-EVIDENCE:'+eHash)));
 if(width===390&&process.env.KX_PENDING_CAPTURES)fs.copyFileSync(tmp,path.join(process.env.KX_PENDING_CAPTURES,'KOMBAX-inscripcion-firmada-DEMO.pdf'));
 const replay=await context.newPage();await replay.goto(link);await replay.getByText('Enlace no disponible:',{exact:false}).waitFor();await replay.close();
 await modal.getByRole('button',{name:'Actualizar estado'}).click();await modal.getByRole('button',{name:'Ver / guardar PDF'}).waitFor();await modal.getByRole('button',{name:'Ver / guardar PDF'}).click();await page.locator('#modal-layer').getByText('Copia PDF archivada y comprobada',{exact:true}).waitFor({timeout:20000});assert.equal(managerWrites.filter(x=>x==='archive_pdf').length,1);
 await page.evaluate(()=>qa.closeModal());await page.locator('#enrollment-sheet-archive').getByRole('button',{name:'Actualizar estado'}).click();await page.locator('#enrollment-sheet-archive').getByRole('button',{name:'Ver / guardar PDF'}).waitFor();assert.equal(await page.locator('#doc-count').innerText(),'2 archivos','signed registration remains same counted record');assert.equal(await page.locator('#doc-signed').innerText(),'2');assert.equal(await page.locator('#enrollment-sheet-archive').getByRole('button',{name:'Abrir para firmar'}).count(),0);
 await page.locator('#enrollment-sheet-archive').getByRole('button',{name:'Ver / guardar PDF'}).click();await page.getByText('Copia PDF archivada y comprobada',{exact:true}).waitFor({timeout:20000});assert.equal(managerWrites.filter(x=>x==='archive_pdf').length,1);
 if(width===390){const l=page.locator('#modal-layer .kx-private-pdf-viewer a[download]');await l.waitFor();const result=page.waitForEvent('download');await l.click();assert.deepEqual(fs.readFileSync(await (await result).path()),pdfBytes);}
 await page.evaluate(()=>window.dispatchEvent(new Event('kombax-identity-changed')));assert.equal(await page.locator('#modal-layer').count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);console.log('PASS',width,height,'pending draft persisted across browser reload, archive opens exact signature, fresh token expiry/replay, same ID and exact PDF archive; real archive category/search/status/count and no external traffic');await context.close();
}}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
