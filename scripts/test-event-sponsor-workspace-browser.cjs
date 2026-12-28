const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const root=path.resolve(__dirname,'../web');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {for(const width of [360,390,430,768,1280]){
 const page=await browser.newPage({viewport:{width,height:800}});
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!=='http://127.0.0.1:17777')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<link rel="stylesheet" href="/css/app.css"><main id="main-view"></main>'});
 const file=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!file.startsWith(root+path.sep))return r.abort();try{await r.fulfill({contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream',body:await fs.readFile(file)});}catch{return r.abort();}});
 await page.goto('http://127.0.0.1:17777/');
 await page.evaluate(async()=>{
 window.UW_CONFIG={supabase:{url:"http://127.0.0.1:17777",enabled:true},locale:"es-ES",release:{backendCapabilities:{eventPromotions2027:true,eventSponsorWorkspace2027:true}}};
 const {sponsorPreviewReady}=await import('/js/core/event-sponsor-preview.js');
 const {state}=await import('/js/core/state.js');const {backend}=await import('/js/core/backend.js');const {openEventSponsorWorkspace,sponsorProposalPayload,sponsorWorkspaceProjection}=await import('/js/ui/event-sponsor-workspace.js');const {setPersonalWorkspaceNavigation}=await import('/js/ui/personal-navigation.js');
 const id=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0');const E=id(1),A=id(2),B=id(3),S=id(4),U=id(5),P=id(6);window.calls=[];let enabled=false,revision=0,proposals=[];
 backend.globalReadRpc=async(name,args)=>{calls.push(args.p_action);if(name!=='app_kx_event_sponsor_workspace_v1')throw Error('wrong RPC'); const {p_action}=args;
 if(p_action==='org_list'){if(args.p_actor_id!==A)throw Error('wrong actor');return{actor_id:A,event_id:E,links:[{entity_id:S,event_id:E,brand_id:B,brand_name:'Fixture Partner',enabled,revision,proposals:proposals.filter(p=>p.status==='submitted'||p.status==='approved')}]};}
 if(args.p_actor_id!==B)throw Error('wrong brand');
 if(p_action==='brand_list')return{brand_id:B,links:enabled?[{entity_id:S,event_id:E,brand_id:B,event_name:'Fixture event'}]:[]};
 if(p_action==='brand_open')return{brand_id:B,event_id:E,entity_id:S,proposals};throw Error('unexpected');};
 backend.globalWriteRpc=async(name,args,current)=>{if(!current())throw Error('stale');calls.push(args.p_action);const p=args.p_payload;if(args.p_action==='org_grant'){if(p.revision!==revision)throw Error('stale');enabled=true;return{entity_id:S,event_id:E,brand_id:B,enabled,revision:++revision};}
 if(args.p_action==='brand_save'){proposals=[{...p,id:P,entity_id:S,status:'draft',revision:1}];return proposals[0];}if(args.p_action==='brand_submit'){proposals=[{...proposals[0],status:'submitted',revision:2}];return proposals[0];}if(args.p_action==='org_review'){proposals=[{...proposals[0],status:p.status,revision:3}];return proposals[0];}throw Error('unexpected');};
 window.org=async()=>{state.session={id:U,club_id:A,rol:'direccion'};window.dispatchEvent(new Event('kombax-identity-changed'));await openEventSponsorWorkspace({event:{id:E,can_manage:true}})};
 window.brand=async()=>{state.session={id:U};setPersonalWorkspaceNavigation({profileId:B,profileType:'marca'});window.dispatchEvent(new Event('kombax-identity-changed'));await openEventSponsorWorkspace({brandId:B})};
 let rejected=false;try{sponsorWorkspaceProjection({brand_id:id(7),links:[]},{mode:'brand_list',actor:B})}catch{rejected=true}if(!rejected)throw Error('Foreign brand was accepted');rejected=false;try{sponsorProposalPayload({title:'Invalid dates',starts_at:'2099-01-02T10:00:00Z',due_at:'2099-01-01T10:00:00Z'})}catch{rejected=true}if(!rejected)throw Error('Invalid dates were accepted');
 window.UW_CONFIG.release.backendCapabilities.eventSponsorWorkspace2027=false;await window.org();if(calls.length)throw Error('Preview disabled still requests RPC');window.UW_CONFIG.release.backendCapabilities.eventSponsorWorkspace2027=true;
 const prior=window.UW_CONFIG.supabase.url;window.UW_CONFIG.supabase.url='https://poggsobhtutbuagjiydc.supabase.co';await window.org();if(calls.length||sponsorPreviewReady())throw Error('Production Supabase bypass');window.UW_CONFIG.supabase.url=prior;
 for(const hostname of ['kombax.es','www.kombax.es','sub.kombax.es','KOMBAX.ES.'])if(sponsorPreviewReady({hostname},window.UW_CONFIG))throw Error('Production host bypass');
 await window.org();
 });page.on('dialog',d=>d.accept());
 assert.deepEqual(await page.evaluate(()=>calls),['org_list']);await page.locator('[data-sponsor-action="grant"]').click();await page.locator('[data-sponsor-action="revoke"]').waitFor();await page.evaluate(()=>window.brand());
 await page.locator('[data-sponsor-action="open"]').click();await page.locator('[name=title]').fill('Fixture draft');await page.locator('[name=proposal]').fill('Example text');await page.locator('[name=deliverable]').fill('Banner brief');await page.locator('[name=due_at]').fill('2099-01-02T10:00');
 await page.locator('[data-sponsor-form] button[type=submit]').click();await page.locator('[data-sponsor-action="submit"]').waitFor();await page.locator('[data-sponsor-action="submit"]').click();await page.getByText('Fixture draft').waitFor();
 await page.evaluate(()=>window.org());await page.locator('[data-sponsor-action="approve"]').click();await page.getByText('Fixture draft').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(await page.evaluate(()=>calls.filter(x=>['org_grant','brand_save','brand_submit','org_review'].includes(x)).join(',')),'org_grant,brand_save,brand_submit,org_review');
 await page.evaluate(()=>window.dispatchEvent(new Event('kombax-identity-changed')));assert.equal(await page.locator('.kx-sponsor-workspace').count(),0);
 await page.close();console.log('PASS sponsor workspace browser '+width+'px');
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
