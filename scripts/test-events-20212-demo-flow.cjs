const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),qaPath=path.resolve('qa/fixtures/federation-events-20212-browser.mjs'),F=require('../qa/fixtures/federation-events-20211.json'),I=F.ids;
const SQL=JSON.parse(fs.readFileSync(process.env.KX_EVENTS_20212_SQL_REPORT||'/tmp/kx-20212-combined-early.json','utf8'));assert.equal(SQL.status,'PASS');assert.equal(SQL.event,I.event_public);assert.equal(SQL.aggregate?.privacy,'aggregate_only');
const styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('')+'<link rel="stylesheet" href="/css/event-communications.css">';
const required=['/js/modules/event-federation-coordination.js','/js/modules/event-sport-control.js','/js/modules/event-matchmaking.js','/js/modules/event-communications.js','/js/modules/sports-migration.js','/js/modules/event-publication.js','/js/modules/event-club-registration.js','/js/modules/federated-competition-report.js'];
const out=[],snapshots=[];
const record=(width,identity,step,expected,status,observed,severity='Alta',mode='UI real / transporte simulado')=>out.push({width,identity,step,expected,status,observed,severity,mode});
const writeReport=()=>{
 const result={fixture:F.fixture,event:I.event_public,mode:'20212 DEMO local · interfaz real, RPC simuladas; informe DTO real PostgreSQL local · NO hardware ni producción',e2e:'DEMO UI only',rows:out,snapshots};
 const target=process.env.KX_EVENTS_20212_UI_REPORT;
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
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div><script>window.sharedFixture='+JSON.stringify(F)+';window.sharedSqlAggregate='+JSON.stringify(SQL.aggregate)+'</script><script type="module" src="/demo-fixture.mjs"></script></body></html>'});
   if(u.pathname==='/demo-fixture.mjs')return r.fulfill({path:qaPath,contentType:'text/javascript'});
   const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});
  });
  const capture=async name=>{const folder=process.env.KX_EVENTS_DEMO_CAPTURES;if(folder){fs.mkdirSync(folder,{recursive:true});await page.waitForFunction(()=>!document.querySelector('.toast'));await page.screenshot({path:path.join(folder,name+'-'+width+'.png')});}};
  const trial=async(identity,step,expected,fn,mode)=>{try{const observed=await fn();record(width,identity,step,expected,'PASS',observed,'Alta',mode);return true;}catch(e){record(width,identity,step,expected,'FALLO',String(e.message).split('\n')[0],'Alta',mode);return false;}};
  try{
   await page.goto('http://127.0.0.1:4197/');await page.waitForFunction(()=>window.qaReady===true);
   await trial('Sistema','Flags cerrados por defecto','Todos los flags nuevos false antes de habilitar el fixture local',async()=>{const defaults=await page.evaluate(()=>qa.productionDefaults);assert.equal(Object.keys(defaults).length,6);assert.ok(Object.values(defaults).every(v=>v===false),JSON.stringify(defaults));return 'Flags 20212 apagados antes de opt-in del test local.';});
   const create=await trial('Federación','Crear evento federado','Borrador privado, organizador exacto, evento común; no publicar',async()=>{
    await page.click('#kx-my-events-create');await page.click('[data-kx-event-kind="federated"]');await page.locator('[name=audience]').waitFor();await page.locator('[name=nombre]').fill(F.scenario);await page.locator('[name=audience]').selectOption('public');await page.click('#modal-submit');await page.waitForFunction(()=>qa.created?.event_id===window.sharedFixture.ids.event_public);
    const draft=await page.evaluate(()=>qa.created);assert.equal(draft.organizer_id,I.federation_profile);assert.equal(draft.estado,'borrador');assert.equal(draft.audience,'public');assert.equal(draft.event_id,I.event_public);assert.equal(draft.visibilidad,'invitacion');return 'RPC simulada recibió federación exacta; borrador privado '+draft.event_id;
   });
   record(width,'Federación/Owner','Publicación oficial SQL','Política/seguro/árbitro y revisión Owner explícita en PostgreSQL local','PASS','Evidencia SQL real local verificada en informe combinado; browser se probará con fixture publicado, no producción.','Crítica','SQL real local independiente');
   if(create)await trial('Federación + clubes Norte y Sur','Invitar y aceptar participación','Dos invitaciones explícitas y aceptación por sus propios responsables',async()=>{
    await page.evaluate(()=>qa.coord('fed'));for(const club of [I.club_north,I.club_south]){
     await page.locator('#kx-coord-club').selectOption(club);await page.click('[data-act=invite_club]');await page.click('[data-act=confirm]');await page.waitForFunction(c=>qa.invitations.some(i=>i.target_id===c),club);await page.locator('#kx-coord-club').waitFor();
    }
    for(const side of ['north','south']){await page.evaluate(s=>qa.coord(s),side);await page.click('[data-act=accept]');await page.click('[data-act=confirm]');await page.waitForFunction(s=>qa.invitations.some(i=>i.target_id===window.sharedFixture.ids['club_'+s]&&i.status==='accepted'),side);}
    const invitations=await page.evaluate(()=>qa.invitations);assert.equal(invitations.filter(i=>i.status==='accepted').length,2);assert.equal(invitations[0].id,I.organization_participation_north);return 'Dos aceptaciones de clubs propios; fixture de transporte, no persistencia SQL.';
   });
   else record(width,'Federación + clubes','Invitación/aceptación','Evento previo válido','BLOQUEADO','Creación falló; no se simula éxito.');
   const ready=await trial('Federación + Owner + árbitro','Checklist de publicación revisado','UI real reserva y registra PDFs DEMO, Owner abre ambos documentos y confirma revisión, árbitro acepta; checklist listo sin publicar',async()=>{
    await page.evaluate(()=>qa.coord('fed'));await page.locator('#kx-coord-publication').click();const pub=page.locator('.kx-event-publication'),b=a=>pub.locator('[data-pub-action="'+a+'"]');
    for(const kind of ['policy','insurance']){await page.locator('#kx-pub-file-'+kind).setInputFiles({name:'demo-'+kind+'.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n% KOMBAX DEMO fixture only\n%%EOF')});await pub.locator('[data-pub-action="upload"][data-kind="'+kind+'"]').click();await page.waitForFunction(k=>qa.evidence.some(e=>e.kind===k&&e.registered),kind);await page.locator('#kx-pub-policy').waitFor();}
    await pub.locator('[name=rule_reference]').fill('DEMO reglamento');await pub.locator('[name=ranking_rule]').fill('DEMO ranking');await pub.locator('[name=valid_until]').fill('2027-12-31');await pub.locator('[name=policy_evidence_id]').selectOption('00000000-2021-4000-8000-000000000096');await pub.locator('[name=insurance_evidence_id]').selectOption('00000000-2021-4000-8000-000000000097');
    for(const [k,v] of Object.entries({discipline:F.discipline,category:F.category,weight_min:F.requirements.min_weight_kg,weight_max:F.requirements.max_weight_kg,age_min:F.requirements.min_age,age_max:60}))await pub.locator('[data-field='+k+']').fill(String(v));
    await b('submitPolicy').click();await b('confirm').click();await page.waitForFunction(()=>qa.policy?.status==='pending');
    await page.evaluate(()=>qa.publication('owner'));for(const id of ['00000000-2021-4000-8000-000000000096','00000000-2021-4000-8000-000000000097']){await pub.locator('[data-pub-action=access][data-id="'+id+'"]').click();await page.waitForFunction(id=>qa.ownerAccess.includes(id),id);}
    await pub.locator('#kx-pub-reviewed').check();await b('approve_policy').click();await b('confirm').click();await page.waitForFunction(()=>qa.policy?.status==='approved');
    await page.evaluate(()=>qa.publication('fed'));await pub.locator('#kx-pub-search').fill('DEMO Árbitro');await b('search').click();await pub.locator('#kx-pub-professional').selectOption('00000000-2021-4000-8000-000000000083');await b('invite_official').click();await b('confirm').click();await page.waitForFunction(()=>qa.assignments.some(x=>x.status==='pending'));
    await page.evaluate(()=>qa.publication('official'));await b('accept_official').click();await b('confirm').click();await page.waitForFunction(()=>qa.assignments.some(x=>x.status==='accepted'));
    await page.evaluate(()=>qa.coord('fed'));await page.locator('#kx-coord-publication').click();await pub.locator('header').waitFor();assert.match(await pub.locator('header').innerText(),/Requisitos verificados/);await capture('publication-checklist-20212');assert.equal(await page.evaluate(()=>qa.published),false);return 'Checklist real UI completado con documentos DEMO simulados, Owner revisión y árbitro aceptación; publicación real local SQL acreditada aparte.';
   },'UI real / mock transporte y Storage sin red');
   if(create&&ready)await page.evaluate(()=>qa.seedReviewedPublication());
   if(create)await trial('Visitante sin sesión','Vista previa DEMO de cartelera pública','Mismo ID del borrador, usando renderer público y fixture, sin publicar',async()=>{
    await page.evaluate(()=>qa.preview());const h=page.locator('.kx-public-event-landing h1');await h.waitFor();assert.equal(await h.getAttribute('data-kx-content-id'),I.event_public);assert.match(await h.innerText(),/DEMO/);assert.match(await page.locator('.kx-public-event-landing').innerText(),/vista previa local/);
    const st=await page.evaluate(()=>({draft:qa.created.estado,read:qa.publicRead,session:!!window.sharedFixture&&qa.created.event_id}));assert.equal(st.draft,'inscripciones_abiertas');assert.equal(st.read.event_id,I.event_public);await capture('public-preview-demo');return 'Renderer público real leyó fixture '+I.event_public+'; publicación local SQL ya verificada por separado.';
   },'UI real / vista pública simulada / no publicación');
   const consent=await trial('Clubes Norte/Sur + titulares + organizador','Inscripción delegada con consentimiento y aceptación separada','Cada club propone su atleta (sin alta), titular confirma, queda pendiente invisible; organizador acepta por gestión real',async()=>{
    for(const a of F.athletes){
     const side=a.ref==='athlete_a'?'north':'south',rid=I[a.ref+'_registration'];
     await page.evaluate(side=>qa.registration(side),side);await page.locator('[data-cr-weight]').fill(String(a.declared_weight_kg));await page.locator('[data-cr-action="propose"]').click();await page.waitForSelector('#modal-submit');assert.equal(await page.evaluate(()=>qa.registrations.length),a.ref==='athlete_a'?0:1);await page.locator('#modal-submit').click();await page.waitForFunction(()=>qa.proposals.some(p=>p.status==='pending'));await page.waitForSelector('#modal-layer',{state:'detached'});
     await page.evaluate(ref=>qa.registration(ref),a.ref);await page.locator('[data-cr-action="confirm"]').click();await page.waitForSelector('#modal-submit');await page.locator('#modal-submit').click();await page.waitForFunction(id=>qa.registrations.some(r=>r.id===id&&r.status==='pendiente'),rid);await page.waitForSelector('#modal-layer',{state:'detached'});
    }
    await page.evaluate(()=>qa.organizer());await page.locator('#kx-event-manage-toggle').click();await page.locator('[data-kx-manage="participants"]').click();
    for(const a of F.athletes){const rid=I[a.ref+'_registration'];await page.locator('[data-kx-participant-state="aceptada"][data-id="'+rid+'"]').click();await page.waitForFunction(id=>qa.registrations.some(r=>r.id===id&&r.status==='aceptada'),rid);}
    assert.equal(await page.evaluate(()=>qa.registrations.filter(r=>r.status==='aceptada').length),2);
    return '2 propuestas explícitas, titulares confirman pendientes, gestor acepta; transporte simulado, sin alta real.';
   });
   if(consent)await trial('Competidores A y B','Consentimiento QR por evento','Titular exacto acepta permiso separado antes de lectura',async()=>{
    for(const a of F.athletes){await page.evaluate(ref=>qa.qr(ref),a.ref);await page.locator('[data-sc-grant]').click();await page.waitForFunction(id=>qa.qrConsents[id]===true,I[a.ref+'_registration']);}
    return 'Dos autorizaciones de QR específicas, UI actual; tokens sintéticos en siguiente etapa.';
   });
   const sport=consent&&await trial('Federación','Llegada QR sintético, pesaje, revisión y decisión','Ambos inscritos reciben peso oficial y aptitud solo después de revisiones',async()=>{
    await page.evaluate(()=>qa.sports());
    for(const a of F.athletes){
     const id=I[a.ref+'_registration'];await page.locator('[data-sc-select="'+id+'"]').click();await page.locator('[name=sc-token]').fill(a.ref==='athlete_a'?'00000000-2021-4000-8000-000000000071':'00000000-2021-4000-8000-000000000072');await page.click('[data-sc-qr]');await page.locator('[name=sc-weight]').waitFor();await page.locator('[name=sc-weight]').fill(String(a.official_weight_kg));await page.click('[data-sc-weigh]');
     await page.locator('[name=sc-weight-review] option[value=pass]').waitFor({state:'attached'});await page.locator('[name=sc-license]').selectOption('pass');await page.locator('[name=sc-weight-review]').selectOption('pass');await page.locator('[name=sc-docs]').selectOption('pass');await page.click('[data-sc-review]');
     await page.locator('[name=sc-decision] option[value=apt]').waitFor({state:'attached'});await page.locator('[name=sc-decision]').selectOption('apt');await page.click('[data-sc-decision]');await page.waitForFunction(id=>qa.controls.some(x=>x.id===id&&x.decision==='apt'),id);
    }
    assert.equal(await page.evaluate(()=>qa.controls.filter(r=>r.decision==='apt').length),2);await capture('sport-control-demo');return '2 decisiones apt tras revisión/pesaje oficial de fixture; QR sintético introducido, no cámara física.';
   },'UI real / mock transporte');
   if(sport)await trial('Federación','Modo offline local','Sin datos nominales ni escritura; recuento provisional y reconexión explícita',async()=>{
    const writes=await page.evaluate(()=>qa.trace.length);await page.evaluate(()=>window.dispatchEvent(new Event('offline')));await page.locator('[data-sc-tally]').click();assert.equal(await page.locator('[data-sc-select]').count(),0);assert.equal(await page.evaluate(()=>qa.trace.length),writes);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));await page.locator('[data-sc-refresh]').click();await page.locator('[data-sc-select="'+I.athlete_a_registration+'"]').waitFor();return 'Recuento provisional offline, fichas ocultas y refresh explícito sin escritura o sincronización automática.';
   },'UI real / offline simulado');
   record(width,'Federación','QR físico de llegada','Sport ID/carnet real autorizado y llegada con QR','BLOQUEADO','Cámara física no disponible. La UI transversal introduce token QR sintético y confirma; pruebas SQL usan credenciales DEMO.','Alta','no ejecutado');
   if(sport)await trial('Federación','Emparejamiento / fight card','Propuesta privada tras pesaje y reglas confirmadas; no publicar',async()=>{
    await page.evaluate(()=>qa.matchmaking());await page.locator('.kx-match-form').waitFor();
    const form=page.locator('.kx-match-form');await form.locator('[name=anchor]').selectOption(I.athlete_a_registration);await form.locator('[name=federation_id]').selectOption(I.federation_profile);await form.locator('[name=reference]').fill('DEMO reglas federativas');
    for(const [k,v] of Object.entries({min_age:F.requirements.min_age,max_age:60,max_age_gap:10,min_weight:F.requirements.min_weight_kg,max_weight:F.requirements.max_weight_kg,max_weight_gap:F.requirements.max_weight_difference_kg,min_fights:F.requirements.min_fights,max_weighin_hours:24}))await form.locator('[name='+k+']').fill(String(v));
    await form.locator('[name=different_clubs]').check();await form.locator('[name=confirmed]').check();await form.locator('button[type=submit]').click();await page.locator('[data-match-review="'+I.athlete_b_registration+'"]').click();await page.waitForFunction(()=>qa.matches.length===1);const pair=await page.evaluate(()=>qa.matches[0]);assert.equal(pair.visible_publico,false);assert.equal(pair.id,I.match_proposal);return 'Candidato B y propuesta privada del fixture después de dos decisiones apt; no combate publicado.';
   },'UI real / mock transporte');
   else record(width,'Federación','Emparejamiento','Pesaje anterior exitoso','BLOQUEADO','Control deportivo falló.');
   for(const [side,audience,identity] of [['event','event_participants','Organizador Federación'],['event','event_spectators','Organizador Federación'],['federation','affiliated_clubs','Federación'],['club','club_registrants','Club Norte']])await trial(identity,'Aviso DEMO · '+audience,'Confirmación explícita de borrador, aprobación, simulación y lectura; ninguna entrega real',async()=>{
    await page.evaluate(side=>qa.comms(side),side);const btn=a=>page.locator('[data-comms-action="'+a+'"]');
    await btn('new').click();await page.locator('[data-comms-field=audience]').selectOption(audience);await btn('preview').click();await btn('confirm').click();await btn('approve').click();await btn('confirm').click();await btn('simulate').click();await btn('confirm').click();await btn('simulate_read').click();await btn('confirm').click();await page.waitForFunction(a=>qa.messages.some(m=>m.audience===a&&m.simulated_read_count===1),audience);
    const m=await page.evaluate(a=>qa.messages.find(m=>m.audience===a),audience);if(audience==='event_participants')assert.equal(m.id,I.message_draft);assert.equal(m.status,'simulated');assert.equal(m.simulated_delivery_count,3);return 'Borrador, aprobación, 3 entregas y 1 lectura exclusivamente simulados; cero envíos.';
   },'UI real / mock transporte / sin dispatch');
   await trial('Federación','Informe consolidado privado + PDF','Informe real UI sobre DTO agregado de PG local, misma event ID; vista previa y descarga explícita',async()=>{
    await page.evaluate(()=>qa.compReport());const p=page.locator('.kx-comp-report'),b=a=>p.locator('[data-comp-report-action="'+a+'"]');await p.locator('.kx-comp-report-preview').waitFor();
    assert.match(await p.innerText(),new RegExp(I.event_public));await b('detailed').click();await p.locator('.kx-comp-report-preview').waitFor();await capture('competition-report-20212');
    const dl=page.waitForEvent('download');await b('download').click();const download=await dl;const file=await download.path();assert.ok(fs.readFileSync(file).subarray(0,4).equals(Buffer.from('%PDF')));assert.match(download.suggestedFilename(),/KOMBAX-Competition/);if(process.env.KX_EVENTS_DEMO_CAPTURES){const dir=process.env.KX_EVENTS_DEMO_CAPTURES;fs.mkdirSync(dir,{recursive:true});await download.saveAs(path.join(dir,'KOMBAX-DEMO-20212-competition-'+width+'.pdf'));}return 'Vista previa resumen/detalle y PDF real generado local con DTO agregado de la prueba PG del mismo evento; sin upload.';
   },'UI real / DTO SQL local reproducido');
   await trial('Federación','Assist / migración','Plantilla/errores/diff/confirmación/reversión local con ID común',async()=>{
    await page.evaluate(()=>qa.migration());const p=page.locator('.kx-sports-migration'),b=a=>p.locator('[data-sports-action="'+a+'"]');await b('issues').click();await b('preview').click();assert.equal(await b('review').count(),0);await b('example').click();await b('preview').click();await b('review').click();assert.ok(await b('confirm').isDisabled());await p.locator('[data-sports-confirm]').check();await b('confirm').click();await b('rollback-review').click();await p.locator('[data-sports-rollback]').check();await b('rollback').click();assert.match(await p.innerText(),/registros previos intactos/);return 'Reversión exclusiva de lote local; no alta, publicación ni datos reales.';
   },'UI real / memoria local');
   const snapshot=await page.evaluate(()=>({event:qa.created?.event_id||null,seededRegistration:qa.seededRegistration,controls:qa.controls.map(r=>({id:r.id,official_weight_kg:r.official_weight_kg,decision:r.decision})),matches:qa.matches.map(r=>({id:r.id,anchor:r.anchor,candidate:r.candidate,visible_publico:r.visible_publico})),communications:qa.messages.map(r=>({audience:r.audience,delivery:r.simulated_delivery_count,read:r.simulated_read_count}))}));snapshots.push({width,...snapshot});
   if(sport)await trial('Federación','Aptitud histórica no vigente','Revocación efectiva o DTO antiguo sin prueba no muestran apto ni permiten marcarlo',async()=>{
    for(const mode of ['revoked','missing']){
     await page.evaluate(m=>{qa.aptReadFixture=m;return qa.sports();},mode);await page.locator('[data-sc-select="'+I.athlete_a_registration+'"]').click();
     assert.equal(await page.locator('[name=sc-decision]').inputValue(),'pending');assert.equal(await page.locator('[name=sc-decision] option[value=apt]').count(),0);
     assert.match(await page.locator('.kx-sc-detail').innerText(),/Aptitud anterior registrada; no está vigente/);
    }
    await page.evaluate(()=>{qa.aptReadFixture=null;});return 'DTO revocado false y DTO histórico sin readiness degradan apto a pendiente y ocultan opción apto; historial visible, sin escritura.';
   },'UI real / mock transporte con variantes del contrato SQL');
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
