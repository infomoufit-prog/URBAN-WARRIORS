import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5235';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-instalar-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9253','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9253/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 const btn='[data-kx-public-install]',ua=(value,platform)=>run('Emulation.setUserAgentOverride',{userAgent:value,platform});
 await dimensions(320,640,true);
 await ua('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1','iPhone');
 await go('/pruebas?qa_assist=visitante');await exists(btn);await noOverflow();
 const measure='(()=>{const b=document.querySelector("[data-kx-public-install]"),a=b.getBoundingClientRect();return a.left>=0&&a.top>=0&&a.right<=innerWidth&&a.bottom<=innerHeight&&a.height>=44})()';
 assert.equal(await js(measure),true);
 await click(btn);await exists('.kx-pwa-install-help');
 assert.match(await js('document.querySelector(".kx-pwa-install-help").textContent'),/Safari.*Compartir.*Añadir a pantalla de inicio.*Abrir como app web/);
 await click('[data-kx-pwa-install-done]');
 await wait(100);
 assert.equal(await js('document.activeElement.matches("[data-kx-public-install]")'),true);
 await dimensions(390,844,true);
 await ua('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36','Linux armv8l');
 await go('/pruebas?qa_assist=visitante');await exists(btn);assert.equal(await js(measure),true);await noOverflow();
 await click(btn);await exists('.kx-pwa-install-help');
 assert.match(await js('document.querySelector(".kx-pwa-install-help").textContent'),/Chrome.*Instalar aplicación/);
 await click('[data-kx-pwa-install-done]');
 await js('import("/js/modules/pwa-install.js").then(m=>m.initPwaInstall())');
 await js('(()=>{window.kxPromptCount=0;const ev=new Event("beforeinstallprompt",{cancelable:true});ev.prompt=()=>{window.kxPromptCount++;return Promise.resolve()};ev.userChoice=Promise.resolve({outcome:"accepted"});window.dispatchEvent(ev)})()');
 await click(btn);await wait(300);assert.equal(await js('window.kxPromptCount'),1);
 await js('window.dispatchEvent(new Event("appinstalled"))');
 assert.equal(await js('document.querySelector("[data-kx-public-install]").hidden'),true);
 await dimensions(1366,768);await ua('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36','Win32');
 await go('/pruebas?qa_assist=visitante');await exists(btn);assert.equal(await js(measure),true);await noOverflow();
 await click(btn);await exists('.kx-pwa-install-help');assert.match(await js('document.querySelector(".kx-pwa-install-help").textContent'),/Chrome o Edge/);
 assert.deepEqual(external,[]);
 console.log('PASS iPhone simulado, Android con y sin diálogo, ocultación al instalar, escritorio y foco');
}finally{socket?.close();child.kill();}
