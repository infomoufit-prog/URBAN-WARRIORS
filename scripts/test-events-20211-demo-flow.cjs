const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),qaPath=path.resolve('qa/fixtures/federation-events-20211-browser.mjs'),F=require('../qa/fixtures/federation-events-20211.json'),I=F.ids;
const styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('')+'<link rel="stylesheet" href="/css/event-communications.css">';
const required=['/js/modules/event-federation-coordination.js','/js/modules/event-sport-control.js','/js/modules/event-matchmaking.js','/js/modules/event-communications.js','/js/modules/sports-migration.js'];
const out=[],snapshots=[];
const record=(width,identity,step,expected,status,observed,severity='Alta',mode='UI real / transporte simulado')=>out.push({width,identity,step,expected,status,observed,severity,mode});
const writeReport=()=>{
 const result={fixture:F.fixture,event:I.event_public,mode:'DEMO local · interfaz real, respuestas simuladas · NO E2E Supabase',e2e:'BLOQUEADO',rows:out,snapshots};
 const target=process.env.KX_EVENTS_DEMO_REPORT;
 if(target){fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,JSON.stringify(result,null,2)+'\n');}
 console.log(JSON.stringify(result,null,2));
};
(async()=>{for(const r of required)if(!fs.existsSync(path.resolve(root,'.'+r)))record(null,'Sistema','Dependencia de interfaz',r,'BLOQUEADO','Módulo aún no integrado','Alta','preflight');if(out.length){writeReport();process.exitCode=2;return;}
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const width of (process.env.KX_EVENTS_DEMO_WIDTHS||'360,390,430,768,1280').split(',').map(Number)){
  const page=await browser.newPage({viewport:{width,height:1100},locale:'es-ES'}),errors=[],external=[];
  page.setDefaultTimeout(7500);page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>d.accept());
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin+u.pathname);return r.abort('blockedbyclient');}
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div><script>window.sharedFixture='+JSON.stringify(F)+'</script><script type="module" src="/demo-fixture.mjs"></script></body></html>'});
   if(u.pathname==='/demo-fixture.mjs')return r.fulfill({path:qaPath,contentType:'text/javascript'});
   const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});
  });
  const capture=async name=>{const folder=process.env.KX_EVENTS_DEMO_CAPTURES;if(folder){fs.mkdirSync(folder,{recursive:true});await page.waitForFunction(()=>!document.querySelector('.toast'));await page.screenshot({path:path.join(folder,name+'-'+width+'.png')});}};
  const trial=async(identity,step,expected,fn,mode)=>{try{const observed=await fn();record(width,identity,step,expected,'PASS',observed,'Alta',mode);return true;}catch(e){record(width,identity,step,expected,'FALLO',String(e.message).split('\n')[0],'Alta',mode);return false;}};
  try{
   await page.goto('http://127.0.0.1:4197/');await page.waitForFunction(()=>window.qaReady===true);
   const create=await trial('Federación','Crear evento federado','Borrador privado, organizador exacto, evento común; no publicar',async()=>{
    await page.click('#kx-my-events-create');await page.click('[data-kx-event-kind="federated"]');await page.locator('[name=audience]').waitFor();await page.locator('[name=nombre]').fill(F.scenario);await page.locator('[name=audience]').selectOption('selected_clubs');await page.click('#modal-submit');await page.waitForFunction(()=>qa.created?.event_id===window.sharedFixture.ids.event_public);
    const draft=await page.evaluate(()=>qa.created);assert.equal(draft.organizer_id,I.federation_profile);assert.equal(draft.estado,'borrador');assert.equal(draft.event_id,I.event_public);assert.equal(draft.visibilidad,'invitacion');return 'RPC simulada recibió federación exacta; borrador privado '+draft.event_id;
   });
   record(width,'Federación','Publicación oficial y cartelera','Aval, licencias, árbitros, seguro; mismo ID en cartelera pública','BLOQUEADO','Los contratos actuales devuelven publication_ready=false; no se publica ni se fuerza visibilidad.','Crítica','no ejecutado');
   if(create)await trial('Federación + clubes Norte y Sur','Invitar y aceptar participación','Dos invitaciones explícitas y aceptación por sus propios responsables',async()=>{
    await page.evaluate(()=>qa.coord('fed'));for(const club of [I.club_north,I.club_south]){
     await page.locator('#kx-coord-club').selectOption(club);await page.click('[data-act=invite_club]');await page.click('[data-act=confirm]');await page.waitForFunction(c=>qa.invitations.some(i=>i.target_id===c),club);await page.locator('#kx-coord-club').waitFor();
    }
    for(const side of ['north','south']){await page.evaluate(s=>qa.coord(s),side);await page.click('[data-act=accept]');await page.click('[data-act=confirm]');await page.waitForFunction(s=>qa.invitations.some(i=>i.target_id===window.sharedFixture.ids['club_'+s]&&i.status==='accepted'),side);}
    const invitations=await page.evaluate(()=>qa.invitations);assert.equal(invitations.filter(i=>i.status==='accepted').length,2);assert.equal(invitations[0].id,I.organization_participation_north);return 'Dos aceptaciones de clubs propios; fixture de transporte, no persistencia SQL.';
   });
   else record(width,'Federación + clubes','Invitación/aceptación','Evento previo válido','BLOQUEADO','Creación falló; no se simula éxito.');
   if(create)await trial('Visitante sin sesión','Vista previa DEMO de cartelera pública','Mismo ID del borrador, usando renderer público y fixture, sin publicar',async()=>{
    await page.evaluate(()=>qa.preview());const h=page.locator('.kx-public-event-landing h1');await h.waitFor();assert.equal(await h.getAttribute('data-kx-content-id'),I.event_public);assert.match(await h.innerText(),/DEMO/);assert.match(await page.locator('.kx-public-event-landing').innerText(),/vista previa local/);
    const st=await page.evaluate(()=>({draft:qa.created.estado,read:qa.publicRead,session:!!window.sharedFixture&&qa.created.event_id}));assert.equal(st.draft,'borrador');assert.equal(st.read.event_id,I.event_public);await capture('public-preview-demo');return 'Renderer público real leyó fixture '+I.event_public+'; borrador permanece privado.';
   },'UI real / vista pública simulada / no publicación');
   // Registration UI integration must consume accepted invitations and real verified licence RPC.
   // In absence of that contract, explicitly seed an independent roster to exercise all remaining UI.
   record(width,'Club Norte / Sur','Inscribir competidor licenciado','Licencia vigente, afiliación y consentimiento verificados en servidor','BLOQUEADO','No hay confirmación de alta oficial conectada a este harness; se prueba desde roster sintético separado.','Crítica','no ejecutado');
   await page.evaluate(()=>qa.seedRoster());
   const consent=await trial('Competidores A y B','Consentimiento de licencia existente','Cada titular otorga consentimiento específico por evento con versión y confirmación; alta no incluida',async()=>{
    for(const a of F.athletes){
     await page.evaluate(ref=>qa.holder(ref),a.ref);await page.locator('[data-self-event-consent="'+I[a.ref+'_license']+'"]').click();await page.locator('[data-license-grant]').click();await page.waitForSelector('#modal-submit');assert.notEqual(await page.evaluate(id=>qa.consents[id],I[a.ref+'_registration']),'consented');await page.locator('#modal-submit').click();await page.waitForFunction(id=>qa.consents[id]==='consented',I[a.ref+'_registration']);await page.waitForSelector('#modal-layer',{state:'detached'});
    }return 'Ambos titulares exactos otorgaron consentimiento por evento sobre inscripciones preexistentes del fixture.';
   },'UI real / mock transporte / roster precargado');
   const sport=consent&&await trial('Federación','Llegada manual, pesaje, revisión y decisión','Ambos inscritos reciben peso oficial y aptitud solo después de revisiones',async()=>{
    await page.evaluate(()=>qa.sports());
    for(const a of F.athletes){
     const id=I[a.ref+'_registration'];await page.locator('[data-sc-select="'+id+'"]').click();await page.click('[data-sc-arrive]');await page.locator('[name=sc-weight]').waitFor();await page.locator('[name=sc-weight]').fill(String(a.official_weight_kg));await page.click('[data-sc-weigh]');
     await page.locator('[name=sc-weight-review] option[value=pass]').waitFor({state:'attached'});await page.locator('[name=sc-license]').selectOption('pass');await page.locator('[name=sc-weight-review]').selectOption('pass');await page.locator('[name=sc-docs]').selectOption('pass');await page.click('[data-sc-review]');
     await page.locator('[name=sc-decision] option[value=apt]').waitFor({state:'attached'});await page.locator('[name=sc-decision]').selectOption('apt');await page.click('[data-sc-decision]');await page.waitForFunction(id=>qa.controls.some(x=>x.id===id&&x.decision==='apt'),id);
    }
    assert.equal(await page.evaluate(()=>qa.controls.filter(r=>r.decision==='apt').length),2);await capture('sport-control-demo');return '2 decisiones apt tras revisión/pesaje oficial de fixture; roster separado precargado, sin QR real.';
   },'UI real / mock transporte / roster precargado');
   if(sport)await trial('Federación','Modo offline local','Sin datos nominales ni escritura; recuento provisional y reconexión explícita',async()=>{
    const writes=await page.evaluate(()=>qa.trace.length);await page.evaluate(()=>window.dispatchEvent(new Event('offline')));await page.locator('[data-sc-tally]').click();assert.equal(await page.locator('[data-sc-select]').count(),0);assert.equal(await page.evaluate(()=>qa.trace.length),writes);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));await page.locator('[data-sc-refresh]').click();await page.locator('[data-sc-select="'+I.athlete_a_registration+'"]').waitFor();return 'Recuento provisional offline, fichas ocultas y refresh explícito sin escritura o sincronización automática.';
   },'UI real / offline simulado');
   record(width,'Federación','QR físico de llegada','Sport ID/carnet real autorizado y llegada con QR','BLOQUEADO','Credencial/cámara real no disponible. Las suites SQL de control prueban credenciales sintéticas; la UI transversal ejercita llegada manual.','Alta','no ejecutado');
   if(sport)await trial('Federación','Emparejamiento / fight card','Propuesta privada tras pesaje y reglas confirmadas; no publicar',async()=>{
    await page.evaluate(()=>qa.matchmaking());await page.locator('.kx-match-form').waitFor();
    const form=page.locator('.kx-match-form');await form.locator('[name=anchor]').selectOption(I.athlete_a_registration);await form.locator('[name=federation_id]').selectOption(I.federation_profile);await form.locator('[name=reference]').fill('DEMO reglas federativas');
    for(const [k,v] of Object.entries({min_age:F.requirements.min_age,max_age:60,max_age_gap:10,min_weight:F.requirements.min_weight_kg,max_weight:F.requirements.max_weight_kg,max_weight_gap:F.requirements.max_weight_difference_kg,min_fights:F.requirements.min_fights,max_weighin_hours:24}))await form.locator('[name='+k+']').fill(String(v));
    await form.locator('[name=different_clubs]').check();await form.locator('[name=confirmed]').check();await form.locator('button[type=submit]').click();await page.locator('[data-match-review="'+I.athlete_b_registration+'"]').click();await page.waitForFunction(()=>qa.matches.length===1);const pair=await page.evaluate(()=>qa.matches[0]);assert.equal(pair.visible_publico,false);assert.equal(pair.id,I.match_proposal);return 'Candidato B y propuesta privada del fixture después de dos decisiones apt; no combate publicado.';
   },'UI real / mock transporte / roster precargado');
   else record(width,'Federación','Emparejamiento','Pesaje anterior exitoso','BLOQUEADO','Control deportivo falló.');
   for(const [side,audience,identity] of [['event','event_participants','Organizador Federación'],['event','event_spectators','Organizador Federación'],['federation','affiliated_clubs','Federación'],['club','club_registrants','Club Norte']])await trial(identity,'Aviso DEMO · '+audience,'Confirmación explícita de borrador, aprobación, simulación y lectura; ninguna entrega real',async()=>{
    await page.evaluate(side=>qa.comms(side),side);const btn=a=>page.locator('[data-comms-action="'+a+'"]');
    await btn('new').click();await page.locator('[data-comms-field=audience]').selectOption(audience);await btn('preview').click();await btn('confirm').click();await btn('approve').click();await btn('confirm').click();await btn('simulate').click();await btn('confirm').click();await btn('simulate_read').click();await btn('confirm').click();await page.waitForFunction(a=>qa.messages.some(m=>m.audience===a&&m.simulated_read_count===1),audience);
    const m=await page.evaluate(a=>qa.messages.find(m=>m.audience===a),audience);if(audience==='event_participants')assert.equal(m.id,I.message_draft);assert.equal(m.status,'simulated');assert.equal(m.simulated_delivery_count,3);return 'Borrador, aprobación, 3 entregas y 1 lectura exclusivamente simulados; cero envíos.';
   },'UI real / mock transporte / sin dispatch');
   await trial('Federación','Centro de informes existente','Mismo evento en Mis Eventos → Operación → Informes, sin emitir ni subir',async()=>{
    await page.evaluate(()=>qa.report());await page.locator('[data-kx-event-center="'+I.event_public+'"]').click();await page.locator('[data-kx-event-ops-group="communications"]').click();await page.locator('[data-kx-event-ops-tool="reports"]').click();await page.locator('.kx-r77-reports-modal').waitFor();
    assert.match(await page.locator('.kx-r77-reports-modal').innerText(),/DEMO/);assert.ok(await page.locator('[data-r77-report]').count()>0);await capture('reports-center-demo');return 'Centro de informes existente abierto con mismo ID y tipos PDF disponibles; sin pulsar emisión.';
   },'UI real / fixture local');
   record(width,'Federación','Informe consolidado oficial','Informe cruzado de inscritos/aptitud/combates/comunicaciones de la misma BD','BLOQUEADO','No se exporta informe oficial de un roster sembrado o transporte mock. Este informe es solo QA.','Alta','no ejecutado');
   await trial('Federación','Assist / migración','Plantilla/errores/diff/confirmación/reversión local con ID común',async()=>{
    await page.evaluate(()=>qa.migration());const p=page.locator('.kx-sports-migration'),b=a=>p.locator('[data-sports-action="'+a+'"]');await b('issues').click();await b('preview').click();assert.equal(await b('review').count(),0);await b('example').click();await b('preview').click();await b('review').click();assert.ok(await b('confirm').isDisabled());await p.locator('[data-sports-confirm]').check();await b('confirm').click();await b('rollback-review').click();await p.locator('[data-sports-rollback]').check();await b('rollback').click();assert.match(await p.innerText(),/registros previos intactos/);return 'Reversión exclusiva de lote local; no alta, publicación ni datos reales.';
   },'UI real / memoria local');
   const snapshot=await page.evaluate(()=>({event:qa.created?.event_id||null,seededRegistration:qa.seededRegistration,controls:qa.controls.map(r=>({id:r.id,official_weight_kg:r.official_weight_kg,decision:r.decision})),matches:qa.matches.map(r=>({id:r.id,anchor:r.anchor,candidate:r.candidate,visible_publico:r.visible_publico})),communications:qa.messages.map(r=>({audience:r.audience,delivery:r.simulated_delivery_count,read:r.simulated_read_count}))}));snapshots.push({width,...snapshot});
   if(consent)await trial('Competidor A','Retirada independiente del consentimiento','Puede retirar autorización sin nueva habilitación de concesión',async()=>{
    await page.evaluate(()=>{window.UW_CONFIG.release.backendCapabilities.eventFederationCoordination=false;return qa.holder('athlete_a');});await page.locator('[data-self-event-consent="'+I.athlete_a_license+'"]').click();await page.locator('[data-license-withdraw]').waitFor();assert.equal(await page.locator('[data-license-grant]').count(),0);await page.locator('[data-license-withdraw]').click();await page.waitForSelector('#modal-submit');await page.locator('#modal-submit').click();await page.waitForFunction(()=>qa.consents[window.sharedFixture.ids.athlete_a_registration]==='withdrawn');return 'Retirada confirmada por titular, sin concesiones nuevas con flag principal apagado.';
   },'UI real / mock transporte');
   await trial('Sistema','Seguridad de ejecución','Cero tráfico externo, errores JS y overflow horizontal global',async()=>{assert.equal(external.length,0,'External requests blocked: '+JSON.stringify(external));assert.equal(errors.length,0,'Page errors: '+JSON.stringify(errors));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));return 'Ningún destino externo solicitado; sin error JS ni overflow.';});
  }catch(e){record(width,'Sistema','Inicio/ejecución','Harness disponible','FALLO',String(e.message).split('\n')[0]);}finally{await page.close();}
 }
 }finally{await browser.close();}
 writeReport();
 if(out.some(r=>r.status==='FALLO'))process.exitCode=1;else if(process.argv.includes('--strict'))process.exitCode=2;
})().catch(e=>{console.error(e);process.exitCode=1;});
