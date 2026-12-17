import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5232';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-assist-guest-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9250','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9250/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 for(const [w,h] of [[1366,768],[390,844],[320,640]]){
   await dimensions(w,h,w<700);
   await go('/pruebas?qa_assist=visitante');await exists('.gateway-assist-quick');await noOverflow();
   const a=await js('(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect();const b=r(".gateway-assist-quick"),h=r(".gateway-intro h1"),account=r("#gateway-account-login");const overlap=(v,z)=>v.left<z.right&&v.right>z.left&&v.top<z.bottom&&v.bottom>z.top;return {inside:b.top>=0&&b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight,height:b.height,overlap:overlap(b,h)||overlap(b,account),label:q(".gateway-assist-quick").textContent,portrait:q(".gateway-assist-feature").getBoundingClientRect().top>r(".gateway-brand-stage").bottom}})()');
   assert.ok(a.inside&&a.height>=44&&!a.overlap&&a.portrait,JSON.stringify(a));assert.match(a.label,/Ayuda gratis/);
   await click('.gateway-assist-quick');await exists('#kx-usage-help-panel:not([hidden])');
   assert.match(await js('document.querySelector(".kx-help-provider").textContent'),/sin cuenta/);
   assert.equal(await js('document.querySelector("#kx-usage-help-panel").getBoundingClientRect().right<=innerWidth'),true);
   await js('document.querySelector("#kx-help-question").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
   assert.equal(await js('document.querySelector("#kx-usage-help-panel").hidden && document.activeElement.matches(".gateway-assist-quick")'),true);
   console.log(w,h,a);
 }
 assert.deepEqual(external,[]);
}finally{socket?.close();child.kill();}
