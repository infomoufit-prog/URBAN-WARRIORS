const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const width of [360,390,430,844,768,1280]){
 const page=await browser.newPage({viewport:{width,height:width===844?390:900},locale:'es-ES',serviceWorkers:'block'});let external=0;
 const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
 const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{setAppHtml,closeModal}=await import('/js/ui/components.js'),{renderClubFederationAdmin}=await import('/js/modules/federation-licenses.js');
 const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const clubId=id(1),actor=id(2),socio=id(3),draftId=id(4),rows=Array.from({length:13},(_,i)=>({id:id(20+i),display_name:'DEMO menor '+i,eligibility:'minor',status:'none',can_propose:false}));
 const writes=[];let linked=false,verified=false,grant=false,existing=false,draftName=null,unconfirmed=false,forcedError=false;
 client.session={user:{id:actor},access_token:'DEMO-only'};
 state.session={id:actor,scope:'club',rol:'direccion',club_id:clubId,club:{id:clubId,nombre:'DEMO Urban-shaped'}};
 window.UW_CONFIG.release.backendCapabilities.clubFighterDelegation20220=true;
 repos.federationLicenses.clubContext=async()=>({relationships:[],licenses:[],members:[]});repos.federationLicenses.directory=async()=>[];
 backend.globalReadRpc=async(n,a)=>{
  if(n==='kx_club_fighter_roster_v1')return [{id:socio,display_name:'DEMO mayor sin cuenta',eligibility:linked?(verified?'eligible':'competitor_required'):'link_required',publication_ready:linked&&verified,status:existing?'requested':'none',draft_id:existing?draftId:null,can_edit:existing,can_propose:!existing,proposed_name:unconfirmed?null:draftName},...rows].filter(x=>!String(a?.p_query||'').trim()||x.display_name.toLowerCase().includes(String(a.p_query).toLowerCase()));
  if(n==='kx_club_fighter_manager_grant_v1')return {active:grant,eligible:linked,ready:verified,id:id(5),revision:1,name:'DEMO mayor',level:'amateur',disciplines:['Boxeo']};
  if(n==='kx_club_fighter_documents_v1')return [{id:id(6),kind:'autorizacion',date:'2026-12-28'}];return [];
 };
 backend.globalWriteRpc=async(n,a,current)=>{assertScope(current);writes.push({n,a});if(forcedError)throw Error('DRAFT_LINK_CHANGED · data not for display');if(n==='kx_club_fighter_prepare_v1'){existing=true;draftName=a.p_name;return draftId;}if(n==='kx_club_fighter_publish_v1')return {published:true};return false;};
 function assertScope(current){if(typeof current!=='function'||!current())throw Error('MISMATCH');}
 window.qa={writes,linked(){linked=true;},verified(){verified=true;},authorize(){grant=true;},setUnconfirmed(x){unconfirmed=x;},setError(x){forcedError=x;},async open(){closeModal();setAppHtml('<main id="main-view"></main>');await renderClubFederationAdmin(clubId,{onBack:()=>{}});}};
 await window.qa.open();
 });
 const route=()=>page.locator('#kx-club-new-sport-card');
 await route().click();
 let adult=page.locator('[data-fighter-roster] article').filter({hasText:'DEMO mayor sin cuenta'});
 await adult.waitFor();assert.equal(await page.locator('[data-fighter-roster] article').count(),14);assert.equal(await page.locator('[data-fighter-publication]').count(),0);
 assert.equal(await page.getByText('No es una ficha pública para menores.',{exact:false}).count(),13);
 await adult.locator('input').fill('DEMO deportivo');await adult.getByRole('button',{name:'Preparar propuesta privada'}).click();await page.getByText('Borrador privado guardado y comprobado. No se ha publicado.').waitFor();
 assert.equal((await page.evaluate(()=>window.qa.writes)).length,1);assert.equal(await page.locator('[data-fighter-publication]').count(),0);
 await adult.getByRole('button',{name:'Ir a Alumnos para vincular'}).click();await page.waitForFunction(()=>location.hash==='#members');assert.equal((await page.evaluate(()=>window.qa.writes)).length,1);
 await page.evaluate(async()=>{window.qa.linked();await window.qa.open();});await route().click();adult=page.locator('[data-fighter-roster] article').filter({hasText:'DEMO mayor sin cuenta'});
 await adult.getByRole('button',{name:'Guardar cambios'}).waitFor();await adult.locator('input').fill('DEMO editado post vínculo');await adult.getByRole('button',{name:'Guardar cambios'}).click();await page.getByText('Borrador privado guardado y comprobado. No se ha publicado.').waitFor();
 const after=await page.evaluate(()=>window.qa.writes);assert.equal(after.length,2);assert.equal(after[0].a.p_socio,after[1].a.p_socio);
 await adult.getByRole('button',{name:'Revisar requisitos de publicación'}).click();await page.getByText('El titular debe tener una única identidad Competidor pública, activa y verificada.',{exact:false}).waitFor();assert.equal(await page.locator('#modal-form').count(),0);
 await page.evaluate(async()=>{window.qa.setUnconfirmed(true);await window.qa.open();});await route().click();adult=page.locator('[data-fighter-roster] article').filter({hasText:'DEMO mayor sin cuenta'});
 await adult.locator('input').fill('DEMO no confirmado');await adult.getByRole('button',{name:'Guardar cambios'}).click();await page.getByText('El guardado no se ha podido confirmar.',{exact:false}).waitFor();
 await page.evaluate(async()=>{window.qa.setUnconfirmed(false);window.qa.setError(true);await window.qa.open();});await route().click();adult=page.locator('[data-fighter-roster] article').filter({hasText:'DEMO mayor sin cuenta'});
 await adult.getByRole('button',{name:'Guardar cambios'}).click();await page.getByText('La vinculación de este borrador ha cambiado.',{exact:false}).waitFor();assert.equal(await page.getByText('data not for display',{exact:false}).count(),0);
 await page.evaluate(async()=>{window.qa.setError(false);window.qa.verified();window.qa.authorize();await window.qa.open();});await route().click();await page.locator('[data-fighter-publication]').click();await page.locator('#modal-form').waitFor();
 assert.equal(await page.locator('#modal-form [name=confirm]').count(),0,'existing valid grant does not ask again');
 assert.equal(await page.locator('#modal-form #modal-submit').textContent(),'Guardar y publicar en Descubrir');
 assert.equal((await page.evaluate(()=>window.qa.writes)).filter(x=>x.n==='kx_club_fighter_publish_v1').length,0,'opening form never publishes');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.equal(external,0);
 console.log('PASS',width,'Mi Club > Federaciones actual entry: 13 minors blocked, unlinked adult private saved/read back, canonical link path, same student edit, clear verification block, unconfirmed state, sanitized error, existing grant no repeat, no publication');await page.close();
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
