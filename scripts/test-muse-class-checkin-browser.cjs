const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [390,1280]){
 const page=await browser.newPage({viewport:{width,height:900},locale:'es-ES',serviceWorkers:'block'});
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.clock.install({time:new Date('2026-12-25T18:00:00Z')});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{renderAttendance}=await import('/js/modules/training.js');
  const records=[],calls=[],base={grupo_id:'g',hora_inicio:'12:00',hora_fin:'13:00',estado:'programada'};
  state.session={id:'fixture-actor',scope:'club',club_id:'fixture-club',rol:'direccion',club:{zona_horaria:'Europe/Madrid'}};state.route='attendance';
  repos.sessions.attendanceList=async()=>[{...base,id:'past',fecha:'2026-12-24'},{...base,id:'today',fecha:'2026-12-25'},{...base,id:'future',fecha:'2026-12-26'},{...base,id:'cancelled',fecha:'2026-12-25',estado:'cancelada'}];repos.groups.list=async()=>[{id:'g',nombre:'QA fixture group'}];repos.members.list=async()=>[{id:'m',nombre:'QA fixture member'}];repos.members.enrollments=async()=>[{grupo_id:'g',socio_id:'m',activa:true}];repos.sessions.reservations=async()=>[];repos.sessions.attendance=async()=>records.slice();
  repos.sessions.saveAttendance=async p=>{calls.push(['attendance',p]);records.push(p);};repos.sessions.checkin=async p=>{calls.push(['checkin',p]);records.push({...p,estado:'presente'});};window.qa={calls};await renderAttendance('past');
 });
 await page.waitForSelector('.do-checkin');
 assert.equal(await page.locator('.do-checkin').isDisabled(),true);
 assert.equal(await page.locator('.set-att[data-status="presente"]').isEnabled(),true);
 assert.match(await page.locator('#attendance-board').innerText(),/días anteriores/);
 await page.locator('.set-att[data-status="presente"]').click();
 await page.waitForFunction(()=>window.qa.calls.length===1);
 assert.equal(await page.locator('[data-att-state]').getAttribute('data-state'),'presente');
 await page.locator('#attendance-session').selectOption('future');
 assert.equal(await page.locator('.do-checkin').isDisabled(),true);
 await page.locator('#attendance-session').selectOption('cancelled');
 assert.equal(await page.locator('.do-checkin').isDisabled(),true);
 await page.locator('#attendance-session').selectOption('today');
 assert.equal(await page.locator('.do-checkin').isEnabled(),true);
 await page.locator('.do-checkin').click();
 await page.waitForSelector('#modal-layer');
 assert.match(await page.locator('#modal-layer').innerText(),/cámara QR y NFC no están disponibles/);
 assert.deepEqual(await page.locator('select[name="metodo"] option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean)),['manual','codigo']);
 await page.locator('#modal-layer button[type="submit"]').click();await page.waitForFunction(()=>window.qa.calls.length===2);
 assert.deepEqual(await page.evaluate(()=>window.qa.calls.map(([k,p])=>[k,p.sesion_id])),[['attendance','past'],['checkin','today']]);
 await page.waitForFunction(()=>document.querySelector('[data-att-state]')?.dataset.state==='presente');
 console.log('PASS actual Mi Club→Asistencias entry point '+width+'px: historical attendance; blocked past/cancelled/future check-in; today manual, persisted readback');
 await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
