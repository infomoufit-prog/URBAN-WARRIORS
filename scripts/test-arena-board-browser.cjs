const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const root=path.resolve('web');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,1280]){
 const page=await browser.newPage({viewport:{width,height:844},locale:'es-ES'}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="arena"></div>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{const {mountArena,arenaRows}=await import('/js/ui/arena-board.js');const f={id:'f',orden:1,estado:'en_curso',resultado_estado:'pendiente',a_nombre:'Ana',b_nombre:'Berta',a_club:'A',b_club:'B',participante_a_id:'a',participante_b_id:'b',tatami_ring:'Ring 1'};const p=[{id:'a',estado_inscripcion:'aceptada',competidor_social_profile_id:'profile-a'}];window.qa={f,p,calls:0,valid:true,deny:false,selected:null};window.qa.handle=mountArena(document.querySelector('#arena'),{eventId:'event',title:'Demo',isCurrent:()=>qa.valid,onProfile:id=>qa.selected=id,allowPresentation:true,load:async()=>{qa.calls++;if(qa.deny)throw Error('denied');return {rows:arenaRows([qa.f],qa.p),sponsors:['Demo Sponsor']}}});});
 await page.waitForSelector('.arena-bout[data-state=live]');A.equal(await page.locator('.arena-ranking').isVisible(),false);A.equal(await page.locator('.arena-sponsors').textContent(),'PatrocinadoresDemo Sponsor');
 await page.getByRole('button',{name:'Ana',exact:true}).click();A.equal(await page.evaluate(()=>qa.selected),'profile-a');
 await page.getByRole('searchbox').fill('zzzz');A.equal(await page.locator('.arena-bout').count(),0);await page.getByRole('searchbox').fill('');
 await page.evaluate(()=>{qa.f={...qa.f,estado:'finalizado',resultado_estado:'oficial',ganador_participante_id:'a',resultado:'Decisión'};window.dispatchEvent(new CustomEvent('kx:arena-results-changed',{detail:{eventId:'event',privateEvent:false}}))});
 await page.waitForSelector('.arena-bout[data-state=done]');A.equal(await page.locator('.arena-winner').textContent(),'GANADOR');
 await page.getByRole('button',{name:'Victorias por club'}).click();A.equal(await page.locator('.arena-ranking tbody tr').count(),2);
 A.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.evaluate(()=>{qa.deny=true;});await page.getByRole('button',{name:'Actualizar',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.arena-list').children.length===0);A.equal(await page.locator('.arena-sponsors').textContent(),'');
 await page.evaluate(()=>{qa.deny=false;});await page.getByRole('button',{name:'Actualizar',exact:true}).click();await page.waitForSelector('.arena-bout[data-state=done]');A.equal(await page.locator('.arena-sponsors').textContent(),'PatrocinadoresDemo Sponsor');
 await page.evaluate(()=>{qa.valid=false;window.dispatchEvent(new Event('kx-workspace-identity-changed'));});A.equal(await page.locator('.arena-bout').count(),0);A.deepEqual(errors,[]);await page.close();
}
console.log('PASS Arena browser interaction, rankings, sponsor recovery, context isolation, three viewport widths');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
