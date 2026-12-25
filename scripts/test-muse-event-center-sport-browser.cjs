const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [390,1280]){
 const page=await browser.newPage({viewport:{width,height:900},locale:'es-ES',serviceWorkers:'block'});let arrived=false,weight=null,revision=0,requests=[];
 const cors={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
 const roster=()=>({event_id:id(40),source:'kombax_event',actor_type:'club',actor_id:id(20),can_write:true,docs_required:false,federation_required:false,classification_known:true,total:1,has_more:false,rows:[{id:id(50),name:'QA fixture athlete',category:'QA',revision,declared_weight_kg:68,official_weight_kg:weight,weight_outside:false,federation_license_ready:false,official_weighed_at:weight===null?null:'2026-12-25T18:00Z',arrived_at:arrived?'2026-12-25T18:00Z':null,arrival_method:arrived?'manual':null,license_review:'not_required',weight_review:'pending',document_review:'not_required',incident_code:'none',decision:'pending'}]});
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname.startsWith('/rest/v1/rpc/app_kx_event_sport_')){
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const p=r.request().postDataJSON();requests.push({path:u.pathname,p});assert.equal(r.request().headers().authorization,'Bearer synthetic-fixture');assert.equal(p.p_actor_id,id(20));assert.equal(p.p_event,id(40));assert.equal(p.p_source,'kombax_event');assert.equal(p.p_actor_type,'club');
   let out=roster();if(u.pathname.endsWith('_control_v1')){assert.equal(p.p_registration,id(50));assert.equal(p.p_expected_revision,revision);if(p.p_action==='arrive')arrived=true;else if(p.p_action==='weigh')weight=p.p_payload.weight_kg;else throw Error('unexpected action');revision++;out={ok:true,row:roster().rows[0]};}
   return r.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(out)});
  }if(u.hostname!=='127.0.0.1')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async({actor,club,event,person})=>{const {state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderMyEventsCenter}=await import('/js/modules/kombax-events.js');
 const row={id:event,nombre:'QA fixture internal sports event',tipo:'competicion',creador_tipo:'club',creador_club_id:club,can_manage:true,estado:'borrador',visible_publico:false,ticketing_enabled:false,ticketing_mode:'none',ticketing_active:false};
 state.session={id:actor,scope:'club',club_id:club,rol:'direccion',roles:['direccion'],active_club_role:'direccion'};state.route='my-events';client.session={user:{id:actor},access_token:'synthetic-fixture'};client.fresh=async()=>client.session;
 const flags=window.UW_CONFIG.release.backendCapabilities;flags.eventSportControl=false;flags.eventSportControlWithdrawals=false;flags.eventSportCamera20212=false;
 for(const f of ['eventModel20211','eventCompetitionReport20212','eventFederationCoordination','eventPublication20212'])flags[f]=false;
 repos.kombaxEvents.myManagedEventsLifecycle=async()=>[row];repos.kombaxEvents.myManagedEvents=async()=>[row];repos.kombaxEvents.detail=async()=>row;repos.kombaxEvents.organizerContexts=async()=>[{sujeto_tipo:'club',sujeto_id:club,puede_organizar:true,perfil_tipo:'club'}];for(const k of ['ticketingManageStatus','engagement','ticketDashboard','communityManage','analytics'])repos.kombaxEvents[k]=async()=>({});
 repos.competitionPreparation.eventRoster=async()=>[{registration_id:person,can_official_weigh_in:true}];
 repos.kombaxEvents.participantsPage=async()=>({items:[{id:person,nombre_publico:'QA Fixture Athlete',estado_inscripcion:'aceptada'}],total_count:1,has_more:false});
 window.qa={enable:()=>{flags.eventSportControl=true;flags.eventSportControlWithdrawals=true;return renderMyEventsCenter();}};await renderMyEventsCenter();
 },{actor:id(1),club:id(20),event:id(40),person:id(50)});
 const go=async()=>{await page.locator('[data-kx-event-center]').click();await page.waitForSelector('[data-kx-event-ops-tool="sportControl"]');assert.equal(await page.locator('[data-kx-event-ops-tool="access"]').getAttribute('data-kx-event-lock'),'ticketing');assert.equal(await page.locator('[data-kx-event-ops-tool="sportControl"]').getAttribute('data-kx-event-lock'),null);await page.locator('[data-kx-event-ops-tool="sportControl"]').click();};
 await go();await page.waitForSelector('.kx-participant-manager');await page.waitForSelector('[data-kx-official-weigh-in]');assert.equal(requests.length,0);assert.equal(await page.locator('[data-kx-sport-control-admin]').count(),0);
 await page.locator('#modal-close').click();await page.evaluate(()=>window.qa.enable());await go();await page.waitForSelector('[data-sc-select]',{timeout:5000}).catch(async e=>{console.log(await page.locator('#modal-layer').innerText().catch(()=>''),requests);throw e});assert.equal(requests.length,1);assert.equal(await page.locator('[data-sc-camera]').count(),0);
 page.once('dialog',d=>d.accept());await page.locator('[data-sc-arrive]').click();await page.waitForSelector('[data-sc-weigh]');assert.equal(arrived,true);
 await page.locator('[name=sc-weight]').fill('69.5');page.once('dialog',d=>d.accept());await page.locator('[data-sc-weigh]').click();await page.waitForFunction(()=>document.querySelector('.kx-sc-metrics')?.textContent.includes('69.5'));assert.equal(weight,69.5);
 console.log('PASS actual Mis Eventos→Centro '+width+'px: ticket entrance independent/locked, sports flag closed -> participants with authorized weigh-in, enabled fixture -> manual arrival and official weighing');
 await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
