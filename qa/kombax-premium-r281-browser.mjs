import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5219';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-r281-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9228','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9228/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 await dimensions(1366,768);await go('/');await exists('#gateway-fight-directory');await noOverflow();assert.equal(await js('document.querySelectorAll(".gateway-paths .gateway-path").length>=2 || document.querySelector(".gateway-paths").children.length>=2'),true);await pic('KOMBAX_R281_01_Portada_PC');await click('#gateway-fight-directory');await exists('#demo:not([hidden])');await exists('#cards .d-card'); await noOverflow();
 await go('/pruebas?qa_home=1');await exists('.kx-home-discover-shortcut');await noOverflow();await click('.kx-home-discover-shortcut');await exists('#kx-discover-surface');assert.equal(await js('document.querySelectorAll(".kx-discover-choice").length'),2);let lens=await js('[...document.querySelectorAll(".kx-discover-choice")].map(e=>[e.offsetWidth,e.offsetHeight])');assert.ok(Math.abs(lens[0][0]-lens[1][0])<=1&&lens[0][1]===lens[1][1]);await noOverflow();const photo=await js('({src:document.querySelector(".kx-brand-hero-photo").getAttribute("src"),width:document.querySelector(".kx-brand-hero-photo").naturalWidth})');assert.ok(photo.width>0&&photo.src.includes('hero-discover-r281.webp'));await pic('KOMBAX_R281_02_Descubrir_PC');
 await click('.kx-discover-choice[value="catalog"]');await exists('[data-sport-find]');assert.ok((await js('document.querySelector("#kx-discover-page").innerText')).toLowerCase().includes('directorio'));
 await go('/pruebas?qa_club=1');await exists('.kx-club-quick');await noOverflow();assert.deepEqual(await js('[...document.querySelectorAll("[data-kx-club-shortcut]")].map(e=>e.dataset.kxClubShortcut)'),['enrollments','groups','sessions','finance']);assert.ok(await js(el(".kx-club-quick")+".getBoundingClientRect().bottom<=innerHeight"));await pic('KOMBAX_R281_08_Club_Cobros_PC');
 await click('[data-kx-quick-spaces]');await exists('[data-workspace-request]');await go('/pruebas?qa_club=1');await click('#sidebar [data-nav="discover"]');await exists('#kx-discover-surface');
 await go('/pruebas?qa_club=1&role=monitor');await exists('.kx-club-quick');assert.equal(await js('Boolean(document.querySelector("[data-kx-club-shortcut=enrollments]"))'),false);
 await go('/pruebas?qa_club=1&role=direccion'); await exists('[data-kx-club-shortcut="create-charge"]'); await click('[data-kx-club-shortcut="create-charge"]'); await exists('#wiz .fv2-step'); assert.equal(await js('window.kxQaFinancialWrites'),0); await pic('KOMBAX_R281_09_Formulario_Cobro_PC');
 await dimensions(1920,1080);await go('/pruebas?qa_compare=1');await exists('#kx-discover-surface');await noOverflow();await pic('KOMBAX_R281_04_Descubrir_1920');
 await dimensions(390,844,true);await go('/pruebas?qa_club=1');await exists('.kx-club-quick');await noOverflow();await go('/pruebas');await exists('#kx-discover-surface');await noOverflow();await pic('KOMBAX_R281_05_Descubrir_Movil');
 assert.deepEqual(external,[]);console.log(JSON.stringify({status:'PASS',screens:['1366x768','1920x1080','390x844'],photo,lanes:lens,external,checks:['portada','directorio','club','monitor','mis espacios','destino compartido']},null,2));
}finally{socket?.close();child.kill();}
