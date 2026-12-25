const puppeteer=require(process.env.KOMBAX_PUPPETEER_PATH||'puppeteer-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),{PDFDocument}=require('pdf-lib');
(async()=>{const titles=['Factura alquiler','Factura material','Resumen gastos','Datos fiscales','Ficha federativa'],cats=['facturas','facturas','gastos','fiscalidad','federativas'],fixtures=[];for(let i=0;i<5;i++){const pdf=await PDFDocument.create();pdf.addPage().drawText(titles[i]);fixtures.push({title:titles[i],category:cats[i],bytes:Array.from(await pdf.save())});}
const browser=await puppeteer.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [390,540,768,1280]){
  const page=await browser.newPage();await page.setViewport({width,height:900});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.setRequestInterception(true);page.on('request',r=>{let u=new URL(r.url());if(u.hostname!=='127.0.0.1')return r.respond({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.respond({status:200,contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script><main id="app"><div id="main-view"></div></main>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.respond({status:404,body:''});return r.respond({status:200,contentType:u.pathname.endsWith('.js')?'text/javascript':'application/json',body:fs.readFileSync(f)});});
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async fixtures=>{
    const {setLocale}=await import('/js/i18n/index.js');setLocale('es',{persist:false});const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{mountAssistTools}=await import('/js/ui/assist-grounded-tools.js');
    const id='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222';state.session={id:'a',club_id:id,rol:'direccion',scope:'club',club:{nombre:'Club test'}};
    const files=fixtures.map((f,i)=>({...f,id:'11111111-1111-1111-1111-'+String(i+1).padStart(12,'0')}));
    const calls=[];backend.globalReadRpc=async(n,a)=>{calls.push([n,a]);if(n==='app_kx_entity_docs_list')return [...files.map(f=>({id:f.id,club_id:id,nombre:f.title,filename:f.title+'.pdf',category:f.category,estado:'vigente',metadata:{fecha:'2026-01-01'}})),{id:other,club_id:id,nombre:'Archivado',category:'facturas',estado:'archivado'}];if(n==='app_finance_v2_dashboard_v150')return {summary:{generado:15,cobrado:5,pendiente:10,vencido:0}};if(n==='app_kx_finance_expenses_v1')return {summary:{income_received:5,expense_recorded:3,expense_paid:2,cash_balance:3}};throw Error(n);};
    backend.globalWriteRpc=async(n,a)=>{calls.push([n,a]);const f=files.find(f=>f.id===a.p_id);if(!f)throw Error('wrong id');return {storage_path:f.id,filename:f.title+'.pdf'};};backend.download=async(...args)=>{calls.push(['download',args]);const f=files.find(f=>f.id===args[1]);return new Blob([new Uint8Array(f.bytes)],{type:'application/pdf'});};
    window.qa={state,calls,mountAssistTools,id,other};mountAssistTools(document.querySelector('#main-view'),'club:'+id);
  },fixtures);
  await page.click('[data-agt-doc]');await page.waitForFunction(()=>document.querySelector('[data-agt-result]').textContent.includes('Factura alquiler'));
  assert(!(await page.$eval('[data-agt-result]',e=>e.textContent)).includes('Archivado'));
  for(let i=0;i<5;i++){await page.click('[data-agt-download="'+i+'"]');await page.waitForFunction(i=>qa.calls.filter(c=>c[0]==='download').length===i+1,{},i);}
  assert.equal(await page.evaluate(()=>qa.calls.filter(c=>c[0]==='app_kx_entity_docs_access').length),5);
  await page.$eval('[data-agt-requirements]',e=>{e.closest('details').open=true;});await page.$eval('[data-agt-requirements]',e=>e.value='facturas | alquiler\n fiscalidad | inexistente');await page.click('[data-agt-checklist]');await page.waitForFunction(()=>document.querySelector('[data-agt-result]').textContent.includes('faltante en resultados autorizados'));
  await page.$eval('[data-agt-year]',e=>e.value='2026');await page.click('[data-agt-fin]');await page.waitForFunction(()=>document.querySelector('[data-agt-result]').textContent.includes('Balance de caja'));
  assert.match(await page.$eval('[data-agt-result]',e=>e.textContent),/15,00/);
  const old=await page.evaluate(()=>qa.calls.length);await page.evaluate(()=>{qa.state.session.rol='alumno';window.dispatchEvent(new CustomEvent('kombax-account-context-changed'));});await page.waitForFunction(()=>!document.querySelector('[data-agt-doc]'));assert(!(await page.$eval('#main-view',e=>e.textContent)).includes('Factura alquiler'));await page.evaluate(()=>qa.mountAssistTools(document.querySelector('#main-view'),'club:'+qa.id));assert.equal(await page.evaluate(()=>qa.calls.length),old);
  assert.match(await page.$eval('#main-view',e=>e.textContent),/requieren un espacio de club autorizado/);
  assert.deepEqual(errors,[]);await page.close();console.log('PASS browser tools width',width);
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
