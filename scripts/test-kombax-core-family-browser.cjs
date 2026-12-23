const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd();const styles=fs.readFileSync(path.join(root,'web/index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [390,768,1280]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.fulfill({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view" class="main-view"></main></div></body></html>'});const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
   const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),portal=await import('/js/modules/portal.js');
   state.session={id:'qa-tutor',club_id:'qa-club',rol:'familia',active_club_role:'familia',scope:'club',nombre:'QA tutor'};
   const children=[{id:'one',club_id:'qa-club',nombre:'Primer menor',apellidos:'QA',perfil_id:null},{id:'two',club_id:'qa-club',nombre:'Segundo menor',apellidos:'QA',perfil_id:'qa-tutor'}];
   window.qa={state,portal,children,delay:false};
   repos.portal.visibleMembers=async()=>{if(window.qa.delay)await new Promise(r=>setTimeout(r,200));return children;};
   for(const method of ['enrollments','sessions','reservations','fees','graduations','schedules','tracking','documents','notifications'])repos.portal[method]=async()=>[];
   repos.catalog.disciplines=async()=>[];repos.catalog.grades=async()=>[];repos.groups.list=async()=>[];repos.progress.list=async()=>[];repos.notifications.headerSummary=async()=>[];repos.socialGeneral.status=async()=>{throw Error('tutor cannot read student Social actor')};
   await portal.renderPortalDashboard();
  });
  await page.locator('[data-profile-id="two"]').click();await page.waitForFunction(()=>window.qa.state.selectedSocioId==='two'&&document.querySelector('[data-profile-id="two"].active'));
  assert.match(await page.locator('.profile-hero').innerText(),/Segundo menor/);
  await page.evaluate(()=>window.qa.portal.renderPortalProfile());
  assert.equal(await page.locator('#portal-sport-id').count(),0);assert.equal(await page.locator('[data-profile-id="one"]').count(),1);assert.match(await page.locator('.kx-private-club-context').innerText(),/Segundo menor/);
  await page.locator('[data-profile-id="one"]').click();await page.waitForFunction(()=>document.querySelector('.kx-private-club-context')?.textContent.includes('Primer menor'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  // Old family view may not overwrite a new route after a context change mid-read.
  await page.evaluate(async()=>{window.qa.delay=true;const pending=window.qa.portal.renderPortalDashboard();window.qa.state.session={id:'qa-other',club_id:'other-club',rol:'alumno'};document.querySelector('#main-view').innerHTML='<p id="new-view">New context</p>';await pending;});
  assert.equal(await page.locator('#new-view').count(),1);assert.deepEqual(errors,[]);
  console.log('PASS',width,'private family selection, no public carnet escalation, no horizontal overflow, stale route discarded');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
