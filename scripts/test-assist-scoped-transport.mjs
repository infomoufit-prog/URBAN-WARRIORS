import assert from 'node:assert/strict';
import {SupabaseClient} from '../web/js/core/supabase.js';
const original=globalThis.fetch;const client=new SupabaseClient({url:'https://example.invalid',anonKey:'qa'},{persistAuth:false});
const set=(id='one')=>{client.session={user:{id},access_token:`identity-${id}`,refresh_token:'fixture-refresh'};};let calls=0,live=true;
try{
 set();client.fresh=async()=>client.session;globalThis.fetch=async(_url,options)=>{calls++;assert.equal(options.headers.Authorization,'Bearer identity-one');assert.equal(options.assertCurrent,undefined);return new Response('{"ok":true}');};
 assert.deepEqual(await client.rpc('fixture',{},()=>live),{ok:true});assert.equal(calls,1);
 client.fresh=async()=>{set('two');return client.session;};await assert.rejects(client.rpc('fixture',{},()=>live),/KX_ASSIST_CONTEXT_CHANGED/);assert.equal(calls,1);
 set();client.fresh=async()=>{live=false;return client.session;};await assert.rejects(client.invokeFunction('fixture',{},100,()=>live),/KX_ASSIST_CONTEXT_CHANGED/);assert.equal(calls,1);
 live=true;client.fresh=async()=>client.session;globalThis.fetch=async()=>{calls++;return new Response('{"message":"expired"}',{status:401});};let retries=0;client.refresh=async()=>{retries++;return client.session;};await assert.rejects(client.invokeFunction('fixture',{},100,()=>live),{code:'AUTH_EXPIRED'});assert.equal(retries,0);assert.equal(calls,2);assert.equal(client.session.user.id,'one');
 globalThis.fetch=async()=>{calls++;live=false;return new Response('{"ok":true}');};await assert.rejects(client.rpc('fixture',{},()=>live),/KX_ASSIST_CONTEXT_CHANGED/);assert.equal(calls,3);
 console.log('PASS scoped Assist transport: exact token, refresh actor/context, no retry after rejection, stale result denied; mocked network only');
}finally{globalThis.fetch=original;}
