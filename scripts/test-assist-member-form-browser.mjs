import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
import fs from 'node:fs/promises';
const copySource=await fs.readFile(new URL('../web/js/i18n/assist-member-form-copy.js',import.meta.url),'utf8');
const source=(await fs.readFile(new URL('../web/js/ui/assist-member-form.js',import.meta.url),'utf8')).replace("'../i18n/assist-member-form-copy.js'",()=>JSON.stringify('data:text/javascript;charset=utf-8,'+encodeURIComponent(copySource)));
const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const width of [360,390,430,768,1280]){
 const page=await browser.newPage({viewport:{width,height:width===768?1024:800}});
 await page.route('http://127.0.0.1:17777/**',route=>route.fulfill({contentType:'text/html',body:'<main id="root"></main><style>body{margin:0;padding:16px;background:#0a101a;color:white;font:16px system-ui}label,fieldset{display:block;min-width:0}input,select,textarea{display:block;max-width:100%;box-sizing:border-box;width:100%}input[type=checkbox]{display:inline;width:auto}button{max-width:100%;white-space:normal}dl{overflow-wrap:anywhere}dd{margin:0}.row-actions{display:flex;flex-wrap:wrap}</style>'}));
 await page.goto('http://127.0.0.1:17777/');
 await page.evaluate(async src=>{
 const m=await import(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));
 const id=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0');const club=id(1),actor=id(2),discipline=id(3),group=id(4),tariff=id(5),member=id(6);window.calls=[];window.saved=[];let active=true;
 const ctx={session:{id:actor,club_id:club,rol:'direccion',club:{nombre:'DEMO Test'}},tenantRef:'club:'+club};window.change=()=>{active=false;window.dispatchEvent(new Event('kombax-account-context-changed'))};
 let last;const catalog={disciplines:[{id:discipline,club_id:club,nombre:'Boxing'}],groups:[{id:group,club_id:club,disciplina_id:discipline,nombre:'Morning'}],tariffs:[{id:tariff,club_id:club,nombre:'Demo'}]};
 const transportFactory=async()=>({role:async()=>true,catalog:async()=>catalog,save:async(d,key)=>{window.calls.push({op:d.operation,key});last=d;return {ok:true,request_id:key,operation:d.operation,backend_version:'1.6.0',data:{id:member,socio_id:member,selected:d.payload.enrollments?.length}}},verify:async(d)=>{const p=d.type==='member'?d.payload.member:d.payload;return [{id:member,club_id:club,nombre:p.nombre,apellidos:p.apellidos,fecha_nacimiento:p.fecha_nacimiento,estado:d.type==='member'?p.estado:'enviada',fecha_alta:p.fecha_alta,tarifa_id:p.tarifa_id,tipo_solicitud:p.tipo_solicitud,disciplina_id:p.disciplina_id,grupo_id:p.grupo_id}]},verifyLinks:async()=>last.payload.enrollments.map(x=>({...x,club_id:club,socio_id:member,activa:true}))});
 window.mount=()=>m.mountAssistMemberForm(document.querySelector('#root'),{getContext:()=>ctx,isCurrent:()=>active,transportFactory,onSaved:r=>window.saved.push(r)});await window.mount();
 },source);
 const F=key=>page.locator('[name="'+key+'"]');
 await F('nombre').fill('Demo');await F('apellidos').fill('Synthetic');await F('fecha_nacimiento').fill('2015-01-01');await F('email').fill('guardian@example.invalid');await page.locator('input[type=checkbox]').last().check();await page.getByRole('button',{name:'Revisar',exact:true}).click();
 assert.match(await page.getByRole('alert').textContent(),/tutor/i);assert.equal(await page.evaluate(()=>calls.length),0);
 await F('tutor_nombre').fill('Guardian');await F('parentesco').fill('Madre');await F('disciplina_id').selectOption({label:'Boxing'});await F('grupo_id').selectOption({label:'Morning'});await F('tarifa_id').selectOption({label:'Demo'});
 await page.getByRole('button',{name:'Revisar',exact:true}).click();assert.ok(await page.getByText('Dirección y Secretaría recibirán un aviso interno.',{exact:false}).isVisible());assert.equal(await page.evaluate(()=>calls.length),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.getByRole('button',{name:'Confirmar y guardar',exact:true}).click();await page.getByText('Guardado y verificado',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>calls.length),1);assert.equal(await page.evaluate(()=>saved[0].verified),true);
 await page.evaluate(()=>window.mount());await F('mode').selectOption('existing');await F('nombre').fill('Private');await F('apellidos').fill('Synthetic');await F('fecha_nacimiento').fill('1990-01-01');await page.locator('fieldset input[type=checkbox]').last().check();await page.locator('input[type=checkbox]').last().check();await page.getByRole('button',{name:'Revisar',exact:true}).click();assert.ok(await page.getByText('Solo para un alumno ya matriculado.',{exact:false}).isVisible());await page.evaluate(()=>window.change());assert.equal(await page.locator('#root').textContent(),'');assert.equal(await page.evaluate(()=>calls.length),1);await page.close();console.log('PASS inline member form '+width+'px');
}}finally{await browser.close()}
