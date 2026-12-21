import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.KX_PLAYWRIGHT_MODULE).href);
const src=readFileSync(new URL('../web/js/modules/training.js',import.meta.url),'utf8');
const core=readFileSync(new URL('../web/js/core/tester-fixes-r337.js',import.meta.url),'utf8').replace(/export /g,'');
const section=src.slice(src.indexOf('export async function renderAttendance'),src.indexOf('export async function renderTracking')).replace('export async','async');
const css=readFileSync(new URL('../web/css/kombax-premium.css',import.meta.url),'utf8');
const browser=await chromium.launch({headless:true,...(process.env.KX_QA_CHROME?{executablePath:process.env.KX_QA_CHROME}:{})});
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:780}});
  await page.clock.install({time:new Date('2026-12-21T18:00:00Z')});
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;background:#090b0d"><main id="main-view" style="padding:12px"></main><div id="kx-usage-help-root"><div class="kx-assist-launcher-shell"><button class="kx-usage-help-launcher" aria-expanded="false">Assist</button></div></div></body>');
  await page.addStyleTag({content:css});
  await page.evaluate(({core,section})=>{
   const sessions=[{id:'far',grupo_id:'g',fecha:'2026-12-23',hora_inicio:'18:00',estado:'programada'},{id:'near',grupo_id:'g',fecha:'2026-12-22',hora_inicio:'18:00',estado:'programada'},{id:'past',grupo_id:'g',fecha:'2026-12-20',hora_inicio:'18:00',estado:'completada'}];
   const members=Array.from({length:24},(_,i)=>({id:'m'+i,nombre:'Alumno',apellidos:'Ejemplo '+i})),rows=[];
   const state={route:'attendance',session:{id:'qa',club_id:'club',rol:'direccion',zona_horaria:'Europe/Madrid'}};
   const repos={sessions:{list:async()=>sessions,attendance:async()=>rows.slice(),reservations:async()=>[],saveAttendance:async p=>{rows.push(p);window.lastSave=p;},checkin:async p=>{rows.push({...p,estado:'presente'});window.lastCheckin=p;}},groups:{list:async()=>[{id:'g',nombre:'Kickboxing',plazas:30}]},members:{list:async()=>members,enrollments:async()=>members.map(m=>({grupo_id:'g',socio_id:m.id,activa:true}))}};
   const t=k=>k.split('.').at(-1),has=()=>true,esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),dateFmt=s=>s,empty=s=>'<p>'+esc(s)+'</p>',pageHeader=s=>s,humanError=e=>e.message,toast=s=>{window.lastToast=s;},setError=e=>{throw e;},setMainHtml=s=>{window.renders=(window.renders||0)+1;document.querySelector('#main-view').innerHTML=s;window.scrollTo(0,0);},openForm=o=>{window.checkinForm=o;};
   window.renderTest=new Function('repos','state','t','has','esc','dateFmt','empty','pageHeader','humanError','toast','setError','setMainHtml','openForm',core+'\n'+section+'\nreturn renderAttendance;')(repos,state,t,has,esc,dateFmt,empty,pageHeader,humanError,toast,setError,setMainHtml,openForm);
  },{core,section});
  await page.evaluate(()=>window.renderTest());
  const select=page.locator('#attendance-session');assert.equal(await select.inputValue(),'near');
  await select.selectOption('far');
  const card=page.locator('[data-att-member="m18"]'),check=card.locator('[data-status="checkin"]'),just=card.locator('[data-status="ausencia_justificada"]');
  for(const s of ['presente','ausente','retraso','checkin'])assert.equal(await card.locator('[data-status="'+s+'"]').isDisabled(),true);
  assert.equal(await just.isDisabled(),false);
  assert.equal(await check.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(27, 32, 29)');
  assert.equal(await page.locator('.kx-assist-launcher-shell').evaluate(e=>getComputedStyle(e).display),'none');
  await just.scrollIntoViewIfNeeded();const before=await page.evaluate(()=>({y:scrollY,renders:window.renders,overflow:document.documentElement.scrollWidth>innerWidth}));assert.equal(before.overflow,false);
  await card.evaluate(e=>{window.oldCard=e;});await just.click();await page.waitForFunction(()=>window.lastToast==='saved');
  const after=await page.evaluate(()=>({y:scrollY,renders:window.renders,same:window.oldCard===document.querySelector('[data-att-member="m18"]'),save:window.lastSave}));
  assert.equal(after.y,before.y,'scroll must not change');assert.equal(after.renders,before.renders);assert.equal(after.same,true);assert.equal(after.save.sesion_id,'far');assert.equal(after.save.socio_id,'m18');assert.equal(await select.inputValue(),'far');assert.equal(await card.locator('[data-att-state]').getAttribute('data-state'),'ausencia_justificada');
  await select.selectOption('near');await select.selectOption('far');assert.equal(await card.locator('[data-att-state]').getAttribute('data-state'),'ausencia_justificada');
  await select.selectOption('past');assert.equal(await check.isDisabled(),false);await check.click();await page.evaluate(()=>window.checkinForm.onSubmit({metodo:'manual'}));assert.equal(await card.locator('[data-att-state]').getAttribute('data-state'),'presente');
  await page.close();
 }
 console.log('PASS attendance browser: mobile/desktop, real scroll and DOM preservation, future controls, persisted check-in');
}finally{await browser.close();}
