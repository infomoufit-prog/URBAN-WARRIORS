import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5222';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-counter-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9231','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9231/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});await dimensions(1366,768);
 const value=(field,v)=>js(el('[name="'+field+'"]')+'.value='+JSON.stringify(v));
 const checked=(field)=>js(el('[name="'+field+'"]')+'.checked=true');
 async function create(method){
  await click('[data-kx-open-counter]');await click('[data-kx-counter-new]');
  await value('buyer_name','Lola Ejemplo');await value('concept','Guantes ficticios');await value('amount','35');await value('method',method);
 }
 await go('/pruebas?qa_counter=1');
 await create('cash');
 await click('#modal-submit');await exists('#modal-form');assert.equal(await js('window.kxCounterWrites.length'),0);
 await checked('cash_received');await click('#modal-submit');await exists('[data-kx-counter-receipt]');assert.equal(await js('window.kxCounterWrites[0].args.p_amount_minor'),3500);
 assert.equal(await js('window.kxCounterWrites[0].args.p_member_id'),null);await pic('KOMBAX_R282_01_Efectivo');
 await go('/pruebas?qa_counter=1');await create('bank_transfer');await click('#modal-submit');await exists('[data-kx-counter-verify]');
 assert.equal(await js('Boolean(document.querySelector("[data-kx-counter-receipt]"))'),false);await pic('KOMBAX_R282_02_Transferencia_pendiente');
 await click('[data-kx-counter-verify]');await value('reference','Banco QA 01');await click('#modal-submit');await exists('#modal-form');assert.equal(await js('window.kxCounterWrites.length'),1);
 await checked('confirmed');await click('#modal-submit');await exists('[data-kx-counter-receipt]');
 assert.equal(await js('window.kxCounterWrites[1].args.p_bank_reference'),'Banco QA 01');assert.deepEqual(external,[]);await pic('KOMBAX_R282_03_Recibo_confirmado');
 const out={status:'PASS',checks:['el efectivo no se registra sin confirmación','visitante sin ficha','transferencia sin recibo hasta validar','referencia bancaria verificada'],external};
 await fs.writeFile('informes-tecnicos/KOMBAX_R282_COBROS_NAVEGADOR.json',JSON.stringify(out,null,2));
 console.log(JSON.stringify(out));
}finally{socket?.close();child.kill();}
