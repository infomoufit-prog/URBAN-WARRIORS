const puppeteer=require(process.env.KOMBAX_PUPPETEER_PATH||'puppeteer-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await puppeteer.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [390,540,768,1280]){
const page=await browser.newPage();await page.setViewport({width,height:1170});await page.setRequestInterception(true);
page.on('request',req=>{const u=new URL(req.url());if(u.hostname!=='127.0.0.1')return req.respond({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return req.respond({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"></main></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return req.respond({status:404});return req.respond({status:200,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':'application/octet-stream',body:fs.readFileSync(f)});});
await page.goto('http://127.0.0.1:4189/');
await page.evaluate(async()=>{
const {setLocale}=await import("/js/i18n/index.js");setLocale("es",{persist:false});
const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderDocuments}=await import('/js/modules/documents.js');
state.session={id:'qa',club_id:'club',rol:'direccion',nombre:'QA'};state.route='documents';
repos.members.list=async()=>[{id:'member-qa',nombre:'QA',apellidos:'Persona'}];
const legacy={id:'legacy',socio_id:'member-qa',tipo:'otro',nombre:'Factura previa',estado:'vigente',ciclo_estado:'activo',fecha_documento:'2026-01-01',visible_familia:false};
backend.select=async()=>[legacy];repos.documents.upload=async(...args)=>{window.calls.push(['member-upload',args]);throw Error('wrong archive destination');};
backend.download=async()=>new Blob(['abc'],{type:'application/pdf'});
backend.upload=async (bucket,path,blob)=>{window.calls.push(['upload',{bucket,path,size:blob.size}]);};
const rows=[{id:'doc-qa',club_id:'club',nombre:'Factura local',category:'facturas',estado:'vigente',metadata:{proveedor:'QA'},creado_en:'2026-01-01',actualizado_en:'2026-01-01'},{id:'tax-qa',club_id:'club',nombre:'Datos fiscales',category:'fiscalidad',estado:'vigente',metadata:{},creado_en:'2026-01-01',actualizado_en:'2026-01-01'}];
window.calls=[];window.rows=rows;window.legacy=legacy;
backend.globalReadRpc=async(n,p)=>n==='app_kx_entity_docs_list'?rows.filter(doc=>(p.p_status==='todos'?['vigente','archivado','sustituido'].includes(doc.estado):doc.estado===p.p_status)&&(!p.p_query||JSON.stringify(doc).toLowerCase().includes(p.p_query.toLowerCase()))):[];
backend.globalWriteRpc=async(n,p)=>{
 window.calls.push([n,p]);
 if(n==='app_kx_entity_docs_state'){const doc=rows.find(d=>d.id===p.p_id);doc.estado=p.p_action==='archive'?'archivado':'vigente';return {id:doc.id,estado:doc.estado};}
 if(n==='app_kx_entity_docs_reserve_from_member'){rows.push({id:'copy',club_id:'club',nombre:p.p_nombre,category:p.p_category,estado:'pendiente',metadata:{legacy_document_id:p.p_member_document},creado_en:'2026-01-01',actualizado_en:'2026-01-01'});return {id:'copy',storage_path:'new.pdf',source_path:'old.pdf',source_mime:'application/pdf',source_size:3};}
 if(n==='app_kx_entity_docs_reserve'){rows.push({id:'created',club_id:'club',nombre:p.p_nombre,category:p.p_category,estado:'pendiente',metadata:{},creado_en:'2026-01-01',actualizado_en:'2026-01-01'});return {id:'created',storage_path:'entity.pdf'};}
 if(n==='app_kx_entity_docs_finalize'){const doc=rows.find(d=>d.id===p.p_id);doc.estado='vigente';return {id:doc.id,estado:'vigente'};}
 throw Error(n);
};await renderDocuments();
});
await page.waitForSelector('[data-doc-card="doc-qa"] [data-doc-action="archive"]',{visible:false});await page.$eval('[data-doc-card="doc-qa"] [data-doc-action="archive"]',b=>{const d=b.closest('details');if(d)d.open=true;});await page.click('[data-doc-card="doc-qa"] [data-doc-action="archive"]');await page.click('#modal-submit');await page.waitForFunction(()=>window.calls.at(-1)?.[1]?.p_action==='archive');await page.waitForSelector('#modal-layer',{hidden:true});await page.select('#entity-doc-status','archivado');await page.waitForSelector('[data-doc-card="doc-qa"] [data-doc-action="restore"]',{visible:false});await page.$eval('[data-doc-card="doc-qa"] [data-doc-action="restore"]',b=>{const d=b.closest('details');if(d)d.open=true;});await page.click('[data-doc-card="doc-qa"] [data-doc-action="restore"]');await page.click('#modal-submit');await page.waitForFunction(()=>window.calls.at(-1)?.[1]?.p_action==='restore');await page.waitForSelector('#modal-layer',{hidden:true});await page.select('#entity-doc-status','vigente');await page.waitForSelector('[data-doc-card="doc-qa"] [data-doc-action="archive"]',{visible:false});await page.click('#entity-doc-new');await page.waitForSelector('#f-archivo');assert.equal(await page.$('#f-socio_id'),null);assert.equal(await page.$('#f-visible_familia'),null);
assert.equal(await page.$eval('#f-category',el=>el.value),'','entity category must be chosen explicitly');
await page.click('#modal-cancel');
await page.select('#entity-doc-category','fiscalidad');
await page.waitForFunction(()=>document.querySelector('#entity-doc-count').textContent==='1 documentos'&&!!document.querySelector('[data-doc-card="tax-qa"]'));
assert.equal(await page.$('[data-doc-card="doc-qa"]'),null);
assert.ok(await page.$('tr[data-doc-row]'),'member archive is unaffected by entity category filter');
await page.select('#entity-doc-category','');
await page.waitForFunction(()=>document.querySelector('#entity-doc-count').textContent==='2 documentos');
assert.equal(await page.$eval('#new-document',el=>el.textContent.trim()),'Subir documento de alumno');
await page.click('#new-document');await page.waitForSelector('#f-socio_id');assert.equal(await page.$('#f-category'),null);await page.click('#modal-cancel');
await page.click('#entity-doc-new');await page.waitForSelector('#f-archivo');
await page.type('#f-nombre','Gasto DEMO');
await page.select('#f-category','gastos');
await page.$eval('#f-archivo',el=>{const dt=new DataTransfer();dt.items.add(new File(['%PDF-1.4 DEMO'],'gasto.pdf',{type:'application/pdf'}));el.files=dt.files;});
await page.click('#modal-submit');await page.waitForFunction(()=>window.calls.some(([n,p])=>n==='app_kx_entity_docs_reserve'&&p.p_category==='gastos'&&!p.p_member_document));await page.waitForSelector('#modal-layer',{hidden:true});
await page.waitForSelector('[data-doc-card="created"]');assert.equal(await page.evaluate(()=>window.calls.some(([n])=>n==='member-upload')),false,'entity upload never reaches member repository');

await page.waitForSelector('.copy-entity-doc');await page.click('.copy-entity-doc');
await page.waitForSelector('#f-confirm');assert.equal(await page.$eval('#f-confirm',el=>el.checked),false);assert.equal(await page.$eval('#f-category',el=>el.value),'');await page.select('#f-category','facturas');
await page.click('#modal-submit');await page.waitForSelector('#modal-error:not([hidden])');assert.equal(await page.evaluate(()=>window.calls.some(([n])=>n==='app_kx_entity_docs_reserve_from_member')),false);
await page.click('#f-confirm');await page.click('#modal-submit');await page.waitForFunction(()=>window.calls.some(([n])=>n==='app_kx_entity_docs_finalize'));await page.waitForSelector('#modal-layer',{hidden:true});
assert.ok(await page.$('.copy-entity-doc'));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
await page.waitForSelector('[data-doc-card="copy"]');
assert.equal(await page.evaluate(()=>window.rows.find(d=>d.id==='copy').category),'facturas');
assert.equal(await page.evaluate(()=>window.legacy.estado),'vigente','legacy remains intact');
await page.click('.copy-entity-doc');await page.waitForSelector('#f-confirm');await page.select('#f-category','facturas');await page.click('#f-confirm');await page.click('#modal-submit');await page.waitForSelector('#modal-error:not([hidden])');
assert.equal(await page.evaluate(()=>window.calls.filter(([n])=>n==='app_kx_entity_docs_reserve_from_member').length),1,'same source cannot accidentally be copied twice in sequential UI');
await page.click('#modal-cancel');
await page.evaluate(async()=>{const {backend}=await import('/js/core/backend.js');const rows=Array.from({length:28},(_,i)=>({id:'arch-'+i,nombre:'Documento QA '+i,estado:'archivado',category:'otro',metadata:{},creado_en:'2026-01-01'}));backend.globalReadRpc=async(n,p)=>n==='app_kx_entity_docs_list'?rows.filter(d=>d.estado===p.p_status):[];backend.globalWriteRpc=async(n,p)=>{const d=rows.find(x=>x.id===p.p_id);d.estado='vigente';return {id:d.id,estado:d.estado};};await (await import('/js/modules/documents.js')).renderDocuments();});
await page.select('#entity-doc-status','archivado');await page.waitForSelector('[data-doc-card="arch-14"]');await page.$eval('[data-doc-card="arch-14"]',el=>{el.scrollIntoView({block:'center'});el.querySelector('details').open=true;});
await page.click('[data-doc-card="arch-14"] [data-doc-action="restore"]');await page.waitForSelector('#modal-submit');const before=await page.evaluate(()=>document.scrollingElement.scrollTop);assert.equal(await page.$eval('#modal-submit',b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true,'toast must not intercept confirmation');await page.click('#modal-submit');await page.waitForSelector('[data-doc-card="arch-14"]',{hidden:true});await page.waitForSelector('#modal-layer',{hidden:true});assert.ok(await page.evaluate(()=>document.scrollingElement.scrollTop)>200,'restore must not jump to page start');assert.ok(before>200);
console.log('PASS',width,'Archivo documental actual, archivar/restaurar, separación y filtro de categorías, alta sin alumno, copia explícita verificada sin duplicado y original conservado');await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
