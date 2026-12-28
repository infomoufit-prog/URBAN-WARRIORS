import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {makeNutritionFixture} from './fixtures/nutrition-20236-pglite.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const launch=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const rpcArgs={context:['p_kind','p_id'],consent:['p_kind','p_id','p_version','p_confirm'],report:['p_kind','p_id','p_from','p_to'],mutate:['p_kind','p_id','p_operation','p_data','p_request'],coach_grants:['p_club','p_kind','p_id'],coach_report:['p_grant','p_club','p_kind','p_id'],erase:['p_kind','p_id','p_confirm'],withdraw:['p_confirm']};
let checks=0;const ok=(x,m)=>{assert.ok(x,m);checks++;};
try{
for(const [width,height] of (process.env.KX_NUT_TEST_ONE?[[390,844]]:[[360,800],[390,844],[430,932],[844,390],[768,1024],[1280,900]])){
 const f=await makeNutritionFixture(),{db,act,q,id,A,B,MIN,COACH,C,D,M,OM,YM,COMP,CP,PREP,PREP2}=f;
 const page=await launch.newPage({viewport:{width,height},locale:'es-ES',acceptDownloads:true,serviceWorkers:'block'});let actor=A,external=0,downloads=0;page.on('download',()=>downloads++);
 await page.context().addInitScript(()=>{window.print=()=>{document.documentElement.dataset.qaPrint='yes';};});
 try{
 await page.exposeFunction('nutritionSql',async(name,args)=>{
  const match=/^app_kx_nutrition_([a-z_]+)_20236$/.exec(name);assert.ok(match&&rpcArgs[match[1]]);
  const keys=rpcArgs[match[1]],values=keys.map(k=>k==='p_data'?JSON.stringify(args[k]):args[k]??null),params=keys.map((k,i)=>'$'+(i+1)+(k==='p_data'?'::jsonb':'')).join(',');
  await act(actor);return q('public.'+name+'('+params+')',values);
 });
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});const file=path.resolve(root,'.'+u.pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:file,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4197/');
 await page.evaluate(async({A,B,C,D,M,OM,MIN,YM,COACH,COMP,CP,PREP,PREP2})=>{
  const {renderManagedProfileHub}=await import('/js/modules/managed-profile-hub.js'),{state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderPortalProfile}=await import('/js/modules/portal.js'),{renderCompetitionPreparation}=await import('/js/modules/competition-preparation.js'),{renderMembers}=await import('/js/modules/groups-members.js'),{openNutritionDiary,openNutritionCoachReports}=await import('/js/modules/nutrition-20236.js'),{closeModal}=await import('/js/ui/components.js');
  const empty=async()=>[],member={id:M,perfil_id:A,club_id:C,nombre:'DEMO',apellidos:'Alumno',estado:'activo',kombax_acceso_estado:'activo',kombax_acceso_modo:'alumno'};
  repos.portal.visibleMembers=async()=>[member];for(const k of ['tracking','documents','graduations'])repos.portal[k]=empty;repos.catalog.grades=empty;repos.progress.list=empty;repos.socialGeneral.status=async()=>null;repos.socialGeneral.rules=async()=>null;
  repos.kombaxProfiles.workspace=async()=>({profile:{id:CP,perfil_id:COMP,tipo:'competidor',estado:'activo',nombre_publico:'Competidor DEMO',verificacion_estado:'verificado'},modules:[],capabilities:[],managers:[],boundaries:{}});repos.kombaxProfiles.workspaceSettings=empty;repos.scopes.students=async()=>[{id:M,socio_id:M,nombre:'DEMO',apellidos:'Alumno',estado:'activo'}];
  repos.competitionPreparation.list=async()=>[{id:PREP,title:'Evento A DEMO',event_name:'Evento A DEMO',subject_name:'Alumno DEMO',status:'active',event_source:'club_event',can_log:true,can_manage:false,measurement_count:1}];repos.competitionPreparation.measurements=async()=>[];
  function session(a,role='alumno',club=C){
   state.session={id:a,club_id:club,scope:club?'club':'kombax',rol:role,roles:[role],nombre:'DEMO',club:club?{id:club,nombre:'Club DEMO'}:null};client.session={user:{id:a},access_token:'DEMO-only'};state.selectedSocioId=M;document.getElementById('app').innerHTML='<main id="main-view"></main>';window.dispatchEvent(new Event('kombax-identity-changed'));
  }
  client.rpc=async(name,args)=>window.nutritionSql(name,args);
  window.qa={session,managed:()=>renderManagedProfileHub(CP),portal:renderPortalProfile,prep:()=>renderCompetitionPreparation({socioId:M,clubId:C}),monitor:renderMembers,diary:(kind,i)=>openNutritionDiary({kind,id:i}),coach:()=>openNutritionCoachReports({clubId:C,kind:'member',id:M}),close:closeModal};
  session(A);
 },{A,B,C,D,M,OM,MIN,YM,COACH,COMP,CP,PREP,PREP2});
 // The actual student profile and canonical navigation button are exercised.
 await page.evaluate(()=>window.qa.portal());await page.locator('#portal-nutrition').waitFor();await page.locator('#portal-nutrition').click();
 await page.locator('[data-nut-consent]').check();await page.locator('[data-nut-action=consent]').click();await page.locator('[data-nut-action=add-meal]').waitFor();
 await page.locator('[data-nut-action=add-meal]').click();await page.locator('[name=food]').fill('Arroz DEMO');await page.locator('[name=quantity]').fill('120');await page.locator('[data-nut-editor] button[type=submit]').click();await page.getByText('Registro guardado y comprobado').waitFor();await page.getByText(/Arroz DEMO/).waitFor();
 await act(A);const persisted=await q("public.app_kx_nutrition_report_20236($1,$2,current_date,current_date)",['member',M]);ok(persisted.entries.some(e=>e.food==='Arroz DEMO'&&e.quantity===120),'SQL persisted actual browser entry');
 // Goal only owner, does not appear in reports.
 await page.locator('[data-nut-action=tab][data-id=goalsTab]').click();await page.locator('[data-nut-action=goal-add]').click();await page.locator('[name=title]').fill('PRIVADO OBJETIVO DEMO');await page.locator('[data-nut-goal-form] button[type=submit]').click();await page.getByText('PRIVADO OBJETIVO DEMO',{exact:true}).waitFor();
 await page.locator('[data-nut-action=tab][data-id=reportTab]').click();await page.locator('[data-nut-share] [name=coach]').selectOption(COACH);await page.locator('[data-nut-share] [name=confirmed]').check();await page.locator('[data-nut-share] button[type=submit]').click();await page.getByText('Acceso concedido y comprobado').waitFor();
 await page.locator('[data-nut-action=pdf-summary]').click();await page.locator('[data-nut-action=download]').waitFor();await page.locator('[data-nut-pdf] canvas:not([hidden])').waitFor({timeout:30000});ok(await page.locator('[data-nut-pdf] canvas').isVisible(),'actual PDF preview local worker');
 const summaryDownload=page.waitForEvent('download');await page.locator('[data-nut-action=download]').click();const summary=await summaryDownload;ok(summary.suggestedFilename().endsWith('summary.pdf'),'summary download through revalidation');
 if(width===390){await summary.saveAs('/tmp/KOMBAX-nutrition-summary-SQL-DEMO.pdf');await page.screenshot({path:'/tmp/KOMBAX-nutrition-summary-SQL-DEMO.png'});}
 // Print approved A4 bytes using popup from local PDF.js worker. Headless print is intercepted.
 if(width===390){const pop=page.waitForEvent('popup');await page.locator('[data-nut-action=print]').click();const popup=await pop;await popup.waitForFunction(()=>document.documentElement.dataset.qaPrint==='yes',{timeout:30000});ok(await popup.locator('section img').count()>=2,'A4 print sheets');ok(await popup.locator('style').innerText().then(s=>s.includes('A4 portrait')),'A4 print CSS exact format');await popup.screenshot({path:'/tmp/KOMBAX-nutrition-printed-SQL-DEMO.png'});await popup.close();}
 await page.evaluate(()=>window.qa.close());await page.evaluate(()=>window.qa.close());
 // Canonical existing preparation navigation, no invented event.
 await page.evaluate(()=>window.qa.prep());await page.locator('[data-kx-prep-open]').first().click();await page.locator('#kx-prep-nutrition').click();await page.getByText('Preparación activa',{exact:true}).waitFor();ok(await page.locator('.nut-hero').innerText().then(x=>x.includes('Evento A')),'canonical preparation scope');
 await page.evaluate(()=>window.qa.close());
 // Switch to the actual monitor's member-list screen.
 actor=COACH;await page.evaluate(({COACH,C})=>window.qa.session(COACH,'monitor',C),{COACH,C});await page.evaluate(()=>window.qa.monitor());await page.locator('[data-nut-coach-member]').click();await page.locator('[data-nut-action=read]').click();await page.getByText(/Arroz DEMO/).waitFor();ok(await page.getByText('PRIVADO OBJETIVO DEMO',{exact:true}).count()===0,'no private goals in coach report');
 await page.locator('[data-nut-action=pdf-detail]').click();await page.locator('[data-nut-pdf] canvas:not([hidden])').waitFor({timeout:30000});
 const before=downloads,dl=page.waitForEvent('download');await page.locator('[data-nut-action=download]').click();const detail=await dl;ok(detail.suggestedFilename().endsWith('detail.pdf'),'coach authorized detail download');
 if(width===390)await detail.saveAs('/tmp/KOMBAX-nutrition-coach-SQL-DEMO.pdf');
 // Revoke on real SQL, then try the already open PDF download.
 await act(A);const ctxt=await q('public.app_kx_nutrition_context_20236($1,$2)',['member',M]),grant=ctxt.grants.find(g=>g.active);await q('public.app_kx_nutrition_mutate_20236($1,$2,$3,$4::jsonb,$5)',['member',M,'revoke',JSON.stringify({id:grant.id,confirmed:true}),id()]);
 await page.locator('[data-nut-action=download]').click();await page.getByText('El informe ha cambiado o el acceso ha caducado. Vuelve a abrir la vista previa.').waitFor();ok(downloads===before+1,'revocation before download enforced in SQL');ok(await page.locator('[data-nut-pdf] canvas').count()===0,'revoked preview removed');
 // Wrong club/minor never enters diary. Direct Competitor owns separate scope.
 await page.evaluate(()=>window.qa.close());await page.evaluate(()=>window.qa.close());actor=MIN;await page.evaluate(({MIN,C})=>window.qa.session(MIN,'alumno',C),{MIN,C});await page.evaluate(YM=>window.qa.diary('member',YM),YM);await page.getByText('Disponible inicialmente para mayores de 18 años con cuenta vinculada.').waitFor();ok(await page.locator('[data-nut-consent]').count()===0,'minor denied');
 await page.evaluate(()=>window.qa.close());actor=COMP;await page.evaluate(COMP=>window.qa.session(COMP,'kombax',null),COMP);await page.evaluate(()=>window.qa.managed());await page.locator('.kx-managed-hub [data-module=nutrition]').first().click();await page.locator('[data-nut-consent]').check();await page.locator('[data-nut-action=consent]').click();await page.locator('[data-nut-action=add-meal]').waitFor();ok(await page.getByText(/Arroz DEMO/).count()===0,'competitor own standalone scope');
 ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2&&Array.from(document.querySelectorAll('.nut-card')).every(c=>c.scrollWidth<=c.clientWidth+2)),'responsive no overflow');
 ok(external===0,'no external network');
 console.log('PASS',width,'portal member, SQL persistence, goals hidden, canonical prep, monitor grant/revoke, PDF preview/download, age/competitor scope, no outside network');
 }finally{await page.close();await db.close();}
}
}finally{await launch.close();}
console.log('PASS',checks,'browser-to-SQL nutrition integration checks');
