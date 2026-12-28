const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const width of (process.env.KX_CUSTOM_ONE?[390]:[360,390,430,844,768,1280])){
 const page=await browser.newPage({viewport:{width,height:width===844?390:900},locale:'es-ES',serviceWorkers:'block'});let external=0;
 const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
 await page.clock.install({time:new Date('2026-12-28T08:00:00Z')});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderSessions,renderAttendance}=await import('/js/modules/training.js'),{renderPortalSchedule}=await import('/js/modules/portal.js'),{closeModal}=await import('/js/ui/components.js');
  const id=n=>'13000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),manager=id(2),group=id(3),otherGroup=id(4),pupil=id(5),member=id(6),sessionId=id(7),monitorActor=id(11),monitorOther=id(12);
  const records=[],standaloneRecords=[],standaloneCalls=[],calls=[],legacy=[],requests=new Map(),attendance=[],standaloneRequests=new Map(),groupData=[{id:group,nombre:'DEMO grupo',activo:true,monitor_nombre:'DEMO monitor'},{id:otherGroup,nombre:'DEMO otro grupo',activo:true}];
  const ordinary={id:id(8),club_id:club,grupo_id:group,fecha:'2026-12-28',hora_inicio:'14:00',hora_fin:'15:00',estado:'programada'};
  const series={id:id(9),grupo_id:group,activa:true,dias_semana:[1,3],hora_inicio:'17:00',hora_fin:'18:00'};
  const memberRow={id:member,club_id:club,perfil_id:pupil,estado:'activo',kombax_acceso_estado:'activo',nombre:'DEMO alumno',apellidos:'PRUEBA'};
  const unrelated={...ordinary,id:id(10),grupo_id:otherGroup,custom_plan_revision:1,custom_plan:{version:1,title:'DEMO NO VISIBLE',exercises:[{kind:'running',name:null,duration_min:null,rounds:null,reps:null,intensity:null}]}};
  let lose=true;
  const setup=(role,actor)=>{client.session={user:{id:actor},access_token:'DEMO'};state.session={id:actor,scope:'club',rol:role,active_club_role:role,club_id:club,club:{id:club,zona_horaria:'Europe/Madrid'}};};
  setup('direccion',manager);state.route='sessions';
  window.UW_CONFIG.release.backendCapabilities.customClasses20236=true;
  repos.groups.list=async()=>groupData;
  repos.sessions.list=async()=>[ordinary,...records];
  repos.sessions.series=async()=>[series];repos.sessions.reservations=async()=>[];
  repos.sessions.save=async p=>{legacy.push(['puntual',p]);};repos.sessions.saveSeries=async p=>{legacy.push(['semanal',p]);};
  backend.globalReadRpc=async(n,a)=>{
   if(a.p_club!==club||!['direccion','monitor'].includes(a.p_role))throw Error('DENIED');
   if(n==='kx_club_custom_standalone_monitors_v1')return [{id:monitorActor,name:'Monitor DEMO'},{id:monitorOther,name:'Otro monitor DEMO'}].filter(x=>a.p_role!=='monitor'||x.id===state.session.id);
   if(n==='kx_club_custom_standalone_list_v1')return standaloneRecords.filter(x=>x.fecha>=a.p_from&&x.fecha<=a.p_to&&(a.p_role!=='monitor'||x.monitor_id===state.session.id)).map(x=>({...x,can_edit:['programada','en_curso'].includes(x.estado)&&(a.p_role!=='monitor'||x.created_by===state.session.id&&x.monitor_id===state.session.id)}));
   throw Error('unexpected RPC '+n);
  };
  backend.globalWriteRpc=async(n,a,current)=>{
   if(n==='kx_club_custom_standalone_save_v1'){
    if(typeof current!=='function'||!current()||a.p_club!==club)throw Error('BAD CONTEXT');
    standaloneCalls.push(structuredClone(a));if(standaloneRequests.has(a.p_request))return standaloneRequests.get(a.p_request);
    const old=standaloneRecords.find(x=>x.id===a.p_session);
    if(a.p_role==='monitor'&&(a.p_monitor!==state.session.id||(old&&(old.created_by!==state.session.id||old.monitor_id!==state.session.id))))throw Error('DENIED');
    const r={id:old?.id||id(100+standaloneRecords.length),club_id:club,grupo_id:null,standalone:true,created_by:old?.created_by||state.session.id,fecha:a.p_date,hora_inicio:a.p_start,hora_fin:a.p_end,monitor_id:a.p_monitor,monitor_nombre:a.p_monitor===monitorActor?'Monitor DEMO':a.p_monitor===monitorOther?'Otro monitor DEMO':'',estado:a.p_status,observacion_general:a.p_observation,custom_plan:a.p_plan,custom_plan_revision:a.p_expected_revision+1,can_edit:true};
    if(old)standaloneRecords.splice(standaloneRecords.indexOf(old),1,r);else standaloneRecords.push(r);
    const result={...r,request_id:a.p_request,revision:r.custom_plan_revision};standaloneRequests.set(a.p_request,result);return result;
   }
   if(n!=='kx_club_custom_class_save_v1'||typeof current!=='function'||!current())throw Error('BAD CONTEXT');
   calls.push(structuredClone(a));if(requests.has(a.p_request))return requests.get(a.p_request);
   const row={...ordinary,id:sessionId,group_id:a.p_group,grupo_id:a.p_group,fecha:a.p_date,hora_inicio:a.p_start,hora_fin:a.p_end,estado:a.p_status,monitor_nombre:a.p_monitor,observacion_general:a.p_observation,codigo_acceso:a.p_code,custom_plan_revision:a.p_expected_revision+1,custom_plan:a.p_plan};
   records.splice(0,records.length,row);const result={id:sessionId,revision:row.custom_plan_revision,request_id:a.p_request,plan:a.p_plan};requests.set(a.p_request,result);
   if(lose){lose=false;throw Error('TEST TRANSPORT LOST');}return result;
  };
  backend.select=async(table,query)=>{if(table!=='sesiones_entrenamiento'||!query.includes('id=eq.'+sessionId)||!query.includes('club_id=eq.'+club))throw Error('unexpected readback');return records.slice();};
  repos.sessions.attendanceList=async()=>[ordinary,...records];repos.members.list=async()=>[memberRow];repos.members.enrollments=async()=>[{grupo_id:group,socio_id:member,activa:true}];repos.sessions.attendance=async()=>attendance.slice();repos.sessions.saveAttendance=async p=>attendance.push(p);
  repos.portal.visibleMembers=async()=>[memberRow];repos.portal.enrollments=repos.members.enrollments;repos.catalog.disciplines=async()=>[];repos.catalog.grades=async()=>[];repos.portal.sessions=async()=>[ordinary,...records,unrelated];repos.portal.schedules=async()=>[];repos.portal.reservations=async()=>[];
  window.qa={calls,records,legacy,attendance,standaloneRecords,standaloneCalls,sessionId,group,monitorActor,monitorOther,async noGroups(){groupData.splice(0);await renderSessions();},async role(role){closeModal();setup(role,role==='alumno'?pupil:role==='monitor'?monitorActor:manager);state.route='sessions';await renderSessions();},async attend(){closeModal();setup('monitor',manager);state.route='attendance';await renderAttendance(sessionId);},async member(){closeModal();setup('alumno',pupil);state.route='groups';await renderPortalSchedule();},async gate(value){window.UW_CONFIG.release.backendCapabilities.customClasses20236=value;closeModal();await renderSessions();}};
  await renderSessions();
 });
 await page.evaluate(()=>window.qa.gate(false));assert.equal(await page.locator('#new-custom-class').count(),0);
 await page.evaluate(()=>window.qa.gate(true));await page.locator('#new-class').click();
 assert.deepEqual(await page.locator('[name=frecuencia] option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean)),['puntual','semanal','personalizada']);
 await page.locator('[name=frecuencia]').selectOption('personalizada');
 let form=page.locator('#modal-layer #modal-form');await form.locator('[data-kx-exercise-row]').first().waitFor();
 const group=await page.evaluate(()=>window.qa.group);await form.locator('[name=grupo_id]').selectOption(group);await form.locator('[name=title]').fill('DEMO circuito personalizado');await form.locator('[name=hora_inicio]').fill('10:00');await form.locator('[name=hora_fin]').fill('11:00');
 await form.locator('[data-kx-exercise-row]').first().locator('[data-exercise-field=duration_min]').fill('8');
 await form.locator('[data-kx-add-exercise]').click();let row=form.locator('[data-kx-exercise-row]').nth(1);await row.locator('[data-exercise-field=kind]').selectOption('burpees');await row.locator('[data-exercise-field=rounds]').fill('3');await row.locator('[data-exercise-field=reps]').fill('12');
 await form.locator('[data-kx-add-exercise]').click();row=form.locator('[data-kx-exercise-row]').nth(2);await row.locator('[data-exercise-field=kind]').selectOption('running');await row.locator('[data-exercise-field=intensity]').selectOption('moderate');
 await form.locator('[data-kx-add-exercise]').click();row=form.locator('[data-kx-exercise-row]').nth(3);await row.locator('[data-exercise-field=kind]').selectOption('custom');assert.equal(await row.locator('[data-exercise-field=name]').isEnabled(),true);await row.locator('[data-exercise-field=name]').fill('DEMO movilidad');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2&&document.querySelector('#modal-layer .modal').scrollWidth<=document.querySelector('#modal-layer .modal').clientWidth+2));
 if(process.env.KX_CUSTOM_CLASS_CAPTURES&&[390,1280].includes(width)){fs.mkdirSync(process.env.KX_CUSTOM_CLASS_CAPTURES,{recursive:true});await page.evaluate(()=>{document.activeElement?.blur();const modal=document.querySelector('#modal-layer .modal');modal.scrollTop=0;modal.querySelector('form').scrollTop=0;});await page.screenshot({path:path.join(process.env.KX_CUSTOM_CLASS_CAPTURES,'custom-class-editor-'+width+'.png')});}

 await form.locator('#modal-submit').click();await page.getByText('El guardado no se ha podido confirmar.',{exact:false}).waitFor();assert.equal((await page.evaluate(()=>window.qa.records)).length,1);
 await form.locator('[name=title]').fill('DEMO no duplicar');await form.locator('#modal-submit').click();await page.getByText('Reintenta con los mismos datos,',{exact:false}).waitFor();assert.equal((await page.evaluate(()=>window.qa.calls)).length,1);
 await form.locator('[name=title]').fill('DEMO circuito personalizado');await form.locator('#modal-submit').click();await page.getByText('DEMO circuito personalizado',{exact:true}).waitFor();await form.waitFor({state:'detached'});
 let calls=await page.evaluate(()=>window.qa.calls);assert.equal(calls.length,2);assert.equal(calls[0].p_request,calls[1].p_request);assert.equal(calls[0].p_plan.exercises.length,4);assert.equal(calls[0].p_plan.exercises[1].reps,12);assert.equal(calls[0].p_plan.exercises[2].duration_min,null);
 await page.locator('[data-kx-custom-plan]').click();await page.locator('[data-kx-custom-plan-detail]').waitFor();assert.equal(await page.locator('[data-kx-custom-plan-detail] li').count(),4);if(process.env.KX_CUSTOM_CLASS_CAPTURES&&[390,1280].includes(width))await page.screenshot({path:path.join(process.env.KX_CUSTOM_CLASS_CAPTURES,'custom-class-plan-'+width+'.png')});await page.locator('#modal-close').click();
 await page.locator('[data-kx-custom-edit]').click();form=page.locator('#modal-form');await form.locator('[data-kx-exercise-row]').first().waitFor();assert.equal(await form.locator('[name=grupo_id]').isDisabled(),true);await form.locator('[data-kx-exercise-row]').nth(0).locator('[data-kx-remove-exercise]').click();await form.locator('#modal-submit').click();await form.waitFor({state:'detached'});
 calls=await page.evaluate(()=>window.qa.calls);assert.equal(calls[2].p_session,await page.evaluate(()=>window.qa.sessionId));assert.equal(calls[2].p_expected_revision,1);assert.equal((await page.evaluate(()=>window.qa.records))[0].custom_plan.exercises.length,3);
 await page.locator('#new-class').click();await page.locator('[name=frecuencia]').selectOption('semanal');assert.equal(await page.locator('.kx-class-days').isVisible(),true);await page.locator('[name=grupo_id]').selectOption(group);await page.locator('[name=hora_inicio]').fill('18:00');await page.locator('[name=d1]').check();await page.locator('#modal-submit').click();await page.locator('#modal-form').waitFor({state:'detached'});assert.equal((await page.evaluate(()=>window.qa.legacy))[0][0],'semanal');
 await page.locator('#new-class').click();await page.locator('[name=frecuencia]').selectOption('puntual');await page.locator('[name=grupo_id]').selectOption(group);await page.locator('[name=hora_inicio]').fill('19:00');await page.locator('#modal-submit').click();await page.locator('#modal-form').waitFor({state:'detached'});assert.equal((await page.evaluate(()=>window.qa.legacy))[1][0],'puntual');
 await page.evaluate(()=>window.qa.attend());await page.locator('#attendance-summary [data-kx-custom-plan]').click();await page.locator('[data-kx-custom-plan-detail]').waitFor();assert.equal(await page.locator('[data-kx-custom-plan-detail] li').count(),3);await page.locator('#modal-close').click();
 assert.equal(await page.locator('[data-att-member]').count(),1);assert.equal(await page.locator('[data-att-member] button[data-status]').count()>0,true);
 await page.evaluate(()=>window.qa.member());await page.locator('#main-view [data-kx-custom-plan]').first().waitFor();assert.equal(await page.getByText('DEMO NO VISIBLE',{exact:false}).count(),0);
 await page.locator('#main-view [data-kx-custom-plan]').first().click();await page.locator('[data-kx-custom-plan-detail]').waitFor();assert.equal(await page.locator('[data-kx-custom-plan-detail] li').count(),3);await page.locator('#modal-close').click();
 // Independent class with no group and no monitor by default.
 await page.evaluate(()=>window.qa.role('direccion'));await page.locator('#new-custom-class').click();form=page.locator('#modal-form');await form.locator('[data-kx-exercise-row]').first().waitFor();
 assert.equal(await form.locator('[name=grupo_id]').inputValue(),'');assert.equal(await form.locator('[name=grupo_id]').getAttribute('required'),null);assert.equal(await form.locator('[name=monitor_id]').inputValue(),'');assert.equal(await form.locator('[name=codigo_acceso]').isVisible(),false);
 await form.locator('[name=title]').fill('DEMO clase sin grupo');await form.locator('[name=hora_inicio]').fill('12:00');await form.locator('[name=hora_fin]').fill('12:45');
 if(process.env.KX_CUSTOM_CLASS_CAPTURES&&[390,1280].includes(width)){await page.locator('.toast').first().waitFor({state:'detached',timeout:12000});await page.evaluate(()=>{document.activeElement?.blur();document.querySelector('#modal-layer .modal').scrollTop=0;});await page.screenshot({path:path.join(process.env.KX_CUSTOM_CLASS_CAPTURES,'custom-standalone-editor-'+width+'.png')});}
 await form.locator('#modal-submit').click();await page.getByText('DEMO clase sin grupo',{exact:true}).waitFor();await form.waitFor({state:'detached'});assert.equal(await page.locator('[data-kx-class-confirmed]').count(),1);await page.locator('#new-custom-class').click();await page.locator('#modal-close').click();await page.locator('#modal-form').waitFor({state:'detached'});
 let independent=page.locator('[data-kx-standalone-row]').filter({hasText:'DEMO clase sin grupo'});assert.equal(await independent.count(),1);assert.match(await independent.innerText(),/Personalizada · sin grupo/);assert.match(await independent.innerText(),/Sin asignar/);
 if(process.env.KX_CUSTOM_CLASS_CAPTURES&&[390,1280].includes(width)){await page.locator('.toast').first().waitFor({state:'detached',timeout:12000});await independent.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(process.env.KX_CUSTOM_CLASS_CAPTURES,'custom-standalone-calendar-active-'+width+'.png')});}
 const stand=await page.evaluate(()=>window.qa.standaloneRecords);assert.equal(stand[0].grupo_id,null);assert.equal(stand[0].monitor_id,null);assert.equal((await page.evaluate(()=>window.qa.records)).length,1);
 await independent.locator('[data-kx-standalone-edit]').click();form=page.locator('#modal-form');assert.equal(await form.locator('[name=grupo_id]').isDisabled(),true);const monitorId=await page.evaluate(()=>window.qa.monitorActor);await form.locator('[name=monitor_id]').selectOption(monitorId);await form.locator('[name=hora_inicio]').fill('12:15');await form.locator('#modal-submit').click();await form.waitFor({state:'detached'});await independent.getByText('Monitor DEMO',{exact:true}).waitFor();assert.equal((await page.evaluate(()=>window.qa.standaloneRecords))[0].monitor_id,monitorId);
 // Monitor sees assigned manager-owned class but cannot edit it.
 await page.evaluate(()=>window.qa.role('monitor'));await independent.waitFor();assert.equal(await independent.locator('[data-kx-standalone-edit]').count(),0);
 await page.locator('#new-custom-class').click();form=page.locator('#modal-form');assert.equal(await form.locator('[name=grupo_id]').inputValue(),'');assert.equal(await form.locator('[name=monitor_id]').isDisabled(),true);await form.locator('[name=title]').fill('DEMO clase propia monitor');await form.locator('[name=hora_inicio]').fill('16:00');await form.locator('#modal-submit').click();await form.waitFor({state:'detached'});const mine=page.locator('[data-kx-standalone-row]').filter({hasText:'DEMO clase propia monitor'});await mine.waitFor();assert.equal(await mine.locator('[data-kx-standalone-edit]').count(),1);assert.equal((await page.evaluate(()=>window.qa.standaloneRecords))[1].monitor_id,monitorId);
 await page.evaluate(()=>window.qa.role('direccion'));await independent.locator('[data-kx-standalone-cancel]').click();await page.locator('#modal-submit').click();await independent.getByText('Cancelada',{exact:true}).waitFor();await page.locator('#modal-form').waitFor({state:'detached'});assert.equal(await page.locator('[data-kx-class-confirmed]').count(),1);
 if(process.env.KX_CUSTOM_CLASS_CAPTURES&&[390,1280].includes(width)){await page.locator('.toast').first().waitFor({state:'detached',timeout:12000});await independent.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(process.env.KX_CUSTOM_CLASS_CAPTURES,'custom-standalone-calendar-'+width+'.png')});}
 await page.evaluate(()=>window.qa.noGroups());await page.locator('#new-custom-class').click();form=page.locator('#modal-form');assert.equal(await form.locator('[name=grupo_id] option').count(),1);await form.locator('[name=title]').fill('DEMO sin grupos activos');await form.locator('[name=hora_inicio]').fill('19:00');await form.locator('#modal-submit').click();await form.waitFor({state:'detached'});await page.getByText('DEMO sin grupos activos',{exact:true}).waitFor();
 await page.evaluate(()=>window.qa.role('alumno'));assert.equal(await page.locator('#new-custom-class').count(),0);assert.equal(await page.locator('[data-kx-standalone-row]').count(),0);

 assert.equal(external,0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 console.log('PASS',width,'Clases actual route: gate, custom option, 4 exercises, optional fields, retry dedupe/readback, same-session edit, weekly regression, monitor attendance, authorized member view, standalone calendar/no group, monitor self, manager assign/cancel, normal/weekly retained, no external traffic');await page.close();
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
