const puppeteer=require(process.env.KOMBAX_PUPPETEER_PATH||'puppeteer-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await puppeteer.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,430,768,1280]){
 const page=await browser.newPage();await page.setViewport({width,height:900});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.setRequestInterception(true);page.on('request',r=>{const u=new URL(r.url());if(u.hostname!=='127.0.0.1')return r.respond({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.respond({status:200,contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<main id="app"><div id="main-view"></div></main>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.respond({status:404,body:''});return r.respond({status:200,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':'application/json',body:fs.readFileSync(f)});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {setLocale}=await import('/js/i18n/index.js');setLocale('es',{persist:false});
  const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{installUsageHelp}=await import('/js/ui/usage-help.js'),{renderKombaxMigrationsHome}=await import('/js/modules/customer-operations.js');
  const id='11111111-1111-1111-1111-111111111111';state.route='home';state.session={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',club_id:id,rol:'direccion',active_club_role:'direccion',roles:['direccion'],scope:'club',club:{nombre:'Club test'}};
  window.calls=[];window.approve=false;window.confirm=q=>{calls.push(['confirm',q]);return approve;};window.analyzed=0;window.staged=0;
  Object.assign(repos.customerOps,{usageHelpStatus:async()=>({usage_help:'r272',ai_configured:true,ai_allowed:false}),freeHelpStatus:async()=>({version:'r274',configured:false}),guideAccess:async()=>({allowed:true}),aiCredits:async()=>({trial:false,available:50}),tickets:async()=>[],dashboard:async()=>({migration:{remaining:5}}),createTicket:async p=>{calls.push(['ticket',p]);return {ticket_id:'sandbox-ticket'};},messages:async()=>[],migrationPreview:async()=>({files_total:staged,files_analyzed:analyzed}),migrationJob:async()=>null,migrationCatalog:async()=>({}),migrationRecords:async()=>({records:[]}),stageMigrationFiles:async(ticket,files,progress,current)=>{if(!current())throw Error('wrong scope');calls.push(['upload',ticket,files.map(f=>f.name)]);staged=files.length;progress({done:staged,total:staged,file:files[0].name});},chat:async(...args)=>{calls.push(['analysis',...args]);analyzed=staged;return {ok:true};}});
  backend.globalReadRpc=async (name,payload)=>{if(name==='app_kx_local_csv_duplicate_preview_v1'){calls.push(['duplicates',payload]);return {ok:true,conflict_rows:[1]};}return {};};
  window.addEventListener('kx-club-route',e=>{if(e.detail.route==='migrations'){state.route='migrations';void renderKombaxMigrationsHome();}});
  window.qa={state,id};installUsageHelp();
 });
 await page.click('.kx-usage-help-launcher');await page.waitForFunction(()=>!document.querySelector('[data-help-attachments]').hidden);
 await page.click('[data-help-attachments] summary');
 const selectFile=async(name,type,text)=>page.$eval('[data-help-files]',(e,[n,t,x])=>{const transfer=new DataTransfer();transfer.items.add(new File([x],n,{type:t}));e.files=transfer.files;e.dispatchEvent(new Event('change'));},[name,type,text]);
 await selectFile('invalid.pdf','application/pdf','MZ');await page.waitForFunction(()=>/no admitido|no es compatible/.test(document.querySelector('[data-help-file-status]').textContent));assert(await page.$eval('[data-help-file-prepare]',e=>e.disabled));
 await selectFile('students.csv','text/csv','name,surname,email\nAna,Fixture,ana@example.invalid');await page.waitForFunction(()=>document.querySelector('[data-help-file-list]').textContent.includes('students.csv'));
 assert(await page.evaluate(()=>document.querySelector('#kx-usage-help-panel').getBoundingClientRect().width<=innerWidth+1));
 if(process.env.KX_SCREENSHOT_DIR&&[390,1280].includes(width)){fs.mkdirSync(process.env.KX_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.KX_SCREENSHOT_DIR,'after-assist-attachments-'+width+'.png')});}
 assert.equal(await page.evaluate(()=>calls.length),0);
 assert((await page.$eval('[data-help-file-list]',e=>e.textContent)).includes('students.csv'));assert(!(await page.$eval('[data-help-file-list]',e=>e.textContent)).includes('Ana'));
 // The composer now keeps local CSV preview inside the chat and never silently starts migration.
 await page.$eval('#kx-help-question',e=>{e.value='Importar alumnos';});await page.$eval('[data-help-composer]',e=>e.requestSubmit());
 await page.waitForFunction(()=>[...document.querySelectorAll('.kx-help-thread button')].some(b=>b.textContent.includes('Revisa los datos')));
 assert.equal(await page.evaluate(()=>calls.length),0);
 await page.evaluate(()=>[...document.querySelectorAll('.kx-help-thread button')].find(b=>b.textContent.includes('Revisa los datos')).click());
 await page.waitForFunction(()=>document.querySelector('.kx-help-thread .kx-assist-preview')?.textContent.includes('Ana Fixture'));
 assert.equal(await page.evaluate(()=>calls.length),0);assert(!(await page.$('#kx-page-migration-start')));
 // Independent canonical migration screen regression: explicit navigation and file selection.
 // This no longer occurs as a side effect of the local chat preview.
 await page.click('[data-help-close]');await page.evaluate(()=>window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route:'migrations'}})));await page.waitForSelector('#kx-page-migration-start');
 assert.equal(await page.evaluate(()=>calls.length),0);
 await page.click('#kx-page-migration-start');await page.waitForSelector('#kx-migration-files');
 await page.$eval('#kx-migration-files',e=>{const tr=new DataTransfer();tr.items.add(new File(['name,surname,email\nAna,Fixture,ana@example.invalid'],'students.csv',{type:'text/csv'}));e.files=tr.files;e.dispatchEvent(new Event('change'));});
 await page.waitForFunction(()=>document.querySelector('#kx-migration-upload')&&!document.querySelector('#kx-migration-upload').disabled);
 assert((await page.$eval('#kx-migration-selection',e=>e.textContent)).includes('students.csv'));
 assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='upload').length),0);
 const localBtn=await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Revisar CSV sin IA'&&!b.disabled));
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Revisar CSV sin IA').click());
 assert(await page.evaluate(()=>document.body.textContent.includes('Ana Fixture')));
 assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='duplicates').length),0);
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Comprobar duplicados del club').click());
 assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='duplicates').length),0);
 await page.evaluate(()=>{window.approve=true;[...document.querySelectorAll('button')].find(b=>b.textContent==='Comprobar duplicados del club').click();});
 await page.waitForFunction(()=>document.body.textContent.includes('Posible coincidencia en club'));
 assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='duplicates').length),1);
 assert.equal(await page.evaluate(()=>calls.filter(c=>['upload','analysis'].includes(c[0])).length),0);
 await page.evaluate(()=>window.approve=false);
 await page.click('#kx-migration-upload');assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='upload').length),0);
 await page.evaluate(()=>window.approve=true);await page.click('#kx-migration-upload');await page.waitForFunction(()=>document.querySelector('#kx-migration-selection').textContent.includes('No se enviaron a IA'));
 assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='analysis').length),0);
 await page.evaluate(()=>window.approve=false);await page.click('#kx-assist-analyze');assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='analysis').length),0);
 await page.evaluate(()=>window.approve=true);await page.click('#kx-assist-analyze');await page.waitForFunction(()=>calls.some(c=>c[0]==='analysis'));
 const calls=await page.evaluate(()=>window.calls);assert.equal(calls.filter(c=>c[0]==='ticket').length,1);assert.equal(calls.filter(c=>c[0]==='upload').length,1);assert.equal(calls.filter(c=>c[0]==='analysis').length,1);assert.equal(calls.filter(c=>c[0]==='confirm').length,6);
 assert.deepEqual(errors,[]);await page.close();console.log('PASS conversational local CSV and independent native migration',width,'format deny, local selection, no ticket/upload until clicked, separate private upload and explicit provider analysis');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
