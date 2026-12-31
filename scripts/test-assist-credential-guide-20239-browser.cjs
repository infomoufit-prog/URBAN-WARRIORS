const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height] of [[360,800],[390,844],[430,900],[768,1024],[844,390],[1280,900]]){
 const page=await browser.newPage({viewport:{width,height},locale:'es-ES'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.hostname);return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<main id="app"><div id="main-view"><button id="native-page">Native page</button></div></main>'});
 if(u.pathname==='/rest/v1/rpc/tiene_rol_club'){A.equal(r.request().headers().authorization,'Bearer fixture-token');return r.fulfill({contentType:'application/json',body:'true'});}
 if(u.pathname==='/rest/v1/rpc/app_runtime_contract_v160')return r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,write_ready:true,backend_version:'1.6.0',mutation_endpoint:'app_mutate_v160',schema_epoch:160,operations:['publicacion.guardar']})});
 if(u.pathname==='/rest/v1/rpc/app_mutate_v160'){const x=r.request().postDataJSON();A.equal(x.p_operation,'publicacion.guardar');A.equal(x.p_payload.estado,'borrador');const id='33333333-3333-4333-8333-333333333333';await page.evaluate(p=>qa.writes.push(p),x.p_payload);return r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,backend_version:'1.6.0',operation:x.p_operation,request_id:x.p_request_id,data:{id}})});}
 if(u.pathname==='/rest/v1/comunicaciones'){const x=await page.evaluate(()=>({...qa.writes.at(-1),id:'33333333-3333-4333-8333-333333333333',creada_por:qa.actor,publicada_en:null,notificada_en:null}));return r.fulfill({contentType:'application/json',body:JSON.stringify([x])});}
 if(/^\/rest\/v1\/(disciplinas|grupos|tarifas)$/.test(u.pathname))return r.fulfill({contentType:'application/json',body:'[]'});
 if(u.pathname.startsWith('/rest/v1/')){external.push(u.pathname);return r.abort();}
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({status:200,path:f});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{client,backend}=await import('/js/core/backend.js'),{setLocale}=await import('/js/i18n/index.js');setLocale('es',{persist:false});const {installUsageHelp}=await import('/js/ui/usage-help.js');const actor='11111111-1111-4111-8111-111111111111',club='22222222-2222-4222-8222-222222222222';state.route='home';state.session={id:actor,club_id:club,rol:'direccion',active_club_role:'direccion',scope:'club',club:{nombre:'Club test'}};client.url=location.origin;client.key='fixture-key';client.session={user:{id:actor},access_token:'fixture-token'};client.fresh=async()=>{};
 window.qa={state,actor,club,reads:[],writes:[],tickets:[],chats:[],resume:[],chargeReads:[],routes:[],paid:true};window.addEventListener('kx-club-route',e=>qa.routes.push(e.detail.route));
 Object.assign(repos.customerOps,{usageHelpStatus:async()=>({audience:{userId:actor,kind:'club',type:'club',role:state.session.rol,paid:qa.paid,premium:qa.paid,verified:true}}),freeHelpStatus:async()=>({}),guideAccess:async()=>({allowed:true}),managementRead:async(ref,kind,period)=>{qa.reads.push({ref,kind,period});return {ok:true,tenant_ref:ref,user_id:actor,query_kind:kind,provider_used:false,data:{people:{active_members:5,active_groups:2}},sources:[{label:'Personas',as_of:'2026-12-27'}]};},managementResume:async(ref,token)=>{qa.resume.push({ref,token});return {ok:true,tenant_ref:ref,user_id:actor,role:state.session.rol,ticket_id:'KX-OWN'};},managementStatus:async(ref,ticket=null)=>({ok:true,management:'20231',user_id:actor,tenant_ref:ref,ai_configured:true,management_allowed:true,management_can_create:true,management_can_continue:Boolean(ticket),ticket_id:ticket}),dashboard:async()=>({assistance:{remaining:5}}),aiCredits:async ref=>({tenant_ref:ref,available:50,plan_total:100,trial:false}),createTicket:async p=>{qa.tickets.push(p);return {ticket_id:'KX-OWN'}},chat:async(...a)=>{qa.chats.push({args:a.slice(0,5),token:a[5]?.resume_token});if(qa.stale)throw Object.assign(Error('resume_stale'),{status:409});return {ok:true,ticket_id:'KX-OWN',resume_token:'opaque-signed-fixture-token-20232',message:'Análisis sintético\n| Concepto | Importe | Estado | Observaciones |\n| --- | ---: | --- | --- |\n| Cuota DEMO | 30 EUR | Pendiente | <img src=x onerror=alert(1)> |\n| Otro | 70 EUR | Pagado | Referencia larga indivisible1234567890123456789012345678901234567890 |',sources:[{label:'Finanzas',as_of:'2026-12-27'}]};}});
 const nativeFetch=window.fetch.bind(window);window.fetch=async (url,options={})=>{if(!String(url).endsWith('/rest/v1/rpc/app_kx_assist_charge_read_v1'))return nativeFetch(url,options);if(options.headers.Authorization!=='Bearer fixture-token')throw Error('wrong token');const a=JSON.parse(options.body);qa.chargeReads.push(a);return new Response(JSON.stringify({club_id:club,status:'ok',kind:a.p_kind,order:a.p_order,year:a.p_year,limit:a.p_limit,total:18,rows:[{id:'33333333-3333-4333-8333-333333333333',kind:'quota',concept:'Cuota DEMO de diciembre',amount_minor:3000,state:'pagada',created_at:'2026-12-01T10:00:00Z',reference:'33333333-3333-4333-8333-333333333333',demo:true}]}),{status:200});};
 repos.communications.save=async payload=>{qa.writes.push(payload);return {id:'33333333-3333-4333-8333-333333333333',club_id:club};};
 installUsageHelp({clubRoutes:()=>['communications','members','finance','migrations','plans-services']});});
 await page.locator('.kx-usage-help-launcher').click();await page.waitForSelector('#kx-help-question');
 const panel=page.locator('#kx-usage-help-panel'),thread=page.locator('.kx-help-thread');
 const ask=async text=>{await page.locator('#kx-help-question').fill(text);await page.locator('[data-help-composer] button[type=submit]').click();await page.waitForFunction(()=>!document.querySelector('[data-help-composer] button[type=submit]').disabled);};
 await page.evaluate(()=>qa.paid=false);
 await ask('Buscar alumno por nombre y grupo en inscripción');A.match(await thread.innerText(),/Crear inscripción.*Usar esta ficha/s);
 await ask('Subir foto del carnet privado del club');A.match(await thread.innerText(),/no está habilitada/);
 await page.evaluate(()=>{const c=window.UW_CONFIG.release.backendCapabilities;Object.assign(c,{privateClubCards:true,privateClubCardWithdrawals:true,privateClubCardPersistentPortrait:true,privateClubCardPhotoFlow20238:true,privateClubCardFederationSeal20238:true,enrollmentPending20236:true,memberSportRecord20237:true,memberSportPublication20237:true});});
 await ask('Subir foto del carnet privado del club');A.match(await thread.innerText(),/Guardar foto.*vista previa/s);
 await ask('Aprobar sello federativo');A.match(await thread.innerText(),/Sólo la Federación emisora puede convalidarlo/);
 await ask('Guardar inscripción pendiente de firma');A.match(await thread.innerText(),/Cada hijo|cada hijo/);
 await ask('Crear ficha deportiva de alumno sin perfil competidor');A.match(await thread.innerText(),/Ficha deportiva interna.*sin crear identidad Competidor/s);
 await ask('Publicar ficha deportiva del alumno');A.match(await thread.innerText(),/mayoría de edad acreditada/);
 await ask('Verificar QR de carnet federativo en evento');A.match(await thread.innerText(),/no está habilitada/);
 await ask('Verificar acreditación manual en evento');A.match(await thread.innerText(),/no está habilitada/);
 await page.evaluate(()=>Object.assign(window.UW_CONFIG.release.backendCapabilities,{eventFederationCredentialManual20239:true}));
 await ask('Verificar acreditación manual en evento');A.match(await thread.innerText(),/Mis Eventos.*Participantes.*Verificar acreditación.*no registra llegada.*cámara.*no están habilitados/s);
 await ask('Verificar QR de carnet federativo en evento');A.match(await thread.innerText(),/esta alternativa es manual/);

 await page.evaluate(()=>Object.assign(window.UW_CONFIG.release.backendCapabilities,{eventSportControl:true,eventFederationCredential20239:true,eventSportControlWithdrawals:true,eventSportCamera20212:true}));
 await ask('Verificar QR de carnet federativo en evento');A.match(await thread.innerText(),/Control deportivo.*No es ticketing.*Leer QR con cámara/s);
 // Combined 20249: a permanent family credential is not an event pass; private Interclub help is not a free timer, and bare Mesa never starts a clock.
 const last=()=>thread.locator('.kx-help-message.assistant').last();
 await page.evaluate(()=>Object.assign(window.UW_CONFIG.release.backendCapabilities,{familyCard20249:true,interclubPrivate20249:false}));
 await ask('Cómo abrir el carnet familiar');A.match(await last().innerText(),/Personas.*Familias/s);A.equal(await last().locator('[data-help-timer]').count(),0);
 const unavailable=await page.evaluate(async()=>{const {interclubCopy}=await import('/js/i18n/interclub-copy-20249.js');return interclubCopy('guideUnavailable','es');});
 await ask('Cómo emitir un pase Interclub con carnet familiar');A.ok((await last().innerText()).includes(unavailable));A.equal(await last().locator('[data-help-timer]').count(),0);
 await page.evaluate(()=>window.UW_CONFIG.release.backendCapabilities.interclubPrivate20249=true);
 const managerGuide=await page.evaluate(async()=>{const {interclubCopy}=await import('/js/i18n/interclub-copy-20249.js');return interclubCopy('guideManager','es');});
 await ask('Cómo emitir un pase Interclub con carnet familiar');A.ok((await last().innerText()).includes(managerGuide));
 await ask('Cómo abrir el carnet familiar');A.match(await last().innerText(),/Personas.*Familias/s);
 await ask('Abre temporizador 3 asaltos de 2 minutos');A.equal(await last().locator('[data-help-timer]').count(),1);
 await ask('Dónde abro Mesa de combate');A.equal(await last().locator('[data-help-timer]').count(),0);

 A.equal(await page.evaluate(()=>qa.writes.length+qa.tickets.length+qa.chats.length+qa.routes.length+qa.reads.length),0);
 A.equal(await page.locator('[data-help-management-consent]').count(),0);
 if(width===390){const file=page.locator('[data-help-files]');if(await file.count()){await file.setInputFiles({name:'demo-private-photo.jpg',mimeType:'image/jpeg',buffer:Buffer.from([255,216,255,217])});await ask('Subir foto del carnet privado del club');A.match(await thread.innerText(),/No he enviado ni guardado el archivo adjunto/);A.equal(await page.evaluate(()=>qa.writes.length+qa.tickets.length+qa.chats.length),0);await file.setInputFiles([]);}}
 A.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));A.deepEqual(errors,[]);A.deepEqual(external,[]);
 await page.close();console.log('PASS Assist new credential guides',width+'x'+height,'OFF/ON routes, free guidance, no provider, no writes/navigation, no automatic approval');
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
