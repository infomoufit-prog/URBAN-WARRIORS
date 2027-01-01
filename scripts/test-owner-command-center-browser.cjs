const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join(''),out=process.env.KX_OWNER_EVIDENCE;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,430,768,1280]){
 const page=await browser.newPage({viewport:{width,height:1000},locale:'es-ES',serviceWorkers:'block'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin+u.pathname);return r.fulfill({status:403,body:''});}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});const ext=path.extname(f);return r.fulfill({path:f,contentType:['.js','.mjs'].includes(ext)?'text/javascript':ext==='.css'?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{renderPlatformAdmin}=await import('/js/modules/platform-admin.js'),{renderPlatformAdminAccess}=await import('/js/modules/platform-admin-access.js');
  const metrics={ok:true,days:90,generated_at:'2026-12-25T10:00:00Z',latest:{metric_date:'2026-11-05',active_clubs:4,accounts_total:78,active_students:116,storage_bytes:1048576},period_totals:{sessions:24,attendance:81,payments:3,payment_amount:60,social_messages:10,push_sent:0},daily:Array.from({length:10},(_,i)=>({metric_date:'2026-12-'+String(i+1).padStart(2,'0'),new_accounts:i%4,sessions:i%3===0?null:i+1,social_posts:i,attendance_records:i+12})),top_clubs:[]};
  backend.globalReadRpc=async(name,args)=>{if(name==='app_kx_owner_direct_benefit_read_review')return {ok:true,review_only:true,profile_id:args.p_profile,profile_type:args.p_profile.endsWith('1')?'federacion':'marca',profile_state:'activo',verification:'verificado',workflow:'verified',effective_plan:'federation_partner',gate_enabled:false,revision:'demo-v1',subscriptions:[],courtesies:[],legacy_benefits:[]};return [];};for(const n of Object.keys(repos.platformAdmin))if(typeof repos.platformAdmin[n]==='function')repos.platformAdmin[n]=async()=>null;
  repos.platformAdmin.dashboard=async()=>({counts:{clubs:4,accounts:78,memberships:116,profiles:21,pending_verifications:2,open_reports:0,showcase_items:8,relations:14,pending_relations:1,pending_contacts:0},clubs:[],recent_audit:[],pending_verifications:[],open_reports:[]});
  repos.platformAdmin.clientIncidents=async()=>[];repos.platformAdmin.profiles=async()=>[];repos.platformAdmin.deletionQueue=async()=>[];repos.platformAdmin.metrics=async()=>window.qa?.metricsUnavailable?null:metrics;repos.platformAdmin.ownerInsights=async()=>({ok:false});
  repos.platformAdmin.pilotMetrics=async()=>({ok:true,slots_total:4,slots_used:2,registration_open:false,phase:'DEMO',entities:[],members_active_total:116,members_linked_total:78});
  repos.platformAdmin.ownerAgentSnapshot=async()=>({ok:true,turns:[],reports:[],documents:[]});
  window.qa={state,renderPlatformAdmin,renderPlatformAdminAccess,calls:0};repos.platformAdmin.entities=async()=>[{id:'00000000-0000-4000-8000-000000000001',nombre:'DEMO Federación',entidad_tipo:'federacion'},{id:'00000000-0000-4000-8000-000000000002',nombre:'DEMO Marca',entidad_tipo:'marca'}];repos.commercial.context=async(type,id)=>({subject_type:type,subject_id:id,audience:id.endsWith('1')?'federation':'brand',plan_code:id.endsWith('1')?'federation_partner':'brand',billing_cycle:'annual',commerce_active:false,pending_plan_requests:[]});backend.beginPlatformAdminAccess=async()=>{qa.calls++;throw Error('DEMO login denial')};
  state.session={id:'qa-ordinary',scope:'kombax',rol:'kombax',platform_admin:false};await renderPlatformAdmin();
 });
 assert.equal(await page.locator('.kx-owner-section-nav').count(),0);
 await page.evaluate(async()=>{qa.state.session={id:'qa-owner',scope:'platform-admin',rol:'platform-admin',platform_admin:true,platform_level:'owner'};await qa.renderPlatformAdmin();});
 await page.waitForSelector('.kx-owner-section-nav');assert.equal(await page.locator('[data-owner-group]').count(),8);
 assert.equal(await page.locator('.kx-owner-hq-access a').getAttribute('href'),'https://kombax-hq-workspace.infomoufit.chatgpt.site');
 await page.locator('[data-owner-analytics-shortcut]').click();assert.equal(await page.locator('[data-owner-group="intelligence"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#owner-analytics').isVisible(),true);assert.equal(await page.locator('.kx-owner-analytics-freshness').getAttribute('data-stale'),'true');
 assert.match(await page.locator('.kx-owner-analytics-freshness').innerText(),/2026-11-05/);
 await page.locator('#kx-owner-metric-series').selectOption('sessions');
 assert.equal(await page.locator('#kx-owner-chart-mode').inputValue(),'bars');
 assert.equal(await page.locator('#kx-owner-trend-chart rect.kx-owner-chart-bar').count(),6);
 await page.locator('#kx-owner-chart-mode').selectOption('line');
 assert.equal(await page.locator('#kx-owner-trend-chart polyline').count(),3);
 assert.equal(await page.locator('#kx-owner-trend-chart circle.series-point').count(),6);
 assert.deepEqual(await page.locator('#kx-owner-trend-chart polyline').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('points').split(' ').length)),[2,2,2]);
 await page.locator('#kx-owner-trend-chart details summary').click();
 assert.match(await page.locator('#kx-owner-trend-chart').innerText(),/—/);


 for(const [group,targets] of [['overview',['owner-summary','owner-alerts','owner-pilot']],['identities',['owner-clubs','owner-organizations']],['people',['owner-identities','owner-accounts']],['verification',['owner-verifications','owner-professional-credentials','owner-sport-id','owner-market-verifications']],['business',['owner-showcase','owner-commercial','owner-capabilities']],['finance',['owner-finance','owner-plan-requests']],['intelligence',['owner-ai-economy','owner-help-learning','owner-analytics','owner-agents']],['operations',['owner-support-entity','owner-reports','owner-privacy','owner-readiness','owner-audit']]]){
  await page.locator('[data-owner-group="'+group+'"]').click();assert.equal(await page.locator('[data-owner-group="'+group+'"]').getAttribute('aria-pressed'),'true');
  for(const id of targets){await page.locator('.kx-owner-control-nav [data-owner-jump="'+id+'"]').click();assert.equal(await page.locator('#'+id).isVisible(),true,id);for(const other of targets.filter(x=>x!==id))assert.equal(await page.locator('#'+other).isVisible(),false,other);}
  const links=await page.locator('.kx-owner-control-nav button:visible').evaluateAll(bs=>bs.map(b=>b.dataset.ownerJump));for(const target of links){await page.locator('.kx-owner-control-nav [data-owner-jump="'+target+'"]').click();assert.equal(await page.locator('#'+target).isVisible(),true,target);}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'overflow '+width+' '+group);
  if(out&&[390,1280].includes(width)&&['overview','intelligence'].includes(group)){await page.locator('.kx-owner-command-hero').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'owner-'+group+'-'+width+'.png')});}
 }

 await page.locator('[data-owner-group="operations"]').click();await page.locator('.kx-owner-control-nav [data-owner-jump="owner-contracts"]').click();await page.waitForSelector('[data-dossier-list]');assert.match(await page.locator('#owner-contracts').innerText(),/72/);
 await page.locator('[data-dossier-type]').selectOption('federation');await page.waitForSelector('[data-dossier-entity-select] option[value="00000000-0000-4000-8000-000000000001"]',{state:'attached'});await page.locator('[data-dossier-entity-select]').selectOption('00000000-0000-4000-8000-000000000001');await page.waitForSelector('[data-entity-open]');await page.waitForFunction(()=>document.querySelector('[data-dossier-context]')?.innerText.includes('No se pueden conceder nuevas cortesías'));assert.equal(await page.locator('[data-direct-form]').count(),0);assert.match(await page.locator('[data-dossier-context]').innerText(),/federation partner/);await page.locator('[data-dossier-tab="actions"]').click();assert.ok(await page.locator('[data-dossier-list] article').count());assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'dossier overflow '+width);await page.locator('[data-dossier-tab="gates"]').click();assert.match(await page.locator('[data-dossier-list]').innerText(),/técnicos/);
 if(out&&[390,1280].includes(width)){await page.locator('[data-dossier-tab="capabilities"]').click();await page.locator('#owner-contracts').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'owner-contracts-real-'+width+'.png')});}
 await page.locator('[data-owner-group="intelligence"]').click();await page.locator('.kx-owner-control-nav [data-owner-jump="owner-analytics"]').click();await page.locator('#kx-owner-brief-pdf').click();await page.waitForSelector('.kx-private-pdf-viewer a[download]:visible',{timeout:15000});
 assert.ok(await page.locator('.kx-private-pdf-viewer a[download]').getAttribute('href').then(v=>v.startsWith('blob:')));
 await page.locator('#modal-close').click();assert.equal(await page.locator('.kx-private-pdf-viewer').count(),0);
 await page.evaluate(async()=>{qa.metricsUnavailable=true;await qa.renderPlatformAdmin();});await page.locator('[data-owner-analytics-shortcut]').click();
 assert.equal(await page.locator('[data-owner-metrics-refresh]').isVisible(),true);assert.equal(await page.locator('#kx-owner-brief-pdf').count(),0);
 await page.evaluate(()=>{qa.metricsUnavailable=false});await page.locator('[data-owner-metrics-refresh]').click();await page.waitForSelector('#kx-owner-brief-pdf:visible');

 if(width===390){const localized=await page.evaluate(async()=>{const {ownerDashboardPdf}=await import('/js/core/owner-dashboard-report.js'),{PDFDocument}=await import('/assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');const metrics={ok:true,days:30,generated_at:'2026-12-25T10:00:00Z',latest:{active_clubs:4,accounts_total:78,active_students:null},period_totals:{sessions:24,attendance:81,payments:3,payment_amount:60,social_messages:10,push_sent:0},daily:[{metric_date:'2026-12-01',new_accounts:1,sessions:2}]};const result=[];for(const lang of ['es','en','fr','pt','it','de','th','fil']){const d=await PDFDocument.load(await ownerDashboardPdf({metrics,locale:lang,demo:true}));result.push({lang,title:d.getTitle(),pages:d.getPageCount()});}return result;});assert.equal(localized.length,8);assert.ok(localized.every(x=>x.pages===1&&x.title));assert.equal(new Set(localized.map(x=>x.title)).size,8);console.log('PASS actual localized PDF eight languages, including Thai canvas fallback');}

 await page.evaluate(()=>qa.renderPlatformAdminAccess());
 assert.equal(await page.locator('#kx-admin-password').getAttribute('type'),'password');await page.locator('#kx-owner-show-password').click();assert.equal(await page.locator('#kx-admin-password').getAttribute('type'),'text');await page.locator('#kx-owner-show-password').click();assert.equal(await page.locator('#kx-admin-password').getAttribute('type'),'password');assert.equal(await page.locator('.kx-admin-hq-entry a').getAttribute('href'),'https://kombax-hq-workspace.infomoufit.chatgpt.site');assert.equal(await page.evaluate(()=>qa.calls),0);
 if(out&&[390,1280].includes(width))await page.screenshot({path:path.join(out,'owner-login-'+width+'.png')});
 assert.equal(external.length,0);assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,'eight areas, all targets, protected login, HQ separate, real PDF private preview, no external traffic');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
