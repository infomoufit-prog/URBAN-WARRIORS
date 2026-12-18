import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from '../r315/browser-deps/node_modules/playwright-core/index.mjs';
const web='http://127.0.0.1:5198',out=process.argv[2]; 
test('Events Groups displays the conversation at mobile, tablet and desktop widths',async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--disable-sync']});
 try{
 for(const [name,width,height] of [['movil',390,844],['tablet-vertical',768,1024],['tablet-horizontal',1024,768],['ordenador',1440,900],['monitor',1920,1080]]){
  const co=await b.newContext({viewport:{width,height},isMobile:name==='movil',hasTouch:name!=='ordenador'});
  await co.route('**/*',r=>r.request().url().startsWith(web+'/')?r.continue():r.abort());
  const p=await co.newPage();await p.goto(web);await p.selectOption('#account','organizador');await p.getByRole('button',{name:'Usar esta cuenta'}).click();
  await p.getByRole('link',{name:'Abrir Mensajería de prueba'}).click();await p.getByRole('link',{name:'Kombax Fight Night local'}).click();
  await p.getByRole('heading',{name:'Grupos de Events'}).waitFor();
  await p.locator('[data-ew-room="organization"]').click();await p.getByLabel('Mensaje de coordinación').waitFor();
  const metrics=await p.evaluate(()=>{const q=s=>document.querySelector(s), root=q('#event-workspace-r323').getBoundingClientRect(), grid=q('.ew-grid').getBoundingClientRect(),pane=q('.ew-panel').getBoundingClientRect(),log=q('.ew-history').getBoundingClientRect();return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,root:root.width,grid:grid.width,room:pane.width,history:log.height,columns:getComputedStyle(q('.ew-grid')).gridTemplateColumns.split(' ').length};});
  assert.equal(metrics.overflow,false);assert.ok(metrics.root>=width*.96);assert.ok(metrics.room>width*(width<=820?.90:.66));assert.ok(metrics.history>=178);assert.equal(metrics.columns,width<=820?1:2);
  if(out){await fs.mkdir(out,{recursive:true});await p.screenshot({path:out+'/'+name+'.png',fullPage:true});}
  console.log(name,metrics);await co.close();
 }
 }finally{await b.close();}
});
