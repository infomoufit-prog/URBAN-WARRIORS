const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require(process.env.KOMBAX_PUPPETEER_PATH || 'puppeteer-core');
(async () => {
  const b = await puppeteer.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  try {
    for(const width of [360,390,430,1280]){
      const p=await b.newPage();await p.setViewport({width,height:900});
      const errors=[];p.on('pageerror',e=>errors.push(String(e)));
      await p.setRequestInterception(true);
      p.on('request',req=>{
        const url=new URL(req.url());
        if(url.hostname!=='127.0.0.1')return req.respond({status:200,contentType:'application/json',body:'[]'});
        if(url.pathname==='/')return req.respond({status:200,contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><script src="/config.js"></script><body></body>'});
        const root=path.resolve('web'),f=path.resolve(root,'.'+url.pathname);
        if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return req.respond({status:404,body:''});
        return req.respond({status:200,contentType:url.pathname.endsWith('.js')?'text/javascript':'application/octet-stream',body:fs.readFileSync(f)});
      });
      await p.goto('http://127.0.0.1:4141/');
      await p.evaluate(async()=>{
        const {backend,client}=await import('/js/core/backend.js');const i=await import('/js/i18n/index.js');const tr=await import('/js/i18n/user-content-translation.js');
        localStorage.setItem('kombax_i18n_auto_translate_public_v1','0');i.setLocale('es');
        let requests=[],opens=0;
        client.select=async()=>[];
        backend.invokeFunction=async(name,body)=>{requests.push(body);const same=body.source_text==='Desconocido';return {ok:true,same_language:same,translated_text:same?body.source_text:'Traducido '+body.source_text,source_locale:same?'es':'en',target_locale:body.target_locale};};
        const field=(id,type,locale,txt)=>'<p '+tr.contentTranslationAttrs({contentId:id,contentType:type,sourceLocale:locale,visibility:'public'})+'>'+txt+'</p>';
        document.body.innerHTML='<article id="same">'+field('s','event_summary','es','Información')+'</article><article id="group" data-kx-translation-group>'+field('g','showcase_product_name','en','Title')+field('g','showcase_product_summary','en','Description')+'</article><article id="unknown">'+field('u','event_summary','','Desconocido')+'</article>';
        document.querySelector('#group').addEventListener('click',()=>opens++);
        tr.installUniversalContentTranslation();
        window.qa={requests,opens:()=>opens,i};
      });
      const get=sel=>p.$eval(sel,e=>({hidden:e.hidden,display:e.style.display,txt:e.textContent}));
      assert.equal((await get('#same [data-kx-translation-controls]')).hidden,true);
      assert.equal(await p.$$eval('#group [data-kx-translation-controls]',e=>e.length),1);
      assert.match((await get('#group [data-kx-translate-action]')).txt,/Ver traducción/);
      assert.match((await get('#unknown [data-kx-translate-action]')).txt,/Detectar idioma/);
      await p.click('#group [data-kx-translate-action]');await p.waitForFunction(()=>document.querySelector('#group [data-kx-translate-action]').textContent==='Ver original');
      assert.deepEqual(await p.$$eval('#group p',e=>e.map(x=>x.textContent)),['Traducido Title','Traducido Description']);
      assert.equal(await p.evaluate(()=>qa.opens()),0);
      assert.equal(await p.evaluate(()=>qa.requests.length),2);
      await p.click('#group [data-kx-translate-action]');assert.deepEqual(await p.$$eval('#group p',e=>e.map(x=>x.textContent)),['Title','Description']);
      await p.click('#unknown [data-kx-translate-action]');await p.waitForFunction(()=>document.querySelector('#unknown [data-kx-translation-controls]').hidden);
      await p.evaluate(()=>qa.i.setLocale('en'));assert.equal((await get('#group [data-kx-translation-controls]')).hidden,true);
      assert.equal((await get('#same [data-kx-translation-controls]')).hidden,false);
      assert.deepEqual(errors,[]);await p.close();console.log('PASS',width,'group one action, same hidden, unknown detection, locale reset, no card navigation');
    }
  }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
