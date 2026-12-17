import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../web');
const sheets=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link\s+rel="stylesheet"\s+href="\.\/(css\/[a-zA-Z0-9._-]+\.css)(?:\?[^"]*)?"/g)].map(([,href])=>'<link rel="stylesheet" href="/'+href+'">').join('');
const fixture='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1">'+sheets+'</head><body class="theme-combat-dark"><div style="padding:12px;background:#15251c;color:white">QA LOCAL · Datos ficticios. Sin backend. <a href="/">Portada pública aislada</a> · <a href="/pruebas?qa_home=1">Inicio con sesión simulada</a> · <a href="/pruebas?qa_club=1">Club · Coordinación</a> · <a href="/pruebas?qa_club=1&amp;role=direccion">Club · Dirección y crear cobro</a> · <a href="/pruebas?qa_club=1&amp;role=monitor">Club · Monitor</a> · <a href="/pruebas?qa_view=social">Probar acceso desde Combat Social</a> · <a href="/pruebas?qa_shell=1">Ver menú lateral</a> · <a href="/pruebas?qa_compare=1">Comparar luces</a> · <a href="/pruebas?qa_workspace=1">Probar cambio de espacio</a></div><main id="main-view"></main><script type="module" src="/qa-fixture.mjs"></script></body></html>';
const code=`window.UW_CONFIG={supabase:{url:location.origin+'/disabled',anonKey:'qa-only'}};
window.UW_CONFIG.release={backendCapabilities:{nativePush:true,studentInvites:true,terminalReconciliation:true,counterSales:true}};
const {state}=await import('/js/core/state.js');const {repos}=await import('/js/core/repositories.js');const {backend}=await import('/js/core/backend.js');const {renderDiscoverPage}=await import('/js/modules/kombax-discovery.js');
state.session={id:'synthetic-local-session',club_id:'club-fixture',scope:'kombax',rol:'kombax'};

if(new URLSearchParams(location.search).has('qa_finanzas')){

 const ref=new URLSearchParams(location.search).get('qa_finanzas');
 const {renderFinancePremium}=await import('/js/modules/finance-premium.js');
 state.session={id:'synthetic-finance-user',club_id:'club-fixture',rol:ref==='coordinacion'?'coordinacion':'direccion',club:{nombre:'Club de demostración'}};
 window.kxFinanceReads=[];window.kxFinanceWrites=0;
 const row={cuota_id:'charge-demo',socio_nombre:'Lara',socio_apellidos:'Ejemplo',concepto:'Cuota de demostración',periodo:'2026-12',categoria:'cuota',importe:35,pagado_validado:10,saldo:25,vencimiento:'2026-12-19',estado:'parcialmente_pagada'};
 backend.readRpc=async (name,args={})=>{window.kxFinanceReads.push({name,args});
  if(name.includes('_flags_'))return {finance_v2_enabled:true,finance_dashboard_v2_enabled:true,finance_reports_enabled:true};
  if(name.includes('_dashboard_'))return {analytics_version:150,summary:{generado:35,cobrado:10,pendiente:25},pending_validation:2,total_rows:1,rows:[row],months:[{mes:'2026-12',generado:35,cobrado:10,pendiente:25}],aging:[],categories:[],receipts:[]};
  if(name.includes('_integrity_'))return {warnings:1,blocking:0};
  if(name.includes('_explorer_'))return {rows:[],total:0};
  return null;
 };
 backend.select=async()=>[];
 backend.mutate=backend.invokeFunction=async()=>{window.kxFinanceWrites++;throw Error('QA sin operaciones ni API financiera');};
 repos.payments.paymentMethodsStatus=async()=>({status:'not_configured',charges_enabled:false,payouts_enabled:false});
 await renderFinancePremium();

}else if(new URLSearchParams(location.search).has('qa_push')){

 const ref=new URLSearchParams(location.search).get('qa_push');
 const {offerMobilePush}=await import('/js/ui/mobile-push-offer.js');
 const {shell}=await import('/js/ui/components.js');
 document.getElementById('main-view').outerHTML=shell([],'dashboard',[]);
 state.session=ref==='guest'?null:{id:'qa-push-'+ref,club_id:'qa-club',rol:'familia',support_mode:ref==='support'};
 let permission=ref==='granted'?'granted':'prompt';
 window.kxPushCalls=[];
 if(ref!=='web')window.UrbanWarriorsNative={getNotificationPermissionState:()=>permission,requestNotifications:()=>{window.kxPushCalls.push('consent');permission='granted';},getPushToken:()=>permission==='granted'?'qa-token':''};
 backend.mutate=async(op,payload)=>{window.kxPushCalls.push({op,payload});return{id:'fake-device'};};
 const {syncPushForWorkspace}=await import('/js/core/context-isolation-20083.js');
 window.qaSyncPush=syncPushForWorkspace;
 offerMobilePush({session:state.session,native:window.UrbanWarriorsNative,anchor:document.querySelector('.app-shell #main-view')});

}else if(new URLSearchParams(location.search).has('qa_clases')){

 const ref=new URLSearchParams(location.search).get('qa_clases');
 state.session={id:'synthetic-class-session',club_id:'club-fixture',rol:ref==='familia'?'familia':'direccion'};
 const writes=[];window.kxClassWrites=writes;
 const groups=ref==='sin-grupos'?[]:[{id:'group-fixture',nombre:'Karate infantil · Ficticio',activo:true,monitor_nombre:'Alex Demo',sala:'Sala Demo'}];
 repos.groups.list=async()=>groups;
 Object.assign(repos.sessions,{list:async()=>[],reservations:async()=>[],series:async()=>[],save:async v=>{writes.push({mode:'single',...v});return{id:'fake-class'};},saveSeries:async v=>{writes.push({mode:'weekly',...v});return{id:'fake-series'};}});
 const {renderSessions}=await import('/js/modules/training.js');
 await renderSessions();

}else if(new URLSearchParams(location.search).get('qa_portada')==='1'||new URLSearchParams(location.search).has('qa_assist')){
 state.session=null;
 document.querySelector('#main-view').outerHTML='<div id="app"></div>';
 const cats=[{slug:'equipamiento',nombre:'Equipamiento'},{slug:'protecciones',nombre:'Protecciones'},{slug:'textil',nombre:'Textil'}];
 const products=[
 ['Guantes de entrenamiento','Equipamiento','equipamiento',59,'Guantes para saco y entrenamiento técnico.'],
 ['Casco de entrenamiento','Protecciones','protecciones',45,'Protección acolchada para sesiones de club.'],
 ['Camiseta técnica','Textil','textil',29,'Prenda transpirable para entrenamiento.']
 ].map(([nombre,categoria_nombre,categoria_slug,precio_orientativo,resumen],i)=>({id:'10000000-0000-4000-8000-00000000000'+(i+1),nombre,categoria_nombre,categoria_slug,precio_orientativo,resumen,marca_nombre:'Catálogo ficticio',imagen_url:['/assets/demo-showcase/urban-warriors/urban-warriors-guantes-integrales-elite.webp','/assets/demo-showcase/urban-warriors/urban-warriors-casco-integral-pro.webp',''][i],moneda:'EUR',publicado_en:'2026-12-17T14:00:00Z'}));
 const publicReads=[];
 window.kxPublicShopReads=publicReads;
 const read=async(name,args={})=>{
   publicReads.push({name,args});
   if(name==='app_kombax_showcase_categorias_v042')return cats;
   if(name!=='app_kombax_showcase_list_v054')throw Error('QA RPC no autorizado');
   return products.filter(p=>(!args.p_categoria||p.categoria_slug===args.p_categoria)&&(!args.p_query||p.nombre.toLowerCase().includes(args.p_query.toLowerCase())));
 };
 const {renderKombaxGateway,openMyAccount,renderClubDirectory,renderDirectProfiles}=await import('/js/modules/gateway.js');
 repos.pilot.window=async()=>null;
 repos.kombaxShowcase.categories=async()=>cats;
 repos.kombaxShowcase.list=async(query)=>products.filter(p=>!query||p.nombre.toLowerCase().includes(query.toLowerCase())).map(p=>({...p,precio_venta:p.precio_orientativo,commerce_enabled:true,seller_account_active:true}));
 backend.signInGlobal=async (email)=>{if(email!=='prueba@example.invalid')throw Error('QA: usa solo prueba@example.invalid');state.session={id:'synthetic-showcase-session',scope:'kombax',rol:'kombax',nombre:'Cuenta QA'};};
 const front=()=>renderKombaxGateway({onClubDirectory:()=>renderClubDirectory({onBack:front,onSelect:()=>{},onAdminAccess:()=>{}}),onDirectProfiles:()=>renderDirectProfiles({onBack:front}),onAccountAccess:()=>openMyAccount({onBack:front}),showcasePreview:{demo:true,read}});

  const qaRole=new URLSearchParams(location.search).get('qa_assist');
  if(['direccion','familia'].includes(qaRole))state.session={id:'assist-demo',club_id:'club-demo',scope:'club',rol:qaRole,club:{nombre:'Club Demo'}};
  const calls=[];window.kxAssistQaCalls=calls;
  Object.assign(repos.customerOps,{guideAccess:async()=>{calls.push('guideAccess');return {allowed:qaRole==='direccion'};},usageHelpStatus:async()=>({usage_help:'r272',ai_configured:true,ai_allowed:false}),freeHelpStatus:async()=>({version:'r274',configured:qaRole==='direccion',remaining:3}),freeHelpChat:async()=>{await new Promise(r=>setTimeout(r,2500));return {message:'Ejemplo de respuesta de Kombax Assist. Esta prueba no llama a GPT.'};},tickets:async()=>[],dashboard:async()=>({}),aiCredits:async()=>null,createTicket:async()=>{calls.push('createTicket');throw Error('QA sin escritura');}});
  window.addEventListener('kx-club-route',async e=>{
   if(qaRole!=='direccion'||!['assist','migrations'].includes(e.detail.route))return;
   document.getElementById('app').innerHTML='<main id="main-view"></main>';
   const ops=await import('/js/modules/customer-operations.js');
   await (e.detail.route==='migrations'?ops.renderKombaxMigrationsHome:ops.renderKombaxAssistHome)({onBack:front});
  });
  const {installUsageHelp}=await import('/js/ui/usage-help.js');
  installUsageHelp();
  front();

}else {

if(new URLSearchParams(location.search).get('qa_shell')==='1'){
 const {shell}=await import('/js/ui/components.js');
 const {icon}=await import('/js/ui/icons.js');
 const nav=[['social','Combat Social','network'],['discover','Descubrir','search'],['kombax-events','Eventos','arena'],['showcase','Showcase','spotlight']].map(([id,label,i])=>({id,label,icon:icon(i)}));
 document.querySelector('#main-view').outerHTML=shell(nav,'discover');
 document.querySelector('#menu-btn')?.addEventListener('click',()=>{document.querySelector('#sidebar')?.classList.toggle('open');document.querySelector('.app-shell')?.classList.toggle('sidebar-open');});
}

const rows=[{person_profile_id:'10000000-0000-4000-8000-000000000001',social_profile_id:'10000000-0000-4000-8000-000000000011',nombre_publico:'Competidor QA de prueba',facets:[{profile_type:'competitor',disciplines:['Kickboxing'],territory:'Zona QA',availability_status:'available',fight_count_declared:10,wins_declared:6,losses_declared:3,draws_declared:1}],contactable:false},{person_profile_id:'10000000-0000-4000-8000-000000000002',social_profile_id:'10000000-0000-4000-8000-000000000012',nombre_publico:'Profesional QA de prueba',facets:[{profile_type:'professional',disciplines:['Boxeo'],specialty:'entrenador',experience_years:8,territory:'Zona QA',availability_status:'available'}],contactable:false}];
repos.discovery.search=async f=>rows.filter(r=>(f.target_type==='all'||r.facets[0].profile_type===f.target_type)&&(!f.query||r.nombre_publico.toLowerCase().includes(f.query.toLowerCase())));const sampleCatalog=[{id:'10000000-0000-4000-8000-000000000033',name:'Competidora QA · Modelo ficticio',zone:'Girona',country:'ES',club:'Club de demostración',level:'amateur',disciplines:['Kickboxing','Muay Thai'],fights:10,wins:6,losses:3,draws:1,history_visible:true,history:[{date:'2026-11-21',event:'Open de demostración',discipline:'Kickboxing',opponent:'Rival de demostración',outcome:'win'}],licenses:[]}];
const fold=x=>String(x||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
backend.globalReadRpc=async(name,f={})=>{
 if(name==='kx_sport_card_extensions_r280')return sampleCatalog.find(x=>x.id===f.p_athlete)||null;if(name==='kx_sport_card_geo_r280')return sampleCatalog.find(x=>x.id===f.p_id)||null;
 if(name!=='kx_sport_catalog_geo_r280')return null;
 return sampleCatalog.filter(x=>(!f.p_query||fold(x.name).includes(fold(f.p_query)))&&(!f.p_country||x.country===f.p_country)&&(!f.p_club||fold(x.club).includes(fold(f.p_club)))&&(!f.p_discipline||x.disciplines.some(d=>fold(d)===fold(f.p_discipline)))&&(!f.p_zone||fold(x.zone).includes(fold(f.p_zone)))&&(!f.p_issuer_name)&&(!f.p_level||x.level===f.p_level)&&(!f.p_validity||f.p_validity==='all'));
};
if(new URLSearchParams(location.search).get('qa_workspace_full')==='1'){
 const types=['marca','federacion','competidor','profesional','media','espectador','cerrado','archivado'];
 const names=['Marca Demo','Federación Demo','Atleta Demo','Profesional Demo','Media Demo','Espectador Demo','Cerrado Demo','Archivado Demo'];
 const profiles=types.map((tipo,i)=>({id:'10000000-0000-4000-8000-'+String(100+i).padStart(12,'0'),tipo:i>5?'marca':tipo,nombre_publico:names[i],estado:i===6?'cerrado':'activo'}));
 const clubs=[{club_id:'10000000-0000-4000-8000-000000000022',club:{slug:'club-demo',nombre:'Club Demo'},roles:['coordinacion','familia']}];
 const entered=sessionStorage.getItem('kxQA-role');
 sessionStorage.removeItem('kxQA-role');
 if(entered){
  const area=document.getElementById('main-view');area.innerHTML='<h1>Club Demo</h1><p>Rol simulado: '+entered+'</p>';area.dataset.qaRole=entered;
 }else{
  const area=document.getElementById('main-view');area.outerHTML='<div id="app"></div>';
  state.session={id:'synthetic-local-session',scope:'kombax',nombre:'Cuenta QA'};
  Object.assign(repos.kombaxProfiles,{mine:async()=>profiles,applications:async()=>[],workspaceSettings:async()=>[{profile_id:profiles[7].id,archived:true}],clubs:async()=>[],workspace:async id=>({profile:profiles.find(x=>x.id===id),capabilities:[],modules:[]})});
  Object.assign(repos.kombaxSocial,{myProfiles:async()=>[]});
  repos.kombaxMemberships.active=async()=>[];
  repos.kombaxIdentity.memberPublicProfile=async()=>({});
  backend.accountClubs=async()=>clubs;
  backend.switchClub=async(_slug,{role})=>{sessionStorage.setItem('kxQA-role',role)};
  const original=backend.globalReadRpc;
  backend.globalReadRpc=async (name,args)=>name.startsWith('kx_sport_')?original(name,args):[];
  const {renderDirectProfileHub}=await import('/js/modules/gateway.js');
  await renderDirectProfileHub({onBack:()=>location.reload()});
 }
}else if(new URLSearchParams(location.search).get('qa_counter')==='1'){
 const {openClubCounterSales}=await import('/js/modules/club-counter-sales.js');
 state.session={id:'synthetic-local-session',club_id:'club-fixture',rol:'direccion',club:{nombre:'Club de demostración'}};
 repos.members.list=async()=>[{id:'member-qa',nombre:'Alumna',apellidos:'Ejemplo',estado:'activo'}];
 const records=[];const calls=window.kxCounterWrites=[];
 backend.readRpc=async name=>name==='app_kx_counter_sales_list_r282'?records:[];
 backend.writeRpc=async(name,args)=>{
  calls.push({name,args});
  if(name==='app_kx_counter_sale_create_r282'){
    const paid=args.p_method==='cash';
    const row={id:'synthetic-'+(records.length+1),status:paid?'paid':'pending',method:args.p_method,buyer_name:args.p_buyer_name||'Alumna Ejemplo',concept:args.p_concept,amount_minor:args.p_amount_minor,reference:'KX-001',receipt:paid?'VENTA-001':null,paid_at:paid?'2026-12-17T15:00:00Z':null};
    records.push(row);return row;
  }
  if(name==='app_kx_counter_transfer_verify_r282'){
     const row=records.find(r=>r.id===args.p_sale_id);Object.assign(row,{status:'paid',receipt:'VENTA-001',paid_at:'2026-12-17T15:00:00Z'});return row;
  }
  throw Error('QA: escritura desconocida');
 };
 document.getElementById('main-view').innerHTML='<section class="card"><h1>Club de demostración · Caja</h1><p>Datos ficticios. El formulario no conecta con Stripe ni con el banco.</p><button class="btn btn-primary" type="button" data-kx-open-counter>Ventas y cobros</button></section>';
 document.querySelector('[data-kx-open-counter]').onclick=()=>openClubCounterSales();
}else if(new URLSearchParams(location.search).get('qa_club')==='1'){
 const {shell}=await import('/js/ui/components.js');
 const {icon}=await import('/js/ui/icons.js');
 const {renderDashboard}=await import('/js/modules/dashboard-catalog.js');
 const {renderKombaxHome}=await import('/js/modules/kombax-home.js');
 const {openWorkspaceIdentitySelector,renderKombaxGateway,renderClubDirectory}=await import('/js/modules/gateway.js');
 const picked=new URLSearchParams(location.search).get('role');const role=['monitor','direccion'].includes(picked)?picked:'coordinacion';
 state.session={id:'synthetic-local-session',club_id:'club-fixture',rol:role,club:{id:'club-fixture',slug:'club-demo',nombre:'Club de demostración'}};
 repos.dashboard.load=async()=>({members:[],groups:[],fees:[],sessions:[],pre:[],payments:[],enrollments:[]});
 const allowed=['enrollments','groups','sessions','progress','discover','finance'].filter(id=>role!=='monitor'||id!=='enrollments');
 const enter=async id=>{if(id==='create-charge'){
  const {renderFinancePremium}=await import('/js/modules/finance-premium.js');
  window.kxQaFinancialWrites=0;
  backend.mutate=async()=>{window.kxQaFinancialWrites++;throw Error('QA: no se realizan escrituras')};
  backend.select=async()=>[];
  backend.readRpc=async name=>name.includes('_flags_')?{finance_v2_enabled:true,finance_dashboard_v2_enabled:true}:name.includes('_dashboard_')?{analytics_version:150,summary:{},months:[],aging:[],rows:[],categories:[],receipts:[]}:null;
  repos.payments.paymentMethodsStatus=async()=>({status:'not_configured'});
  await renderFinancePremium({openNewCharge:true});return;
 }if(id==='discover')return renderDiscoverPage({onBack:()=>enter('workspace')});if(id==='workspace')return renderDashboard({allowedRoutes:allowed,onNavigate:enter,onSpaces:()=>openWorkspaceIdentitySelector({targets:[{kind:'club',id:'club-fixture',name:'Club de demostración',role}],onSelect:()=>{}})});document.getElementById('main-view').innerHTML='<section class="card"><h1>'+id+'</h1><p>Destino simulado. No carga cuentas ni datos reales.</p><button class="btn" id="qa-back">Volver a Club</button></section>';document.getElementById('qa-back').onclick=()=>enter('workspace');};
 const nav=[['workspace','Mi Club','home'],['social','Combat Social','network'],['discover','Descubrir','search'],['kombax-events','Eventos','arena'],['showcase','Showcase','spotlight']].map(([id,label,i])=>({id,label,icon:icon(i)}));
 document.querySelector('#main-view').outerHTML=shell(nav,'workspace');
 document.querySelector('#menu-btn')?.addEventListener('click',()=>{document.querySelector('#sidebar')?.classList.toggle('open');document.querySelector('.app-shell')?.classList.toggle('sidebar-open');});
 document.querySelectorAll('#sidebar [data-nav]').forEach(button=>button.onclick=()=>enter(button.dataset.nav));
 await enter('workspace');
}else if(new URLSearchParams(location.search).get('qa_home')==='1'){
 const {renderKombaxHome}=await import('/js/modules/kombax-home.js');
 await renderKombaxHome({onNavigate:id=>id==='discover'?renderDiscoverPage({onBack:()=>location.reload()}):undefined});
}else if(new URLSearchParams(location.search).get('qa_workspace')==='1'){
  const {openWorkspaceIdentitySelector}=await import('/js/modules/gateway.js');
  const {accountWorkspaceTargets}=await import('/js/core/workspace-access.js');
  const targets=accountWorkspaceTargets({profiles:[{id:'brand-fixture',tipo:'marca',estado:'activo',nombre_publico:'Marca Demo'}],clubs:[{club_id:'club-fixture',club:{slug:'club-demo',nombre:'Club Demo'},roles:['coordinacion','familia']}]});
  const m=document.getElementById('main-view');
  m.innerHTML='<section class="card"><h1>Prueba de Mis espacios</h1><p>Simulación local: no hay cuentas ni permisos reales.</p><p data-qa-space-active role="status">Cuenta de prueba · sin espacio seleccionado</p><button id="kx-qa-choose-space" class="btn btn-primary" type="button">Cambiar de espacio</button> <button id="kx-qa-profile-picker" class="btn btn-ghost" type="button">Probar solicitud de perfil</button></section>';
  const {profileRequestOptionsHtml}=await import('/js/ui/profile-request-options.js');
  const {openDetail}=await import('/js/ui/components.js');
  const profiles=[{id:'marca',label:'Marca',icon:'brandMark',accent:'#f2b83c',description:'Presenta tus productos bajo la identidad de tu marca.'},{id:'club',label:'Club',icon:'club',accent:'#d94459',description:'Solicita el perfil público de tu club.'},{id:'miembro_familia',label:'Miembro o familiar',icon:'identity',accent:'#5b8cff',description:'Vincula tu cuenta a un club.'}];
  document.getElementById('kx-qa-profile-picker').addEventListener('click',()=>{
   const p=openDetail({title:'Solicitar un perfil',body:profileRequestOptionsHtml(profiles,{isOrganization:id=>id==='marca'||id==='club'})});
   p.wrap.querySelectorAll('[data-kx-pick]').forEach(btn=>btn.addEventListener('click',()=>{p.close();m.querySelector('[data-qa-space-active]').textContent='Recorrido de '+profiles.find(x=>x.id===btn.dataset.kxPick).label+' · sin solicitud enviada';}));
  });
  const labels={marca:'Marca',coordinacion:'Coordinación',familia:'Familia'};
  document.getElementById('kx-qa-choose-space').addEventListener('click',()=>openWorkspaceIdentitySelector({targets,onSelect:async target=>{
   if(target.kind==='club')state.session={...state.session,club_id:target.id,rol:target.role};
   else state.session={...state.session,club_id:null,rol:'kombax'};
   m.querySelector('[data-qa-space-active]').textContent=labels[target.role||target.type]+' · '+target.name;
  }}));
}else if(new URLSearchParams(location.search).get('qa_view')==='social'){
  Object.assign(repos.kombaxSocial,{status:async()=>({}),myProfiles:async()=>[],networkProfiles:async()=>[],minorConsentStatus:async()=>({mine:[],approvals:[]}),feed:async()=>[],promotions:async()=>[]});
  history.replaceState({},'',location.pathname+location.search+'#social');
  window.addEventListener('hashchange',()=>{if(location.hash==='#discover')void renderDiscoverPage();});
  const {renderKombaxSocial}=await import('/js/modules/kombax-social.js');await renderKombaxSocial();
}else {
 await renderDiscoverPage();
 if(new URLSearchParams(location.search).get('qa_compare')==='1'){
  const {brandHero}=await import('/js/ui/brand-hero.js');
  const sections=[['social','Tu red.','Tu legado.'],['events','La cartelera','empieza aquí'],['showcase','Presenta','tu marca']];
  const m=document.getElementById('main-view');
  m.insertAdjacentHTML('beforeend','<section aria-label="Comparación local de luces"><h2>Comparación local de luces</h2>'+sections.map(([area,headline,accent])=>brandHero({area,headline,accent,body:'Referencia visual de la portada original de Kombax.'})).join('')+'</section>');
 }
}}`;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
http.createServer((req,res)=>{res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; form-action 'self'");const u=new URL(req.url,'http://localhost');if(u.pathname==='/pruebas'||u.pathname==='/qa-fixture.mjs'){res.setHeader('Content-Type',u.pathname==='/pruebas'?'text/html; charset=utf-8':'text/javascript');return res.end(u.pathname==='/pruebas'?fixture:code)}if(u.pathname.includes('service-worker')||u.pathname.startsWith('/disabled')){res.statusCode=503;return res.end('Backend aislado requerido')}
const p=u.pathname==='/qa/public-directory-fixture.json'?path.resolve(root,'../qa/public-directory-fixture.json'):path.resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));if(!(p.startsWith(root+path.sep)||p===path.resolve(root,'../qa/public-directory-fixture.json'))||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.statusCode=404;return res.end()};res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');let body=fs.readFileSync(p);if(p.endsWith('config.js'))body=body.toString().replaceAll('https://poggsobhtutbuagjiydc.supabase.co','http://127.0.0.1:5239/disabled').replace(/sb_publishable_[A-Za-z0-9_-]+/g,'qa-disabled');res.end(body)}).listen(5239,'127.0.0.1',()=>console.log('KOMBAX QA LOCAL: http://127.0.0.1:5239/pruebas · CSP local-only · sin backend'));
