import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {trainingSoundFiles,trainingSampleLabel} from '../web/js/ui/training-timer-sounds.js';
const expected={
 'campana-ring.wav':'9fbe24894ae016f8ee085c34076214f19cd5b97d',
 'bocina.wav':'9b4208aa7cb87945195ee0714ec77a8910ace214',
 'gong.wav':'6ebd1841c5650e9e155a03acc6f5eb2e67ce471c',
 'silbato.wav':'5f91c855d7457e24cba0d293b16f67751cce1d67',
 'cuenta-atras.wav':'f318da91bdab43fa7e9187f7a4b87ab0fcd17098',
 'final.wav':'a6c44f9e424274e8e10d162186d9ed7559ef02f2'
};
assert.equal(Object.keys(trainingSoundFiles).length,6);
for(const [effect,file] of Object.entries(trainingSoundFiles)){
 const data=await readFile(new URL('../web/assets/training-timer/sounds/'+file,import.meta.url));
 assert.equal(data.toString('ascii',0,4),'RIFF');
 assert.equal(data.toString('ascii',8,12),'WAVE');
 const sha=createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
 assert.equal(sha,expected[file]);
 assert.notEqual(trainingSampleLabel(effect,'es'),effect);
}
const ui=await readFile(new URL('../web/js/ui/round-timer.js',import.meta.url),'utf8');
assert.match(ui,/if\(!competition&&Object\.hasOwn\(trainingSoundFiles,effect\)\)/);
assert.match(ui,/if\(!competition\)\{if\(effect==='prepare'\)effect='tick';if\(effect!=='tick'\)return;music\?\.duck\(180\);\}/);
assert.match(ui,/sharedRoutine\?legacySoundTypes:soundTypes/);
const sw=await readFile(new URL('../web/service-worker.js',import.meta.url),'utf8');
// The worker caches bundled assets on first use; installing it must not download audio.
const {runInNewContext}=await import('node:vm');
const handlers={},stored=new Map(),network=[];
const cache={match:async req=>stored.get(req.url)?.clone(),put:async(req,res)=>{stored.set(req.url,res.clone());}};
const scope='https://fixture.invalid/';
let skipped=false,claimed=false;
const fakeFetch=async req=>{network.push(req.url);return new Response('fixture',{headers:{'content-type':req.url.includes('.css')?'text/css':'audio/wav','cache-control':'public'}});};
const self={registration:{scope},location:{origin:'https://fixture.invalid'},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{skipped=true},clients:{claim:async()=>{claimed=true}}};
runInNewContext(sw,{self,URL,Request,Response,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>true},fetch:fakeFetch});
let task;handlers.install({waitUntil:p=>{task=p}});await task;
assert.ok(skipped);assert.equal(network.filter(u=>u.endsWith('.wav')).length,0,'audio never blocks install');
handlers.activate({waitUntil:p=>{task=p}});await task;assert.ok(claimed);
for(const file of Object.values(trainingSoundFiles)){
 const req=new Request(scope+'assets/training-timer/sounds/'+file);
 const before=network.length;handlers.fetch({request:req,respondWith:p=>{task=p}});await task;
 assert.ok(stored.has(req.url));assert.equal(network.length,before+1);
 handlers.fetch({request:req,respondWith:p=>{task=p}});await task;assert.equal(network.length,before+1,'second request uses offline cache');
}
let handled=false;handlers.fetch({request:new Request(scope+'assets/training-timer/sounds/gong.wav',{headers:{range:'bytes=0-8'}}),respondWith:()=>{handled=true}});assert.equal(handled,false,'range remains native');
console.log('OK: six original training cues, selector, countdown and offline asset contract');
