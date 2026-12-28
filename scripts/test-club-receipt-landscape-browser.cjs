const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const {PDFDocument}=require('pdf-lib');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const os=require('node:os'),{execFileSync}=require('node:child_process');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const out=process.env.KX_RECEIPT_CAPTURES||fs.mkdtempSync(path.join(os.tmpdir(),'kx-receipt-horizontal-'));
fs.mkdirSync(out,{recursive:true});
const isA5=({width,height})=>Math.abs(width-595.28)<1&&Math.abs(height-419.53)<1;
const checkPdf=async(file,{count=null}={})=>{const doc=await PDFDocument.load(fs.readFileSync(file));assert.ok(doc.getPages().every(p=>isA5(p.getSize())));if(count!==null)assert.equal(doc.getPageCount(),count);return doc};
let poppler=true;try{execFileSync('pdftotext',['-v'],{stdio:'ignore'});}catch(e){if(e.code==='ENOENT')poppler=false;else throw e;}
const extract=file=>poppler?execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'}):'';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const [width,height] of [[360,800],[430,932],[844,390],[768,1024],[1280,800]]){
  const context=await browser.newContext({viewport:{width,height},locale:'es-ES',acceptDownloads:true,serviceWorkers:'block'}),page=await context.newPage(),outbound=[],errors=[],logos=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await context.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outbound.push(u.origin);return r.abort();}
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main class="main-view" id="main-view"></main></body></html>'});
   const file=path.resolve(root,'.'+u.pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});
   if(u.pathname==='/assets/urban-warriors-logo.png')logos.push(u.pathname);
   const mime=/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.png')?'image/png':undefined;
   return r.fulfill({path:file,contentType:mime});
  });
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async role=>{
    const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{openReceipt}=await import('/js/modules/finance.js');
    const {setLocale}=await import('/js/i18n/index.js');await setLocale('es');
    const {counterReceiptInput}=await import('/js/modules/club-counter-sales.js');
    const {financePdf}=await import('/js/core/private-finance-pdf.js'),{billingPdfInput}=await import('/js/modules/billing-documents.js'),{collectionReceiptInput}=await import('/js/modules/oneoff-collection-view.js');
    state.session={id:'fixture-account',club_id:'clubA',scope:'club',rol:role,active_club_role:role,roles:[role],club:{nombre:'Club DEMO de prueba',logo_url:'/assets/urban-warriors-logo.png'}};
    window.qa={state,openReceipt,financePdf,billingPdfInput,collectionReceiptInput,counterReceiptInput,reads:[],writes:[],changed:false,legacy:false};
    window.qa.doc={number:'DEMO-REC-2026-001',series:'DEMO',issuer_name:'Club DEMO de prueba',logo:'/assets/urban-warriors-logo.png',cif:'DEMO-CIF-OCULTO',show_cif:false,address:'Dirección ficticia de prueba',recipient_name:'Persona de prueba',concept:'Cuota de entrenamiento',date:'2026-12-24',method:'Efectivo',total:62.50,notes:'Nota FINAL de la prueba'};
    window.qa.row={id:'receiptA',club_id:'clubA',numero:'DEMO-REC-2026-001',importe:62.50,socio_nombre:'Persona de prueba',fecha_pago:'2026-12-24',pagado_por:'Tutor DEMO',periodo:'2026-12-01',referencia:'REF-DEMO-001',concepto:'Cuota de entrenamiento',metodo:'Efectivo',emisor_logo_url:'/assets/urban-warriors-logo.png'};
    backend.globalReadRpc=async(n,p)=>{window.qa.reads.push([n,p]);if(n!=='app_kx_billing_doc_receipt_snapshot_v1'||p.p_receipt_id!=='receiptA'||p.p_club_id!=='clubA')throw Error('wrong scope');return window.qa.legacy?null:{...window.qa.doc,total:window.qa.changed?99:62.50};};
    const noWrite=async(...a)=>{window.qa.writes.push(a);throw Error('unexpected write')};backend.writeRpc=backend.globalWriteRpc=backend.mutate=noWrite;
    const originalOpen=window.open.bind(window);window.open=(...args)=>{const p=originalOpen(...args);if(p){p.print=()=>{p.document.body.dataset.qaPrinted='true'};const listen=p.addEventListener.bind(p);p.addEventListener=(type,...a)=>{if(type!=='afterprint')listen(type,...a);};}return p;};
    await openReceipt(window.qa.row);
  },width===360?'alumno':width===768?'familia':'direccion');
  await page.waitForSelector('[data-receipt-pdf] canvas:not([hidden])');
  assert.ok(await page.locator('[data-receipt-pdf] canvas').evaluate(c=>c.width>c.height&&c.clientWidth<=c.parentElement.clientWidth+2));
  assert.ok(await page.locator('.receipt-modal').evaluate(e=>e.scrollWidth<=e.clientWidth+3));
  assert.ok(!(await page.locator('.receipt-modal').innerText()).includes('DEMO-CIF-OCULTO'));
  assert.ok(logos.length>0,'club logo must be requested');
  if(width===430)await page.locator('[data-receipt-pdf]').screenshot({path:path.join(out,'preview-mobile.png')});
  if(width===1280)await page.locator('[data-receipt-pdf]').screenshot({path:path.join(out,'preview-desktop.png')});
  const downloaded=page.waitForEvent('download');await page.locator('#download-receipt').click();const dl=await downloaded;
  const filename=path.join(out,'receipt-'+width+'.pdf');await dl.saveAs(filename);assert.ok(dl.suggestedFilename().endsWith('.pdf'));await checkPdf(filename,{count:1});
  if(poppler){const txt=extract(filename).replace(/\s+/g," ");for(const token of ['DEMO-REC-2026-001','Club DEMO de','Persona de prueba','Cuota de entrenamiento','REF-DEMO-001','Nota FINAL','62,50','Justificante de pago'])assert.ok(txt.includes(token),token+' missing');assert.ok(!txt.includes('DEMO-CIF-OCULTO'));}
  const pop=page.waitForEvent('popup');await page.locator('#print-receipt').click();const popup=await pop;await popup.waitForSelector('body[data-qa-printed="true"]');
  assert.equal(await popup.locator('section img').count(),1);
  const printFile=path.join(out,'printed-'+width+'.pdf');await popup.pdf({path:printFile,preferCSSPageSize:true,printBackground:true});
  // Chromium uses rounded physical dimensions for printed output. It must still be A5 and landscape.
  const printed=await PDFDocument.load(fs.readFileSync(printFile));assert.equal(printed.getPageCount(),1);const p=printed.getPage(0).getSize();assert.ok(Math.abs(p.width-595.28)<3&&Math.abs(p.height-419.53)<3,JSON.stringify(p));
  await popup.close();
  assert.ok(await page.evaluate(()=>window.qa.reads.length>=3));
  assert.deepEqual(await page.evaluate(()=>window.qa.writes),[]);
  assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);
  if(width===430){
   // Long values paginate without losing text and cannot switch to portrait; one-off uses the same layout.
   const bytes=await page.evaluate(async()=>{const q=window.qa;const doc={...q.doc,issuer_name:'Entidad de prueba '.repeat(24)+'MARCAFINAL',notes:'Nota de prueba '.repeat(78)+'NOTAFINAL',concept:'Concepto extenso '.repeat(28)+'CONCEPTOFINAL'};const blob=await q.financePdf(q.billingPdfInput(doc,'receipt'));return [...new Uint8Array(await blob.arrayBuffer())];});
   const longPath=path.join(out,'long.pdf');fs.writeFileSync(longPath,Buffer.from(bytes));const long=await checkPdf(longPath);assert.ok(long.getPageCount()>1);
   if(poppler)for(const token of ['MARCAFINAL','NOTAFINAL','CONCEPTOFINAL'])assert.ok(extract(longPath).includes(token));
   const oneoff=await page.evaluate(async()=>{const q=window.qa,blob=await q.financePdf(q.collectionReceiptInput({id:'chargeA',club_name:'Club DEMO de prueba',club_logo:'/assets/urban-warriors-logo.png',buyer_name:'Persona de prueba',concept:'Cobro de prueba',amount_minor:2500,method:'cash',state:'paid',reference:'REF-PUNTUAL',receipt_no:'CP-00000001',receipt_at:'2026-12-24T10:00:00Z',settled_at:'2026-12-24T09:00:00Z'}));return [...new Uint8Array(await blob.arrayBuffer())];});
   const counter=await page.evaluate(async()=>{const q=window.qa,blob=await q.financePdf(q.counterReceiptInput({id:'counterA',status:'paid',receipt:'VENTA-000001',buyer_name:'Persona de prueba',concept:'Material DEMO',amount_minor:1100,method:'cash',paid_at:'2026-12-24T10:00:00Z',reference:'KX-000001'},'Club DEMO de prueba','/assets/urban-warriors-logo.png'));return [...new Uint8Array(await blob.arrayBuffer())];});
   const counterPath=path.join(out,'counter.pdf');fs.writeFileSync(counterPath,Buffer.from(counter));await checkPdf(counterPath,{count:1});if(poppler){const txt=extract(counterPath);for(const token of ['VENTA-000001','Material DEMO','KX-000001','11,00'])assert.ok(txt.includes(token),token);}
   const oneoffPath=path.join(out,'oneoff.pdf');fs.writeFileSync(oneoffPath,Buffer.from(oneoff));await checkPdf(oneoffPath,{count:1});if(poppler){const txt=extract(oneoffPath);for(const token of ['CP-00000001','Cobro de prueba','REF-PUNTUAL','25,00'])assert.ok(txt.includes(token),token);}
   await page.evaluate(()=>{window.qa.changed=true});await page.locator('#download-receipt').click();await page.waitForFunction(()=>!document.querySelector('#download-receipt').disabled); // stale doc must not produce another download
   assert.equal(await page.waitForEvent('download',{timeout:350}).catch(()=>null),null);
   await page.evaluate(()=>{window.qa.state.session={id:'other',club_id:'clubB',rol:'monitor'};window.dispatchEvent(new Event('kombax-account-context-changed'))});assert.equal(await page.locator('[data-receipt-pdf]').count(),0);
  }
  console.log('PASS',width,height,'actual A5 landscape receipt preview, downloaded and printed pages, club logo, exact revalidation, no writes or external network');
  await context.close();
 }
 }finally{await browser.close();}
 console.log('Receipt captures:',out);
})().catch(e=>{console.error(e);process.exitCode=1;});
