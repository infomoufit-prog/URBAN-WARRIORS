const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height] of [[360,800],[390,844],[844,390],[1280,900]]){
  const page=await browser.newPage({viewport:{width,height},locale:'es-ES',serviceWorkers:'block'});let external=0,errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view" class="main-view"></main></body></html>'});
   const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
    const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),portal=await import('/js/modules/portal.js');
    const id=n=>'84000000-0000-4000-8000-'+String(n).padStart(12,'0'),C=id(1),X=id(2),P=id(3),D=id(4),G=id(5),D2=id(6),G2=id(7),F=id(8),FG=id(9),T=id(10);
    const set=(role='familia',club=C)=>{state.session={id:P,club_id:club,scope:'club',rol:role,active_club_role:role,nombre:'Tutor DEMO',apellidos:'Cuenta',email:'qa@example.invalid',telefono:'00000000'};state.selectSocio(null);};
    set();repos.portal.visibleMembers=async()=>[];repos.portal.enrollments=async()=>[];repos.portal.notifications=async()=>[];
    repos.catalog.disciplines=async()=>[{id:D,club_id:C,nombre:'Boxeo DEMO',activa:true},{id:D2,club_id:C,nombre:'Judo DEMO',activa:true},{id:F,club_id:X,nombre:'Otra entidad',activa:true}];
    repos.groups.list=async()=>[{id:G,club_id:C,disciplina_id:D,nombre:'Grupo A',activo:true},{id:G2,club_id:C,disciplina_id:D2,nombre:'Grupo B',activo:true},{id:FG,club_id:X,disciplina_id:D,nombre:'Otro club',activo:true}];
    repos.tariffs.list=async()=>[{id:T,club_id:C,nombre:'Tarifa DEMO',activa:true,importe:10}];
    const calls=[];repos.portal.requestMinor=async v=>{calls.push(v);return id(11);};
    window.qa={set,calls,portal,D,G,D2,G2,F,FG,T,C,X};await portal.renderPortalRequests();
  });
  const button=page.locator('#request-minor'),modal=page.locator('#modal-form');
  const open=async()=>{await button.click();await modal.waitFor();};
  const birth=new Date();birth.setUTCFullYear(birth.getUTCFullYear()-10);const age10=birth.toISOString().slice(0,10);birth.setUTCFullYear(birth.getUTCFullYear()-7);const age17=birth.toISOString().slice(0,10);
  const fill=async(dob=age10)=>{await modal.locator('[name=nombre]').fill('Menor DEMO');await modal.locator('[name=apellidos]').fill('Prueba');await modal.locator('[name=parentesco]').fill('Tutor');await modal.locator('[name=telefono]').fill('00000000');await modal.locator('[name=fecha_nacimiento]').fill(dob);};
  const submit=()=>page.locator('#modal-submit').click();
  await open();A.equal(await modal.locator('[name=fecha_nacimiento]').getAttribute('required'),'');A.equal(await modal.locator('[name=disciplina_id]').getAttribute('required'),null);A.equal(await modal.locator('[name=grupo_id]').getAttribute('required'),null);A.equal(await modal.locator('[name=grupo_id]').isDisabled(),true);
  A.equal(await modal.locator('[name=disciplina_id] option').count(),3);await fill();if(process.env.KX_PERSONAL_UX_CAPTURES)await page.screenshot({path:path.join(process.env.KX_PERSONAL_UX_CAPTURES,'family-basic-'+width+'.png')});
  await submit();await page.waitForFunction(()=>window.qa.calls.length===1);await modal.waitFor({state:'detached'});
  let v=(await page.evaluate(()=>window.qa.calls))[0];A.equal(v.disciplina_id,null);A.equal(v.grupo_id,null);A.equal(v.tarifa_id,null);A.equal(v.fecha_nacimiento,age10);A.equal(v.tutor_email,'qa@example.invalid');A.equal(v.tutor_nombre,'Tutor DEMO Cuenta');
  await open();await fill(age17);await submit();await page.locator('#modal-error').waitFor();A.match(await page.locator('#modal-error').innerText(),/menores de 16/);A.equal(await page.evaluate(()=>window.qa.calls.length),1);
  await modal.locator('[name=fecha_nacimiento]').fill(age10);const ids=await page.evaluate(()=>({D:qa.D,G:qa.G,D2:qa.D2,FG:qa.FG,G2:qa.G2,T:qa.T}));await modal.locator('[name=disciplina_id]').selectOption(ids.D);A.equal(await modal.locator('[name=grupo_id] option').count(),2);await modal.locator('[name=grupo_id]').selectOption(ids.G);await modal.locator('[name=disciplina_id]').selectOption(ids.D2);A.equal(await modal.locator('[name=grupo_id]').inputValue(),'');
  // Simulated tampered foreign group; UI revalidates exact club snapshot, API also enforces it.
  await page.evaluate(()=>{const e=document.querySelector('[name=grupo_id]');e.add(new Option('Foreign',qa.FG));e.value=qa.FG;});await submit();A.match(await page.locator('#modal-error').innerText(),/disponible en este club/);A.equal(await page.evaluate(()=>qa.calls.length),1);
  await modal.locator('[name=grupo_id]').selectOption(ids.G2);await submit();await page.waitForFunction(()=>window.qa.calls.length===2);await modal.waitFor({state:'detached'});v=(await page.evaluate(()=>window.qa.calls))[1];A.equal(v.disciplina_id,ids.D2);A.equal(v.grupo_id,ids.G2);
  await open();await fill();await page.evaluate(()=>qa.set('familia',qa.X));await submit();await page.locator('#modal-error').waitFor();A.equal(await page.evaluate(()=>qa.calls.length),2);await page.locator('#modal-cancel').click();await page.evaluate(()=>{qa.set('alumno');return qa.portal.renderPortalRequests()});A.equal(await button.count(),0);A.equal(external,0);A.deepEqual(errors,[]);
  console.log('PASS',width,'basic family request, optional assignment, required DOB <16, exact scope and no external traffic');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
