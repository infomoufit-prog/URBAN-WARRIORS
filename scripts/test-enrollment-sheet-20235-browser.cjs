const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=process.cwd(),club='20000000-0000-4000-8000-000000000001',member='30000000-0000-4000-8000-000000000001',actor='10000000-0000-4000-8000-000000000001';
const demoSnapshot={version:'ES-20235.1',title:'Asociación club · DEMO 20235',club_name:'Club Demo',club_logo:'/assets/kombax-symbol.png',club_cif:'G00000000',controller:'Club Demo',contact:'demo@example.invalid',address:'Calle Demo',terms:'Condiciones de inscripción de prueba y normas del club.',fee_note:'Cuota acordada: 25 € al mes, sin alterar la tarifa.',retention:'Durante la relación con el club y plazos aplicables.',recipients:'Personal autorizado del club.',member_name:'Menor Demo',dob:'2015-01-01',enrolled_on:'2026-12-28',phone:null,email:null,guardian_name:'Madre Demo',emergency_name:null,emergency_phone:null,minor:true,activities:'Kickboxing / Grupo A',tariff_name:'Cuota Club',tariff_amount:25,tariff_period:'mensual',entry_fee:10,purpose:'Gestionar inscripción y relación con el club.',basis:'Relación solicitada y obligaciones legales; imagen opcional.',rights:'Acceso, rectificación, supresión y retirada; contactar con el club y la AEPD.',private_image_notice:'Foto identificación interna, sin publicación.',public_image_notice:'Fotos y vídeos en web y redes públicas del club.',public_channels:'https://demo.invalid/club',signature_notice:'Firma electrónica simple realizada por el firmante; no cualificada. Identidad comprobada presencialmente por el club.'};
const pHash='a'.repeat(64),eHash='b'.repeat(64);
const styles='<link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/enrollment-sheet.css">';
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const mime=f=>f.endsWith('.mjs')||f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':f.endsWith('.png')?'image/png':f.endsWith('.svg')?'image/svg+xml':f.endsWith('.woff2')?'font/woff2':undefined;
(async()=>{
const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const [width,height] of [[360,800],[390,844],[430,932],[768,1024],[844,390],[1280,900]]){
 const context=await browser.newContext({viewport:{width,height},locale:'es-ES',serviceWorkers:'block',acceptDownloads:true});
 const page=await context.newPage(),errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
 let record=null,token=null,pdfBytes=null,managerWrites=[],guestWrites=[],registered=0;
 const student={id:member,club_id:club,nombre:'Menor',apellidos:'Demo',fecha_nacimiento:'2015-01-01',tutor_nombre:'Madre Demo',estado:'activo',fecha_alta:'2026-12-28'};
 const respond=(r,data,status=200)=>r.fulfill({status,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'},contentType:'application/json',body:JSON.stringify(data)});
 const segment=(f)=>/app_kx_enrollment_sheet_(\w+)_20235$/.exec(f)?.[1];
 async function rpc(action,x){
  if(action==='prepare'){
   managerWrites.push(action);assert.equal(x.p_member,member);assert.equal(x.p_club,club);assert.equal(x.p_identity_checked,true);assert.match(x.p_token_hash,/^[0-9a-f]{64}$/);assert.equal(x.p_settings.title,demoSnapshot.title);assert.equal(x.p_settings.guardian_expected,'Madre Demo');assert.match(x.p_settings.terms,/autorizo la participación del menor/);
   token=x.p_token_hash;record={id:x.p_id,member_id:member,state:'pending',title:demoSnapshot.title,snapshot:{...demoSnapshot,title:x.p_settings.title,fee_note:x.p_settings.fee,guardian_name:x.p_settings.guardian_expected},snapshot_hash:pHash,prepared_at:'2026-12-28T18:00:00Z',expires_at:'2026-12-28T18:20:00Z'};return record;
  }
  if(action==='list')return record?[{id:record.id,member_id:member,state:record.state,title:record.title,member_name:record.snapshot.member_name,prepared_at:record.prepared_at,signed_at:record.signed_at,pdf_hash:record.pdf_hash}]:[];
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
   record={...record,state:'signed',signed_at:'2026-12-28T18:05:00Z',evidence_hash:eHash,strokes:b.p_signature,signer:{name:b.p_signer_name,relationship:b.p_relationship,terms_accepted:true,privacy_read:true,internal_image:true,public_image:false}};return respond(r,record);
  }
  if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort();}
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"><div></div></main><div id="toast-container"></div></body></html>'});
  if(u.pathname==='/js/core/enrollment-sheet-pdf-20235-fixture.js')return r.fulfill({path:path.resolve(root,'scripts/fixtures/enrollment-sheet-pdf-20235.mjs'),contentType:'text/javascript'});
  const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
  return r.fulfill({path:f,contentType:mime(f)});
 });
 await page.exposeFunction('qaRpc',rpc);
 await page.goto('http://127.0.0.1:4197/');
 await page.evaluate(async({club,member,actor,student})=>{
  const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderMembers}=await import('/js/modules/groups-members.js'),{mountEnrollmentSheetArchive}=await import('/js/modules/enrollment-sheet-admin.js');
  const {closeModal}=await import('/js/ui/components.js');
  state.session={id:actor,club_id:club,scope:'club',rol:'secretaria',roles:['secretaria'],club:{nombre:'Club Demo',id:club}};state.route='members';client.session={user:{id:actor},access_token:'demo-only'};
  client.rpc=async(n,x)=>window.qaRpc(n.match(/app_kx_enrollment_sheet_(\w+)_20235$/)?.[1],x);
  backend.select=async(table)=>table==='socios'?[student]:table==='clubes'?[{id:club,nombre:'Club Demo',email:'demo@example.invalid',direccion:'Calle Demo'}]:[];
  backend.globalReadRpc=async()=>[];
  for(const key of ['enrollments','claims','interests'])repos.members[key]=async()=>[];
  repos.members.list=async()=>[student];repos.members.saveBatch=async(v)=>{window.savedMember=v;return {socio_id:member}};
  repos.catalog.disciplines=async()=>[];repos.catalog.grades=async()=>[];repos.groups.list=async()=>[];repos.tariffs.list=async()=>[];repos.documents.list=async()=>[];
  window.open=(url)=>{window.handoff=url;return null;};window.confirm=()=>true;
  window.qa={state,client,renderMembers,closeModal,mountEnrollmentSheetArchive};await renderMembers();
 },{club,member,actor,student});
 const newButton=page.locator('#new-member');await newButton.waitFor();
 await newButton.click();await page.locator('#f-nombre').fill('Menor');await page.locator('#f-apellidos').fill('Demo');await page.locator('#f-fecha_nacimiento').fill('2015-01-01');
 await page.locator('[name=enrollment_sheet_after]').check();await page.locator('#modal-submit').click();await page.getByText('Personaliza el documento',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.savedMember.email),'');assert.equal(await page.evaluate(()=>Object.hasOwn(window.savedMember,'enrollment_sheet_after')),false,'no UI field leaked to save');
 const modal=page.locator('#modal-layer');await modal.locator('[name=title]').fill(demoSnapshot.title);await modal.locator('[name=fee]').fill(demoSnapshot.fee_note);assert.equal(await modal.locator('[data-es-club-details]').getAttribute('open'),null,'prefilled advanced details closed');assert.equal(await modal.locator('[name=address]').isVisible(),false);assert.equal(await modal.locator('[name=controller]').inputValue(),'Club Demo');assert.equal(await modal.locator('[name=contact]').inputValue(),'demo@example.invalid');assert.equal(await modal.locator('[name=public_channels]').inputValue(),'');await modal.locator('[data-es-club-details] summary').click();await modal.locator('[name=public_channels]').fill(demoSnapshot.public_channels);await modal.locator('[data-es-club-details] summary').click();await modal.locator('[name=identity]').check();await modal.getByRole('button',{name:'Preparar para firmar'}).click();await modal.getByRole('button',{name:'Pasar el móvil al firmante'}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'admin no page overflow');
 await modal.getByRole('button',{name:'Pasar el móvil al firmante'}).click();const link=await page.evaluate(()=>window.handoff);assert.match(link,/^http:\/\/127\.0\.0\.1:4197\/enrollment-sheet.html#[a-f0-9]{64}$/);
 const guest=await context.newPage();guest.on('pageerror',e=>errors.push(String(e)));await guest.goto(link);await guest.getByRole('button',{name:'Firmar y guardar'}).waitFor();
 assert.equal(new URL(guest.url()).hash,'','fragment removed before network');assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'guest no overflow');
 await guest.locator('[name=relationship]').selectOption('madre');for(const selector of ['input[type=checkbox]'])for(const check of await guest.locator(selector).all())await check.check();
 await guest.locator('[name=internal][value=yes]').check();await guest.locator('[name=public][value=no]').check();
 const canvas=guest.locator('canvas.es-signature');await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();
 await guest.mouse.move(box.x+box.width*.15,box.y+box.height*.3);await guest.mouse.down();await guest.mouse.move(box.x+box.width*.35,box.y+box.height*.75,{steps:10});await guest.mouse.move(box.x+box.width*.75,box.y+box.height*.25,{steps:15});await guest.mouse.up();
 await guest.getByRole('button',{name:'Firmar y guardar'}).click();await guest.getByRole('status').getByText('Firma electrónica registrada',{exact:true}).waitFor();assert.equal(guestWrites.length,1);
 const d=guest.waitForEvent('download');await guest.getByRole('button',{name:'Descargar PDF'}).click();const download=await d;const tmp=await download.path();assert.equal(fs.readFileSync(tmp).subarray(0,5).toString(),'%PDF-');if(width===390){const txt=require('node:child_process').execFileSync('pdftotext',['-layout',tmp,'-'],{encoding:'utf8'});assert.match(txt,/Referencia del documento/);assert.doesNotMatch(txt,/ES-20235|SHA-256|Huella de evidencia|Huella del documento preparado|Versión del formulario/);assert.match(txt,/firma cualificada/);}
 if(width===390&&process.env.KX_ENROLLMENT_DEMO_PDF)fs.copyFileSync(tmp,process.env.KX_ENROLLMENT_DEMO_PDF);
 const replay=await context.newPage();replay.on('pageerror',e=>errors.push(String(e)));await replay.goto(link);await replay.getByText('Enlace no disponible:',{exact:false}).waitFor();await replay.close();assert.equal(guestWrites.length,1,'no sign replay');
 await modal.getByRole('button',{name:'Actualizar estado'}).click();await modal.getByRole('button',{name:'Ver / guardar PDF'}).waitFor();await modal.getByRole('button',{name:'Ver / guardar PDF'}).click();
 const pdfModal=page.locator('#modal-layer');await pdfModal.getByText('Copia PDF archivada y comprobada',{exact:true}).waitFor({timeout:20000});assert.ok(pdfBytes?.length>500);
 assert.equal(managerWrites.filter(x=>x==='archive_pdf').length,1);
 await page.evaluate(()=>qa.closeModal());await page.evaluate(async()=>{document.querySelector('#main-view').innerHTML='<div id="es-archive"></div>';await qa.mountEnrollmentSheetArchive(document.querySelector('#es-archive'));});
 await page.getByText('Inscripciones firmadas',{exact:true}).waitFor();await page.getByRole('button',{name:'Ver / guardar PDF'}).click();await page.getByText('Copia PDF archivada y comprobada',{exact:true}).waitFor({timeout:20000});assert.equal(managerWrites.filter(x=>x==='archive_pdf').length,1,'no duplicate archive');
 if(width===390){
  async function downloadedExact(expected){
   const link=page.locator('#modal-layer .kx-private-pdf-viewer a[download]');await link.waitFor({state:'visible'});
   const event=page.waitForEvent('download');await link.click();const downloaded=await event;
   assert.deepEqual(fs.readFileSync(await downloaded.path()),expected,'download is byte-for-byte stored PDF');
  }
  await downloadedExact(pdfBytes);
  await page.evaluate(()=>qa.closeModal());const current=pdfBytes,currentHash=record.pdf_hash;
  const previous=await page.evaluate(async rec=>{const {enrollmentSheetPdf}=await import('/js/core/enrollment-sheet-pdf-20235-fixture.js');return Array.from(new Uint8Array(await (await enrollmentSheetPdf(rec)).arrayBuffer()));},record);
  pdfBytes=Buffer.from(previous);record.pdf_hash=hash(pdfBytes);assert.notEqual(record.pdf_hash,currentHash,'old renderer differs from approved A');
  await page.getByRole('button',{name:'Ver / guardar PDF'}).click();await page.getByText('Copia PDF archivada y comprobada',{exact:true}).waitFor();await downloadedExact(pdfBytes);
  assert.equal(managerWrites.filter(x=>x==='archive_pdf').length,1,'historic PDF preserved without overwrite');
  await page.evaluate(()=>qa.closeModal());
  const historical=pdfBytes,oldHash=record.pdf_hash;
  pdfBytes=Buffer.concat([historical,Buffer.from('DEMO mismatch')]);record.pdf_hash=hash(pdfBytes); // matching hash but damaged evidence marker
  await page.getByRole('button',{name:'Ver / guardar PDF'}).click();await page.getByText('La copia histórica no supera la comprobación de integridad.',{exact:false}).waitFor();assert.equal(await page.locator('#modal-layer .kx-private-pdf-viewer a[download]').count(),0);
  assert.equal(managerWrites.filter(x=>x==='archive_pdf').length,1,'never overwrite damaged artifact');
  await page.evaluate(()=>qa.closeModal());
  pdfBytes=historical;record.pdf_hash='c'.repeat(64); // marker valid; stored hash mismatch
  await page.getByRole('button',{name:'Ver / guardar PDF'}).click();await page.getByText('La copia histórica no supera la comprobación de integridad.',{exact:false}).waitFor();assert.equal(await page.locator('#modal-layer .kx-private-pdf-viewer a[download]').count(),0);
  pdfBytes=historical;record.pdf_hash=oldHash;
 }
 await page.evaluate(()=>window.dispatchEvent(new Event('kombax-identity-changed')));assert.equal(await page.locator('#modal-layer').count(),0,'context change removes private preview');
 assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);console.log('PASS',width,height,'Nuevo alumno optional, handover, guardian signed, downloadable PDF, archive persisted/readback, context guard');
 await context.close();
}}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
