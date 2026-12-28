const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),styles=fs.readFileSync(path.join(root,'web/index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height,locale] of [[360,800,'es'],[844,390,'en'],[1280,900,'fr']]){
 const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'}),outbound=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outbound.push(u.origin);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view">Fixture</main></body>'});const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined})});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async locale=>{
 const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{openEventPromotionsOwner,eventPromotionsCapability}=await import('/js/ui/event-promotions-owner.js'),{setLocale}=await import('/js/i18n/index.js');setLocale(locale,{allowSupported:true,persist:false});
 window.UW_CONFIG.release.backendCapabilities.eventPromotionsP0=true;state.session={id:'fixture-owner',platform_level:'owner'};
 const E='10000000-0000-4000-8000-000000000010',calls=[],record={event_id:E,name:'Fixture event',event_status:'publicado',allowed:false,enabled:false,revision:0,history:[]};
 backend.globalReadRpc=async(name,args)=>{if(args.p_event_id!==E)return {event_id:args.p_event_id,allowed:false};if(name.endsWith('capability_v1'))return {event_id:E,allowed:record.allowed};return {...record};};
 backend.globalWriteRpc=async(name,args,valid)=>{if(!valid()||args.p_event_id!==E||args.p_expected_revision!==record.revision)throw Error('wrong scope');calls.push(args);record.revision++;record.allowed=record.enabled=args.p_action==='grant';record.expires_at=new Date().toISOString();record.history.push({action:args.p_action,occurred_at:record.expires_at,reason:args.p_reason});return {ok:true,event_id:E,action:args.p_action,revision:record.revision,allowed:record.allowed};};
 window.qa={state,E,calls,record,eventPromotionsCapability,openEventPromotionsOwner};await openEventPromotionsOwner();
 },locale);
 await page.waitForSelector('[data-p0-find]');assert.equal(await page.evaluate(()=>window.qa.eventPromotionsCapability(window.qa.E,()=>true)),false);
 await page.locator('[name=event]').fill(await page.evaluate(()=>window.qa.E));await page.locator('[data-p0-find] button').click();await page.waitForSelector('[data-p0-decide]');
 assert.match(await page.locator('[data-p0-result]').innerText(),/Fixture event/);
 await page.locator('[name=reason]').fill('QA contract reviewed');
 await page.locator('[value=grant]').click();assert.equal(await page.evaluate(()=>window.qa.calls.length),0);
 await page.locator('[name=confirm]').check();await page.locator('[value=grant]').click();await page.waitForFunction(()=>window.qa.record.revision===1&&document.querySelector('[value=revoke]'));
 assert.equal(await page.evaluate(()=>window.qa.eventPromotionsCapability(window.qa.E,()=>true)),true);
 assert.equal(await page.evaluate(()=>window.qa.eventPromotionsCapability('10000000-0000-4000-8000-000000000011',()=>true)),false);
 await page.locator('[name=reason]').fill('QA revocation record');await page.locator('[name=confirm]').check();await page.locator('[value=revoke]').click();await page.waitForFunction(()=>window.qa.record.revision===2&&!document.querySelector('[value=revoke]'));
 assert.equal(await page.evaluate(()=>window.qa.eventPromotionsCapability(window.qa.E,()=>true)),false);
 await page.evaluate(()=>window.dispatchEvent(new Event('kombax-identity-changed')));await page.waitForFunction(()=>!document.querySelector('[data-p0-find]'));
 assert.equal(await page.evaluate(()=>window.qa.calls.length),2);assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);console.log('PASS Owner P0',width,height,locale,'lookup exact, confirmation, grant/revoke readback, capability denied, context invalidation');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
