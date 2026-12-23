import http from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.KX_PLAYWRIGHT_MODULE).href);
const root=path.resolve(import.meta.dirname,'../web');
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp'};
const profile={id:'11111111-2222-4333-8444-555555555555',tipo:'competidor',estado:'activo',verificacion_estado:'verificado',nombre_publico:'Alex QA'};
const card={id:'01234567-89ab-4cde-8123-456789abcdef',token:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',profile_id:profile.id,name:'Alex QA',role:'competitor',tier:'sport',requested_tier:'pro',state:'active',discipline:'Kickboxing',club:'QA Club',federation:'',share_name:false,show_badge:true,expires_at:'2027-12-21T00:00:00Z'};
const clubId='44444444-5555-4666-8777-888888888888', actorId='22222222-3333-4444-8555-666666666666', socioId='88888888-9999-4aaa-8bbb-cccccccccccc';
const delegated={...card,profile_id:null,name:'Student QA',role:'athlete',requested_tier:'sport',show_badge:false,share_name:false};
const stubs={'/js/core/backend.js':`let card=null;export const backend={globalReadRpc:async(n,p)=>{if(n.includes('owner_queue')){window.ownerFilter=p.p_filter;return {items:[{...${JSON.stringify(card)},profile_verified:true,reviews:[{decision:'approve',reason:'QA',reviewed_at:'2026-12-01'}]}]};}return n.includes('club_eligible')?{items:[{socio_id:'${socioId}',name:'Student QA',state:'eligible'},{socio_id:'bad',name:'Invalid',state:'eligible'},{socio_id:'${profile.id}',name:'Revoked',state:'revoked'}]}:card;},globalWriteRpc:async(n,p)=>{if(n.includes('club_issue')){window.delegatedArgs=p;return ${JSON.stringify(delegated)};}window.savedSportId=p;card={...${JSON.stringify(card)},requested_tier:p.p_tier,profile_id:p.p_profile,role:p.p_role,discipline:p.p_discipline,club:p.p_club,federation:p.p_federation,share_name:p.p_share_name,show_badge:p.p_show_badge};return card;},publicRpc:async(n,p)=>n.includes('badges')?{}:{valid:true,tier:'sport',role:'competitor',number:'0123456789AB4CDE'}};`,'/js/core/repositories.js':`export const repos={kombaxProfiles:{mine:async()=>[${JSON.stringify(profile)}]},kombaxMemberships:{active:async()=>[]}};`,'/js/core/state.js':`export const state={session:{id:'${actorId}',club_id:'${clubId}',rol:'direccion',nombre:'Alex',apellidos:'QA'}};`,'/js/ui/components.js':`export function openDetail(o){const wrap=document.createElement('main');wrap.innerHTML=o.body;document.body.appendChild(wrap);return {wrap};}export function toast(s){window.lastToast=s;}export function openForm(o){window.ownerForm=o;}`};
const server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#111;color:#fff"><div id="app"></div></body>');}if(stubs[u.pathname]){res.setHeader('content-type','text/javascript');return res.end(stubs[u.pathname]);}const file=path.resolve(root,'.'+u.pathname);if(!file.startsWith(root+path.sep))throw Error('path');res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.KX_QA_CHROME?{executablePath:process.env.KX_QA_CHROME}:{})});
try{
 for(const width of [390,1440]){
 const page=await browser.newPage({viewport:{width,height:900}});await page.clock.install({time:new Date('2026-12-21T18:00:00Z')});await page.goto(origin);await page.evaluate(async(id)=>{const m=await import('/js/ui/sport-id.js');window.sportIdFaces=m.sportIdFaces;await m.openSportId({profileId:id});},profile.id);
 await page.locator('.kx-sid-face').first().waitFor();await page.locator('select[name=tier]').selectOption('pro');
 assert.equal(await page.locator('.kx-sid-front').getAttribute('data-tier'),'pro');assert.equal(await page.locator('.kx-sid-watermark').count(),2);assert.equal(await page.locator('[data-kx-sid-print]').isDisabled(),true);
 await page.locator('input[name=discipline]').fill('Kickboxing');await page.locator('input[name=club]').fill('QA Club');await page.locator('input[name=show_badge]').check();await page.locator('[data-kx-sid-save]').click();
 await page.waitForFunction(()=>window.savedSportId?.p_tier==='pro');await page.waitForFunction(()=>document.querySelector('.kx-sid-front')?.dataset.tier==='sport');assert.equal(await page.locator('.kx-sid-watermark').count(),0);assert.equal(await page.locator('[data-kx-sid-print]').isEnabled(),true);assert.equal(await page.locator('.kx-sid-qr svg').count(),1);
 assert.equal(await page.locator('.kx-sid-symbol').first().evaluate(async e=>{await e.decode();return e.naturalWidth>0}),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.evaluate(card=>{document.body.innerHTML='<div class="kx-sid-print-sheet">'+window.sportIdFaces(card)+'</div>';const s=document.createElement('style');s.textContent='@page{size:A4 portrait;margin:12mm}.kx-sid-print-sheet .kx-sid-faces{grid-template-columns:repeat(2,54mm);gap:10mm}.kx-sid-print-sheet .kx-sid-face{width:54mm;height:85.6mm;font-size:2.6mm}';document.head.appendChild(s)},card);
 await page.emulateMedia({media:'print'});const size=await page.locator('.kx-sid-face').first().boundingBox();assert.ok(Math.abs(size.width-54*96/25.4)<1);assert.ok(Math.abs(size.height-85.6*96/25.4)<1);const pdf=await page.pdf({format:'A4',printBackground:true});assert.ok(pdf.length>10000);
 await page.emulateMedia({media:'screen'});await page.evaluate(async()=>{document.body.innerHTML='';const m=await import('/js/ui/sport-id.js');await m.openClubSportId();});
 assert.equal(await page.locator('select[name=student] option').count(),2);assert.equal(await page.locator('[data-club-issue]').isDisabled(),true);
 await page.locator('select[name=student]').selectOption(socioId);await page.locator('input[name=confirm]').check();
 assert.equal(await page.locator('[data-club-print]').isDisabled(),true);
 await page.locator('[data-club-issue]').click();await page.waitForFunction(()=>window.delegatedArgs?.p_socio);
 assert.deepEqual(await page.evaluate(()=>window.delegatedArgs),{p_club:clubId,p_socio:socioId});
 assert.equal(await page.locator('[data-club-print]').isEnabled(),true);assert.equal(await page.locator('.kx-sid-qr svg').count(),1);assert.equal(await page.locator('[data-club-issue]').isDisabled(),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.evaluate(async()=>{document.body.innerHTML='<div id="owner"></div>';const {state}=await import('/js/core/state.js');state.session.platform_admin=true;const m=await import('/js/ui/sport-id-owner.js');await m.mountSportIdOwner(document.querySelector('#owner'));});
 assert.equal(await page.evaluate(()=>window.ownerFilter),'pending');
 await page.locator('select[name=level]').selectOption('pro');
 await page.waitForFunction(()=>window.ownerFilter==='pending:pro');
 assert.equal(await page.locator('[data-sid-decision="approve"]').count(),1);
 assert.equal(await page.locator('[data-sid-owner-list] details').count(),1);
 await page.close();
 }
 console.log('PASS Sport ID browser: mobile/desktop preview, pending pro emits green, QR/logo, print dimensions/PDF, server-filtered delegated flow and Owner tier filter');
}finally{await browser.close();await new Promise(r=>server.close(r));}
