import assert from 'node:assert/strict';
import {archiveCategory,archiveIntent,createPrivateArchive,privateArchiveScope} from '../web/js/core/assist-private-archive.js';
import {assistArchiveCopy} from '../web/js/i18n/assist-private-archive-copy.js';
const actor='11111111-1111-4111-8111-111111111111',club='22222222-2222-4222-8222-222222222222',foreign='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444';
const csv=new File(['name,value\nDemo,1\n'],'demo.csv',{type:'text/csv'});
let ctx,active,permission,calls,rows,opts,clock;
function fixture(extra={}){ctx={session:{id:actor,club_id:club,rol:'direccion'},workspace:null,tenantRef:'club:'+club};active=true;permission=true;calls=[];rows=[];opts=extra;clock=100;return createPrivateArchive({getContext:()=>ctx,isCurrent:()=>active,allowManagement:async()=>permission,spreadsheetEnabled:()=>true,now:()=>clock,transport:{
 write:async(name,args,guard)=>{guard();calls.push(name);if(name.endsWith('_reserve')){assert.equal(args.p_club_id,club);assert.equal(args.p_mime_type,'text/csv');rows=[{id,club_id:club,filename:args.p_filename,nombre:args.p_nombre,category:args.p_category,mime_type:args.p_mime_type,estado:'vigente'}];return {id,storage_path:(opts.foreign?foreign:club)+'/'+id+'.csv'};}assert.equal(args.p_id,id);return {id,estado:'vigente'};},
 upload:async(bucket,path,file,upsert,guard)=>{guard();calls.push('upload');assert.equal(bucket,'kx-entity-documents');assert.equal(path,club+'/'+id+'.csv');assert.equal(file.type,'text/csv');assert.equal(upsert,false);if(opts.change)active=false;},
 read:async(name,args)=>{calls.push(name);assert.equal(args.p_club_id,club);return opts.missing?[]:rows;}
 }});}
assert.equal(archiveIntent('Archiva este documento'),true);assert.equal(archiveCategory('Archiva en facturas'),'facturas');assert.equal(archiveCategory('facturas y gastos'),null);
let a=fixture();let p=await a.prepare([csv],'facturas');assert.equal(calls.length,0);await assert.rejects(a.confirm(p.token),/ARCHIVE_CONFIRM/);assert.equal(calls.length,0);let r=await a.confirm(p.token,{confirmed:true});assert.equal(r.verified,true);assert.equal(r.completed.length,1);assert.equal(calls.length,4);await assert.rejects(a.confirm(p.token,{confirmed:true}),/ARCHIVE_CONFIRM/);
a=fixture();await assert.rejects(a.prepare([csv,csv],'facturas'),/ARCHIVE_DUPLICATE/);assert.equal(calls.length,0);
a=fixture();permission=false;await assert.rejects(a.prepare([csv],'facturas'),/ARCHIVE_PERMISSION/);assert.equal(calls.length,0);
a=fixture();p=await a.prepare([csv],'facturas');permission=false;r=await a.confirm(p.token,{confirmed:true});assert.equal(r.verified,false);assert.equal(calls.length,0);
a=fixture();p=await a.prepare([csv],'facturas');ctx.session.club_id=foreign;await assert.rejects(a.confirm(p.token,{confirmed:true}),/ARCHIVE_SCOPE/);assert.equal(calls.length,0);
a=fixture();p=await a.prepare([csv],'facturas');clock+=180001;await assert.rejects(a.confirm(p.token,{confirmed:true}),/ARCHIVE_CONFIRM/);assert.equal(calls.length,0);
a=fixture({foreign:true});p=await a.prepare([csv],'facturas');r=await a.confirm(p.token,{confirmed:true});assert.equal(r.ok,false);assert.equal(calls.length,1);
a=fixture({change:true});p=await a.prepare([csv],'facturas');r=await a.confirm(p.token,{confirmed:true});assert.equal(r.ok,false);assert.equal(r.pending,id);assert.equal(calls.length,2);
a=fixture({missing:true});p=await a.prepare([csv],'facturas');r=await a.confirm(p.token,{confirmed:true});assert.equal(r.ok,false);assert.equal(r.completed.length,0);assert.equal(r.pending,id);
a=fixture();p=await a.prepare([csv],'facturas');a.cancel();await assert.rejects(a.confirm(p.token,{confirmed:true}),/ARCHIVE_CONFIRM/);assert.equal(calls.length,0);
const base=ctx.session;assert.equal(privateArchiveScope({...base,rol:'alumno'},null,'club:'+club),null);assert.deepEqual(privateArchiveScope({...base,rol:'secretaria'},null,'club:'+club).categories,['federativas','otro']);assert.equal(privateArchiveScope({id:actor,scope:'kombax'},{profileId:foreign,type:'marca',verified:false},'profile:'+foreign),null);assert.equal(privateArchiveScope({id:actor,scope:'kombax'},{profileId:foreign,type:'marca',verified:true},'profile:'+foreign).bucket,'kx-profile-documents');
for(const lang of ['es','en','fr','it','pt','de','tl','th'])for(const key of ['category','review','confirm','cancel','done','partial','denied','format','facturas','gastos','fiscalidad','federativas','subvenciones','otro','private'])assert.ok(assistArchiveCopy(key,lang));
console.log('PASS private archive adapter: scope, roles, preview, permission, expiry, idempotent local confirmation, exact path, uncertain partial and server readback, translations');
