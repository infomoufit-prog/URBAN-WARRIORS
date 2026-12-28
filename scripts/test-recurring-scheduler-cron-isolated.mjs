import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),inactive=id(2),foreign=id(3);
const e=s=>db.exec(s),q=async(s,args=[])=>(await db.query(s,args)).rows;
const migration=readFileSync('supabase/deploy/core_2027_finance_recurring_scheduler_REVIEW.sql','utf8');
const run=async()=>Number((await q('select private.finance_recurring_dispatch_20235() v'))[0].v);
const calls=()=>q('select url,body,params,headers,timeout from net.fixture_calls order by id');
try{
 await e(`create role anon;create role authenticated;create role service_role;
 create schema private;create schema vault;create schema net;create schema cron;
 create table public.clubes(id uuid primary key,activo bool);
 create table public.kombax_security_settings_v149(singleton bool primary key,pilot_security_enabled bool);
 create table public.config_club(club_id uuid,clave text,valor jsonb,primary key(club_id,clave));
 create function private.finance_flag_v143(p_club uuid,p_key text) returns boolean language sql stable as $$select coalesce((select valor='true'::jsonb from public.config_club where club_id=p_club and clave=p_key),false)$$;
 create table vault.decrypted_secrets(name text,decrypted_secret text);
 create table net.fixture_calls(id serial primary key,url text,body jsonb,params jsonb,headers jsonb,timeout int);
 create function net.http_post(url text,body jsonb,params jsonb,headers jsonb,timeout_milliseconds integer) returns bigint language sql as $$insert into net.fixture_calls(url,body,params,headers,timeout) values($1,$2,$3,$4,$5) returning id$$;
 create table cron.job(jobname text unique,schedule text,command text,active bool default true,username text default current_user,database text default current_database());
 create function cron.schedule(job_name text,schedule text,command text) returns bigint language sql as $$insert into cron.job(jobname,schedule,command) values($1,$2,$3) returning 1::bigint$$;
 insert into public.clubes values('${club}',true),('${inactive}',false),('${foreign}',true);
 insert into public.kombax_security_settings_v149 values(true,false);
 insert into public.config_club select c.id,k,'true'::jsonb from clubes c cross join unnest(array['finance_v2_enabled','finance_dashboard_v2_enabled','finance_recurring_enabled','finance_qa_shadow_approved','finance_pilot_live_enabled']) k;
 update public.config_club set valor='false' where club_id='${foreign}' and clave='finance_pilot_live_enabled';`);
 // No vault secrets present. Disabled gate must return without attempting HTTP.
 await e(migration);await e(migration);assert.equal((await q('select count(*)::int v from cron.job'))[0].v,1);
 assert.equal(await run(),0);assert.equal((await calls()).length,0);
 await e("update cron.job set active=false");await e(migration);assert.equal((await q('select active from cron.job'))[0].active,false);
 await e("update public.kombax_security_settings_v149 set pilot_security_enabled=true");
 for(const key of ['finance_v2_enabled','finance_dashboard_v2_enabled','finance_recurring_enabled','finance_qa_shadow_approved','finance_pilot_live_enabled']){
  await q("update public.config_club set valor='false' where club_id=$1 and clave=$2",[club,key]);assert.equal(await run(),0);assert.equal((await calls()).length,0);
  await q("update public.config_club set valor='true' where club_id=$1 and clave=$2",[club,key]);
 }
 await assert.rejects(run,/FINANCE_RECURRING_CRON_CONFIGURATION_INCOMPLETE/);assert.equal((await calls()).length,0);
 // Synthetic values; no outside calls (net.http_post is a local fixture).
 await e("insert into vault.decrypted_secrets values('project_url','https://invalid.example'),('publishable_key','fixture-publishable'),('uw_cron_secret','fixture-cron')");
 await assert.rejects(run,/FINANCE_RECURRING_CRON_CONFIGURATION_INCOMPLETE/);assert.equal((await calls()).length,0);
 await e("update vault.decrypted_secrets set decrypted_secret='https://poggsobhtutbuagjiydc.supabase.co/' where name='project_url'");
 await e("insert into vault.decrypted_secrets values('uw_cron_secret','duplicate')");await assert.rejects(run,/FINANCE_RECURRING_CRON_CONFIGURATION_INCOMPLETE/);
 await e("delete from vault.decrypted_secrets where decrypted_secret='duplicate'");
 assert.equal(await run(),1);
 const first=(await calls())[0];assert.equal(first.url,'https://poggsobhtutbuagjiydc.supabase.co/functions/v1/finance-recurring');
 assert.deepEqual(first.body,{club_id:club,shadow:false,force_current_cycle:false});assert.equal(first.headers['x-uw-cron-secret'],'fixture-cron');
 assert.equal((await calls()).length,1);assert.equal(first.timeout,15000);assert.equal(Object.hasOwn(first.body,'date'),false);
 for(const role of ['anon','authenticated','service_role']){assert.equal((await q("select has_function_privilege($1,'private.finance_recurring_dispatch_20235()','execute') v",[role]))[0].v,false);}
 await e("update public.kombax_security_settings_v149 set pilot_security_enabled=false");assert.equal(await run(),0);assert.equal((await calls()).length,1);
 await e("update cron.job set command='different command'");await assert.rejects(()=>e(migration),/FINANCE_RECURRING_CRON_NAME_CONFLICT/);await e('rollback');
 await e("update cron.job set command='select private.finance_recurring_dispatch_20235();',username='other'");
 await assert.rejects(()=>e(migration),/FINANCE_RECURRING_CRON_NAME_CONFLICT/);await e('rollback');
 await e("update cron.job set username=current_user; create or replace function private.finance_recurring_dispatch_20235() returns integer language sql security definer set search_path='' as $$select 99$$;");
 await assert.rejects(()=>e(migration),/FINANCE_RECURRING_DISPATCH_SOURCE_CONFLICT/);await e('rollback');
 console.log('PASS isolated cron/Vault/pg_net fixtures: one named job, paused remains paused, 6 eligibility gates, missing/duplicate/wrong-host deny, one eligible club one queued request, no date override, no force cycle, ACL private, no real HTTP');
}finally{await db.close();}
