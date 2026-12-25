import assert from 'node:assert/strict';
import {readWorkspaceLocation,installWorkspaceHistory} from '../web/js/core/workspace-location.js';
globalThis.window=new EventTarget();
globalThis.location={href:'https://example.invalid/?kx_space=profile:a'};
let count=0, fallback=0;let release;
const seen=[];
const stop=installWorkspaceHistory({restore:async()=>{
  const key=readWorkspaceLocation();seen.push(key);count++;
  if(key==='profile:a')await new Promise(r=>release=r);
  return true;
},onFallback:()=>fallback++});
window.dispatchEvent(new Event('popstate'));window.dispatchEvent(new Event('hashchange'));
await new Promise(r=>setImmediate(r));assert.equal(count,1);
location.href='https://example.invalid/?kx_space=profile:b';
window.dispatchEvent(new Event('popstate'));window.dispatchEvent(new Event('hashchange'));
location.href='https://example.invalid/?kx_space=club:club-a:alumno';
window.dispatchEvent(new Event('popstate'));window.dispatchEvent(new Event('hashchange'));
release();await new Promise(r=>setImmediate(r));
assert.deepEqual(seen,['profile:a','club:club-a:alumno']);
assert.equal(count,2);assert.equal(fallback,0);
location.href='https://example.invalid/?kx_space=club:unknown:!';window.dispatchEvent(new Event('popstate'));
await new Promise(r=>setImmediate(r));assert.equal(fallback,1);stop();
window.dispatchEvent(new Event('hashchange'));await new Promise(r=>setImmediate(r));assert.equal(fallback,1);
console.log('PASS history double event deduplication, stale queued destination skipped, invalid hint fallback and listener teardown');
let unpause,oldGuard;const applied=[];
location.href='https://example.invalid/?kx_space=profile:a';
const stopRace=installWorkspaceHistory({restore:async guard=>{
  if(!oldGuard){oldGuard=guard;await new Promise(r=>unpause=r);}
  if(guard())applied.push(readWorkspaceLocation());
  return true;
},onFallback:()=>assert.fail('unexpected fallback')});
window.dispatchEvent(new Event('popstate'));await new Promise(r=>setImmediate(r));
location.href='https://example.invalid/?kx_space=profile:b';window.dispatchEvent(new Event('popstate'));
location.href='https://example.invalid/?kx_space=profile:a';window.dispatchEvent(new Event('popstate'));
assert.equal(oldGuard(),false);unpause();await new Promise(r=>setImmediate(r));
assert.deepEqual(applied,['profile:a']);stopRace();
console.log('PASS A→B→A generation invalidates obsolete same-URL restore');
