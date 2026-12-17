import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5252';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-showcase-seller-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9272','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9272/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Runtime.exceptionThrown'){console.error(JSON.stringify(m.params.exceptionDetails));}if(m.method==='Network.responseReceived'&&m.params.response.status>=400){console.error(m.params.response.status,m.params.response.url);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Runtime.enable');await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});


await dimensions(1366,800);await go('/');await exists('#showcase-new-item');
await exists('[data-verification-count]');assert.equal(await js("document.querySelector('[data-verification-count]').textContent"),'2/4');
assert.match(await js("document.querySelector('[data-verification-step=application]').textContent"),/Falta información/);
await click('#showcase-seller-center');await exists('.kx-seller-center-modal [data-kx-seller-jump=application]');await click('.kx-seller-center-modal [data-kx-seller-jump=application]');
assert.equal(await js('document.activeElement.id'),'showcase-seller-step-application');
await click('#modal-close');assert.equal(await js('sellerEvents.length'),0);
await js("const f=document.querySelector('#kx-seller-query');f.value='box-2';f.dispatchEvent(new Event('input',{bubbles:true}));");
assert.equal(await js("document.querySelectorAll('[data-kx-catalog-state]:not([hidden])').length"),1);
await js("const g=document.querySelector('#kx-seller-state');g.value='publicado';g.dispatchEvent(new Event('change',{bubbles:true}));");
assert.equal(await js("document.querySelector('.kx-seller-no-results').hidden"),false);
await click('#showcase-new-item');await exists('[data-seller-advanced]:not([open])');
assert.equal(await js("Boolean(document.querySelector('#f-nombre').closest('details'))"),false);
assert.equal(await js("Boolean(document.querySelector('#f-sku').closest('details'))"),true);
await click('[data-seller-advanced] summary');await exists('[data-seller-advanced][open]');await click('[data-seller-advanced] summary');
await js("document.querySelector('#f-nombre').value='Protector de prueba';document.querySelector('#f-categoria_id').value='gear';");
await click('#modal-submit');for(let i=0;i<50&&await js("Boolean(document.querySelector('#modal-layer'))");i++)await wait(100);
assert.deepEqual(await js('sellerEvents.map(e=>e.type)'),['save','listing','commerce']);
assert.equal(await js('sellerEvents.find(e=>e.type==="commerce").data.commerce_enabled'),false);
await click('[data-showcase-id=saved][data-showcase-state=publicado]');await exists('#modal-submit');
assert.equal(await js('sellerEvents.filter(e=>e.type==="state").length'),0);
await click('#modal-submit');for(let i=0;i<50&&await js("Boolean(document.querySelector('#modal-layer'))");i++)await wait(100);
assert.equal(await js('sellerEvents.filter(e=>e.type==="state").length'),1);
await dimensions(390,844,true);await go('/');await noOverflow();await click('#showcase-new-item');await exists('[data-seller-advanced]:not([open])');await noOverflow();
assert.deepEqual(external,[]);console.log('PASS seller UI: separate verification, SKU/status filters, draft saves without publishing or enabling checkout, explicit publication confirmation, mobile, no external traffic');
}finally{socket?.close();child.kill();}
