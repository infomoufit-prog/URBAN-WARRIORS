import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5238';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-marca-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9256','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9256/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 for(const [w,h] of [[1366,768],[390,844],[320,640]]){
   await dimensions(w,h,w<700);
   await go('/pruebas?qa_assist=visitante');await exists('[data-kx-product-overview]');await noOverflow();
   const tiles=await js('Object.fromEntries([...document.querySelectorAll(".gateway-explore-grid [data-explore]")].map(e=>[e.dataset.explore,e.querySelector(".kx-product-glyph").innerHTML]))');
   assert.deepEqual(Object.keys(tiles),['discover','showcase','social']);
   assert.match(await js('document.querySelector(".kx-discovery-kicker").textContent'),/Connect · Compete · Grow/);
   assert.equal(await js('document.querySelector(".kx-overview-brand-symbol").naturalWidth>0'),true);
   await click('[data-kx-explainer-open]');await exists('[data-kx-explainer][open]');
   await click('.kx-explainer-accordion details:nth-of-type(3) summary');
   for(const name of Object.keys(tiles)){
     const selector='.kx-explainer-action .kx-product-glyph-'+name;
     assert.equal(await js('document.querySelector('+JSON.stringify(selector)+').innerHTML'),tiles[name]);
     const item=await js('import("/js/ui/icons.js").then(m=>{const e=document.createElement("span");e.innerHTML=m.navIcon('+JSON.stringify(name)+');return e.firstElementChild.innerHTML})');
     assert.equal(item,tiles[name]);
   }
   assert.equal(await js('document.querySelector("dialog .kx-overview-brand-symbol").naturalWidth>0'),true);
   assert.equal(await js('(()=>{const d=document.querySelector(".kx-explainer-scroll");return d.scrollWidth<=d.clientWidth+1})()'),true);
   await click('[data-kx-explainer-close]');await exists('#gateway-account-login');
   assert.equal(await js('Boolean(document.querySelector(".gateway-assist-quick .kx-product-glyph-assist")&&document.querySelector(".gateway-install-quick .kx-product-glyph-install"))'),true);
   console.log(w,h,'símbolo, firma e iconos compartidos: PASS');
 }
 assert.deepEqual(external,[]);
}finally{socket?.close();child.kill();}
