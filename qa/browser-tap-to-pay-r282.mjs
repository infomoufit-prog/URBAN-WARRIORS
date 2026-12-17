import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const base='http://127.0.0.1:5223';
const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe');
const profile=await fs.mkdtemp(path.join(process.cwd(),'qa','edge-tap-qa-'));
const child=spawn(edge,['--headless=new','--remote-debugging-port=9232','--user-data-dir='+profile,'--no-first-run','--disable-background-networking','--disable-extensions','about:blank'],{windowsHide:true,stdio:'ignore'});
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
 const tabs=await json('http://127.0.0.1:9232/json/list');socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
 socket.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const done=pending.get(m.id);pending.delete(m.id);done?.(m);}if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith(base+'/'))external.push(new URL(m.params.request.url).host);};
 await run('Network.enable');await run('Page.enable');await run('Network.setBlockedURLs',{urls:['https://*','http://*.supabase.co/*']});await dimensions(390,844,true);
 const results=[];
 for(const test of [{mode:'android',mark:'.success'},{mode:'ios',mark:'.success'},{mode:'declined',mark:'.error'},{mode:'pending',mark:'.processing'},{mode:'web',mark:'.kx-pos-qr'}]){
  await go('/pruebas?qa_tap='+test.mode);
  await exists('[data-kx-pos-form]');
  await js(el('[name="amount"]')+'.value="15"');
  await js(el('[name="concept"]')+'.value="Guantes QA"');
  if(test.mode==='web'){
   assert.equal(await js(el('[data-kx-pos-native]')+'.disabled'),true);
   await click('[data-kx-pos-qr]');
  }else if(test.mode==='android'){
   await js(el('[name="source_kind"]')+'.value="club_fee"');
   await js(el('[name="reference_id"]')+'.value="10000000-0000-4000-8000-000000000075"');
   await click('[data-kx-pos-native]');
  }else await click('[data-kx-pos-native]');
  await exists('[data-kx-pos-result] '+test.mark);
  const a=await js('window.kxTapAudit');assert.equal(a.amount_minor,1500);assert.equal(a.attempts,1);
  if(test.mode==='android')assert.equal(a.source_kind,'club_fee');
  if(test.mode==='ios')assert.equal(a.channel,'tap_to_pay_ios');
  if(test.mode==='web')assert.equal(a.channel,'web_qr');
  if(test.mode==='android'||test.mode==='ios')assert.equal(await js('window.kxNfcProbes'),2);
  if(test.mode==='pending'){await wait(1900);assert.equal(await js('window.kxNfcProbes'),3);assert.equal(await js(el('[data-kx-pos-native]')+'.disabled'),true);assert.equal(await js('Boolean(document.querySelector("[data-kx-pos-result] .success"))'),false);}
  results.push({mode:test.mode,...a});
  if(test.mode==='android')await pic('KOMBAX_R282_04_Tap_to_Pay_Confirmado');
 }
 assert.deepEqual(external,[]);console.log(JSON.stringify({results,external},null,2));
 await fs.writeFile('informes-tecnicos/KOMBAX_R282_TAP_TO_PAY_UI.json',JSON.stringify({results,external},null,2));
}finally{socket?.close();child.kill();}
