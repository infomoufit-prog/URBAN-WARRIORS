const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{setPersonalWorkspaceNavigation,clearPersonalWorkspaceNavigation}=await import('/js/ui/personal-navigation.js'),{setAppHtml,closeModal}=await import('/js/ui/components.js'),{openFederationCompetitions}=await import('/js/modules/federation-competitions.js'),{renderClubFederationAdmin}=await import('/js/modules/federation-licenses.js');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');const [F,C,A,E,X,B,R,S,P]=[1,2,3,4,5,6,7,8,9].map(id),year=new Date().getFullYear();
const flags=window.UW_CONFIG.release.backendCapabilities;Object.assign(flags,{federationCompetitions:true,federationCompetitionScope20250:true,federationAwards20250:true});
state.session={id:A,scope:'kombax',rol:'kombax',nombre:'DEMO'};
const events=[{id:E,name:'DEMO Campeonato de primavera',type:'campeonato',status:'inscripciones_abiertas',starts_at:year+'-03-13T10:00:00Z',ends_at:year+'-03-13T18:00:00Z',city:'Girona',can_edit:true,registration_pending:12,registration_accepted:48,scheduled_matches:20,official_results:0,provisional_results:0,plan:null}];
let records=[{id:P,fight:B,kind:'championship_belt',label:'Cinturón de muestra',discipline:'Kickboxing',category:'Amateur',status:'declared',revision:1,holder:null,can_correct:true,can_prepare:false,can_revoke:true}];const seen=new Map();
window.qa={flags,events,calls:[],F,C,E,B,P,records,deny:false};
const row=(role,event,name,status,reg,official)=>({event,name,role,starts_at:year+'-03-13T10:00:00Z',status,can_open_canonical:role==='organized',can_operate_desk:false,registration_count:reg,current_license_count:role==='club_read_only'?reg:null,scheduled_count:role==='organized'?20:null,official_count:official,provisional_count:role==='organized'?2:null,fully_validated_count:null});
backend.globalReadRpc=async(n,a)=>{window.qa.calls.push({name:n,args:a,write:false});if(n==='app_kx_fed_competitions_v1')return {federation_id:F,total:1,events};
 if(window.qa.deny||a.p_fed!==F||a.p_side==='club'&&a.p_club!==C)throw Error('denied');
 if(n==='app_kx_federation_competition_scope_review')return a.p_action==='annual'?{side:a.p_side,year:a.p_year,coverage:'complete_current_authorized_scope',calendar_page_independent:true,can_export:false,totals:{events:3,championships:2,championships_finished:1,cancelled:0,organized:2,sanctioned:1},months:Array.from({length:12},(_,i)=>({month:i+1,events:i===2?3:0,championships:i===2?2:0,championships_finished:i===2?1:0}))}:{side:a.p_side,year:a.p_year,coverage:'visible_window_only',can_export:false,events:a.p_side==='club'?[row('club_read_only',E,'DEMO Campeonato de primavera','finalizado',3,2)]:[row('organized',E,'DEMO Campeonato de primavera','inscripciones_abiertas',48,10),row('sanctioned',X,'DEMO Encuentro avalado','finalizado',null,4)]};
 if(n==='app_kx_federation_awards_history_review')return {side:a.p_side,year:a.p_year,public:false,can_export:false,entries:[{event:E,event_name:'DEMO Campeonato',label:'Premio propio de muestra',kind:'medal',category:'Amateur',discipline:'Kickboxing',status:'pending_review',verified:false,published:false}]};throw Error(n)
};
backend.globalWriteRpc=async(n,a,current)=>{window.qa.calls.push({name:n,args:a,write:true});if(!current()||window.qa.deny||n!=='app_kx_federation_awards_editor_review'||a.p_fed!==F||a.p_event!==E||state.session.club_id)throw Error('wrong scope');
 if(a.p_action==='list')return {federation:F,event:E,can_manage:true,public:false,official:false,entries:structuredClone(records),registrations:[{id:R,name:'Alias A',discipline:'Kickboxing',category:'Amateur'},{id:S,name:'Alias B',discipline:'Kickboxing',category:'Amateur'}],bouts:[{id:B,a:R,b:S,category:'Amateur',discipline:'Kickboxing'}]};
 const p=a.p;if(!p.confirm||!p.request)throw Error('missing confirmation');if(seen.has(p.request))return seen.get(p.request);
 let r=records.find(r=>r.id===p.entry);if(a.p_action==='declare'){r={id:id(11),fight:p.fight,kind:p.kind,label:p.label,discipline:'Kickboxing',category:'Amateur',status:'declared',revision:1,can_correct:true,can_prepare:false,can_revoke:true};records.push(r)}else {if(!r||r.revision!==p.revision)throw Error('stale');r.revision++;if(a.p_action==='revoke'){r.status='revoked';records.splice(records.indexOf(r),1)}else if(a.p_action==='correct')r.label=p.label;else throw Error('unsupported')};const v={entry:r.id,revision:r.revision,status:r.status,record_written:false,published:false,verified:false};seen.set(p.request,v);return v
};
repos.federationLicenses.clubContext=async()=>({relationships:[{relationship_id:id(90),federation_profile_id:F,federation_name:'DEMO Federación Norte',status:'active'}],licenses:[],members:[]});
repos.federationLicenses.directory=async()=>[];
window.qa.enter=()=>{state.session={id:A,scope:'kombax',rol:'kombax',nombre:'DEMO'};setPersonalWorkspaceNavigation({profileId:F,profileType:'federacion',name:'DEMO Federación',title:'Mi Federación'});setAppHtml('<main id="demo-home">DEMO</main>');return openFederationCompetitions({profileId:F,name:'DEMO Federación'});};
window.qa.club=async(role='direccion')=>{closeModal();clearPersonalWorkspaceNavigation();state.session={id:A,scope:'club',club_id:C,rol:role,nombre:'DEMO'};setAppHtml('<main id="main-view"></main>');return renderClubFederationAdmin(C,{onBack:()=>{}})};
window.qa.switch=()=>{setPersonalWorkspaceNavigation({profileId:id(99),profileType:'federacion',name:'Otro'});setAppHtml('<main id="other">Otro contexto</main>')};
await window.qa.enter();window.qaReady=true;
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});try{
for(const [width,height] of [[360,800],[390,844],[844,390],[768,1024],[1280,800]]){
 const p=await browser.newPage({viewport:{width,height},locale:'es-ES'}),errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('dialog',d=>d.accept());
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined})});
 await p.goto('http://127.0.0.1:4189/');await p.waitForFunction(()=>window.qaReady);
 await p.locator('[data-fedcomp-action="scope"]').click();const scope=p.locator('[data-kx-fedcomp-scope]');await scope.getByText('DEMO Campeonato de primavera').waitFor();
 assert.equal(await scope.getByRole('button',{name:'Gestionar títulos y premios'}).count(),1);
 assert(await scope.evaluate(n=>n.scrollWidth<=n.clientWidth+2));const dir=process.env.KX_FEDCOMP_CAPTURE_DIR;if(dir&&[390,1280].includes(width)){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,'federation-real-'+width+'.png')})}
 await scope.getByRole('button',{name:'Calendario',exact:true}).click();await scope.getByText('marzo',{exact:true}).waitFor();await scope.getByRole('button',{name:'Resumen',exact:true}).click();
 await scope.getByRole('button',{name:'Gestionar títulos y premios'}).click();const editor=p.locator('[data-kx-awards-editor]');await editor.getByRole('heading',{name:'Cinturón de muestra'}).waitFor();
 if(dir&&width===390)await p.screenshot({path:path.join(dir,'federation-title-real-390.png')});
 await editor.getByLabel('Nombre del título o premio').first().fill('Título de prueba');
 await editor.getByLabel('Combate registrado').selectOption(await p.evaluate(()=>qa.B));
 await editor.getByRole('button',{name:'Guardar declaración privada'}).click();await editor.getByRole('heading',{name:'Título de prueba'}).waitFor();assert.equal(await p.evaluate(()=>qa.calls.filter(c=>c.write&&c.args.p_action==='declare').length),1);
 await p.locator('#modal-back').click();await scope.getByRole('button',{name:'Resumen',exact:true}).waitFor();
 await p.evaluate(()=>qa.club());await p.locator('[data-club-fed-competition]').click();await scope.getByText('DEMO Campeonato de primavera').waitFor();assert.equal(await scope.getByRole('button',{name:'Gestionar títulos y premios'}).count(),0);
 await scope.getByRole('button',{name:'Historial',exact:true}).click();await scope.getByText('Premios, títulos y trofeos').click();await scope.getByText('Premio propio de muestra').waitFor();if(dir&&width===390)await p.screenshot({path:path.join(dir,'club-history-real-390.png')});assert(!/Alias A|Alias B/.test(await scope.innerText()));
 await p.evaluate(()=>{qa.deny=true});await scope.getByRole('button',{name:'Actualizar'}).click();await scope.getByText('La consulta no se pudo abrir.',{exact:false}).waitFor();assert(!/Premio propio/.test(await scope.innerText()));
 await p.evaluate(()=>qa.club('economia'));assert.equal(await p.locator('[data-club-fed-competition]').count(),0);
 await p.evaluate(()=>{qa.deny=false;qa.flags.federationCompetitionScope20250=false;return qa.enter()});assert.equal(await p.locator('[data-fedcomp-action="scope"]').count(),0);
 assert.deepEqual(errors,[]);await p.close();console.log('PASS',width,'real federation and club entrypoints, calendar, private editor, own-only mirror, role and gate denial');
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
