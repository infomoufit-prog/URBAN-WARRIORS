import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import {chromium} from '../r315/browser-deps/node_modules/playwright-core/index.mjs';
const web='http://127.0.0.1:'+(process.env.KX_R324_LOCAL_PORT==='5199'?'5199':'5198');
const PNG=await sharp({create:{width:64,height:48,channels:3,background:'#147a8c'}}).png().toBuffer();
const MP4=await fs.readFile(new URL('../r315/fixture-public-video.mp4',import.meta.url));
test('compiled browser, native image and video, same private serving reference denied after revocation',async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--disable-sync']});
 const owner=await b.newContext({viewport:{width:1270,height:910}}), guest=await b.newContext({viewport:{width:390,height:850}});
 for(const c of [owner,guest])await c.route('**/*',r=>r.request().url().startsWith(web+'/')||r.request().url().startsWith('blob:')?r.continue():r.abort());
 async function login(p,account){await p.goto(web);await p.selectOption('#account',account);await p.getByRole('button',{name:'Usar esta cuenta'}).click();}
 try{
  const ownerPage=await owner.newPage();await login(ownerPage,'organizador');
  await ownerPage.getByRole('link',{name:'Abrir Mensajería de prueba'}).click();
  await ownerPage.getByRole('link',{name:'Kombax Fight Night local'}).click();
  await ownerPage.locator('[data-ew-room="organization"]').click();
  await ownerPage.getByText('Gestionar acceso',{exact:true}).click();
  await ownerPage.getByLabel('Correo de la persona').fill('nueva@example.test');await ownerPage.getByRole('button',{name:'Crear enlace de invitación'}).click();
  const field=ownerPage.getByLabel('Enlace privado · No se envía automáticamente');await field.waitFor();const link=await field.inputValue();
  const member=await guest.newPage();await login(member,'invitado');await member.goto(link);
  await member.getByRole('button',{name:'Aceptar invitación'}).click();
  const box=member.getByLabel('Foto o vídeo');await box.waitFor();
  await box.setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:PNG});
  const photo=member.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('kx-event-media-r324'));await member.getByRole('button',{name:'Adjuntar'}).click();assert.equal((await photo).status(),200);
  await member.getByRole('button',{name:'Abrir imagen'}).waitFor();
  const ownerBox=ownerPage.getByLabel('Foto o vídeo');await ownerBox.setInputFiles({name:'fixture.mp4',mimeType:'video/mp4',buffer:MP4});
  const uploaded=ownerPage.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('kx-event-media-r324'));await ownerPage.getByRole('button',{name:'Adjuntar'}).click();assert.equal((await uploaded).status(),200);
  await member.getByRole('button',{name:'Actualizar',exact:true}).click();
  await member.getByRole('button',{name:'Abrir imagen'}).click();
  await member.locator('.ew-history img').evaluate(img=>img.decode());
  const served=member.waitForResponse(r=>r.request().method()==='GET'&&r.url().includes('kx-event-media-r324'));
  await member.getByRole('button',{name:'Abrir vídeo'}).click();const ref=await served;assert.equal(ref.status(),200);
  assert.equal((await ref.allHeaders())['cache-control'],'private, no-store');await member.locator('.ew-history video').waitFor();
  const refUrl=ref.url();
  await ownerPage.getByText('Gestionar acceso',{exact:true}).click();await ownerPage.locator('.ew-roster>div').filter({hasText:'Alex Cuenta Kombax'}).getByRole('button',{name:'Quitar acceso'}).click();
  await ownerPage.getByText('Acceso retirado.',{exact:true}).waitFor(); 
  const s=await member.evaluate(async url=>{
   const access_token=JSON.parse(localStorage.getItem('uw2_supabase_session')).access_token;return (await fetch(url,{headers:{Authorization:'Bearer '+access_token},cache:'no-store'})).status;
  },refUrl);assert.equal(s,404);
 }finally{await b.close();}
});
