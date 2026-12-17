import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5239';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-finanzas-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9257','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9257/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});
 for(const [w,h] of [[1366,768],[390,844],[320,640]]){
   await dimensions(w,h,w<700);
   await go('/pruebas?qa_finanzas=direccion');await exists('.fv2-nav-board');await noOverflow();
   const a=await js('(()=>{const n=[...document.querySelectorAll(".fv2-nav-tile")];return {tabs:n.map(x=>x.dataset.tab),icons:n.map(x=>x.querySelector(".feature-icon").innerHTML),allFit:n.every(x=>{const r=x.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.height>=44}),filters:document.querySelector(".fv2-finance-filters").open}})()');
   assert.deepEqual(a.tabs,['summary','charges','payments','receipts','methods','automations','reports']);
   assert.ok(a.allFit&&!a.filters);assert.equal(new Set(a.icons).size,7);
   await click('.fv2-finance-filters summary');assert.equal(await js('document.querySelector(".fv2-finance-filters").open'),true);await noOverflow();
   await click('#pending');await exists('#fv2-tab-payments[aria-current=page]');await noOverflow();
   assert.ok(await js('kxFinanceReads.some(x=>x.name.includes("explorer")&&x.args.p_status==="pendiente")'));
   assert.ok(await js('document.querySelector(".fv2-integrity").getBoundingClientRect().top>document.querySelector(".fv2-explorer-head").getBoundingClientRect().top'));
   await click('#fv2-tab-methods');await exists('[data-kx-payments-center]');await noOverflow();
   await click('#fv2-tab-reports');await exists('#report-new');await noOverflow();
   await click('#fv2-tab-automations');await exists('#new-rule');
   assert.match(await js('document.querySelector("#fv2-tab-automations").innerText'),/Reglas de cargos/);
   await click('#new-rule');await exists('#modal-form');
   assert.match(await js('document.querySelector(".modal-head").innerText'),/Nueva regla de cargos[\s\S]*no cobra por sí sola/);
   await click('#modal-close');
   await click('#fv2-tab-charges');await exists('#new-charge');
   assert.equal(await js('document.activeElement.id'),'fv2-tab-charges');
   assert.equal(await js('kxFinanceWrites'),0);
   console.log(w,h,'7 accesos visibles, filtros, avisos, métodos, informes y permisos: PASS');
 }
 await go('/pruebas?qa_finanzas=coordinacion');await exists('.fv2-nav-board');
 assert.equal(await js('Boolean(document.querySelector("#new-charge"))'),false);
 assert.deepEqual(external,[]);
}finally{socket?.close();child.kill();}
