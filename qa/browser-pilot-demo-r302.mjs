import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5245';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-pilot-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9263','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9263/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Runtime.exceptionThrown'){console.error(JSON.stringify(m.params.exceptionDetails));}if(m.method==='Network.responseReceived'&&m.params.response.status>=400){console.error(m.params.response.status,m.params.response.url);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Runtime.enable');await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});

await dimensions(1366,800);await go('/');await exists('a[href="/altas.html"]');await noOverflow();await click('a[href="/altas.html"]');await exists('[data-op=future]');
await click('[data-op=future]');await click('[data-op=send]');await click('[data-op=open]');await click('[data-op=mismatch]');assert.match(await js("document.querySelector('#pilot-alta-status').textContent"),/no coincide/);
await click('[data-op=register]');await click('[data-op=associate]');await exists('[data-op=approve]');await click('[data-op=approve]');await exists('[data-op=reset]');
await click('[data-op=reset]');await click('[data-op=bound]');await click('[data-op=send]');await click('[data-op=open]');await click('[data-op=login]');await click('[data-op=associate]');await exists('[data-op=reset]');assert.equal(await js("Boolean(document.querySelector('[data-op=approve]'))"),false);
await go('/menu#group-messaging');await exists('#local-chat:not([hidden])');await exists('[data-message=m2]');await noOverflow();
await go('/pruebas?qa_workspace=1');await exists('#kx-qa-choose-space');await exists('#kx-qa-profile-picker');
await go('/pruebas?qa_clases=direccion');await exists('#main-view button');assert.match(await js("document.querySelector('#main-view').innerText"),/Clases/);
await go('/pruebas?qa_finanzas=direccion');await exists('.fv2-nav-board');
await go('/pruebas?qa_portada=1');await click('#gateway-marketplace');await wait(600);assert.match(await js("document.querySelector('body').innerText"),/Guantes de entrenamiento/);

await go('/carnets.html');await exists('[data-card-action=create]');await click('[data-card-action=create]');await exists('#pilot-public-clubs');
assert.match(await js("document.querySelector('.pilot-card-preview').innerText"),/Club Atlas.*Borrador privado/s);
const selectCard=(id,value)=>js("(()=>{const e=document.getElementById("+JSON.stringify(id)+");e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('change',{bubbles:true}));})()");
await selectCard('pilot-card-actor','federation');await click('[data-card-action=request]');
await selectCard('pilot-card-actor','ally');await click('[data-card-action=request]');
await selectCard('pilot-card-actor','athlete');await click('[data-card-action=accept][data-org=club]');assert.equal(await js("document.querySelector('#pilot-public-clubs').textContent"),'Ninguno visible');
await click('[data-card-action=share][data-org=club]');await click('[data-card-action=accept][data-org=ally]');await click('[data-card-action=share][data-org=ally]');assert.match(await js("document.querySelector('#pilot-public-clubs').textContent"),/Club Atlas, Club Horizonte/);
await selectCard('pilot-card-actor','federation');await selectCard('pilot-card-athlete','samira');assert.equal(await js("Boolean(document.querySelector('[data-card-action=create]'))"),false);await noOverflow();


await go('/qa/sport-organization-entry-qa.html');await exists('body[data-sport-qa-ready]');await click('#club-card');await exists('[data-org-roster] article button');assert.equal(await js("document.querySelectorAll('[data-org-roster] article').length"),1);
await click('[data-org-roster] article button');assert.equal(await js("sportQaTrace.some(t=>t.name==='kx_sport_card_propose_r287'&&t.args.p_kind==='club')"),true);
await click('#modal-close');await click('#athlete-inbox');await exists('[data-org-inbox] article button');
await click('[data-org-inbox] article button');await exists('[data-org-inbox] article button');assert.equal(await js("sportQaTrace.some(t=>t.name==='kx_sport_card_decide_r287'&&t.args.p_action==='accepted')"),true);
await js("sportQaProject()");assert.equal(await js("document.querySelector('#public-meta').textContent"),'');
await click('[data-org-inbox] article button');await js("sportQaProject()");assert.match(await js("document.querySelector('#public-meta').textContent"),/Club de prueba/);
await click('#modal-close');await click('#fed-card');await exists('[data-org-status]');assert.equal(await js("document.querySelectorAll('[data-org-roster] article').length"),0);

await dimensions(390,844,true);await go('/');await exists('a[href="/altas.html"]');await noOverflow();
assert.deepEqual(external,[]);console.log('PASS paquete estático protegido: alta nueva, ficha previa, otro correo rechazado, grupos, perfiles, clases, finanzas, portada y móvil; sin solicitudes externas.');
}finally{socket?.close();child.kill();}
