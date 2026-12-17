import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5220';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-payment-benchmark-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9229','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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

let lastTiming=0;
async function step(n){for(let i=0;i<60;i++){let found=await js('document.querySelector("#wiz .fv2-step small")?.textContent?.includes("Paso '+n+' de 8")').catch(()=>false);if(found)return;await wait(25);}throw Error('Falta el paso '+n);}
const action=async (expr)=>{const a=performance.now();await js(expr);lastTiming+=performance.now()-a;};
try{
 const tabs=await json('http://127.0.0.1:9229/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});await dimensions(1366,768);
 const samples=[];
 for(let i=0;i<5;i++){
  await go('/pruebas?qa_club=1&role=direccion');await exists('[data-kx-club-shortcut="create-charge"]');
  lastTiming=0;const start=performance.now();
  await click('[data-kx-club-shortcut="create-charge"]');await step(1);
  for(let n=1;n<8;n++){
   if(n===2)await action('document.querySelector("#wiz [data-in]").value="Guantes de entrenamiento"');
   if(n===3)await action('document.querySelector("#wiz #sids").selectedIndex=0');
   if(n===4)await action('document.querySelector("#wiz [data-in]").value="35"');
   await action('document.querySelector("#go").click()');await step(n+1);
  }
  const elapsed=Math.round(performance.now()-start);
  const review=await js('document.querySelector("#wiz").innerText');assert.ok(review.includes('35')&&review.includes('Visitante o alumno QA'));
  assert.equal(await js('window.kxQaFinancialWrites'),0);
  assert.equal(await js('window.kxQaPreviewCalls'),1);
  assert.equal(await js('window.kxQaPreviewPayload.p_importe'),35);
  samples.push({elapsedMs:elapsed,commandMs:Math.round(lastTiming)});
 }
 await pic('KOMBAX_R281_10_Revision_Cobro_Simulada');
 assert.deepEqual(external,[]);
 const median=[...samples.map(x=>x.elapsedMs)].sort((a,b)=>a-b)[2];
 const result={samples,medianMs:median,actionsToReview:{open:1,continue:7,scenarioInputs:3},writes:0,reviewRequests:1,qaPreviewDelayMs:180};
 await fs.writeFile('informes-tecnicos/KOMBAX_R281_COBRO_SIMULADO.json',JSON.stringify(result,null,2)); console.log(JSON.stringify(result));
}finally{socket?.close();child.kill();}
