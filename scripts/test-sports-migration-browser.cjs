const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{renderKombaxAssistHome,renderKombaxMigrationsHome}=await import('/js/modules/customer-operations.js'),{setPersonalWorkspaceNavigation,clearPersonalWorkspaceNavigation}=await import('/js/ui/personal-navigation.js'),{setAppHtml,closeModal}=await import('/js/ui/components.js'),{openSportsMigration}=await import('/js/modules/sports-migration.js'),{setLocale}=await import('/js/i18n/index.js');
const id=n=>'00000000-2021-4000-8000-'+String(n).padStart(12,'0');
window.UW_CONFIG.release.backendCapabilities.sportsMigrationDemo=true;window.UW_CONFIG.features.localExamples=true;
window.qa={support:0};
window.qa.open=(role='direccion',side='club',wrong=false)=>{closeModal();clearPersonalWorkspaceNavigation();setAppHtml('<main id="main-view"><div>DEMO</div></main>');state.session={id:id(2),scope:side==='club'?'club':'kombax',rol:role,...(side==='club'?{club_id:id(3)}:{})};if(side==='federation')setPersonalWorkspaceNavigation({profileId:id(1),profileType:'federacion',name:'DEMO Federación'});return !!openSportsMigration({context:side==='club'?{profileType:'club',...(wrong?{tenantRef:'club:'+id(5)}:{})}:{profileType:'federacion',profileId:wrong?id(5):id(1)},eventId:id(17),onHandoff:()=>window.qa.support++});};
window.qa.change=()=>{window.dispatchEvent(new Event('kombax-account-context-changed'));};
window.qa.locale=lang=>setLocale(lang,{allowSupported:true,persist:false});
repos.customerOps.tickets=async()=>[];repos.customerOps.dashboard=async()=>({assistance:{remaining:0},migration:{remaining:0}});repos.customerOps.aiCredits=async()=>null;repos.customerOps.guideAccess=async()=>({allowed:true});
window.qa.home=async(mode)=>{window.qa.open();closeModal();return mode==='assist'?renderKombaxAssistHome({profileType:'club'}):renderKombaxMigrationsHome({profileType:'club'});};
window.qa.open();window.qaReady=true;
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:1100},locale:'es-ES'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin);return r.abort('blockedbyclient');}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4197/');await page.waitForFunction(()=>window.qaReady);
  const panel=page.locator('.kx-sports-migration'),action=name=>panel.locator('[data-sports-action="'+name+'"]');
  assert.match(await panel.innerText(),/Solo memoria local/);
  await action('issues').click();await action('preview').click();
  assert.match(await panel.innerText(),/Referencia repetida/);assert.match(await panel.innerText(),/Licencia no vigente/);assert.equal(await action('review').count(),0);
  await action('example').click();await action('preview').click();
  assert.equal(await panel.locator('.kx-sports-migration-rows article').count(),3);
  assert.match(await panel.locator('.kx-sports-migration-summary').innerText(),/Añadir a borrador/);
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  if(process.env.KX_SPORT_MIGRATION_CAPTURES)await page.screenshot({path:path.join(process.env.KX_SPORT_MIGRATION_CAPTURES,'sports-migration-demo-'+width+'.png')});
  await action('review').click();assert.ok(await action('confirm').isDisabled());
  await panel.locator('[data-sports-confirm]').check();await action('confirm').click();
  assert.match(await panel.innerText(),/No se ha registrado a nadie/);assert.equal(await action('review').count(),0);
  await action('rollback-review').click();assert.ok(await action('rollback').isDisabled());await panel.locator('[data-sports-rollback]').check();await action('rollback').click();assert.match(await panel.innerText(),/registros previos intactos/);
  await panel.locator('[data-sports-file]').setInputFiles({name:'demo.csv',mimeType:'text/csv',buffer:Buffer.from('name,email,event,discipline,weight\nReal,real@example.com,DEMO,boxing,60')});await panel.getByRole('alert').waitFor();assert.doesNotMatch(await panel.innerText(),/real@example.com/);
  await page.evaluate(()=>window.qa.change());assert.equal(await panel.count(),0);
  assert.equal(await page.evaluate(()=>window.qa.open('alumno')),false);assert.equal(await panel.count(),0);
  assert.equal(await page.evaluate(()=>window.qa.open('direccion','club',true)),false);
  assert.equal(await page.evaluate(()=>window.qa.open('global','federation',true)),false);
  assert.equal(await page.evaluate(()=>window.qa.open('global','federation')),true);assert.match(await panel.innerText(),/federacion/);
  await action('support').click();assert.equal(await panel.count(),0);assert.equal(await page.evaluate(()=>window.qa.support),1);
  // All external requests are blocked by route; feature itself makes no remote request.
  assert.equal(await page.evaluate(()=>{window.UW_CONFIG.release.backendCapabilities.sportsMigrationDemo=false;return window.qa.open();}),false);
  assert.equal(await page.evaluate(()=>{window.UW_CONFIG.release.backendCapabilities.sportsMigrationDemo=true;window.UW_CONFIG.features.localExamples=false;return window.qa.open();}),false);
  await page.evaluate(()=>{window.UW_CONFIG.features.localExamples=true;});
  for(const mode of ['assist','migrations']){await page.evaluate(mode=>window.qa.home(mode),mode);await page.locator('[data-kx-sports-migration]').click();assert.equal(await panel.count(),1);await action('close').click();}
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
  console.log('PASS '+width+'px: errors, explicit staging/rollback, no overflow, context guards, no external traffic');
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
