import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5233';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-clases-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9251','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let socket, id=0; const pending=new Map(), external=[];
async function json(url){for(let i=0;i<60;i++){try{return await (await fetch(url)).json();}catch{await wait(150);}}throw new Error('No abrió Edge QA');}
const run=(method,params={})=>new Promise((resolve,reject)=>{const call=++id;const endpoint=socket;const timer=setTimeout(()=>{pending.delete(call);reject(new Error('Timeout '+method));},8000);pending.set(call,m=>{clearTimeout(timer);m.error?reject(new Error(JSON.stringify(m.error))):resolve(m.result);});endpoint.send(JSON.stringify({id:call,method,params}));});
const js=async expression=>{const out=await run('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(out.exceptionDetails)throw new Error(JSON.stringify(out.exceptionDetails));return out.result.value;};
const el=selector=>'document.querySelector('+JSON.stringify(selector)+')';
async function exists(s){for(let n=0;n<45;n++){if(await js('Boolean('+el(s)+')').catch(()=>false))return;await wait(125);}throw new Error('Falta '+s+' '+await js('document.body.innerText.slice(0,480)').catch(()=>''));}
async function go(p){await run('Page.navigate',{url:base+p});await wait(600);}
async function click(s){await exists(s);await js(el(s)+'.click()');}
async function pic(name){const {data}=await run('Page.captureScreenshot',{format:'jpeg',quality:80,fromSurface:true});await fs.writeFile('informes-tecnicos/'+name+'.jpg',Buffer.from(data,'base64'));}
async function dimensions(w,h,m=false){await run('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:m,screenWidth:w,screenHeight:h});}
async function noOverflow(){assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true);}


try{
 const tabs=await json('http://127.0.0.1:9251/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 const set=async(name,value)=>js('(()=>{const e=document.getElementById('+JSON.stringify('f-'+name)+');e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event("change",{bubbles:true}));})()');
 const confirm=()=>js('document.querySelector("#modal-form").requestSubmit()');
 for(const [w,h] of [[1366,768],[390,844]]){
   await dimensions(w,h,w<700);
   await go('/pruebas?qa_clases=direccion');await click('#new-class');await exists('#f-frecuencia');await noOverflow();
   assert.equal(await js('document.querySelector("#f-grupo_id").value'),'group-fixture');
   assert.equal(await js('document.querySelector(".kx-class-days").hidden'),true);
   await set('hora_inicio','18:00');await set('hora_fin','17:00');await confirm();
   assert.equal(await js('kxClassWrites.length'),0);
   assert.match(await js('document.querySelector("#modal-error").textContent'),/posterior/);
   await set('hora_fin','19:00');await confirm();await wait(400);
   const one=await js('kxClassWrites[0]');assert.equal(one.mode,'single');assert.equal(one.hora_inicio,'18:00');assert.equal(one.monitor_nombre,'Alex Demo');assert.equal(one.estado,'programada');
   await click('#new-class');await set('frecuencia','semanal');await noOverflow();
   assert.equal(await js('document.querySelector(".kx-class-days").hidden'),false);
   await set('inicio','2026-12-21');await set('hora_inicio','18:30');await confirm();
   assert.equal(await js('kxClassWrites.length'),1);
   assert.match(await js('document.querySelector("#modal-error").textContent'),/Selecciona/);
   await click('#f-d1');await click('#f-d3');await set('fecha_fin','2026-12-20');await confirm();
   assert.match(await js('document.querySelector("#modal-error").textContent'),/anterior/);
   await set('fecha_fin','2027-01-31');await confirm();await wait(400);
   const weekly=await js('kxClassWrites[1]');assert.equal(weekly.mode,'weekly');assert.deepEqual(weekly.dias_semana,[1,3]);assert.equal(weekly.hora_inicio,'18:30');assert.equal(weekly.sala,'Sala Demo');
   console.log(w,h,'puntual, semanal, días y fechas válidos: PASS');
 }
 await go('/pruebas?qa_clases=familia');await exists('h1');assert.equal(await js('Boolean(document.querySelector("#new-class"))'),false);
 await go('/pruebas?qa_clases=sin-grupos');await click('#new-class');assert.equal(await js('Boolean(document.querySelector("#modal-form"))'),false);
 assert.match(await js('document.querySelector(".toast").textContent'),/grupo/);
 assert.deepEqual(external,[]);
 console.log('Permisos y estado sin grupo: PASS');
}finally{socket?.close();child.kill();}
