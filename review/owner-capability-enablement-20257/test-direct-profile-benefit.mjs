// Real disposable PostgreSQL; exact predecessor resolver body and active_plan contract.
// Synthetic identity/plan rows only. Never connect to a real DB.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {openIsolatedPg} from '../../scripts/test-embedded-pg-helper.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Requires pinned embedded PG; no remote connection');
const deploy=process.env.KX_DIRECT_BENEFIT_DEPLOY_REVIEW==='1';
const sql=await fs.readFile(new URL(deploy?'../../supabase/deploy/core_2027_owner_direct_profile_benefit_REVIEW.sql':'./direct-profile-benefit.sql.reference',import.meta.url),'utf8');
const predecessor=await fs.readFile(new URL('./direct-profile-benefit-predecessor.sql.reference',import.meta.url),'utf8');
const {db,secondConnection:other}=await openIsolatedPg({label:'kx-direct-benefit'});
const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
let count=0;const eq=(a,b)=>{assert.deepEqual(a,b);count++};const ok=x=>{assert.ok(x);count++};const deny=async(p,re)=>{await assert.rejects(p,re);count++};
const auth=async(c,uid=U(1),owner=true)=>c.query("select set_config('kx.test_uid',$1,false),set_config('kx.test_owner',$2,false)",[uid,String(owner)]);
const read=async(c,id)=>(await c.query('select public.app_kx_owner_direct_benefit_read_review($1) as r',[id])).rows[0].r;
const plan=async(c,type,id)=>(await c.query('select kombax_commercial.active_plan_r64($1,$2) as p',[type,id])).rows[0].p;
const mutate=async(c,a)=>(await c.query('select public.app_kx_owner_direct_benefit_mutate_review($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as r',a)).rows[0].r;
const args=async(c,req,id,code,start,end)=>[req,id,(await read(c,id)).revision,'grant',code,'courtesy',start,end,'Cortesía de prueba aislada',null,true];
const hours=h=>new Date(Date.now()+h*3600000).toISOString();
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema kombax_commercial;create schema kx_event_publication_private;
 create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('kx.test_uid',true),'')::uuid $f$;
 create function kx_event_publication_private.owner_live() returns boolean language sql stable as $f$ select auth.uid()='00000000-0000-4000-8000-000000000001' and coalesce(current_setting('kx.test_owner',true),'')='true' $f$;
 create table public.perfiles_kombax_directos(id uuid primary key,tipo text not null,estado text not null,verificacion_estado text not null,workflow_estado text not null);
 create table kombax_commercial.plan_pricing_r64(plan_code text primary key,audience text not null,active boolean not null);
 create table kombax_commercial.plan_benefits_r97(id uuid primary key default gen_random_uuid(),subject_type text not null,subject_id uuid not null,benefit_code text not null,plan_code text not null references kombax_commercial.plan_pricing_r64(plan_code),starts_at timestamptz not null,ends_at timestamptz not null,source text not null,created_by uuid,created_at timestamptz not null default now(),check(ends_at>starts_at));
 create table public.kombax_suscripciones(id uuid primary key default gen_random_uuid(),sujeto_tipo text not null,sujeto_id uuid not null,modalidad text not null,estado text not null,inicia_en timestamptz,termina_en timestamptz,actualizado_en timestamptz not null default now(),creado_en timestamptz not null default now());
 insert into kombax_commercial.plan_pricing_r64 values('club','club',true),('premium','club',true),('enterprise','club',true),('brand_start','brand',true),('brand_growth','brand',true),('brand_enterprise','brand',true),('federation','federation',true),('federation_partner','federation',true),('inactive_plan','brand',false);
 `);
 await db.exec(predecessor);
 eq((await db.query("select md5(prosrc) h from pg_proc where oid='kombax_commercial.effective_benefit_r97(text,uuid,timestamp with time zone)'::regprocedure")).rows[0].h,'cc74af5bb6ea2a9bb423a2701dad070e');
 for(const [id,type,status,verify,workflow] of [[20,'marca','activo','verificado','verified'],[21,'federacion','activo','verificado','verified'],[22,'federacion','activo','no_iniciada','draft'],[23,'competidor','activo','verificado','verified'],[24,'marca','activo','verificado','limited'],[25,'marca','activo','verificado','verified'],[26,'federacion','activo','verificado','verified'],[27,'marca','activo','verificado','verified']]){
  await db.query('insert into public.perfiles_kombax_directos values($1,$2,$3,$4,$5)',[U(id),type,status,verify,workflow]);
 }
 await db.query("insert into public.kombax_suscripciones(sujeto_tipo,sujeto_id,modalidad,estado) values('club',$1,'enterprise','activa'),('perfil_directo',$2,'brand_start','activa')",[U(40),U(24)]);
 await db.query("insert into kombax_commercial.plan_benefits_r97(subject_type,subject_id,benefit_code,plan_code,starts_at,ends_at,source) values('club',$1,'MANUAL_COMPENSATION','premium',now()-interval '1 day',now()+interval '1 day','owner_manual_courtesy'),('direct_profile',$2,'MANUAL_COMPENSATION','federation',now()-interval '1 day',now()+interval '1 day','legacy_fixture')",[U(40),U(26)]);
 eq(await plan(db,'club',U(40)),'enterprise');eq(await plan(db,'direct_profile',U(26)),'federation');
 const rawBefore=(await db.query('select count(*)::int n from kombax_commercial.plan_benefits_r97')).rows[0].n;
 await db.exec(sql);await auth(db);await auth(other);
 const acl=(await db.query("select has_function_privilege('authenticated','public.app_kx_owner_direct_benefit_read_review(uuid)','execute') auth,has_schema_privilege('authenticated','kx_owner_direct_benefit_review','usage') usage")).rows[0];eq(acl,{auth:deploy,usage:false});
 if(deploy){
  const api=(await db.query("select has_function_privilege('authenticated','public.app_kx_owner_direct_benefit_mutate_review(uuid,uuid,text,text,text,text,timestamptz,timestamptz,text,uuid,boolean)','execute') auth,has_function_privilege('anon','public.app_kx_owner_direct_benefit_read_review(uuid)','execute') anonread,has_table_privilege('authenticated','kx_owner_direct_benefit_review.grants','select') raw")).rows[0];eq(api,{auth:true,anonread:false,raw:false});
  await db.exec('set role authenticated');await auth(db,U(2),false);await deny(read(db,U(20)),/OWNER_AAL2_REQUIRED/);await auth(db);eq((await read(db,U(20))).gate_enabled,false);await db.exec('reset role');
 }
 await deny(mutate(db,await args(db,U(100),U(20),'brand_growth',hours(0),hours(48))),/DIRECT_BENEFIT_REVIEW_OFF/);
 // Disposable fixture gate only, never production.
 await db.exec('update kx_owner_direct_benefit_review.gate set enabled=true where singleton');
 await auth(db,U(2),false);await deny(read(db,U(20)),/OWNER_AAL2_REQUIRED/);await auth(db);
 await deny(mutate(db,await args(db,U(101),U(22),'federation',hours(0),hours(48))),/DIRECT_BENEFIT_ELIGIBILITY_OR_PERIOD/);
 await deny(read(db,U(23)),/DIRECT_PROFILE_NOT_FOUND/);
 await deny(mutate(db,await args(db,U(102),U(21),'brand_enterprise',hours(0),hours(48))),/DIRECT_BENEFIT_ELIGIBILITY_OR_PERIOD/);
 await deny(mutate(db,await args(db,U(103),U(21),'federation_premium',hours(0),hours(48))),/DIRECT_BENEFIT_ELIGIBILITY_OR_PERIOD/);
 await deny(mutate(db,await args(db,U(104),U(24),'brand_enterprise',hours(0),hours(48))),/DIRECT_BENEFIT_SUBSCRIPTION_CONFLICT/);
 await deny(mutate(db,await args(db,U(105),U(26),'federation_partner',hours(0),hours(48))),/DIRECT_BENEFIT_LEGACY_CONFLICT/);
 const request=await args(db,U(106),U(20),'brand_growth',hours(0),hours(48));
 const pair=await Promise.all([mutate(db,request),mutate(other,request)]);eq(pair[0],pair[1]);eq(pair[0].effective_plan,'brand_growth');eq(pair[0].billing_activation_performed,false);eq(pair[0].ai_credits_changed,false);eq(pair[0].verification_changed,false);eq(pair[0].payment_status,'unconfirmed');
 eq((await db.query('select count(*)::int n from kx_owner_direct_benefit_review.audit')).rows[0].n,1);
 eq(await plan(db,'direct_profile',U(20)),'brand_growth');eq(await plan(db,'direct_profile',U(21)),null);eq(await plan(db,'club',U(40)),'enterprise');eq(await plan(db,'direct_profile',U(26)),'federation');
 await deny(mutate(db,[...request.slice(0,4),'brand_enterprise',...request.slice(5)]),/DIRECT_BENEFIT_REQUEST_CONFLICT/);
 await deny(mutate(db,await args(db,U(107),U(20),'brand_enterprise',hours(0),hours(48))),/DIRECT_BENEFIT_OVERLAP/);
 await deny(mutate(db,[U(108),U(20),'stale','revoke',null,null,null,null,'Revocación obsoleta',pair[0].benefit_id,true]),/DIRECT_BENEFIT_STALE/);
 // A real paid plan beginning later must dominate courtesy, and raw legacy rows unchanged.
 await db.query("insert into public.kombax_suscripciones(sujeto_tipo,sujeto_id,modalidad,estado,inicia_en,termina_en) values('perfil_directo',$1,'brand_enterprise','activa',now()-interval '1 minute',now()+interval '1 day')",[U(20)]);
 eq(await plan(db,'direct_profile',U(20)),'brand_enterprise');
 const held=await mutate(db,await args(db,U(109),U(21),'federation_partner',hours(0),hours(48)));eq(held.effective_plan,'federation_partner');
 // Existing legacy benefit arriving after grant wins unchanged.
 await db.query("insert into kombax_commercial.plan_benefits_r97(subject_type,subject_id,benefit_code,plan_code,starts_at,ends_at,source) values('direct_profile',$1,'MANUAL_COMPENSATION','federation',now()-interval '1 second',now()+interval '1 day','legacy_fixture')",[U(21)]);
 eq(await plan(db,'direct_profile',U(21)),'federation');
 const scheduled=await mutate(db,await args(db,U(110),U(25),'brand_start',hours(24),hours(48)));eq(scheduled.effective_plan,null);
 const expired=await mutate(db,await args(db,U(111),U(27),'brand_start',hours(0),hours(1)));eq(expired.effective_plan,'brand_start');
 await db.query("update kx_owner_direct_benefit_review.grants set starts_at=now()-interval '2 days',ends_at=now()-interval '1 day' where id=$1",[expired.benefit_id]);eq(await plan(db,'direct_profile',U(27)),null);
 await db.exec('update kx_owner_direct_benefit_review.gate set enabled=false where singleton');
 const revoke=[U(112),U(25),(await read(db,U(25))).revision,'revoke',null,null,null,null,'Revocar cortesía futura',scheduled.benefit_id,true];
 const result=await mutate(db,revoke);eq(result.operation,'revoke');eq((await mutate(db,revoke)).benefit_id,scheduled.benefit_id);
 eq(await plan(db,'direct_profile',U(20)),'brand_enterprise');eq(await plan(db,'direct_profile',U(21)),'federation');eq(await plan(db,'direct_profile',U(25)),null);
 eq((await db.query('select count(*)::int n from kombax_commercial.plan_benefits_r97')).rows[0].n,rawBefore+1); // only explicit legacy fixture insert
 eq((await db.query('select count(*)::int n from public.kombax_suscripciones')).rows[0].n,3); // only explicit paid fixture
 eq((await db.query('select verificacion_estado v from public.perfiles_kombax_directos where id=$1',[U(22)])).rows[0].v,'no_iniciada');
 if(deploy){
  const r=await fs.readFile(new URL('../../supabase/rollbacks/core_2027_owner_direct_profile_benefit_DISABLE_REVIEW.sql',import.meta.url),'utf8');
  await db.exec('update kx_owner_direct_benefit_review.gate set enabled=true where singleton');
  await db.exec(r);eq((await db.query('select enabled from kx_owner_direct_benefit_review.gate')).rows[0].enabled,false);eq((await db.query("select has_function_privilege('authenticated','public.app_kx_owner_direct_benefit_read_review(uuid)','execute') a")).rows[0].a,false);eq((await db.query('select count(*)::int n from kx_owner_direct_benefit_review.audit')).rows[0].n,5);eq(await plan(db,'direct_profile',U(20)),'brand_enterprise');eq(await plan(db,'club',U(40)),'enterprise');
 }
 console.log('PASS '+count+' direct courtesy tests; exact club predecessor, native concurrent idempotency, paid and legacy precedence, no raw row/verification/payment/credit mutation');
}finally{await db.close()}
