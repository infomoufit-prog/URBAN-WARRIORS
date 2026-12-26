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
  const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{openSportEditor}=await import('/js/modules/sport-directory.js');
  const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),profile={id:id(2),nombre_publico:'DEMO titular'};
  state.session={id:id(1),scope:'kombax',rol:'kombax'};const calls=[];let delay=null;
  backend.globalReadRpc=async(n,a)=>{calls.push({n,a,read:true});if(n==='kx_sport_mine_r280')return{athlete:{display_name:'DEMO titular',visible:false}};if(n==='kx_directory_self_status_v1'){if(delay)await delay;return {eligible:true,published:false,name:'DEMO titular',mode:'professional',disciplines:['Boxeo']};}throw Error(n);};
  backend.globalWriteRpc=async(n,a)=>{calls.push({n,a,read:false});if(n==='kx_sport_save_geo_r280')return id(3);if(n==='kx_directory_self_publish_v2')return{slug:'kx-fixture'};throw Error(n);};
  backend.publicRpc=async()=>[{slug:'kx-fixture'}];
  window.qa={calls,async restart(){await openSportEditor(profile);},startDelay(){let done;delay=new Promise(r=>done=r);window.qa.endDelay=()=>{done();delay=null;};},switchSpace(){history.replaceState(null,'','/?kx_space=profile:other');state.session={...state.session};}};await openSportEditor(profile);
 });
 await page.getByText('La visibilidad dentro de KOMBAX no publica tu carnet en la web.',{exact:false}).waitFor();await page.locator('[data-card-settings]').click();
 await page.locator('[name=visible]').check();await page.locator('#modal-submit').click();
 await page.locator('[data-dir-publish]').waitFor();assert.equal(await page.evaluate(()=>window.qa.calls.filter(x=>!x.read).length),1,'save does not publish');
 await page.locator('[data-dir-publish]').click();assert.equal(await page.locator('[name=consent]').isChecked(),false);assert.equal(await page.locator('[name=full]').isChecked(),false);
 await page.locator('[name=full]').check();await page.locator('[name=consent]').check();await page.locator('#modal-submit').click();
 await page.waitForFunction(()=>window.qa.calls.some(x=>x.n==='kx_directory_self_publish_v2'&&x.a.p_full_card===true&&x.a.p_consent===true));await page.locator('#modal-layer').waitFor({state:'detached'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.equal(external,0);
 await page.evaluate(async()=>{await window.qa.restart();});
 await page.evaluate(()=>window.qa.startDelay());await page.locator('[data-kx-directory-consent]').click();await page.waitForFunction(()=>window.qa.calls.filter(x=>x.n==='kx_directory_self_status_v1').length===2);await page.evaluate(()=>{window.qa.switchSpace();window.qa.endDelay();});await page.waitForTimeout(100);assert.equal(await page.locator('[data-dir-publish]').count(),0,'stale identity cannot open publication');
 await page.close();console.log('PASS',width,'sports editor to optional full web publication, unchecked consent, explicit write, stale context denial');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
