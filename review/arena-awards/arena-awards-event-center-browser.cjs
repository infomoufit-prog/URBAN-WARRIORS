const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const [width,height] of [[360,800],[390,844],[844,390],[1280,800]]){
 const page=await browser.newPage({viewport:{width,height},locale:'es-ES',serviceWorkers:'block'});let arrived=false,weight=null,revision=0,requests=[];
 const cors={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
 const roster=()=>({event_id:id(40),source:'kombax_event',actor_type:'club',actor_id:id(20),can_write:true,docs_required:false,federation_required:false,classification_known:true,total:1,has_more:false,rows:[{id:id(50),name:'QA fixture athlete',category:'QA',revision,declared_weight_kg:68,official_weight_kg:weight,weight_outside:false,federation_license_ready:false,official_weighed_at:weight===null?null:'2026-12-25T18:00Z',arrived_at:arrived?'2026-12-25T18:00Z':null,arrival_method:arrived?'manual':null,license_review:'not_required',weight_review:'pending',document_review:'not_required',incident_code:'none',decision:'pending'}]});
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname.startsWith('/rest/v1/rpc/app_kx_event_sport_')){
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const p=r.request().postDataJSON();requests.push({path:u.pathname,p});assert.equal(r.request().headers().authorization,'Bearer synthetic-fixture');assert.equal(p.p_actor_id,id(20));assert.equal(p.p_event,id(40));assert.equal(p.p_source,'kombax_event');assert.equal(p.p_actor_type,'club');
   let out=roster();if(u.pathname.endsWith('_control_v1')){assert.equal(p.p_registration,id(50));assert.equal(p.p_expected_revision,revision);if(p.p_action==='arrive')arrived=true;else if(p.p_action==='weigh')weight=p.p_payload.weight_kg;else throw Error('unexpected action');revision++;out={ok:true,row:roster().rows[0]};}
   return r.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(out)});
  }if(u.hostname!=='127.0.0.1')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async({actor,club,event,person})=>{const {state}=await import('/js/core/state.js'),{client,backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderMyEventsCenter}=await import('/js/modules/kombax-events.js');
 const row={id:event,nombre:'QA fixture internal sports event',tipo:'competicion',creador_tipo:'club',creador_club_id:club,can_manage:true,estado:'borrador',visible_publico:false,ticketing_enabled:false,ticketing_mode:'none',ticketing_active:false};
 state.session={id:actor,scope:'club',club_id:club,rol:'direccion',roles:['direccion'],active_club_role:'direccion'};state.route='my-events';client.session={user:{id:actor},access_token:'synthetic-fixture'};client.fresh=async()=>client.session;
 const flags=window.UW_CONFIG.release.backendCapabilities;flags.arenaAwards20255=true;flags.eventFightDesk=false;flags.eventStaff20235=true;flags.eventOps20235=true;flags.eventFightDeskHistory20250=false;flags.eventFightDeskRing20250=false;flags.eventSportControl=false;flags.eventSportControlWithdrawals=false;flags.eventSportCamera20212=false;
 for(const f of ['eventModel20211','eventCompetitionReport20212','eventFederationCoordination','eventPublication20212'])flags[f]=false;
 repos.kombaxEvents.myManagedEventsLifecycle=async()=>[row];repos.kombaxEvents.myManagedEvents=async()=>[row];repos.kombaxEvents.detail=async()=>row;repos.kombaxEvents.organizerContexts=async()=>[{sujeto_tipo:'club',sujeto_id:club,puede_organizar:true,perfil_tipo:'club'}];for(const k of ['ticketingManageStatus','engagement','ticketDashboard','communityManage','analytics','ticketAccessStatus'])repos.kombaxEvents[k]=async()=>({});
 repos.competitionPreparation.eventRoster=async()=>[{registration_id:person,can_official_weigh_in:true}];
 repos.kombaxEvents.participantsPage=async()=>({items:[{id:person,nombre_publico:'QA Fixture Athlete',estado_inscripcion:'aceptada'}],total_count:1,has_more:false});
 const realWrite=backend.globalWriteRpc.bind(backend),calls=[];let mode='authorized';backend.globalWriteRpc=async(n,a,current)=>{
 if(n==='app_kx_fight_desk_review'){if(!current())throw Error('MESA_DENIED');calls.push({n,a});if(a.p_action==='index')return {events:mode==='authorized'?[{id:event,club,title:'QA fixture exact desk'},{id:'00000000-0000-4000-8000-000000000099',club,title:'Other'}]:mode==='mismatch'?[{id:event,club:'00000000-0000-4000-8000-000000000099',title:'Wrong club'}]:[]};if(a.p_action==='list'&&a.p_event===event&&a.p_club===club)return {source:'events',event,club,official:false,rows:[],title:'QA fixture exact desk',can_present:false};throw Error('MESA_DENIED')}
 if(n==='app_kx_event_staff_20235'){if(!current()||a.p_event!==event||a.p_action!=='list')throw Error('denied');calls.push({n,a});return {grants:[],invites:[],legacy:[],promotions_allowed:false}}
 return realWrite(n,a,current)};
 backend.globalReadRpc=async(n,a)=>{if(n==='app_kx_arena_award_review'){calls.push({n,a});return {event,private:true,can_manage:true,can_issue:false,entries:[],bouts:[],titles:[]}};throw Error(n)};
 window.qa={flags,calls,ticket:async mode=>{row.ticketing_active=mode!=='off';row.ticketing_enabled=mode==='active';row.ticketing_mode=mode==='active'?'kombax':'none';repos.kombaxEvents.ticketingManageStatus=async()=>({commercial:{events_ticketing:{status:mode==='off'?'not_requested':'active'}}});return renderMyEventsCenter();},desk:async (m,staff=true)=>{mode=m;flags.eventFightDesk=true;flags.eventStaff20235=staff;return renderMyEventsCenter();},enable:()=>{flags.eventSportControl=true;flags.eventSportControlWithdrawals=true;return renderMyEventsCenter();}};await renderMyEventsCenter();
 },{actor:id(1),club:id(20),event:id(40),person:id(50)});

 await page.locator('[data-kx-event-center]').click();await page.getByRole('button',{name:'Medallero privado'}).click();const modal=page.locator('[data-kx-arena-awards]');
 await modal.getByText('Todavía no hay premios vigentes otorgados.').waitFor();
 assert.equal(await modal.getByRole('button',{name:'Otorgar premio'}).count(),0);
 assert(await modal.evaluate(n=>n.scrollWidth<=n.clientWidth+2));
 assert.deepEqual((await page.evaluate(()=>qa.calls.filter(c=>c.n==='app_kx_arena_award_review'))).map(c=>c.a),[{p_event:id(40),p_action:'list',p:{}}]);
 await page.locator('#modal-back').click();await page.evaluate(()=>{qa.flags.arenaAwards20255=false;return qa.ticket('off')});await page.locator('[data-kx-event-center]').click();
 assert.equal(await page.getByRole('button',{name:'Medallero privado'}).count(),0);
 await page.close();console.log('PASS '+width+' actual Mis Eventos→Centro medal module empty state and exact event, gate OFF hidden');
 }
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
