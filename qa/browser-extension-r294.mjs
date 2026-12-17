import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5237';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-extension-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9255','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9255/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 for(const [w,h] of [[1366,768],[390,844],[320,640]]){
   await dimensions(w,h,w<700);
   await go('/pruebas?qa_assist=visitante');await exists('[data-kx-product-overview]');await noOverflow();
   assert.equal(await js('document.querySelectorAll("[data-kx-product-overview]").length'),1);
   assert.equal(await js('Boolean(document.querySelector(".gateway-about"))'),false);
   assert.equal(await js('document.querySelector(".gateway-assist-feature").nextElementSibling.matches("[data-kx-product-overview]")'),true);
   await click('[data-kx-explainer-open]');await exists('[data-kx-explainer][open]');
   await click('.kx-explainer-accordion details:nth-of-type(3) summary');
   const a=await js('(()=>{const d=document.querySelector("dialog[open]"), sc=d.querySelector(".kx-explainer-scroll"), n=[...d.querySelectorAll(".kx-explainer-action")];return {cards:n.map(x=>x.querySelector("h4").innerText),icons:n.map(x=>x.querySelector(".feature-icon").innerHTML),glows:n.map(x=>getComputedStyle(x.querySelector(".fi-accent")).stroke),over:sc.scrollWidth>sc.clientWidth+1,bounds:d.getBoundingClientRect().right<=innerWidth&&d.getBoundingClientRect().left>=0,open:!!d.querySelector("details:nth-of-type(3)[open]")}})()');
   assert.equal(a.cards.length,8);assert.equal(a.cards[0],'Descubrir');assert.equal(new Set(a.icons).size,8);assert.ok(new Set(a.glows).size>=6);assert.ok(a.open&&a.bounds&&!a.over,JSON.stringify(a.cards));
   await click('[data-kx-explainer-close]');await wait(100);
   assert.equal(await js('!document.querySelector("dialog[open]")&&document.activeElement.matches("[data-kx-explainer-open]")'),true);
   console.log(w,h,'extensión original, acordeón, iconos personalizados y foco: PASS');
 }
 assert.deepEqual(external,[]);
}finally{socket?.close();child.kill();}
