import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5224';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-workspace-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9233','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9233/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});await dimensions(1366,768);
 await go('/pruebas?qa_workspace_full=1');await exists('.kx-space-overview .kx-space-card');await noOverflow();
 const cards=await js('[...document.querySelectorAll(".kx-space-overview .kx-space-card")].map(x=>x.innerText.replace(/\\s+/g," ").trim())');assert.equal(cards.length,8);for(const n of ['Marca Demo','Club Demo','Federación Demo','Atleta Demo','Profesional Demo','Media Demo','Espectador Demo'])assert.ok(cards.some(s=>s.includes(n)),n);
 assert.equal(cards.filter(s=>s.includes('Club Demo')).length,2);assert.ok(cards.some(s=>/Familia|Tutor/.test(s)));assert.equal(await js('document.querySelectorAll(".kx-space-overview .kx-space-group").length'),4);
 assert.ok(!cards.some(s=>s.includes('Archivado')||s.includes('Cerrado')));await pic('KOMBAX_R283_01_Mi_Espacio_PC');
 await click('.kx-space-overview [data-space-tone="marca"]');await exists('.kx-managed-hub[data-profile-type="marca"]');await exists('.kx-space-switch');
 await click('.kx-space-switch');await exists('.modal .kx-space-card');await click('.modal .kx-space-card[data-space-tone="family"]');await exists('[data-qa-role="familia"]');
 await go('/pruebas?qa_workspace_full=1');await click('.kx-space-overview [data-space-tone="club"]');await exists('[data-qa-role="coordinacion"]');
 await go('/pruebas?qa_workspace_full=1');await click('[data-kx-space-discover]');await exists('#kx-discover-surface');await noOverflow();
 await dimensions(390,844,true);await go('/pruebas?qa_workspace_full=1');await exists('.kx-space-overview .kx-space-card');await noOverflow();await pic('KOMBAX_R283_02_Mi_Espacio_Movil');
 assert.deepEqual(external,[]);const result={status:'PASS',cards,checks:['marca','cambio a familia en mismo club','coordinación','directo a Descubrir','sin archivados ni cerrados','móvil sin desbordamiento'],external};await fs.writeFile('informes-tecnicos/KOMBAX_R283_MI_ESPACIO_QA.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{socket?.close();child.kill();}
