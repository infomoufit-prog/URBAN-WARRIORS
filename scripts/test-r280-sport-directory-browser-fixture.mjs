import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
const root=path.resolve('web'), chrome=process.env.KX_QA_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const fixture=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/kombax-social.css"><link rel="stylesheet" href="/css/kombax-premium.css"><link rel="stylesheet" href="/css/kombax-ui-stabilization-r60.css"></head><body class="theme-combat-dark"><main id="main-view"></main><div id="toast-root"></div><script type="module" src="/fixture.mjs"></script></body></html>`;
const code=`window.UW_CONFIG={supabase:{url:location.origin,anonKey:'fixture-only'}};
try{
const {state}=await import('/js/core/state.js');const {backend}=await import('/js/core/backend.js');
const {renderSportDirectory,openSportDetail}=await import('/js/modules/sport-directory.js');
state.session={id:'qa-user',rol:'kombax',scope:'kombax'};
const athlete='00000000-0000-4000-8000-000000000001', hidden='00000000-0000-4000-8000-000000000002', issuer='00000000-0000-4000-8000-000000000003';
const record={id:athlete,name:'Competidor ficticio QA',zone:'Zona QA',fights:10,wins:6,losses:3,draws:1,licenses:[{issuer_id:issuer,issuer:'Federacion QA',discipline:'Boxeo',kind:'competitor',status:'verified',season:'2026',valid_until:'2099-01-01'},{issuer_id:issuer,issuer:'Federacion QA',discipline:'MMA',kind:'coach',status:'expired',season:'2025',valid_until:'2025-12-31'}]};
backend.globalReadRpc=async(name,p)=>{if(name==='kx_sport_card_extensions_r280')return p.p_athlete===hidden?null:record;if(name==='kx_sport_catalog_geo_r280')return p.p_query==='no-match'?[]:[record];throw Error('unexpected RPC '+name);};
await renderSportDirectory({view:'catalog'});for(let n=0;n<40&&!document.querySelector('.kx-card-summary');n++)await new Promise(r=>setTimeout(r,25));const card=document.querySelector('.kx-card-summary');const stats=Array.from(card?.querySelectorAll('.kx-card-record strong')||[]).map(s=>s.textContent).join('/');if(stats!=='10/6/3/1')throw Error('stats '+stats);
if(document.querySelectorAll('.kx-card-summary').length!==1)throw Error('duplicates');
if(document.documentElement.scrollWidth>innerWidth+2)throw Error('horizontal overflow '+document.documentElement.scrollWidth+'/'+innerWidth);
await openSportDetail(hidden);if(document.querySelector('#kx-card-full'))throw Error('hidden modal');
await openSportDetail(athlete);if(!document.querySelector('#kx-card-full'))throw Error('detail absent');
document.body.dataset.qa='PASS';document.body.dataset.viewport=String(innerWidth);
}catch(e){document.body.dataset.qa='FAIL';document.body.dataset.error=e.message;}
`;
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; script-src 'self';");const url=new URL(req.url,'http://localhost');if(url.pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fixture)}if(url.pathname==='/fixture.mjs'){res.setHeader('Content-Type','text/javascript');return res.end(code)}const p=path.resolve(root,'.'+url.pathname);if(!p.startsWith(root+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.statusCode=404;return res.end()}res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(res);});
await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).on('error',reject));
if(process.env.KX_QA_SERVE_ONLY==='1'){console.log('FIXTURE http://127.0.0.1:'+server.address().port+'/');await new Promise(()=>{});}
try{for(const [w,h] of [[1280,900],[390,844]]){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kx-chrome-qa-'));const url='http://127.0.0.1:'+server.address().port+'/';const child=spawn(chrome,['--headless=new','--disable-gpu','--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check','--disable-extensions','--user-data-dir='+dir,'--window-size='+w+','+h,'--virtual-time-budget=7000','--dump-dom',url],{windowsHide:true});let output='',err='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>err+=d);const exit=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve);setTimeout(()=>{child.kill();reject(Error('Chrome timeout'));},20000).unref()});const qa=output.match(/data-qa="[^"]+"/)?.[0]||'missing';const viewport=output.match(/data-viewport="[^"]+"/)?.[0]||'';console.log(w+'x'+h+' '+qa+' '+viewport+' '+(output.match(/data-error="[^"]+"/)?.[0]||''));if(exit!==0||qa!=='data-qa="PASS"')throw Error(err.slice(-500));}}
finally{server.close()}
