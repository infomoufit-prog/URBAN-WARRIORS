const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const width of [360,390,430,844,768,1280]){
 const page=await browser.newPage({viewport:{width,height:width===844?390:900},locale:'es-ES',serviceWorkers:'block'});let external=0,errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
 const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{setAppHtml,closeModal}=await import('/js/ui/components.js'),{renderClubFederationAdmin}=await import('/js/modules/federation-licenses.js'),{openSportEditor}=await import('/js/modules/sport-directory.js'),{openSportCreation}=await import('/js/modules/sport-card-creation.js'),{openRepresentedSportRecords}=await import('/js/modules/sport-record-editor.js');
 const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),manager=id(2),member=id(3),athlete=id(4),parent=id(5),clubScope=id(6),representative=id(7),repScope=id(8),competitor=id(9),holder=id(10),rival=id(11),doc=id(12),relation=id(13);
 const profile={id:competitor,nombre_publico:'DEMO Álex Norte',tipo:'competidor',estado:'activo'};
 const writes=[],reads=[];let current='club',hasScope=true,hasCard=true,published=true,stale=false;
 let data={id:athlete,name:'DEMO Álex Norte',revision:1,summary:{fights:12,wins:8,losses:2,draws:1,no_contests:1},detail_counts:{fights:1,wins:1,losses:0,draws:0,no_contests:0},coherent:true,allow_public:true,public_totals:false,public_history:false,bouts:[{id:id(70),date:'2026-03-15',event:'DEMO Copa Primavera',discipline:'Boxeo',outcome:'win',opponent:null,opponent_id:null,source:'declared'}]};
 const clone=x=>JSON.parse(JSON.stringify(x));
 const role=k=>{closeModal();closeModal();closeModal();state.session=k==='club'?{id:manager,scope:'club',rol:'direccion',club_id:club,club:{id:club,nombre:'DEMO Club'}}:{id:k==='holder'?holder:representative,scope:'kombax',rol:'kombax'};client.session={user:{id:state.session.id},access_token:'DEMO-only'};client.fresh=async()=>client.session;current=k;setAppHtml('<main id="main-view"></main>');};
 role('club');window.UW_CONFIG.release.backendCapabilities.clubFighterDelegation20220=true;window.UW_CONFIG.release.backendCapabilities.sportRecordScope20236=true;
 repos.federationLicenses.clubContext=async()=>({relationships:[],licenses:[],members:[]});repos.federationLicenses.directory=async()=>[];repos.kombaxProfiles.mine=async()=>[profile];
 function allowed(a){return a.p_athlete===athlete&&a.p_kind===current&&a.p_context===(current==='club'?club:current==='holder'?competitor:representative)&&a.p_scope===(current==='club'?clubScope:current==='holder'?null:repScope);}
 backend.globalReadRpc=async(n,a)=>{reads.push({n,a});
  if(n==='kx_club_fighter_roster_v1')return [{id:member,display_name:data.name,eligibility:'eligible',publication_ready:true,status:'accepted',can_edit:false,can_propose:false}];
  if(n==='kx_club_fighter_manager_grant_v1')return {active:true,eligible:true,ready:true,id:parent,revision:1,name:data.name,level:'amateur',disciplines:['Boxeo'],published:true};
  if(n==='kx_club_fighter_documents_v1')return [{id:doc,kind:'autorizacion',date:'2026-12-28'}];
  if(n==='kx_sport_record_scopes_20236'){if(a.p_kind==='club'){if(a.p_member!==member)throw Error('scope');return {records:[{athlete,name:data.name,parent,scope:hasScope?clubScope:null,current:hasScope,allow_public:true}]};}if(a.p_kind==='holder')return {clubs:[{id:parent,name:'DEMO Club',scope:clubScope,current:true,allow_public:true}],representatives:[{id:relation,name:'DEMO representante',scope:repScope,current:true}],withdrawable:[]};if(a.p_kind==='representative')return {records:[{athlete,name:data.name,scope:repScope}]};}
  if(n==='kx_sport_record_read_20236'){if(!allowed(a))throw Error('permission');return {...clone(data),allow_public:current==='club'};}
  if(n==='kx_sport_find_opponents_r280')return [{id:rival,name:'DEMO rival autorizado',zone:'DEMO'}];
  if(n==='kx_sport_mine_r280')return {athlete:{...(hasCard?{id:athlete}:{}),display_name:data.name,visible:published,competition_level:'amateur',declared_disciplines:['Boxeo'],show_age:false,show_history:false,...data.summary}};
  if(n==='kx_directory_self_status_v3')return {can_publish:true,published,full_card:published,notice_confirmed:published,category:{},saved:{}};
  return [];
 };
 backend.globalWriteRpc=async(n,a,guard)=>{if(typeof guard!=='function'||!guard())throw Error('MISMATCH');writes.push({n,a});
  if(n==='kx_sport_record_grant_20236'){if(a.p_document!==doc||a.p_confirm!==true||a.p_club_grant!==parent)throw Error('scope');hasScope=true;return clubScope;}
  if(n==='kx_sport_record_write_20236'){if(!allowed(a))throw Error('permission');if(stale){stale=false;throw Error('SPORT_RECORD_STALE');}if(a.p_revision!==data.revision)throw Error('SPORT_RECORD_STALE');const p=a.p_data;let saved=null;
   if(a.p_action==='summary')data.summary=clone(p);
   if(a.p_action==='visibility'){data.public_totals=p.totals;data.public_history=p.history;}
   if(a.p_action==='save_bout'){saved=p.id||id(71);data.bouts=data.bouts.filter(b=>b.id!==saved);data.bouts.unshift({...p,id:saved,opponent:p.opponent_id?'DEMO rival autorizado':null,source:'declared'});}
   if(a.p_action==='remove_bout')data.bouts=data.bouts.filter(b=>b.id!==p.id);
   data.detail_counts={fights:data.bouts.length,wins:data.bouts.filter(b=>b.outcome==='win').length,losses:data.bouts.filter(b=>b.outcome==='loss').length,draws:data.bouts.filter(b=>b.outcome==='draw').length,no_contests:data.bouts.filter(b=>b.outcome==='no_contest').length};data.revision++;return {...clone(data),saved_bout:saved};}
  if(n==='kx_club_fighter_publish_v1'){data.name=a.p_name;return {id:athlete,published:true,slug:'kx-'+'a'.repeat(32)};}
  if(n==='kx_sport_save_metadata_20236'){hasCard=true;published=a.p_publish;data.name=a.p_name;return {id:athlete,published,slug:'kx-'+'a'.repeat(32)};}
  throw Error(n);
 };
 const nativeFetch=window.fetch;window.fetch=async(url,options)=>{if(String(url).includes('/rest/v1/rpc/kx_sport_save_metadata_20236')){return new Response(JSON.stringify(await backend.globalWriteRpc('kx_sport_save_metadata_20236',JSON.parse(options.body),()=>true)),{status:200});}return nativeFetch(url,options);};
 window.qa={writes,reads,role,setScope:v=>hasScope=v,setStale:()=>stale=true,setGate:v=>window.UW_CONFIG.release.backendCapabilities.sportRecordScope20236=v,async club(){role('club');await renderClubFederationAdmin(club,{onBack:()=>{}});},async holder(){role('holder');await openSportEditor(profile);},async creation(){role('holder');hasCard=false;published=false;await openSportCreation();},async rep(){role('representative');await openRepresentedSportRecords(representative);},switchAccount(){state.session={...state.session,id:id(99)};window.dispatchEvent(new Event('kombax-identity-changed'));}};
 await window.qa.club();
 });
 const route=()=>page.locator('#kx-club-new-sport-card');
 await page.evaluate(()=>window.qa.setGate(false));await route().click();await page.locator('[data-fighter-roster] article').waitFor();assert.equal(await page.locator('[data-fighter-record]').count(),0,'feature disabled');
 await page.evaluate(async()=>{window.qa.setGate(true);await window.qa.club();});await route().click();await page.locator('[data-fighter-publication]').click();await page.locator('#modal-form').waitFor();
 assert.equal(await page.locator('#modal-form [name=confirm]').count(),0,'existing grant not repeated');
 assert.match(await page.locator('#modal-submit').textContent(),/Guardar y publicar/);
 const screenshot=async name=>{if(process.env.KX_SPORT_RECORD_SCREEN_DIR&&[390,1280].includes(width)){await page.locator('.toast').first().waitFor({state:'detached',timeout:6000});await page.screenshot({path:path.join(process.env.KX_SPORT_RECORD_SCREEN_DIR,name+'-'+width+'.png')});}};
 await screenshot('club-publication');
 await page.locator('#modal-cancel').click();await page.evaluate(()=>window.qa.setScope(false));await page.locator('[data-fighter-record]').click();
 await page.locator('#modal-form [name=doc]').waitFor();await page.locator('#modal-form [name=doc]').selectOption({label:'autorizacion · 2026-12-28'});
 assert.equal(await page.locator('#modal-form [name=confirm]').isChecked(),false);assert.equal(await page.locator('#modal-form [name=public]').isChecked(),false);await screenshot('club-permissions');
 await page.locator('#modal-form [name=confirm]').check();await page.locator('#modal-form [name=public]').check();await page.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.writes.filter(x=>x.n==='kx_sport_record_grant_20236').length===1);
 let host=page.locator('[data-sr-host]');await host.getByText('Resumen total declarado').waitFor();
 assert.equal(await host.locator('[name=no_contests]').inputValue(),'1');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await screenshot('record-editor');
 await host.locator('[name=fights]').fill('13');await host.getByRole('button',{name:'Guardar resumen'}).click();await host.getByText('Guardado y comprobado').waitFor();assert.equal(await host.locator('[name=fights]').inputValue(),'13');
 await host.getByRole('button',{name:'Añadir combate'}).click();const form=host.locator('.kx-sr-bout-form');assert.equal(await form.locator('[name=outcome]').inputValue(),'','no result assumed');
 await form.locator('[name=date]').fill('2026-04-04');await form.locator('[name=event]').fill('DEMO Velada');await form.locator('[name=discipline]').fill('Boxeo');await form.locator('[name=outcome]').selectOption('no_contest');await form.locator('[name=opponent_query]').fill('DEMO');await form.getByRole('button',{name:'Buscar rival'}).click();await form.getByRole('button',{name:'DEMO rival autorizado'}).click();await screenshot('bout-edit');
 await form.getByRole('button',{name:'Guardar combate'}).click();await host.getByText('Guardado y comprobado').waitFor();await host.getByText('DEMO Velada',{exact:true}).waitFor();assert.equal(await host.locator('[name=fights]').inputValue(),'13','summary not incremented');
 const saved=host.locator('.kx-sr-bout-list article').filter({hasText:'DEMO Velada'});await saved.getByRole('button',{name:'Editar combate'}).click();await form.locator('[name=outcome]').selectOption('draw');await form.getByRole('button',{name:'Guardar combate'}).click();await host.getByText('Guardado y comprobado').waitFor();assert.equal(await host.locator('.kx-sr-bout-list article').count(),2);await saved.getByRole('button',{name:'Quitar combate'}).click();await page.locator('#modal-submit').click();await host.getByText('Guardado y comprobado').waitFor();assert.equal(await host.locator('.kx-sr-bout-list article').count(),1);
 await host.locator('[name=history]').check();assert.equal(await host.locator('[name=totals]').isChecked(),true);await host.getByRole('button',{name:'Guardar visibilidad'}).click();await host.getByText('Guardado y comprobado').waitFor();
 await page.evaluate(()=>window.qa.setStale());await host.getByRole('button',{name:'Guardar resumen'}).click();await host.getByText('Otra edición cambió el registro. Recarga antes de guardar.').waitFor();
 await page.evaluate(()=>window.qa.switchAccount());await host.waitFor({state:'detached'});
 await page.evaluate(()=>window.qa.creation());await page.locator('[data-kx-create-athlete]').click();await page.locator('[data-card-settings]').click();assert.match(await page.locator('#modal-submit').textContent(),/Crear y publicar/);await screenshot('holder-create');
 await page.locator('#modal-submit').click();await page.waitForFunction(()=>window.qa.writes.some(x=>x.n==='kx_sport_save_metadata_20236'&&x.a.p_publish===true));
 await page.evaluate(()=>window.qa.holder());await page.locator('[data-card-bouts]').click();host=page.locator('[data-sr-host]');await host.getByText('Resumen total declarado').waitFor();assert.equal(await host.locator('[data-sr-visibility]').count(),0);
 await page.evaluate(()=>window.qa.holder());await page.locator('[data-card-record-scope]').click();await page.getByText('DEMO representante',{exact:true}).waitFor();await screenshot('holder-permissions');
 await page.evaluate(()=>window.qa.rep());await page.getByRole('button',{name:/DEMO Álex Norte · Récord/}).click();host=page.locator('[data-sr-host]');await host.getByText('Resumen total declarado').waitFor();assert.equal(await host.locator('[data-sr-visibility]').count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.equal(external,0);assert.deepEqual(errors,[]);
 console.log('PASS',width,'club existing grant, record totals and NC, detailed history, explicit visibility, stale scope, holder creation and permissions, representative limited editor');await page.close();
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
