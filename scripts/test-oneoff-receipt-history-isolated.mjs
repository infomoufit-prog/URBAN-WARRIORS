import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';import fs from 'node:fs';
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),other=id(2);
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema kx_collection_private;create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.actor',true),'')::uuid $$;
 create table kx_collection_private.operations(id uuid primary key,club_id uuid,buyer_name text,concept text,amount_minor int,method text,state text,provider_review bool,provider_livemode bool,receipt_no bigint,receipt_at timestamptz,settled_at timestamptz,receipt_club_name text,receipt_logo text,guest_hash text,transfer_iban text);
 create function kx_collection_private.actor_can_manage(uuid) returns boolean language sql stable as $$select auth.uid()='${id(10)}'::uuid and $1='${club}'::uuid$$;
 insert into kx_collection_private.operations values ${Array.from({length:25},(_,i)=>`('${id(100+i)}','${club}','Demo Buyer','Demo Material',100,'cash','paid',false,null,${i+1},'2026-12-27 12:00Z','2026-12-27 12:00Z','Club demo',null,'secret','bank')`).join(',')},
 ('${id(201)}','${other}','Other buyer','Other concept',100,'cash','paid',false,null,100,'2026-12-27 12:00Z','2026-12-27 12:00Z','Other club',null,null,null),
 ('${id(202)}','${club}','Test','Review',100,'card','paid',true,false,101,'2026-12-27 12:00Z','2026-12-27 12:00Z','Club demo',null,null,null),
 ('${id(203)}','${club}','Test','Pending receipt',100,'cash','paid',false,null,null,null,'2026-12-27 12:00Z','Club demo',null,null,null),
 ('${id(204)}','${club}','Test','Demo card',100,'card','paid',false,false,102,'2026-12-27 12:00Z','2026-12-27 12:00Z','Club demo',null,null,null);`);
 await db.exec(fs.readFileSync(new URL('../supabase/deploy/core_2027_oneoff_receipt_history_REVIEW.sql',import.meta.url),'utf8'));
 const call=async(c=club,q=null,l=20,o=0,x=null)=>(await db.query('select public.app_kx_collection_receipts_v1($1,$2,$3,$4,$5) v',[c,q,l,o,x])).rows[0].v;
 await db.exec(`set app.actor='${id(10)}'; set role authenticated`);
 const a=await call();assert.equal(a.total,26);assert.equal(a.rows.length,20);
 const b=await call(club,null,20,20);assert.equal(b.rows.length,6);assert.equal(new Set([...a.rows,...b.rows].map(r=>r.id)).size,26);
 const cp=await call(club,'CP-00000005');assert.equal(cp.total,1);assert.equal(cp.rows[0].id,id(104));assert.equal(cp.rows[0].amount_minor,100);
 assert.equal(cp.rows[0].receipt_no,'CP-00000005');assert.equal(cp.rows[0].state,'paid');assert.equal(cp.rows[0].demo,false);assert.equal(Object.hasOwn(cp.rows[0],'guest_hash'),false);assert.equal(Object.hasOwn(cp.rows[0],'transfer_iban'),false);
 assert.equal((await call(club,null,1,0,id(104))).rows[0].receipt_no,'CP-00000005');
 assert.equal((await call(club,'DEMO-CP-00000102')).rows[0].demo,true);
 assert.equal((await call(club,null,1,0,id(201))).total,0);
 await assert.rejects(call(other),/NOT_AUTHORIZED/);await assert.rejects(call(club,null,100),/INVALID_RECEIPT_HISTORY/);
 await db.exec(`reset role; set app.actor='${id(11)}';set role authenticated`);await assert.rejects(call(),/NOT_AUTHORIZED/);
 await db.exec('reset role;set role anon');await assert.rejects(call(),/permission denied/);
 console.log('PASS isolated SQL: canonical receipt CP-00000005, paging, exact lookup, no cross club/access, pending/refunded excluded, demo clearly labelled, no private payment fields');
}finally{await db.close()}
