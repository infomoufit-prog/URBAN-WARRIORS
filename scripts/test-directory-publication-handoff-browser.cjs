const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,430,768,1280]){
 const page=await browser.newPage({viewport:{width,height:1000},locale:'es-ES',serviceWorkers:'block'});let external=0;
 const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="mount"></main><p>DEMO · FIXTURE QA</p></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
 await page.goto('http://127.0.0.1:4189/?kx_space=personal');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{openSportEditor}=await import('/js/modules/sport-directory.js'),{openSportCreation}=await import('/js/modules/sport-card-creation.js'),{repos}=await import('/js/core/repositories.js');
  const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),profile={id:id(2),nombre_publico:'DEMO titular',tipo:'competidor',estado:'activo'};repos.kombaxProfiles.mine=async()=>[profile];
  state.session={id:id(1),scope:'kombax',rol:'kombax'};client.session={user:{id:id(1)},access_token:'fixture-token'};client.fresh=async()=>client.session;const calls=[];let delay=null,published=false,full=false,hasCard=false,legacyVisible=false,eligible=true,savedName='DEMO titular';
  backend.globalReadRpc=async(n,a)=>{calls.push({n,a,read:true});if(n==='kx_sport_mine_r280')return{athlete:{...(hasCard?{id:id(3)}:{}),display_name:savedName,visible:published||legacyVisible,competition_level:'professional',show_age:true,show_history:true}};if(n==='kx_directory_self_status_v3'){if(delay)await delay;return {can_publish:eligible,eligible,published,full_card:full,full_publication:full,full_card_opted_in:full,full_card_opt_in:full,notice_confirmed:full,name:'DEMO titular',mode:'professional',disciplines:['Boxeo'],notice_version:'directory-public-v3-20261226',saved:{country:null,club:null,region:null}};}throw Error(n);};
  backend.globalWriteRpc=async(n,a)=>{calls.push({n,a,read:false});if(n==='kx_sport_save_publish_v3'){hasCard=true;savedName=a.p_name.trim();published=a.p_publish===true;full=published;return {id:id(3),published,slug:published?'kx-fixture':null};}if(n==='kx_directory_self_withdraw_v1'){published=false;return{published:false};}throw Error(n);};
  backend.publicRpc=async()=>[{slug:'kx-fixture'}];const nativeFetch=window.fetch;window.fetch=async(url,options)=>{if(String(url).includes('/rest/v1/rpc/kx_sport_save_publish_v3')||String(url).includes('/rest/v1/rpc/kx_directory_self_withdraw_v1')){if(options.headers.Authorization!=='Bearer fixture-token'||options.cache!=='no-store')throw Error('auth');return new Response(JSON.stringify(await backend.globalWriteRpc(String(url).split('/').at(-1),JSON.parse(options.body))),{status:200});}return nativeFetch(url,options);};
  window.qa={calls,async restart(){await openSportEditor(profile);},setEligible(v){eligible=v;},setLegacy(v){legacyVisible=v;},startDelay(){let done;delay=new Promise(r=>done=r);window.qa.endDelay=()=>{done();delay=null;};},switchSpace(){history.replaceState(null,'','/?kx_space=profile:other');state.session={...state.session};}};await openSportCreation();
 });
 assert.match(await page.locator('[data-kx-create-self] .btn').textContent(),/Crear \/ publicar ficha.*DEMO titular/);
 assert.match(await page.locator('body').textContent(),/Guardar una ficha no equivale a publicarla en Descubrir sin cuenta/);
 await page.locator('[data-kx-create-athlete]').click();
 await page.locator('[data-card-settings]').waitFor();assert.match(await page.locator('[data-card-settings]').textContent(),/Crear y publicar/);
 await page.locator('[data-card-settings]').click();
 assert.match(await page.locator('#modal-submit').textContent(),/Crear y publicar/);
 assert.equal(await page.locator('[name=consent]').count(),0,'no second checkbox for same action');
 assert.equal(await page.locator('[name=full]').count(),0,'full card direct');
 for(const n of ['age','history','web_country','web_region','web_club'])assert.equal(await page.locator('[name='+n+']').isChecked(),false,n+' starts off');
 assert.match(await page.locator('#modal-layer').textContent(),/cualquier visitante sin registro/);
 assert.ok(await page.locator('#modal-layer a[href="/privacy.html"]').count());
 await page.locator('#modal-submit').click();
 await page.waitForFunction(()=>window.qa.calls.some(x=>x.n==='kx_sport_save_publish_v3'&&x.a.p_publish===true&&x.a.p_notice_version==='directory-public-v3-20261226'));
 await page.locator('#modal-layer').waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>window.qa.calls.filter(x=>!x.read).length),1,'one write creates and publishes');
 assert.equal(await page.locator('[data-dir-publish]').count(),0,'no second modal');
 await page.evaluate(async()=>{await window.qa.restart();});
 assert.match(await page.locator('[data-card-settings]').textContent(),/Guardar y publicar/);await page.locator('[data-card-settings]').click();await page.locator('[name=name]').fill('DEMO editado');await page.locator('#modal-submit').click();await page.locator('#modal-layer').waitFor({state:'detached'});await page.evaluate(()=>window.qa.restart());await page.locator('[data-card-settings]').click();assert.equal(await page.locator('[name=name]').inputValue(),'DEMO editado');await page.locator('#modal-cancel').click();await page.locator('[data-kx-directory-consent]').click();
 await page.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.calls.some(x=>x.n==='kx_directory_self_withdraw_v1'));await page.locator('#modal-layer').waitFor({state:'detached'});
 await page.evaluate(async()=>{await window.qa.restart();});assert.match(await page.locator('[data-card-settings]').textContent(),/Publicar ficha/);
 await page.evaluate(async()=>{window.qa.setLegacy(true);await window.qa.restart();});
 assert.match(await page.locator('[data-sport-public-status]').textContent(),/No publicada en la web/,'legacy authenticated visibility is not public publication');
 assert.match(await page.locator('[data-card-settings]').textContent(),/Publicar ficha deportiva/);
 await page.evaluate(()=>window.qa.setLegacy(false));
 await page.locator('[data-card-draft]').click();await page.locator('#modal-submit').click();await page.locator('#modal-layer').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.qa.calls.filter(x=>x.n==='kx_sport_save_publish_v3').at(-1).a.p_publish),false,'private draft not publication');
 await page.evaluate(async()=>{window.qa.setEligible(false);await window.qa.restart();});assert.equal(await page.locator('[data-card-settings]').count(),0);assert.equal(await page.locator('[data-card-draft]').count(),1);
 await page.evaluate(()=>{window.qa.startDelay();void window.qa.restart();});await page.waitForFunction(()=>window.qa.calls.filter(x=>x.n==='kx_directory_self_status_v3').length>=5);
 await page.evaluate(()=>{window.qa.switchSpace();window.qa.endDelay();});await page.waitForTimeout(100);assert.equal(await page.locator('[data-card-settings]').count(),0,'stale identity cannot open public editor');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.equal(external,0);
 await page.close();console.log('PASS',width,'single informed action, optional data off, public and draft states, explicit withdrawal, stale context denial');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
