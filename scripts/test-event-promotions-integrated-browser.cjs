const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const root=path.resolve('web');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const [width,height] of [[360,800],[844,390],[1280,900]]){
 const page=await browser.newPage({viewport:{width,height},locale:'es-ES'}),network=[],errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){network.push(u.hostname);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script><main id="main-view"></main>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{openEventPromotions}=await import('/js/ui/event-promotions-studio.js');
  const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'), E=id(1),A=id(2),D=id(3),S=id(4),B=id(5);
  state.session={id:id(6),club_id:A,rol:'direccion'};
  const cfg=window.UW_CONFIG;window.UW_CONFIG={...cfg,supabase:{...cfg.supabase,url:'https://isolated-test.supabase.co'},release:{...cfg.release,backendCapabilities:{...cfg.release.backendCapabilities,eventPromotions2027:true,eventGiveawayLifecyclePreview:false,eventSponsorWorkspace2027:false}}};
  const subject={type:'club',id:A},event={id:E,nombre:'Fixture integration',can_manage:true,entities:[{id:S,rol:'patrocinador',estado:'aceptada',nombre:'QA Partner'}],media:[]};
  const drafts=[{id:D,event_id:E,kind:'giveaway',title:'Fixture prize',status:'draft',revision:1}],calls=[];
  repos.kombaxEvents.detail=async e=>{assertEvent(e);return event};function assertEvent(e){if(e!==E)throw Error('wrong event scope')}
  backend.globalReadRpc=async (name,a)=>{calls.push([name,a]);if(name==='app_kx_event_promotions_draft_v1'){assertEvent(a.p_event_id);return {event_id:E,drafts};}
   if(name==='app_kx_event_giveaway_v1'){assertEvent(a.p_event);if(a.p_action!=='manage_list'||a.p.subject_type!=='club'||a.p.subject_id!==A)throw Error('wrong principal');return {event_id:E,campaigns:[],policies:[{version:1,body:'Fixture free policy'}]};}
   if(name==='app_kx_event_sponsor_workspace_v1'){assertEvent(a.p_event_id);if(a.p_actor_type!=='club'||a.p_actor_id!==A||a.p_action!=='org_list')throw Error('wrong sponsor scope');return {event_id:E,actor_id:A,links:[{entity_id:S,event_id:E,brand_id:B,brand_name:'Fixture Partner',role:'patrocinador',enabled:false,revision:0,proposals:[]}]};}throw Error('unexpected RPC '+name);};
  backend.globalWriteRpc=async()=>{throw Error('unexpected write')};
  window.qa={calls,E,A,event,subject,openEventPromotions,open:kind=>openEventPromotions(event,{kind,subject}),enable:()=>{window.UW_CONFIG.release.backendCapabilities.eventGiveawayLifecyclePreview=true;window.UW_CONFIG.release.backendCapabilities.eventSponsorWorkspace2027=true}};
  await qa.open('giveaway');
 });
 await page.waitForSelector('[data-promo-form]',{timeout:3000}).catch(async e=>{console.log('fixture',await page.locator('body').innerText(),await page.evaluate(()=>qa.calls),errors);throw e});assert.equal(await page.locator('.kx-giveaway-panel').count(),0);assert.equal(await page.evaluate(()=>qa.calls.length),1);
 await page.evaluate(async()=>{(await import('/js/ui/components.js')).closeModal();qa.enable();await qa.open('giveaway')});
 await page.locator('.kx-giveaway-panel').waitFor();await page.getByText('Fixture free policy').waitFor();
 assert.equal(await page.locator('.kx-giveaway-panel select').first().inputValue(),'10000000-0000-4000-8000-000000000003');
 await page.evaluate(()=>window.dispatchEvent(new Event('kx-workspace-identity-changed')));await page.waitForFunction(()=>!document.querySelector('.kx-giveaway-panel'));
 await page.evaluate(()=>qa.open('sponsor'));await page.locator('[data-sponsor-workspace]').waitFor();await page.locator('[data-sponsor-workspace]').click();await page.locator('[data-sponsor-action="grant"]').waitFor();await page.getByText('Fixture Partner',{exact:true}).waitFor();
 await page.evaluate(()=>window.dispatchEvent(new Event('uw-kombax-private-context-changed')));await page.waitForFunction(()=>!document.querySelector('.kx-sponsor-workspace'));
 assert.equal(await page.evaluate(()=>qa.calls.filter(x=>x[0]==='app_kx_event_giveaway_v1').length),1);assert.equal(await page.evaluate(()=>qa.calls.filter(x=>x[0]==='app_kx_event_sponsor_workspace_v1').length),1);assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
 await page.close();console.log('PASS integrated P0→P1/P2 modal hooks',width,height);
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
