// REVIEW-ONLY interactive federation laboratory. Never binds beyond loopback.
// Real SQL fixtures are certified separately; UI transport is explicitly simulated.
import http from 'node:http';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import vm from 'node:vm';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const repo=fileURLToPath(new URL('../../',import.meta.url));
const root=await fs.realpath(path.join(repo,'web'));
const port=Number(process.env.KX_FED_LAB_PORT||5219);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Use a valid local port from 1024 to 65535');
const origin='http://127.0.0.1:'+port,pgModule=process.env.KX_EMBEDDED_PG_MODULE;
if(!pgModule)throw Error('Set KX_EMBEDDED_PG_MODULE to the pinned local embedded-postgres module; see README.md');
const fixture=JSON.parse(await fs.readFile(path.join(repo,'qa/fixtures/federation-events-20211.json'),'utf8'));
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'kx-fed-lab-proof-'));
let proof;
try{
 const report=path.join(temp,'report.json');
 const run=spawnSync(process.execPath,['scripts/test-events-20212-integrated-sql.mjs'],{cwd:repo,env:{...process.env,KX_EMBEDDED_PG_MODULE:pgModule,KX_EVENTS_20212_SQL_REPORT:report},stdio:'inherit'});
 if(run.status!==0)throw Error('Local SQL verification failed; laboratory is not started');
 proof=JSON.parse(await fs.readFile(report,'utf8'));
 assert.equal(proof.status,'PASS');assert.equal(proof.event,fixture.ids.event_public);assert.equal(proof.aggregate?.privacy,'aggregate_only');
 assert.equal(proof.steps.filter(x=>x.status==='PASS').length,14);
}finally{await fs.rm(temp,{recursive:true,force:true})}
const sourceConfig=await fs.readFile(path.join(root,'config.js'),'utf8'),windowMock={};
vm.runInNewContext(sourceConfig,{window:windowMock},{timeout:2000});
const config=windowMock.UW_CONFIG;assert.ok(config?.release?.backendCapabilities);
config.supabase={enabled:true,url:origin+'/disabled',anonKey:'synthetic-local-only'};
config.release.webUrl=origin;config.integrations={};
config.features={...config.features,localExamples:true,showcaseDemo:false};
const configBody='window.UW_CONFIG='+JSON.stringify(config)+';';
assert.doesNotMatch(configBody,/supabase\.co|kombax\.es|sb_publishable_|eyJ[A-Za-z0-9_.-]{40,}/i);
const entry=await fs.readFile(path.join(root,'index.html'),'utf8');
const css=[...entry.matchAll(/<link rel="stylesheet"[^>]+>/g)].map(x=>x[0]).join('');
const index='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>KOMBAX · Federación DEMO LOCAL</title>'+css+'<link rel="stylesheet" href="/lab.css"><script src="/config.js"></script><body><div id="lab-watermark" aria-hidden="true">DEMO LOCAL · SIN VALIDEZ</div><aside id="lab-panel" aria-label="Laboratorio de demostración"><header><strong>KOMBAX · FEDERACIÓN DEMO LOCAL</strong><span>Sin validez oficial · sin cuenta real · sin red de producción</span></header><details open><summary>Recorrido de pruebas · Federación, clubes, deportistas y revisión simulada</summary><p>Datos ficticios. El backend SQL se ha probado aparte en PostgreSQL desechable; esta interfaz utiliza un transporte simulado en memoria. Nunca envía pagos, invitaciones o documentos.</p><div id="lab-actions"></div><p id="lab-status" role="status">Abriendo entorno local…</p></details></aside><div id="app"></div><script type="module" src="/lab-bootstrap.mjs"></script></body></html>';
const boot='window.sharedFixture='+JSON.stringify(fixture)+';window.sharedSqlAggregate='+JSON.stringify(proof.aggregate)+';\n'+await fs.readFile(new URL('./bootstrap.mjs',import.meta.url),'utf8');
const fixtureCode=await fs.readFile(path.join(repo,'qa/fixtures/federation-events-20212-browser.mjs'),'utf8');
const labCss=await fs.readFile(new URL('./lab.css',import.meta.url),'utf8');
const fixed={
 '/':{content:index,mime:'text/html; charset=utf-8'},'/config.js':{content:configBody,mime:'text/javascript; charset=utf-8'},'/lab-bootstrap.mjs':{content:boot,mime:'text/javascript; charset=utf-8'},'/lab-fixture.mjs':{content:fixtureCode,mime:'text/javascript; charset=utf-8'},'/lab.css':{content:labCss,mime:'text/css; charset=utf-8'},
 '/js/core/public-directory-config.js':{content:"export const publicDirectoryEnabled=false;export const backendUrl='';export const publishableKey='';",mime:'text/javascript; charset=utf-8'}
};
const mime={'.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpeg':'image/jpeg','.jpg':'image/jpeg','.svg':'image/svg+xml','.avif':'image/avif','.woff2':'font/woff2','.woff':'font/woff','.wav':'audio/wav'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex,nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; object-src 'none'; frame-src 'none'; worker-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
 res.setHeader('Permissions-Policy','camera=(),microphone=(),geolocation=(),payment=()');
 const done=(code,mime,body)=>{res.statusCode=code;res.setHeader('Content-Type',mime||'text/plain; charset=utf-8');res.end(req.method==='HEAD'?undefined:body);};
 try{
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))return done(403,null,'Loopback only');
  if(!['GET','HEAD'].includes(req.method))return done(403,null,'DEMO: no server-side writes');
  const u=new URL(req.url,origin),target=decodeURIComponent(u.pathname);if(u.origin!==origin||target.includes('\\')||target.includes('\0'))return done(403,null,'Scope rejected');
  if(Object.hasOwn(fixed,target)){const f=fixed[target];return done(200,f.mime,f.content);}
  if(!/^\/(?:js|css|assets)\/[a-zA-Z0-9_./ -]+$/.test(target)||target.split('/').includes('..')||/service-worker|\.env/i.test(target))return done(404,null,'Not available in DEMO');
  const candidate=await fs.realpath(path.resolve(root,'.'+target));if(!candidate.startsWith(root+path.sep)||!(await fs.stat(candidate)).isFile())return done(404,null,'Not available in DEMO');
  const kind=mime[path.extname(candidate)];if(!kind)return done(404,null,'Not available in DEMO');
  return done(200,kind,await fs.readFile(candidate));
 }catch{return done(404,null,'Not available in DEMO')}
});
server.listen(port,'127.0.0.1',()=>console.log('DEMO LOCAL listo: '+origin+'/ · 14 PASS SQL sintético · interfaz simulada · sin publicación oficial'));
