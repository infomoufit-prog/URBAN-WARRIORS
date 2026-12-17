import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5243';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-grupos-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9261','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9261/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Page.addScriptToEvaluateOnNewDocument',{source:`window.qaAlarm={tones:0,vibrations:0};Object.defineProperty(navigator,'vibrate',{value:()=>{qaAlarm.vibrations++;return true;},configurable:true});window.AudioContext=class{state='running';currentTime=1;destination={};createOscillator(){return {frequency:{},connect(){},disconnect(){},start(){qaAlarm.tones++;},stop(){}}}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}}`});
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});

await dimensions(1366,768); await go('/qa/grupos-r299.html');
await click('[data-action=details]');await click('[data-action=alert-settings]');
await exists('[data-alert-mode=sound][aria-checked=false]');await exists('[data-alert-mode=vibration][aria-checked=false]');
await click('[data-alert-mode=sound]');await click('[data-action=test-group-alert]');
assert.deepEqual(await js('window.qaAlarm'),{tones:2,vibrations:0});
await click('[data-alert-mode=sound]');await click('[data-alert-mode=vibration]');await click('[data-action=test-group-alert]');
assert.deepEqual(await js('window.qaAlarm'),{tones:2,vibrations:1});
await click('[data-action=mute]');await click('[data-action=details]');await click('[data-action=alert-settings]');await click('[data-action=test-group-alert]');
assert.deepEqual(await js('window.qaAlarm'),{tones:2,vibrations:1});
await click('[data-action=mute]');await click('[data-group=muay]');await click('[data-action=details]');await click('[data-action=alert-settings]');await exists('[data-alert-mode=vibration][aria-checked=false]');await click('[data-action=dismiss]');
await go('/qa/grupos-r299.html');
await exists('[data-message="m2"]');await noOverflow();
await exists('.kg-hero-visual');assert.equal(await js("document.querySelector('.kg-hero-visual').naturalWidth"),650);
assert.match(await js("document.querySelector('.kg-hero-summary').textContent"),/coordina clases y organiza eventos/);
const count=()=>js("Number(document.querySelector('[data-bell-count]').textContent)");
assert.equal(await count(),6);
assert.equal(await js("document.querySelector('[data-group=general] .kg-unread').textContent"),'2');
await click('[data-action=bell]');await exists('[data-inbox=m4][data-unread=true]');
await click('[data-inbox=m4]');await exists('[data-message=m4].kg-highlight');assert.equal(await count(),5);
await click('[data-action=details]');await click('[data-action=mute]');await click('[data-action=bell]');
assert.equal(await js("Boolean(document.querySelector('[data-inbox=m4]'))"),false);await click('[data-action=dismiss]');
await go('/qa/grupos-r299.html');assert.equal(await js("document.querySelector('.kg-compose').getBoundingClientRect().bottom<=innerHeight"),true);await pic('KOMBAX_R299_GRUPOS_ESCRITORIO');
await click('[data-like=m2]');await exists('[data-like=m2][aria-pressed=true]');
await click('[data-reply=m2]');await exists('[data-action=clear-reply]');
await js("document.querySelector('#kg-draft').value='Gracias, me apunto';document.querySelector('#kg-draft').dispatchEvent(new Event('input',{bubbles:true}))");
await click('.kg-compose [type=submit]');await exists('.kg-own .kg-quote');assert.match(await js("document.querySelector('.kg-own').innerText"),/Gracias, me apunto/);
await click('[data-action=attach]');await click('[data-attach-card=product]');await click('.kg-compose [type=submit]');await exists('.kg-own [data-card=product]');

await click('[data-action=attach]');await click('[data-action=file]');
await js("(()=>{const t=new DataTransfer();t.items.add(new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0))],'demo.png',{type:'image/png'}));const i=document.querySelector('#kg-file');i.files=t.files;i.dispatchEvent(new Event('change',{bubbles:true}));})()");
await click('.kg-compose [type=submit]');await exists('.kg-own img[src^="blob:"]');
await click('[data-action=search]');await js("document.querySelector('#kg-search').value='Gracias';document.querySelector('#kg-search').dispatchEvent(new Event('input',{bubbles:true}))");assert.equal(await js("document.querySelectorAll('[data-message]').length"),1);await click('[data-action=search]');
await click('.kg-own [data-options]');await click('[data-edit]');await js("document.querySelector('#kg-edit-text').value='Gracias, confirmado'");await click('#kg-edit button.kg-send');assert.match(await js("document.querySelector('.kg-own').innerText"),/confirmado/);
await click('.kg-own:last-of-type [data-options]');await click('[data-remove]');await click('[data-confirm-remove]');assert.equal(await js("document.querySelectorAll('.kg-own').length"),2);
await click('[data-options=m2]');await click('[data-report=m2]');await click('#kg-report button');assert.match(await js("document.querySelector('#groups-status').textContent"),/Denuncia registrada/);
await click('[data-options=m2]');await click('[data-block=m2]');await click('[data-confirm-block=m2]');assert.equal(await js("Boolean(document.querySelector('[data-message=m2]'))"),false);assert.equal(await js("Boolean(document.querySelector('.kg-own .kg-quote'))"),false);
await click('[data-action=bell]');await click('[data-inbox=m3]');await exists('[data-message=m3].kg-highlight');assert.equal(await count(),4);
 
await click('[data-action=details]');await click('[data-action=mute]');assert.match(await js("document.querySelector('#groups-status').textContent"),/silenciado/);
await js("document.querySelector('#kg-scope').value='event';document.querySelector('#kg-scope').dispatchEvent(new Event('change',{bubbles:true}))");await click('[data-group=inscritos]');await click('[data-action=details]');await click('[data-action=archive]');await click('[data-action=confirm-archive]');await exists('.kg-readonly');
await click('[data-action=create]');await js("document.querySelector('#kg-name').value='Voluntariado'");await click('#kg-create button');assert.match(await js("document.querySelector('#kg-heading').textContent"),/Voluntariado/);
await go('/qa/grupos-r299.html?role=member');await click('[data-tab=notice]');await exists('.kg-readonly');assert.equal(await js("Boolean(document.querySelector('.kg-compose'))"),false);
for(const [w,h] of [[390,844],[320,640]]){await dimensions(w,h,true);await go('/qa/grupos-r299.html'); await exists('[data-group=general]');await noOverflow();await click('[data-group=general]');await exists('.kg-mobile-thread');await noOverflow();assert.equal(await js("getComputedStyle(document.querySelector('.kg-back')).display"),'grid');if(w===390)await pic('KOMBAX_R299_GRUPOS_MOVIL');await click('[data-action=back]');await exists('.kg-work:not(.kg-mobile-thread)');}
assert.deepEqual(external,[]);console.log('PASS Edge 1366/390/320: lectura, respuesta, reacción, tarjeta, denuncia, bloqueo, campana, silencio, archivo, grupo, permisos, sin solicitudes externas.');
}finally{socket?.close();child.kill();}
