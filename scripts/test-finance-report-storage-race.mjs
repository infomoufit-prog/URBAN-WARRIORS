import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const hash=bytes=>createHash('sha256').update(Uint8Array.from(bytes)).digest('hex');
import {publishFinanceReport} from '../supabase/functions/_shared/finance-report-storage.ts';
const payload={id:'report1',club_id:'clubA',identificador:'KX-FIN-11'};
const objects=new Map(),deletes=[],uploads=[];let attached=null,uncertain=false;
const service={storage:{from(name){assert.equal(name,'finance-reports');return{
 async upload(path,bytes,opts){assert.equal(opts.upsert,false);assert.equal(opts.cacheControl,'private, max-age=0');assert.ok(!objects.has(path));objects.set(path,[...bytes]);uploads.push(path);return {error:null};},
 async remove(paths){for(const path of paths){assert.notEqual(path,attached?.archivo_path);deletes.push(path);objects.delete(path);}return {error:null};}
}}},async rpc(name,args){assert.equal(name,'app_finance_v2_report_file_attach_v145');assert.equal(args.p_report_id,payload.id);if(!attached)attached={ok:true,report_id:payload.id,archivo_path:args.p_path,sha:args.p_sha256};if(uncertain)throw Error('network uncertain after commit');return {data:attached,error:null};}};
const run=(requestId,val)=>publishFinanceReport({service,payload,bytes:Uint8Array.of(val),sha:hash([val]),year:'2026',requestId});
const [a,b]=await Promise.all([run('attemptA',1),run('attemptB',2)]);
assert.equal([a,b].filter(x=>x.existing).length,1);const winner=[a,b].find(x=>!x.existing),loser=[a,b].find(x=>x.existing);
assert.equal(winner.archivo_path,loser.archivo_path);assert.equal(winner.archivo_sha256,attached.sha);assert.equal(loser.archivo_sha256,undefined);
assert.equal(objects.size,1);assert.equal(hash(objects.get(winner.archivo_path)),winner.archivo_sha256);assert.equal(deletes.length,1);assert.notEqual(uploads[0],uploads[1]);
uncertain=true;attached=null;await assert.rejects(run('uncertain',3),/network uncertain/);assert.ok(objects.has(attached.archivo_path));assert.equal(deletes.length,1);
uncertain=false;const recovered=await run('retry',4);assert.equal(recovered.existing,true);assert.equal(recovered.archivo_path,attached.archivo_path);assert.deepEqual(objects.get(attached.archivo_path),[3]);assert.equal(deletes.length,2);
console.log('PASS concurrent attach: single immutable winner, loser hash not misrepresented, uncertain RPC does not delete attached PDF, retry returns winner');
