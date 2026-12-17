import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5236';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-about-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9254','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9254/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 for(const [w,h] of [[1366,768],[390,844],[320,640]]){
  await dimensions(w,h,w<700);
  await go('/pruebas?qa_assist=visitante');await exists('.gateway-about-grid');await noOverflow();
  const result=await js('(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect();return {position:r(".gateway-about").top>=r(".gateway-assist-feature").bottom,headline:q("#gateway-about-title").innerText,cards:[...document.querySelectorAll(".gateway-about-grid h3")].map(x=>x.innerText),body:q(".gateway-about").innerText,hero:Boolean(q(".gateway-entry-media img").naturalWidth)}})()');
  assert.ok(result.position&&result.hero);assert.match(result.headline,/Qué es Kombax/);assert.equal(result.cards.length,8);assert.equal(result.cards[0],'Descubrir');
  assert.match(result.body,/permisos de publicación/);assert.match(result.body,/servicios activos/);
  await click('.gateway-assist-quick');await exists('#kx-usage-help-panel:not([hidden])');
  console.log(w,h,result.cards.join(' | '));
 }
 assert.deepEqual(external,[]);
 console.log('PASS Qué es Kombax debajo de Assist, ocho áreas y navegación sin cuenta');
}finally{socket?.close();child.kill();}
