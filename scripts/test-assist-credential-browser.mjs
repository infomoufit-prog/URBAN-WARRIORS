import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const root=path.resolve('web'),server=createServer(async(req,res)=>{try{if(req.url==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><meta name="viewport" content="width=device-width"><main id="chat"></main>');}const file=path.resolve(root,'.'+req.url);if(!file.startsWith(root+'/'))throw Error();res.setHeader('content-type','application/javascript');res.end(await fs.readFile(file));}catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:800}});
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(async()=>{
   const {mountAssistCredentialWorkflow}=await import('/js/ui/assist-credential-workflows.js');
   const u=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),ctx={session:{id:u(1),club_id:u(2),rol:'direccion'},tenantRef:'club:'+u(2)};
   window.test={ctx,writes:0,opened:0,readbacks:0,saved:0,handoffs:0,records:[],valid:true};
   const t=window.test;
   window.mount=async id=>await mountAssistCredentialWorkflow(document.getElementById('chat'),{workflowId:id,getContext:()=>t.ctx,isCurrent:()=>t.valid,transportFactory:async()=>({role:async()=>true,members:async()=>[{id:u(3),club_id:u(2),perfil_id:null,nombre:'DEMO',apellidos:'TEST',estado:'activo'}],licenses:async()=>{t.readbacks++;return t.records},save:async(p,requestId)=>{t.writes++;const r={...p,id:u(4),federation_profile_id:null,status:'Registrada por el club'};t.records=[r];return {ok:true,operation:'federation.license.save',request_id:requestId,data:{id:r.id,internal:true,federation_profile_id:null,status:r.status}}}}),nativeOpen:async()=>{t.opened++},onSaved:()=>{t.saved++},onHandoff:()=>{t.handoffs++}});
   window.dispose=await window.mount('club.license.internalDraft');
  });
  await page.locator('[name=holder]').selectOption({index:1});
  await page.locator('[name=discipline]').fill('Boxeo');await page.locator('[name=season]').fill('2027');
  await page.getByText('Revisar borrador',{exact:true}).click();
  assert.equal(await page.evaluate(()=>window.test.writes),0);
  await page.locator('[name=authorized]').check();await page.getByText('Revisar borrador',{exact:true}).click();
  await page.getByText('Confirmar y guardar',{exact:true}).dblclick({force:true}).catch(()=>{});
  await page.getByText('Registro privado guardado y verificado.',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>[window.test.writes,window.test.readbacks,window.test.saved]),[1,2,1]);
  await page.evaluate(async()=>{window.dispose();window.dispose=await window.mount('personal.sportId')});
  assert.equal(await page.evaluate(()=>window.test.opened),0);
  await page.getByText(/Mi Club → Sport ID personal/).waitFor();
  assert.equal(await page.locator('main button').count(),0);assert.equal(await page.evaluate(()=>window.test.opened),0);
  await page.evaluate(async()=>{window.dispose();window.dispose=await window.mount('club.license.internalDraft')});
  await page.locator('[name=holder]').selectOption({index:1});await page.locator('[name=discipline]').fill('Boxeo');await page.locator('[name=season]').fill('2027');await page.locator('[name=authorized]').check();await page.getByText('Revisar borrador',{exact:true}).click();
  await page.evaluate(()=>{window.test.valid=false;window.dispatchEvent(new Event('kx:workspace-identity-changed'))});
  assert.equal(await page.locator('main').innerText(),'');assert.equal(await page.evaluate(()=>window.test.writes),1);
  await page.close();
 }
 console.log('Assist credential chat component: 5 widths; consent, preview, confirm once, readback, text route without opening and stale scope PASS (synthetic transport)');
}finally{await browser.close();server.close();}
