import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5244';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-menu-grupos-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9262','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9262/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Runtime.exceptionThrown'){console.error(JSON.stringify(m.params.exceptionDetails));}if(m.method==='Network.responseReceived'&&m.params.response.status>=400){console.error(m.params.response.status,m.params.response.url);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Runtime.enable');await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});

await dimensions(1366,800);await go('/menu');await exists('#local-title');await exists('#sidebar [data-nav=discover].kx-directory-shortcut');
assert.match(await js("document.querySelector('#local-title').textContent"),/Mi espacio/);await exists('#local-profile-shortcut:not([hidden])');
assert.equal(await js("Boolean(document.querySelector('.nav-global [data-nav=group-messaging]'))"),false);
assert.deepEqual(await js("[...document.querySelector('.nav-global').children].map(x=>x.dataset.nav||x.dataset.productNav)"),['profile','social','events','showcase','discover']);
assert.equal(await js("document.querySelector('#club-nav-accordion').nextElementSibling.id"),'kx-resources-nav');
await click('#local-profile-shortcut');await exists('#kg-heading');assert.equal(await js("document.querySelector('#local-chat').hidden"),false);
await exists('.kg-hero-visual');assert.equal(await js("document.querySelector('.kg-hero-visual').naturalWidth"),650);await noOverflow();await click('#menu-btn');await wait(400);assert.ok(await js("document.querySelector('#sidebar').getBoundingClientRect().right>0"));await pic('KOMBAX_R301_MENU_GRUPOS');
await click('#sidebar [data-nav=social]');await exists('#sidebar [data-nav=social][aria-current=page]');assert.equal(await js("document.querySelector('#local-chat').hidden"),true);
await dimensions(390,844,true);await go('/menu');await exists('#menu-btn');await click('#menu-btn');await exists('#menu-btn[aria-expanded=true]');
await wait(400);assert.ok(await js("document.querySelector('#sidebar [data-nav=social]').getBoundingClientRect().right>0"));
await click('#sidebar [data-nav=profile]');await exists('#menu-btn[aria-expanded=false]');await click('#local-profile-shortcut');await exists('[data-group=general]');await noOverflow();await click('[data-group=general]');await exists('.kg-mobile-thread');await noOverflow();
await go('/menu#group-messaging');await exists('#local-chat:not([hidden])');assert.equal(await js("document.querySelector('#local-chat').hidden"),false);
await dimensions(1366,800);
for(const [id,entry,headline,mayWrite] of [
 ['member','Chat de mi clase','Equipo Atlas',true],['family','Avisos para familias','Muay Thai',false],['professional','Chat de mi equipo','Equipo de trabajo',true],['brand','Chat del equipo de marca','Equipo de marca',true],['event','Coordinación del evento','Organización del Open',true],['federation','Avisos a clubes afiliados','Clubes afiliados',true]]){
 await go('/menu?context='+id);
 await exists('#local-profile-shortcut:not([hidden])');
 assert.match(await js("document.querySelector('#local-profile-shortcut').textContent"),new RegExp(entry,'i'));
 await click('#local-profile-shortcut');await exists('#local-chat:not([hidden])');
 assert.match(await js("document.querySelector('#kg-heading').textContent"),new RegExp(headline,'i'));
 assert.equal(await js("Boolean(document.querySelector('.kg-compose'))"),mayWrite);
 if(id==='family')assert.equal(await js("Boolean(document.querySelector('[data-group=general]'))"),false);
 await noOverflow();
}
assert.deepEqual(external,[]);console.log('PASS menú Kombax: entradas ordenadas, Recursos al pie, acceso contextual a grupos, perfiles y móvil. Sin red externa.');
}finally{socket?.close();child.kill();}
