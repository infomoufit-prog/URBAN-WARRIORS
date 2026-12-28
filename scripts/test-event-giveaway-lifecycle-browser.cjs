const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');const root=path.resolve('web');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const [width,height] of [[360,800],[390,844],[430,900],[844,390],[768,1024],[1280,900]]){
 const page=await browser.newPage({viewport:{width,height},locale:'es-ES'}),outside=[],errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>d.accept());
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outside.push(u.hostname);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script><main id="host"></main>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{const {mountEventGiveaway,giveawayPublicLink,readGiveawayLink,giveawayPreviewReady}=await import('/js/ui/event-giveaway-lifecycle.js'),{giveawayCopy,giveawayKeys,giveawayLocales}=await import('/js/i18n/event-giveaway-lifecycle-copy.js');const u=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0'),E=u(1),G=u(2),S=u(3),actor=u(4);
 window.qa={E,G,S,actor,session:{id:actor,club_id:S,rol:'direccion'},writes:[],reads:[],localeKeys:giveawayLocales.map(l=>giveawayKeys.every(k=>giveawayCopy(k,l).length>0))};
 const base={event_id:E,id:G,title:'<img src=x onerror=alert(1)>',status:'open',revision:4,publicly_listed:true,description:'Descripción de prueba',instructions:'No purchase',prize:'Gloves',prize_count:1,policy_version:1,policy_text:'Demo policy',starts_at:'2030-01-01T00:00Z',ends_at:'2030-02-01T00:00Z',draw_at:'2030-02-02T00:00Z'};
 const cfg=window.UW_CONFIG;qa.preDisabled=!giveawayPreviewReady();window.UW_CONFIG={...cfg,supabase:{...cfg.supabase,url:'https://isolated-test.supabase.co'},release:{...cfg.release,backendCapabilities:{...cfg.release.backendCapabilities,eventPromotions2027:true,eventGiveawayLifecyclePreview:true}}};
 const isolated=window.UW_CONFIG;window.UW_CONFIG={...isolated,supabase:{...isolated.supabase,url:'https://poggsobhtutbuagjiydc.supabase.co'}};qa.prodDenied=!giveawayPreviewReady();window.UW_CONFIG=isolated;qa.link=giveawayPublicLink(E,G);qa.roundtrip=readGiveawayLink(qa.link);
 const receipt=()=>({id:G,event_id:E,joined:true,withdrawn:false,winner:false,claimed:false,delivered:false,claim_code:null,status:'open',policy_version:1});qa.base=base;
 const transport={publicRpc:async(n,a)=>{qa.reads.push([n,a]);if(qa.denyRead)throw Error('denied');return {event_id:E,campaigns:[base]}},globalReadRpc:async(n,a)=>{qa.reads.push([n,a]);if(qa.denyRead)throw Error('denied');return a.p_action==='mine'?receipt():{event_id:E,campaigns:[base],policies:[{version:1,body:'Demo policy'}]}},globalWriteRpc:async(n,a,guard)=>{if(!guard())throw Error('context');qa.writes.push([n,a]);if(qa.badResponse)return {...receipt(),event_id:S};if(a.p_action==='close')return {...base,revision:5,status:'closed'};return receipt()}};
 qa.mount=(options={})=>mountEventGiveaway(document.querySelector('#host'),{eventId:E,locale:'es',sessionSource:()=>qa.session,transport,...options});qa.handle=qa.mount();
 });
 await page.getByRole('button',{name:'Participar gratis'}).waitFor();assert.equal(await page.locator('#host img').count(),0);assert.equal(await page.locator('#host').innerText().then(x=>x.includes('<img src=x onerror=alert(1)>')),true);
 assert.equal(await page.evaluate(()=>qa.preDisabled&&qa.prodDenied),true);assert.ok((await page.evaluate(()=>qa.localeKeys)).every(Boolean));assert.deepEqual(await page.evaluate(()=>qa.roundtrip),await page.evaluate(()=>({eventId:qa.E,campaignId:qa.G})));assert.ok(await page.locator('a').first().getAttribute('href').then(x=>x.startsWith('http://127.0.0.1:4189/sorteo.html?')));
 await page.getByRole('button',{name:'Participar gratis'}).click();assert.equal(await page.evaluate(()=>qa.writes.length),0);
 await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Participar gratis'}).click();await page.waitForFunction(()=>qa.writes.length===1&&document.querySelector('#host').textContent.includes('Participación registrada'));
 assert.equal(await page.evaluate(()=>qa.writes[0][1].p.free_entry),true);
 await page.getByRole('button',{name:'Mi participación'}).click();await page.waitForFunction(()=>qa.reads.length===3);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.evaluate(()=>{qa.handle.dispose();qa.handle=qa.mount({readonly:true,sessionSource:()=>null})});await page.getByText('Inicia sesión en KOMBAX para participar.').waitFor();assert.equal(await page.getByRole('button',{name:'Participar gratis'}).count(),0);
 await page.evaluate(()=>{qa.handle.dispose();qa.handle=qa.mount({subject:{type:'club',id:qa.S},drafts:[{event_id:qa.E,id:'20000000-0000-4000-8000-000000000033',kind:'giveaway',status:'draft',revision:1,title:'New demo'}]})});await page.getByRole('button',{name:'Cerrar participación'}).waitFor();await page.getByRole('button',{name:'Enviar a revisión'}).waitFor();assert.equal(await page.locator('form select').nth(1).inputValue(),'1');assert.equal(await page.locator('form').innerText().then(x=>x.includes('Demo policy')),true);await page.getByRole('button',{name:'Enviar a revisión'}).click();assert.equal(await page.evaluate(()=>qa.writes.length),1);
 // Correct mutation acknowledgement but stale readback: block further writes,
 // clear authorized data, and require a successful refresh.
 await page.getByRole('button',{name:'Cerrar participación'}).click();await page.getByText('Resultado no confirmado. Actualiza antes de repetir.').waitFor();
 assert.equal(await page.getByRole('button',{name:'Cerrar participación'}).count(),0);assert.equal(await page.locator('#host article').count(),0);assert.equal(await page.evaluate(()=>qa.writes.length),2);
 await page.evaluate(()=>qa.denyRead=true);await page.getByRole('button',{name:'Actualizar'}).click();await page.getByText('No disponible. Comprueba permisos y conexión.').waitFor();assert.equal(await page.locator('#host article').count(),0);
 await page.evaluate(()=>qa.denyRead=false);await page.getByRole('button',{name:'Actualizar'}).click();await page.getByRole('button',{name:'Cerrar participación'}).waitFor();
 // Revoked reviewer/participant after context event with same account object:
 // the private DOM must disappear immediately, not only block future reads.
 await page.evaluate(()=>window.dispatchEvent(new Event('kx-workspace-identity-changed')));assert.equal(await page.locator('#host button').count(),0);
 assert.equal(await page.evaluate(()=>qa.writes.length),2);assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,'free opt-in confirmation, public readonly, no HTML, exact context invalidation, 8 languages, QR link');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
