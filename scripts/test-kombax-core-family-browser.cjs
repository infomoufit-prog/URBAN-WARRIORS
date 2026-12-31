const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd();const styles=fs.readFileSync(path.join(root,'web/index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height] of [[360,800],[390,844],[844,390],[1280,900]]){
  const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.fulfill({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view" class="main-view"></main></div><div id="modal-layer"></div><div id="toast-area"></div></body></html>'});const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
   const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),portal=await import('/js/modules/portal.js');
   state.session={id:'00000000-0000-4000-8000-000000000021',club_id:'00000000-0000-4000-8000-000000000001',rol:'familia',active_club_role:'familia',scope:'club',nombre:'QA tutor'};
   const children=[{id:'00000000-0000-4000-8000-000000000011',club_id:'00000000-0000-4000-8000-000000000001',nombre:'Primer menor',apellidos:'QA',perfil_id:null},{id:'00000000-0000-4000-8000-000000000012',club_id:'00000000-0000-4000-8000-000000000001',nombre:'Segundo menor',apellidos:'QA',perfil_id:'00000000-0000-4000-8000-000000000021'}];
   window.qa={state,portal,children,delay:false,eligible:false,reads:[],writes:[]};
   window.UW_CONFIG.release.backendCapabilities.memberSportRecordHolder20238=true;window.UW_CONFIG.release.backendCapabilities.privateClubCards=true;
   backend.globalReadRpc=async(name,args)=>{qa.reads.push({name,args,actor:state.session.id});if(name==='kx_sport_id_eligibility_v1')return {can_request:qa.eligible,profiles:[]};if(name==='kx_sport_id_mine_v1')return null;return null;};backend.globalWriteRpc=async(...args)=>{qa.writes.push(args);throw Error('No writes in fixture');};repos.kombaxMemberships.active=async()=>[];
   repos.portal.visibleMembers=async()=>{if(window.qa.delay)await new Promise(r=>setTimeout(r,200));return children;};
   for(const method of ['enrollments','sessions','reservations','fees','graduations','schedules','tracking','documents','notifications'])repos.portal[method]=async()=>[];
   repos.catalog.disciplines=async()=>[];repos.catalog.grades=async()=>[];repos.groups.list=async()=>[];repos.progress.list=async()=>[];repos.notifications.headerSummary=async()=>[];repos.socialGeneral.status=async()=>{throw Error('tutor cannot read student Social actor')};
   await portal.renderPortalDashboard();
  });
  await page.locator('[data-profile-id="00000000-0000-4000-8000-000000000012"]').click();await page.waitForFunction(()=>window.qa.state.selectedSocioId==='00000000-0000-4000-8000-000000000012'&&document.querySelector('[data-profile-id="00000000-0000-4000-8000-000000000012"].active'));
  assert.match(await page.locator('.profile-hero').innerText(),/Segundo menor/);
  await page.evaluate(()=>window.qa.portal.renderPortalProfile());
  assert.equal(await page.locator('#portal-sport-id').count(),0,'ineligible tutor has no Sport ID action');assert.equal(await page.locator('[data-profile-id="00000000-0000-4000-8000-000000000011"]').count(),1);assert.match(await page.locator('.kx-private-club-context').innerText(),/Segundo menor/);
  await page.evaluate(async()=>{qa.eligible=true;await qa.portal.renderPortalProfile();});assert.equal(await page.locator('#portal-sport-id').count(),1,'eligible tutor has own Sport ID only');
  const group=page.locator('.kx-portal-credentials .kx-portal-credential-section').filter({has:page.locator('#portal-sport-id')});assert.equal(await group.count(),1);assert.ok(!(await group.innerText()).includes('Segundo menor'),'Sport ID own account section, not selected child');
  await page.locator('#portal-sport-id').click();await page.waitForFunction(()=>qa.reads.some(x=>x.name==='kx_sport_id_mine_v1'));
  const ownerReads=await page.evaluate(()=>qa.reads.filter(x=>['kx_sport_id_eligibility_v1','kx_sport_id_mine_v1'].includes(x.name)));assert.ok(ownerReads.length>=3&&ownerReads.every(x=>x.actor==='00000000-0000-4000-8000-000000000021'&&Object.keys(x.args||{}).length===0),'eligibility and mine: exact authenticated tutor, no child identifier');assert.deepEqual(await page.evaluate(()=>qa.writes),[]);
  await page.evaluate(async()=>{(await import('/js/ui/components.js')).closeModal();});
  await page.locator('[data-profile-id="00000000-0000-4000-8000-000000000011"]').click();await page.waitForFunction(()=>document.querySelector('.kx-private-club-context')?.textContent.includes('Primer menor'));assert.equal(await page.locator('#portal-sport-id').count(),1,'switching child preserves only own Sport ID');assert.ok(!(await page.locator('.kx-portal-credentials .kx-portal-credential-section').filter({has:page.locator('#portal-sport-id')}).innerText()).includes('Primer menor'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  // Old family view may not overwrite a new route after a context change mid-read.
  await page.evaluate(async()=>{window.qa.delay=true;const pending=window.qa.portal.renderPortalDashboard();window.qa.state.session={id:'qa-other',club_id:'other-club',rol:'alumno'};document.querySelector('#main-view').innerHTML='<p id="new-view">New context</p>';await pending;});
  assert.equal(await page.locator('#new-view').count(),1);assert.deepEqual(errors,[]);
  console.log('PASS',width+'x'+height,'private family selection, eligible own Sport ID exact actor/no child ID, no public carnet escalation, no horizontal overflow, stale route discarded');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
