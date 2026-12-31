const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=process.cwd(),club='20000000-0000-4000-8000-000000000001',actor='10000000-0000-4000-8000-000000000001';
const children=[{id:'30000000-0000-4000-8000-000000000005',club_id:club,nombre:'Hija',apellidos:'Demo',estado:'activo',fecha_nacimiento:'2014-03-01',tutor_nombre:'Madre Demo'},{id:'30000000-0000-4000-8000-000000000006',club_id:club,nombre:'Hijo',apellidos:'Demo',estado:'prealta',fecha_nacimiento:'2016-04-02',tutor_nombre:'Madre Demo'}];
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const snapshot={version:'ES-20235.1',title:'Inscripción al club / Asociación',club_name:'Club Demo',club_logo:'/assets/kombax-symbol.png',club_cif:null,controller:'Club Demo',contact:'demo@example.invalid',address:'Calle Demo',terms:'Condiciones de prueba',retention:'Durante la relación de prueba.',recipients:'Personal autorizado del club.',enrolled_on:'2026-12-28',phone:null,email:null,guardian_name:'Madre Demo',emergency_name:null,emergency_phone:null,minor:true,activities:'Boxeo',tariff_name:'Cuota',tariff_amount:25,tariff_period:'mensual',entry_fee:10,purpose:'Gestionar inscripción.',basis:'Relación solicitada e imagen opcional.',rights:'Acceso, rectificación y supresión.',private_image_notice:'Foto interna del club.',public_image_notice:'Fotos y vídeos en web del club.',public_channels:'https://demo.invalid/club',signature_notice:'Firma electrónica simple; identidad comprobada presencialmente.'};
const mime=f=>f.endsWith('.mjs')||f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':f.endsWith('.png')?'image/png':f.endsWith('.svg')?'image/svg+xml':f.endsWith('.woff2')?'font/woff2':undefined;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
const context=await browser.newContext({viewport:{width:390,height:844},locale:'es-ES',serviceWorkers:'block',acceptDownloads:true});
const records=new Map(),tokens=new Map(),pdfs=new Map(),signs=[],prepares=[],errors=[],outbound=[];
const response=(r,data,status=200)=>r.fulfill({status,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'},contentType:'application/json',body:JSON.stringify(data)});
const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
async function rpc(action,x){
 assert.equal(x.p_club,club);
 if(action==='prepare'){
  const child=children.find(c=>c.id===x.p_member);assert.ok(child);assert.equal(x.p_identity_checked,true);assert.equal(x.p_settings.guardian_expected,child.tutor_nombre);assert.equal(x.p_confirm,true);
  const s={...snapshot,...{title:x.p_settings.title,member_name:child.nombre+' '+child.apellidos,dob:child.fecha_nacimiento,terms:x.p_settings.terms,public_channels:x.p_settings.public_channels}};
  const r={id:x.p_id,member_id:child.id,state:'pending',title:s.title,snapshot:s,snapshot_hash:hash(JSON.stringify(s)),prepared_at:'2026-12-28T18:00:00Z',expires_at:'2026-12-28T18:20:00Z'};
  assert.ok(!records.has(r.id)&&!tokens.has(x.p_token_hash));records.set(r.id,r);tokens.set(x.p_token_hash,r.id);prepares.push(r);return r;
 }
 if(action==='list')return [...records.values()].filter(r=>x.p_member===null?r.state==='signed':r.member_id===x.p_member).map(r=>({id:r.id,member_id:r.member_id,state:r.state,title:r.title,member_name:r.snapshot.member_name,prepared_at:r.prepared_at,signed_at:r.signed_at,pdf_hash:r.pdf_hash}));
 const r=records.get(x.p_id);assert.ok(r);assert.equal(r.member_id,x.p_member);
 if(action==='get')return r;
 if(action==='archive_pdf'){assert.equal(x.p_evidence_hash,r.evidence_hash);assert.ok(!pdfs.has(r.id));const bytes=Buffer.from(x.p_pdf_base64,'base64');assert.ok(bytes.toString().endsWith('\n%KOMBAX-EVIDENCE:'+r.evidence_hash+'\n'));pdfs.set(r.id,bytes);r.pdf_hash=hash(bytes);return {id:r.id,pdf_hash:r.pdf_hash,created:true};}
 if(action==='pdf')return {id:r.id,pdf_hash:r.pdf_hash,pdf_base64:pdfs.get(r.id).toString('base64')};
 throw Error('unexpected RPC '+action);
}
await context.route('**/*',async r=>{
 const u=new URL(r.request().url()),a=/app_kx_enrollment_sheet_(\w+)_20235$/.exec(u.pathname)?.[1];
 if(a==='guest'||a==='sign'){
  if(r.request().method()==='OPTIONS')return response(r,{});assert.equal(r.request().headers().authorization,undefined);
  const b=r.request().postDataJSON(),key=hash(b.p_token),rr=records.get(tokens.get(key));if(!rr||rr.state!=='pending')return response(r,{},403);
  if(a==='guest')return response(r,rr);
  assert.equal(b.p_snapshot_hash,rr.snapshot_hash);assert.equal(b.p_signer_name,'Madre Demo');assert.equal(b.p_relationship,'madre');assert.equal(b.p_personal_signature,true);assert.equal(b.p_terms_accepted,true);assert.equal(b.p_privacy_read,true);
  const i=children.findIndex(v=>v.id===rr.member_id);assert.equal(b.p_internal_image,i===0);assert.equal(b.p_public_image,i===1);assert.ok(b.p_signature.flat().length>=2);
  Object.assign(rr,{state:'signed',signed_at:'2026-12-28T18:05:00Z',evidence_hash:hash(JSON.stringify([rr.id,rr.member_id,rr.snapshot_hash,b.p_signature,b.p_internal_image,b.p_public_image])),strokes:b.p_signature,signer:{name:b.p_signer_name,relationship:b.p_relationship,terms_accepted:true,privacy_read:true,internal_image:b.p_internal_image,public_image:b.p_public_image}});tokens.delete(key);signs.push(rr);return response(r,rr);
 }
 if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script><link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/enrollment-sheet.css"><body><main id="main-view"><div></div></main><div id="toast-container"></div></body></html>'});
 const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
 return r.fulfill({path:f,contentType:mime(f)});
});
await page.exposeFunction('qaRpc',rpc);await page.goto('http://127.0.0.1:4197/');
await page.evaluate(async({club,actor,children})=>{
 const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{openEnrollmentSheet,mountEnrollmentSheetArchive}=await import('/js/modules/enrollment-sheet-admin.js'),{closeModal}=await import('/js/ui/components.js');
 state.session={id:actor,club_id:club,scope:'club',rol:'secretaria',roles:['secretaria'],club:{nombre:'Club Demo',id:club}};state.route='members';client.session={user:{id:actor},access_token:'demo-only'};
 client.rpc=async(n,x)=>window.qaRpc(n.match(/app_kx_enrollment_sheet_(\w+)_20235$/)?.[1],x);
 backend.select=async(table,query)=>table==='socios'?children.filter(c=>query.includes('id=eq.'+c.id)):[{id:club,nombre:'Club Demo',email:'demo@example.invalid',direccion:'Calle Demo'}];
 window.open=(url)=>{window.handoff=url;return null;};window.confirm=()=>true;
 window.qa={openEnrollmentSheet,mountEnrollmentSheetArchive,closeModal};
},{club,actor,children});
const links=[];
for(const child of children){
 await page.evaluate(id=>qa.openEnrollmentSheet(id),child.id);const m=page.locator('#modal-layer');await m.getByText('Personaliza el documento',{exact:true}).waitFor();assert.equal(await m.locator('[name=guardian_expected]').inputValue(),'Madre Demo');
 assert.equal(await m.locator('[data-es-club-details]').getAttribute('open'),null,'prefilled advanced details closed');assert.equal(await m.locator('[name=address]').isVisible(),false);assert.equal(await m.locator('[name=controller]').inputValue(),'Club Demo');assert.equal(await m.locator('[name=contact]').inputValue(),'demo@example.invalid');assert.equal(await m.locator('[name=public_channels]').inputValue(),'');assert.equal(await m.locator('[name=public_channels]').isVisible(),true);await m.locator('[name=public_channels]').fill('x');assert.equal(await m.locator('[name=public_channels]').evaluate(el=>el.validity.valid),false);await m.locator('[name=public_channels]').fill('');await m.locator('[data-es-club-details] summary').click();await m.locator('[name=public_channels]').fill(child===children[0]?'':snapshot.public_channels);await m.locator('[data-es-club-details] summary').click();await m.locator('[name=identity]').check();await m.getByRole('button',{name:'Preparar para firmar'}).click();await m.getByRole('button',{name:'Pasar el móvil al firmante'}).click();links.push(await page.evaluate(()=>window.handoff));await page.evaluate(()=>qa.closeModal());
}
assert.equal(prepares.length,2);assert.notEqual(links[0],links[1]);assert.notEqual(prepares[0].snapshot_hash,prepares[1].snapshot_hash);
for(let i=0;i<children.length;i++){
 const guest=await context.newPage();guest.on('pageerror',e=>errors.push(String(e)));await guest.goto(links[i]);await guest.getByRole('button',{name:'Firmar y guardar'}).waitFor();
 assert.equal(new URL(guest.url()).hash,'');assert.equal(await guest.locator('[name=name]').inputValue(),'Madre Demo');assert.equal(await guest.locator('[name=name]').getAttribute('readonly'),'');
 assert.ok(await guest.getByText(children[i].nombre+' Demo',{exact:true}).count());assert.equal(await guest.locator('[name=relationship]').inputValue(),'');assert.equal(await guest.locator('input[type=checkbox]:checked').count(),0);assert.equal(await guest.locator('input[type=radio]:checked').count(),0);
 assert.equal(await guest.locator('[name=public][value=yes]').isDisabled(),i===0);assert.equal(await guest.locator('[name=public][value=no]').isChecked(),false);assert.equal(await guest.locator('[name=internal][value=yes]').isDisabled(),false);if(i===0)await guest.getByText('El club no ha indicado canales públicos concretos.',{exact:false}).waitFor();else await guest.getByText(snapshot.public_channels,{exact:false}).last().waitFor();await guest.locator('[name=relationship]').selectOption('madre');for(const check of await guest.locator('input[type=checkbox]').all())await check.check();await guest.locator('[name=internal][value='+(i===0?'yes':'no')+']').check();await guest.locator('[name=public][value='+(i===1?'yes':'no')+']').check();
 const canvas=guest.locator('canvas.es-signature');await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();await guest.mouse.move(box.x+box.width*(.1+i*.1),box.y+box.height*.25);await guest.mouse.down();await guest.mouse.move(box.x+box.width*.5,box.y+box.height*(.65-i*.15),{steps:10});await guest.mouse.move(box.x+box.width*.8,box.y+box.height*.25,{steps:10});await guest.mouse.up();
 await guest.getByRole('button',{name:'Firmar y guardar'}).click();await guest.getByRole('status').getByText('Firma electrónica registrada',{exact:true}).waitFor();assert.equal(signs.length,i+1);
 if(i===0)assert.equal(prepares[1].state,'pending');
 const dl=guest.waitForEvent('download');await guest.getByRole('button',{name:'Descargar PDF'}).click();const bytes=fs.readFileSync(await (await dl).path());assert.ok(bytes.toString().endsWith('\n%KOMBAX-EVIDENCE:'+signs[i].evidence_hash+'\n'));
 if(process.env.KX_TWO_MINORS_PDF_DIR)fs.writeFileSync(path.join(process.env.KX_TWO_MINORS_PDF_DIR,'child-'+i+'.pdf'),bytes);
 await guest.close();const replay=await context.newPage();await replay.goto(links[i]);await replay.getByText('Enlace no disponible:',{exact:false}).waitFor();await replay.close();
}
assert.notEqual(signs[0].evidence_hash,signs[1].evidence_hash);assert.notDeepEqual(signs[0].strokes,signs[1].strokes);
for(const c of children){
 await page.evaluate(id=>qa.openEnrollmentSheet(id),c.id);const m=page.locator('#modal-layer');await m.getByRole('button',{name:'Ver / guardar PDF'}).click();await page.getByText('Copia PDF archivada y comprobada',{exact:true}).waitFor();
 const link=page.locator('#modal-layer .kx-private-pdf-viewer a[download]');await link.waitFor({state:'visible'});const d=page.waitForEvent('download');await link.click();assert.deepEqual(fs.readFileSync(await (await d).path()),pdfs.get(signs.find(r=>r.member_id===c.id).id));
 await page.evaluate(()=>qa.closeModal());await page.evaluate(()=>qa.closeModal());
}
assert.equal(pdfs.size,2);assert.equal(records.size,2);assert.equal(prepares.length,2);assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);
console.log('PASS two children, same declared parent, two individual forms/links/decisions/strokes/evidence/PDF archives, unique and consumed tokens, exact PDF readback, no network external');
await context.close();
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
