const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const root=path.resolve('web');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,430,768,844,1280]){
 const page=await browser.newPage({viewport:{width,height:width===844?390:900},locale:'es-ES',serviceWorkers:'block'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script><div id="arena"></div><div id="choice"></div>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js');const {setLocale}=await import('/js/i18n/index.js');setLocale('es',{persist:false});
  const {mountArena}=await import('/js/ui/arena-board.js');const {privateArenaPortraitProjection,mountArenaPortraitChoice}=await import('/js/core/arena-private-portrait-next.js');
  const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),event=id(2),r=id(3),other=id(4),grant=id(5),revision=id(6),staff=id(7),holder=id(8);
  const c=document.createElement('canvas');c.width=12;c.height=12;const cx=c.getContext('2d');cx.fillStyle='#ff4455';cx.fillRect(0,0,12,12);const photo=c.toDataURL('image/jpeg').split(',')[1];
  state.session={id:staff,club_id:club,rol:'direccion',scope:'club'};
  window.UW_CONFIG.release.backendCapabilities.arenaPrivatePortraitNext=false;
  const p=[{id:r,club_id:club,evento_id:event,socio_id:id(9),estado:'confirmado',externo:false,nombre:'DEMO Homónimo',photo:'https://invalid.example/private.jpg'},{id:other,club_id:club,evento_id:event,socio_id:null,estado:'confirmado',externo:true,nombre:'DEMO Homónimo',photo:photo}];
  const f=[{id:id(10),club_id:club,evento_id:event,estado:'en_curso',participante_a_id:r,participante_b_id:other,orden:1}];
  const q=window.qa={p,f,club,event,grant,revision,r,photo,staff,holder,state,calls:[],mode:'allow',valid:true,grantActive:false};
  const notice='Autorizo voluntariamente que mi foto deportiva privada ya guardada se muestre solo al equipo de gestión autorizado (dirección y secretaría) de este club en la Arena de este evento interno, hasta que finalice, venza el permiso o lo retire. No se publica ni se comparte con otros participantes, familias, clubes o redes. Puedo retirar este permiso sin afectar a mi inscripción.';
  const read=async(name,args,current)=>{q.calls.push({name,args});if(name==='kx_arena_portrait_choice_status_next')return{registration:r,version:'arena-internal-staff-portrait-v1',notice,active:q.grantActive,can_authorize:true,can_withdraw:q.grantActive,grant:q.grantActive?grant:null,revision,choice_revision:'a'.repeat(64)};if(name==='kx_arena_portrait_choice_next'){q.grantActive=args.p_authorize;return{registration:r,active:q.grantActive,grant:q.grantActive?grant:null};}
   if(q.mode==='hold')await new Promise(ok=>q.release=ok);
   if(q.mode==='malicious')return {club,event,rows:[{registration:r,grant,photo:'https://invalid.example/image.jpg'}]};
   if(q.mode==='cross')return {club,event:id(99),rows:[{registration:r,grant,photo}]};
   if(q.mode==='revoke')return {club,event,rows:[]};
   if(q.mode==='fail')throw Error('denied');
   return {club,event,rows:[{registration:r,grant,photo:args.p_known[r]===grant?null:photo}]};
  };
  q.start=()=>{q.projection?.dispose();q.handle?.dispose();const host=document.querySelector('#arena');q.projection=privateArenaPortraitProjection({host,club,event,isCurrent:()=>q.valid,read});q.handle=mountArena(host,{title:'DEMO interno',privateEvent:true,eventId:event,isCurrent:()=>q.valid,interval:60000,photoUrl:q.projection.photoUrl,load:()=>q.projection.project(f,p)});};
  q.start();
  q.mountChoice=()=>mountArenaPortraitChoice(document.querySelector('#choice'),{club,event,registration:r,isCurrent:()=>q.valid,read});
 });
 await page.waitForSelector('.arena-bout');A.equal(await page.locator('.arena-side img').count(),0);A.equal(await page.evaluate(()=>qa.calls.length),0);
 await page.evaluate(()=>{window.UW_CONFIG.release.backendCapabilities.arenaPrivatePortraitNext=true;});
 await page.getByRole('button',{name:'Actualizar',exact:true}).click();
 await page.waitForSelector('.arena-side.red img');A.equal(await page.locator('.arena-side.blue img').count(),0);
 A.ok((await page.locator('.arena-side.red img').getAttribute('src')).startsWith('data:image/jpeg;base64,'));
 A.deepEqual(await page.evaluate(()=>qa.calls[0].args.p_registrations),[await page.evaluate(()=>qa.r)]);
 await page.getByRole('button',{name:'Actualizar',exact:true}).click();
 await page.waitForFunction(()=>qa.calls.length===2);A.deepEqual(await page.evaluate(()=>qa.calls[1].args.p_known),{[await page.evaluate(()=>qa.r)]:await page.evaluate(()=>qa.grant)});
 A.ok(await page.evaluate(()=>!Object.values(localStorage).some(x=>x.includes(qa.photo))&&!Object.values(sessionStorage).some(x=>x.includes(qa.photo))));
 for(const mode of ['malicious','cross','fail','revoke']){
  await page.evaluate(mode=>{qa.mode=mode;},mode);await page.getByRole('button',{name:'Actualizar',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.arena-side img').length===0);
  await page.evaluate(()=>{qa.mode='allow';});await page.getByRole('button',{name:'Actualizar',exact:true}).click();await page.waitForSelector('.arena-side.red img');
 }
 // Pending request spanning lease: expired bytes disappear and late metadata cannot restore.
 if(width===390){
  await page.evaluate(()=>{qa.mode='hold'});await page.getByRole('button',{name:'Actualizar',exact:true}).click();await page.waitForFunction(()=>typeof qa.release==='function');
  await page.waitForFunction(()=>document.querySelectorAll('.arena-side img').length===0,{},{timeout:14000});
  await page.evaluate(()=>{qa.mode='allow';qa.release();});await page.waitForTimeout(100);A.equal(await page.locator('.arena-side img').count(),0);
  await page.getByRole('button',{name:'Actualizar',exact:true}).click();await page.waitForSelector('.arena-side.red img');
 }
 // Explicit invalidation and context race, even with synthetic mock returning old data:
 await page.evaluate(()=>{qa.mode='hold';delete qa.release;});await page.getByRole('button',{name:'Actualizar',exact:true}).click();await page.waitForFunction(()=>typeof qa.release==='function');
 await page.evaluate(()=>{qa.valid=false;window.dispatchEvent(new Event('kx-workspace-identity-changed'));qa.release();});
 A.equal(await page.locator('.arena-side img').count(),0);A.equal(await page.locator('.arena-bout').count(),0);
 await page.evaluate(()=>{qa.projection.dispose();qa.valid=true;qa.mode='allow';qa.state.session={id:qa.holder,club_id:qa.club,rol:'familia',scope:'club'};qa.start();qa.choice=qa.mountChoice();});
 await page.waitForSelector('.arena-bout');A.equal(await page.locator('.arena-side img').count(),0);A.equal(await page.locator('#choice button').count(),0);
 await page.evaluate(()=>{qa.state.session={id:qa.holder,club_id:qa.club,rol:'alumno',scope:'club'};qa.choice.dispose();qa.choice=qa.mountChoice();});
 const choose=page.locator('#choice');await choose.getByText('Foto en Arena privada',{exact:true}).waitFor();A.match(await choose.innerText(),/dirección y secretaría/);
 const auth=choose.getByRole('button',{name:'Autorizar en este evento',exact:true});A.equal(await auth.isDisabled(),true);
 await choose.getByRole('checkbox').check();await auth.click();await choose.getByText('Autorización vigente',{exact:true}).waitFor();
 const write=await page.evaluate(()=>qa.calls.filter(x=>x.name==='kx_arena_portrait_choice_next').at(-1).args);A.equal(write.p_authorize,true);A.equal(write.p_confirm,true);A.equal(write.p_registration,await page.evaluate(()=>qa.r));
 // Disabled new grant with withdrawals still allowed.
 await page.evaluate(()=>{window.UW_CONFIG.release.backendCapabilities.arenaPrivatePortraitNext=false;window.UW_CONFIG.release.backendCapabilities.arenaPrivatePortraitWithdrawalsNext=true;qa.choice.dispose();qa.choice=qa.mountChoice();});
 await choose.getByRole('button',{name:'Retirar autorización'}).waitFor();A.equal(await choose.getByRole('button',{name:'Autorizar en este evento'}).count(),0);
 await choose.getByRole('checkbox').check();await choose.getByRole('button',{name:'Retirar autorización'}).click();await choose.getByText('Sin autorización vigente',{exact:true}).waitFor();
 A.equal(await page.evaluate(()=>qa.grantActive),false);
 A.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));A.deepEqual(external,[]);A.deepEqual(errors,[]);
 await page.evaluate(()=>{qa.choice.dispose();qa.projection.dispose();qa.handle.dispose();});await page.close();
 console.log('PASS',width,'private actual browser Arena, gate, exact registration rather than homonym, malicious/cross/failed/revoked responses, stale context, optional holder and withdrawal, no cache/external traffic');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
