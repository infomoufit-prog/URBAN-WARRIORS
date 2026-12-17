import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5231';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-assist-cover-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9248','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9248/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 for(const [w,h,mode] of [[1366,768,'visitante'],[390,844,'visitante'],[390,844,'direccion'],[390,844,'familia']]){
   await dimensions(w,h,w<700);
   await go('/pruebas?qa_assist='+mode);
   const launcher='.kx-usage-help-launcher',cta='.gateway-assist-feature button';await exists(cta);await noOverflow();
   const metrics=await js('(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect();return {cover:r(".gateway-brand-stage").bottom,assist:r(".gateway-assist-feature").top,headline:r(".gateway-intro h1").bottom,portrait:q(".gateway-entry-media img").naturalWidth,float:getComputedStyle(q(".kx-usage-help-launcher")).display,social:q("#gateway-social-entry").innerText}})()');
   assert.ok(metrics.assist>=metrics.cover&&metrics.headline<metrics.assist&&metrics.portrait>0&&metrics.float==='none',JSON.stringify(metrics));
   assert.match(metrics.social,/Kombax Social/);
   await click(cta);
   await exists('#kx-usage-help-panel:not([hidden])');await noOverflow();
   assert.match(await js('document.querySelector(".kx-help-provider").textContent'),mode==='visitante'?/sin cuenta.*inicia sesión/:/acceso, permisos y saldo/);
   for(let i=0;i<15&&mode==='direccion'&&!await js('Boolean(document.querySelector("[data-help-mode=migration]"))');i++)await wait(100);
   assert.equal(await js('Boolean(document.querySelector("[data-help-mode=migration]"))'),mode==='direccion');
   await js('document.querySelector("#kx-help-question").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
   assert.equal(await js('document.querySelector("#kx-usage-help-panel").hidden && document.activeElement.matches(".gateway-assist-feature button")'),true);
   if(mode==='visitante'){
     await click('#gateway-social-entry');
     await exists('input[type=email]');
     await go('/pruebas?qa_assist=visitante');await click('#gateway-club');
     await exists(launcher);
     assert.match(await js('document.querySelector(".kx-usage-help-launcher").innerText'),/Guía gratis · Sin cuenta/);
     assert.notEqual(await js('getComputedStyle(document.querySelector(".kx-usage-help-launcher")).display'),'none');
     await click(launcher);await exists('#kx-usage-help-panel:not([hidden])');
   }
   console.log(w,h,mode,metrics);
 }
 assert.deepEqual(external,[]);
 console.log('PASS: portada, Assist, perfiles y acceso a Kombax Social');
}finally{socket?.close();child.kill();}
