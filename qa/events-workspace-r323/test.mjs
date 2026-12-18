import assert from 'node:assert/strict';
import {chromium} from '../r315/browser-deps/node_modules/playwright-core/index.mjs';
const origin='http://127.0.0.1:5197',key='uw2_supabase_session',id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const session=(access_token,n)=>JSON.stringify({access_token,expires_at:Math.floor(Date.now()/1000)+3600,user:{id:id(n)}});
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--disable-sync']});
function createCase(viewport){return browser.newContext({viewport});}
async function route(ctx){await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')||r.request().url().startsWith('blob:')?r.continue():r.abort());}
try{
 const owner=await createCase({width:1280,height:900});await route(owner);await owner.addInitScript(({key,json})=>localStorage.setItem(key,json),{key,json:session('organizador',1)});
 const p=await owner.newPage();await p.goto(origin+'/fixture-inbox');const ev=p.getByRole('link',{name:'Kombax Fight Night local'});await ev.waitFor();await ev.click();
 await p.getByRole('heading',{name:/Grupos de Events|Events Groups/}).first().waitFor();
 await p.locator('[data-ew-room="organization"]').click();await p.getByText('Gestionar acceso',{exact:true}).click();
 await p.getByLabel('Correo de la persona').fill('nueva@example.test');await p.getByRole('button',{name:'Crear enlace de invitación'}).click();
 const field=p.getByLabel('Enlace privado · No se envía automáticamente');await field.waitFor();const link=await field.inputValue();
 const scanner=await createCase({width:800,height:650});await route(scanner);
 await scanner.addInitScript(({key,json})=>localStorage.setItem(key,json),{key,json:session('invitado',5)});
 const scan=await scanner.newPage();await scan.goto(link);await scan.getByRole('button',{name:'Aceptar invitación'}).waitFor();
 assert.equal(await scan.locator('[data-ew-room]').count(),0);
 await scanner.close();

 const mobile=await createCase({width:390,height:850});await route(mobile);const member=await mobile.newPage();await member.goto(link);
 await member.getByRole('link',{name:/Crear o acceder a mi cuenta|Create or access my account/}).waitFor({timeout:10000}).catch(async e=>{console.log('Guest view',member.url(),await member.locator('body').innerText());throw e;});assert.equal(new URL(member.url()).hash,'');
 await member.evaluate(({key,json})=>localStorage.setItem(key,json),{key,json:session('externo',4)});
 await member.getByRole('button',{name:'Volver a comprobar mi cuenta'}).click();await member.getByRole('button',{name:'Aceptar invitación'}).click();
 await member.getByText('No se pudo completar.',{exact:false}).waitFor();
 await member.evaluate(({key,json})=>localStorage.setItem(key,json),{key,json:session('invitado',5)});
 // A storage event represents sign-in in the separate Kombax tab.
 await member.evaluate(key=>dispatchEvent(new StorageEvent('storage',{key,oldValue:'old',newValue:'new'})),key);
 await member.getByText('nueva@example.test',{exact:false}).waitFor();await member.getByRole('button',{name:'Aceptar invitación'}).click();
 await member.getByLabel('Mensaje de coordinación').fill('Prueba integrada del nuevo equipo');await member.getByRole('button',{name:'Enviar',exact:true}).click();
 await member.getByText('Prueba integrada del nuevo equipo',{exact:true}).waitFor();assert.equal(await member.locator('[data-ew-room]').count(),1);
 assert.equal(await member.locator('input[type=file]').count(),0);
 assert.equal(await member.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const fromEvent=await mobile.newPage();await fromEvent.goto(origin+'/fixture-event');
 await fromEvent.getByRole('link',{name:'Grupos de Events'}).click();await fromEvent.locator('[data-ew-room="organization"]').click();
 await fromEvent.getByText('Prueba integrada del nuevo equipo',{exact:true}).waitFor();await fromEvent.close();

 await p.getByRole('button',{name:'Actualizar',exact:true}).click();await p.getByText('Prueba integrada del nuevo equipo',{exact:true}).waitFor();
 await p.getByText('Gestionar acceso',{exact:true}).click();const entry=p.locator('.ew-roster>div').filter({hasText:'Alex Cuenta Kombax'});await entry.getByRole('button',{name:'Quitar acceso'}).click();
 await member.getByRole('button',{name:'Actualizar',exact:true}).click();await member.getByText('No tienes eventos con acceso a coordinación.').waitFor();
 await mobile.close();await owner.close();
 console.log('PASS compiled gateway from inbox, private link across account change, wrong account denial, chat between 2 fixtures, revocation, mobile, media capability closed; automatic preview does not consume invite; same workspace from Events and Mensajería');
}finally{await browser.close();}
