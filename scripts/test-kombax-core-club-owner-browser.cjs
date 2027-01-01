const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {isolateAppBootstrap}=require('./isolated-app-bootstrap.cjs');
const isolatedAppSource=isolateAppBootstrap(fs.readFileSync(path.resolve('web/js/app.js'),'utf8'));
const root=process.cwd(),styles=fs.readFileSync(path.join(root,'web/index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,844,1280]){
  const page=await browser.newPage({viewport:{width,height:width===844?390:width===360?800:width===390?844:900},locale:'es-ES',serviceWorkers:'block'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.fulfill({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div></body></html>'});const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});if(u.pathname==='/js/app.js'){const src=isolatedAppSource;return r.fulfill({body:src,contentType:'text/javascript'});}return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
   const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{shell,setAppHtml}=await import('/js/ui/components.js'),{navFor,mobileNavFor,bindShellNavigation}=await import('/js/app.js');
   const {renderPlatformAdmin}=await import('/js/modules/platform-admin.js');
   const club={id:'qa-club',slug:'qa-club',nombre:'Club QA',activo:true};
   let grantedRole=null;backend.globalReadRpc=async()=>[];backend.setPreferredLocale=async()=>{};
   // The account catalog is authoritative after revocation; the synthetic server
   // must return the separately granted role, not an empty catalog for active members.
   backend.accountClubs=async()=>grantedRole?[{club_id:club.id,club,roles:[grantedRole]}]:[];repos.kombaxProfiles.mine=async()=>[];repos.kombaxProfiles.workspaceSettings=async()=>[];repos.kombaxSocial.myProfiles=async()=>[];repos.notifications.headerSummary=async()=>[];
   for(const n of Object.keys(repos.platformAdmin))if(typeof repos.platformAdmin[n]==='function')repos.platformAdmin[n]=async()=>null;
   repos.platformAdmin.dashboard=async()=>({counts:{},clubs:[],recent_audit:[],pending_verifications:[],open_reports:[]});repos.platformAdmin.clientIncidents=async()=>[];repos.platformAdmin.profiles=async()=>[];repos.platformAdmin.deletionQueue=async()=>[];
   window.qa={state,club,renderPlatformAdmin,revoke:()=>{grantedRole=null;},restoreGrant:role=>{grantedRole=role;},draw:role=>{grantedRole=role;state.session={id:'qa-'+role,club_id:club.id,club,rol:role,active_club_role:role,roles:[role],nombre:'QA '+role,scope:'club',memberships:[{club_id:club.id,rol:role}],birth_date_age:35};state.route='dashboard';const nav=navFor(state.session);setAppHtml(shell(nav,'dashboard',mobileNavFor(state.session)));bindShellNavigation();return nav.map(x=>x.id)}};
  });
  for(const role of ['direccion','coordinacion','secretaria','economia','comunicacion','monitor','alumno','familia']){
   const navIds=await page.evaluate(role=>window.qa.draw(role),role);const side=page.locator('#sidebar');assert.ok(navIds.includes('profile'));assert.ok(navIds.includes('discover'));assert.ok(navIds.includes('conversations'));
   const drawer=await side.evaluate(n=>n.getBoundingClientRect().left < -1);if(drawer){await page.locator('#menu-btn').click();await page.waitForFunction(()=>document.getElementById('sidebar')?.getBoundingClientRect().left>=-1);}
   const early=await side.evaluate(n=>{const c=n.querySelector('#club-nav-accordion'),p=n.querySelector('[data-nav="social"]');return !!(c&&p&&(c.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING));});
   assert.equal(early,true,`${role}: active club context appears before public products`);
   assert.equal(await side.locator('#club-nav-accordion').count(),1);
   assert.equal(await side.locator('[data-nav="conversations"]').count(),1);
   assert.equal(await side.locator('[data-nav="profile"]').count(),1);
   assert.equal(await side.locator('[data-kx-account-center]').count(),1);
   if(role==='direccion'&&process.env.KOMBAX_QA_SCREENSHOTS)await page.screenshot({path:path.join(process.env.KOMBAX_QA_SCREENSHOTS,`club-${width}-initial.png`)});
   assert.equal(await side.locator('[data-nav="personal-profile"],[data-kx-personal-nav="workspace"],[data-kx-workspace-select]').count(),0);
   assert.equal(await side.locator('[data-nav="dashboard"]').count(),1);
   assert.equal(await side.locator('[data-nav="workspace"]').count(),1);
   assert.equal(await page.locator('.bottom-nav [data-nav="profile"]').count(),1);
   await side.locator('[data-kx-account-center]').click();await page.waitForSelector('.kx-account-quick-panel');
   assert.equal(await page.locator('[data-account-action="account"]').count(),1);assert.equal(await page.locator('[data-account-action="owner"]').count(),0);
   assert.equal(await page.locator('[data-workspace-target][aria-current="true"]').count(),1);
   assert.match(await page.locator('[data-workspace-target][aria-current="true"]').innerText(),/Club QA/);
   if(['direccion','alumno'].includes(role)){
    await page.evaluate(async()=>{(await import('/js/ui/components.js')).closeModal();window.qa.revoke();});
    // A cached session must never recreate a revoked server membership.
    if(drawer){await page.locator('#menu-btn').click();await page.waitForFunction(()=>document.getElementById('sidebar')?.getBoundingClientRect().left>=-1);}
    await side.locator('[data-kx-account-center]').click();await page.waitForSelector('.kx-account-quick-panel');
    assert.equal(await page.locator('[data-workspace-target][aria-current="true"]').count(),0);
    assert.equal(await page.locator('[data-workspace-target]').count(),1); // neutral personal account only
    assert.doesNotMatch(await page.locator('[data-workspace-target]').innerText(),/Club QA/);
    await page.evaluate(async role=>{(await import('/js/ui/components.js')).closeModal();window.qa.restoreGrant(role);},role);
    if(drawer){await page.locator('#menu-btn').click();await page.waitForFunction(()=>document.getElementById('sidebar')?.getBoundingClientRect().left>=-1);}
    await side.locator('[data-kx-account-center]').click();await page.waitForSelector('.kx-account-quick-panel');
    assert.equal(await page.locator('[data-workspace-target][aria-current="true"]').count(),1);
   }
   if(role==='direccion'&&process.env.KOMBAX_QA_SCREENSHOTS)await page.screenshot({path:path.join(process.env.KOMBAX_QA_SCREENSHOTS,`quick-${width}.png`)});
   assert.equal(await page.locator('[data-account-action="personal"]').count(),['direccion','coordinacion'].includes(role)?1:0);
   if(role==='direccion'){await page.locator('[data-account-action="personal"]').click();await page.locator('#main-view h1').waitFor();assert.match(await page.locator('#main-view h1').innerText(),/Mi perfil/i);}
   else await page.evaluate(async()=>{(await import('/js/ui/components.js')).closeModal()});
   if(drawer)await page.locator('#menu-btn').click();
   for(const id of ['events-nav-accordion','showcase-nav-accordion','club-nav-accordion']){const d=side.locator('#'+id);if(await d.count()&&await d.getAttribute('open')===null)await d.locator('summary').click();}
   {const shown=await side.evaluate(n=>({client:n.clientWidth,scroll:n.scrollWidth,buttons:[...n.querySelectorAll('button,summary')].filter(e=>e.getClientRects().length).map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,txt:e.textContent.trim().slice(0,40)}))}));assert.ok(shown.scroll<=shown.client+2,JSON.stringify({role,width,shown}));assert.ok(shown.buttons.every(x=>x.w>0&&x.h>=25));}
   if(['alumno','familia'].includes(role)){for(const denied of ['members','users','scopes','settings'])assert.equal(navIds.includes(denied),false,`${role} should not see ${denied}`);}
   if(role==='direccion'&&process.env.KOMBAX_QA_SCREENSHOTS)await page.screenshot({path:path.join(process.env.KOMBAX_QA_SCREENSHOTS,`club-${width}.png`)});
   if(drawer){await page.keyboard.press('Escape');assert.equal(await page.locator('#menu-btn').getAttribute('aria-expanded'),'false');}
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);console.log('PASS',width,role,'club route menu, contextual scope, responsive panel');
  }
  const outsideClub=await page.evaluate(async()=>{const {managedNavigationHtml}=await import('/js/ui/managed-profile-navigation.js');return ['espectador','profesional'].map(tipo=>{const h=document.createElement('div'),publicModules=['social','events','showcase','discover'],modules=[...publicModules,...(tipo==='profesional'?['professional_operations']:['saved'])];h.innerHTML=managedNavigationHtml({profile:{tipo,nombre_publico:'DEMO'},modules,actionable:new Set(modules),meta:{title:tipo}});return {tipo,club:h.querySelectorAll('#club-nav-accordion,[data-nav=workspace],[data-nav=members]').length,public:h.querySelectorAll('[data-module=social],[data-module=discover],[data-module=events],[data-module=showcase]').length};});});assert.deepEqual(outsideClub,[{tipo:'espectador',club:0,public:4},{tipo:'profesional',club:0,public:4}]);
  await page.evaluate(async()=>{window.qa.state.session={id:'qa-ordinary',scope:'kombax',rol:'kombax',platform_admin:false};document.getElementById('app').innerHTML='<main id="main-view"></main>';await window.qa.renderPlatformAdmin();});assert.equal(await page.locator('.kx-owner-control-nav').count(),0);
  await page.evaluate(async()=>{window.qa.state.session={id:'qa-owner',scope:'platform-admin',rol:'platform-admin',platform_admin:true};await window.qa.renderPlatformAdmin();});
  await page.waitForSelector('.kx-owner-control-nav',{timeout:5000});const ownerNav=page.locator('.kx-owner-control-nav [data-owner-jump]');assert.deepEqual(await ownerNav.evaluateAll(bs=>bs.map(b=>b.dataset.ownerJump)),['owner-summary','owner-pilot','owner-agents','owner-ai-economy','owner-analytics','owner-verifications','owner-professional-credentials','owner-sport-id','owner-showcase','owner-commercial','owner-operations']);const targets=await page.locator('[data-owner-jump]').evaluateAll(bs=>bs.map(b=>[b.dataset.ownerJump,Boolean(document.getElementById(b.dataset.ownerJump))]));assert.ok(targets.every(x=>x[1]),JSON.stringify(targets));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);console.log('PASS',width,'Owner navigation targets and ordinary user denied');assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
