const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),styles=fs.readFileSync(path.join(root,'web/index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height,locale] of [[360,800,'es'],[430,900,'en'],[844,390,'fr'],[1280,900,'de'],[390,844,'pt'],[768,1024,'it'],[540,900,'th'],[360,800,'fil']]){
 const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'}),outbound=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outbound.push(u.origin);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view">Fixture</main></body>'});const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined})});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async locale=>{
 const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{openEventPromotions}=await import('/js/ui/event-promotions-studio.js'),{setLocale}=await import('/js/i18n/index.js');setLocale(locale,{allowSupported:true,persist:false});
 window.UW_CONFIG.release.backendCapabilities.eventPromotions2027=true;state.session={id:'fixture-account',club_id:'fixture-club',rol:'direccion'};
 const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'), E=id(10),S=id(20),M=id(30),D=id(40);
 const event={id:E,nombre:'Fixture',can_manage:true,entities:[{id:S,rol:'patrocinador',estado:'aceptada',nombre:'QA sponsor'}],media:[{id:M,tipo:'foto',estado:'visible',titulo:'QA photo'}]};
 const items=[],calls=[];repos.kombaxEvents.detail=async e=>{if(e!==E)throw Error('wrong event');return event};
 backend.globalReadRpc=async (name,a)=>({event_id:E,drafts:items.filter(i=>i.status==='draft')});
 backend.globalWriteRpc=async(name,a,valid)=>{if(!valid()||a.p_event_id!==E)throw Error('bad context');calls.push(a);const p=a.p_payload;const old=items.find(i=>i.id===p.id);const row={...old,...p,id:p.id||id(40+items.length),event_id:E,revision:(old?.revision||0)+1,status:a.p_action==='archive'?'archived':'draft'};if(old)items.splice(items.indexOf(old),1,row);else items.push(row);return row};
 window.qa={event,items,calls,state,openEventPromotions};await openEventPromotions(event);
 },locale);
 await page.waitForSelector('[data-promo-form]');
 assert.equal(await page.locator('[name=sponsor_id] option').count(),2);assert.equal(await page.locator('[name=media_id] option').count(),2);
 await page.locator('[name=title]').fill('QA raffle');await page.locator('[name=sponsor_id]').selectOption({label:'QA sponsor'});await page.locator('[name=media_id]').selectOption({label:'QA photo'});
 assert.equal(await page.evaluate(()=>window.qa.calls.length),0);
 await page.locator('[data-promo-form] button[type=submit]').click();await page.waitForSelector('[data-edit]');
 assert.equal(await page.evaluate(()=>window.qa.items[0].status),'draft');
 await page.locator('[data-edit]').click();await page.locator('[name=title]').fill('QA updated');await page.locator('[data-promo-form] button[type=submit]').click();await page.waitForFunction(()=>window.qa.items[0].revision===2);
 page.once('dialog',d=>d.accept());await page.locator('[data-archive]').click();await page.waitForFunction(()=>window.qa.items[0].status==='archived');
 assert.equal(await page.evaluate(()=>window.qa.calls.length),3);
 await page.evaluate(async()=>{(await import('/js/ui/components.js')).closeModal();await window.qa.openEventPromotions(window.qa.event,{kind:'sponsor'});});await page.waitForSelector('[data-new-sponsor]');await page.locator('[data-new-sponsor]').click();await page.locator('[name=title]').fill('QA Activation');assert.equal(await page.locator('[name=prize_count]').count(),0);assert.equal(await page.locator('[name=sponsor_id]').inputValue(),'10000000-0000-4000-8000-000000000020');await page.locator('[data-promo-form] button[type=submit]').click();await page.waitForFunction(()=>window.qa.items.some(i=>i.kind==='sponsor'&&i.status==='draft'));assert.equal(await page.evaluate(()=>window.qa.calls.length),4);
 await page.evaluate(()=>window.dispatchEvent(new Event('kombax-identity-changed')));await page.waitForFunction(()=>!document.querySelector('[data-promo-form]'));
 assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);console.log('PASS',width,height,locale,'draft photo sponsor save edit archive and identity revocation, no network');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
