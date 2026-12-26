import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import jpegCodec from 'jpeg-js';
import {createWebPortraitTransport} from '../supabase/functions/directory-web-portrait-v1/transport.mjs';
const db=new PGlite(),sql=async p=>db.exec(await readFile(p.startsWith('supabase/deploy/directory_web_portrait')||!process.env.KX_TEST_FALLBACK_REPO?new URL('../'+p,import.meta.url):new URL(p,'file://'+process.env.KX_TEST_FALLBACK_REPO.replace(/\/$/,'')+'/'),'utf8'));
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz,email_confirmed_at timestamptz,is_anonymous boolean);create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
create table public.perfiles(id uuid primary key);create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,publico boolean,estado text,moderacion_estado text,verificacion_estado text,fecha_nacimiento_verificada date,nombre_publico text);
create table public.kx_sport_athletes_r280(id uuid primary key,competitor_id uuid,account_id uuid,visible boolean,withdrawn_at timestamptz,display_name text,country_code text,zone text,public_club text,declared_disciplines text[],competition_level text,show_age boolean,show_history boolean,fights integer,wins integer,losses integer,draws integer);
create table public.kx_sport_bouts_r280(id uuid primary key,athlete_id uuid,bout_date date,event_name text,discipline text,outcome text,opponent_athlete_id uuid);
create table public.kx_sport_licenses_r280(id uuid primary key,athlete_id uuid,issuer_id uuid,discipline text,category text,kind text,valid_until date,valid_from date,status text,external_ref text);
`);
await sql('supabase/migration_archive/R306_no_ejecutar/20261217143000_kx_public_sports_directory.sql');
await sql('supabase/deploy/directory_self_consent_v1_REVIEW.sql');
await sql('supabase/deploy/directory_full_card_v2_REVIEW.sql');
const u='10000000-0000-0000-0000-000000000001',p='20000000-0000-0000-0000-000000000002',a='30000000-0000-0000-0000-000000000003',f='40000000-0000-0000-0000-000000000004';
await db.exec(`insert into public.perfiles values('${u}');insert into public.perfiles_kombax_directos values('${p}','${u}','competidor',true,'activo','normal','verificado',current_date-interval '25 years','Fixture Adult'),('${f}','${u}','federacion',true,'activo','normal','verificado',null,'Federación QA');insert into public.kx_sport_athletes_r280 values('${a}','${p}','${u}',true,null,'Fixture Adult','ES','Catalunya','Private Club',array['Boxeo','Judo'],'professional',true,true,10,7,2,1);insert into public.kx_sport_bouts_r280 values(gen_random_uuid(),'${a}',current_date-1,'Fixture Event','Boxeo','win',gen_random_uuid());insert into public.kx_sport_licenses_r280 values(gen_random_uuid(),'${a}','${f}','Boxeo','70kg','competitor',current_date+10,current_date-10,'verified','SECRET-REF');set app.uid='${u}';set role authenticated`);
await db.exec(`reset role;insert into auth.users(id,email_confirmed_at,is_anonymous)values('${u}',now(),false);insert into auth.sessions values('11111111-1111-4111-8111-111111111111','${u}',null);insert into public.kombax_account_private_r117 values('${u}',current_date-interval '25 years')`);
await sql('supabase/deploy/directory_web_portrait_v1_REVIEW.sql');
await db.exec('set role authenticated');
const publish=async full=>(await db.query('select public.kx_directory_self_publish_v2($1,true,false,false,false,$2,$3,$4) as data',[p,'Boxeo',70,full])).rows[0].data.slug;
const get=async slug=>(await db.query('select public.kx_directory_profile_v2($1) as data',[slug])).rows[0].data;

const status=async()=>(await db.query('select public.kx_directory_web_portrait_status_v1($1) as data',[p])).rows[0].data;
const photo=async slug=>(await db.query('select public.kx_directory_web_portrait_v1($1) as data',[slug])).rows[0].data;
const jpeg='/9j/2Q==',session='11111111-1111-4111-8111-111111111111';
const save=async(st,actor=u,sid=session)=>(await db.query('select public.kx_directory_web_portrait_save_v1($1,$2,$3,$4,$5,$6,$7) as data',[actor,sid,p,st.publication_at,st.revision,jpeg,'directory-web-photo-v1'])).rows[0].data;
let slug=await publish(true),s=await status();assert.equal(s.eligible,false);await assert.rejects(save(s),/permission denied/i);
await db.exec('set role service_role');await assert.rejects(save(s),/PORTRAIT_UNAVAILABLE/);
await db.exec('reset role');await sql('supabase/deploy/directory_web_portrait_activation_v1_REVIEW.sql');await db.exec('set role authenticated');s=await status();assert.equal(s.eligible,true);assert.equal(s.present,false);
await db.exec('set role service_role');await assert.rejects(save(s,'99999999-9999-4999-8999-999999999999'),/PORTRAIT_UNAVAILABLE/);assert.equal(await save(s),true);await assert.rejects(save(s),/PORTRAIT_STALE/);
await db.exec('set role authenticated');const preEdit=await status();await publish(true);const postEdit=await status();assert.equal(postEdit.present,true);assert.notEqual(postEdit.revision,preEdit.revision);
await db.exec('set role service_role');await assert.rejects(save(preEdit),/PORTRAIT_UNAVAILABLE|PORTRAIT_STALE/);
await db.exec('set role anon');assert.equal(await photo(slug),jpeg);await assert.rejects(db.exec('select * from kx_directory.web_portrait_v1'),/permission denied/i);assert.equal(await photo('unrelated'),null);
await db.exec(`reset role;update public.perfiles_kombax_directos set fecha_nacimiento_verificada=current_date-interval '17 years' where id='${p}';set role anon`);assert.equal(await photo(slug),null);
await db.exec(`reset role;update public.perfiles_kombax_directos set fecha_nacimiento_verificada=current_date-interval '25 years' where id='${p}';set role anon`);assert.equal(await photo(slug),null);for(const [invalidate,restore] of [
 [`update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '17 years' where perfil_id='${u}'`,`update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '25 years' where perfil_id='${u}'`],
 [`update auth.users set email_confirmed_at=null where id='${u}'`,`update auth.users set email_confirmed_at=now() where id='${u}'`],
 [`update auth.users set is_anonymous=true where id='${u}'`,`update auth.users set is_anonymous=false where id='${u}'`],
 [`update auth.users set banned_until=now()+interval '1 day' where id='${u}'`,`update auth.users set banned_until=null where id='${u}'`],
 [`update auth.users set deleted_at=now() where id='${u}'`,`update auth.users set deleted_at=null where id='${u}'`]
]){await db.exec('set role authenticated');s=await status();await db.exec('set role service_role');assert.equal(await save(s),true);await db.exec('reset role;'+invalidate+';set role anon');assert.equal(await photo(slug),null);await db.exec('reset role;'+restore+';set role anon');assert.equal(await photo(slug),null);}
await db.exec('set role authenticated');s=await status();await db.exec('set role service_role');assert.equal(await save(s),true);await db.exec('reset role;update kx_directory.web_portrait_gate_v1 set enabled=false;set role authenticated');const before=await status();assert.equal(before.present,true);assert.equal(await photo(slug),null);assert.equal((await db.query('select public.kx_directory_web_portrait_remove_v1($1) as data',[p])).rows[0].data,true);assert.equal((await status()).present,false);
await db.exec('reset role;update kx_directory.web_portrait_gate_v1 set enabled=true;set role service_role');await assert.rejects(save(before),/PORTRAIT_STALE/);
await db.exec('set role authenticated');s=await status();await db.exec('set role service_role');assert.equal(await save(s),true);await db.exec('set role authenticated');await db.query('select public.kx_directory_self_withdraw_v1($1)',[p]);assert.equal(await photo(slug),null);assert.equal((await status()).present,false);

// Full transport-to-SQL fixture: real JPEG with injected EXIF comment; service function only receives sanitized bytes.
await db.exec('set role authenticated');slug=await publish(true);s=await status();const raw=jpegCodec.encode({width:360,height:460,data:Buffer.alloc(360*460*4,120)},80).data;
const mark=Buffer.from('PRIVATE_META'), segment=Buffer.concat([Buffer.from([255,254,0,mark.length+2]),mark]);const injected=Buffer.concat([raw.subarray(0,2),segment,raw.subarray(2)]).toString('base64');
const input={competitor:p,publicationAt:s.publication_at,expectedRevision:s.revision??null,consentVersion:'directory-web-photo-v1',jpeg:injected};
const req=body=>new Request('https://fixture.test/',{method:'POST',headers:{origin:'https://kombax.es','Content-Type':'application/json'},body:JSON.stringify(body)});
let active=true,actor=u,calls=0;const transport=createWebPortraitTransport({enabled:()=>active,origins:new Set(['https://kombax.es']),authenticate:async()=>({id:actor,session}),preflight:async()=>{if(actor!==u)return {eligible:false};await db.exec('set role authenticated');return status();},codec:jpegCodec,rpc:async(n,args)=>{calls++;assert.equal(n,'kx_directory_web_portrait_save_v1');await db.exec('set role service_role');return (await db.query('select public.kx_directory_web_portrait_save_v1($1,$2,$3,$4,$5,$6,$7) as data',[args.p_actor,args.p_session,args.p_competitor,args.p_publication_at,args.p_expected_revision,args.p_jpeg,args.p_consent_version])).rows[0].data;}});
active=false;assert.equal((await transport(req(input))).status,503);active=true;assert.equal((await transport(req({...input,actor:u}))).status,400);assert.equal((await transport(req({...input,jpeg:'/9j/2Q=='}))).status,422);assert.equal(calls,0);
actor='99999999-9999-4999-8999-999999999999';assert.equal((await transport(req(input))).status,409);assert.equal(calls,0);actor=u;
assert.equal((await transport(req(input))).status,200);await db.exec('set role anon');const clean=Buffer.from(await photo(slug),'base64');assert.ok(clean.length>100);assert.ok(!clean.includes(mark));assert.equal(jpegCodec.decode(clean).width,360);assert.equal(jpegCodec.decode(clean).height,460);
await db.exec('set role authenticated');await db.query('select public.kx_directory_web_portrait_remove_v1($1)',[p]);await db.exec('set role anon');assert.equal(await photo(slug),null);
await db.close();console.log('PASS gate, exact owner/session, direct DML denied, anon slug only, age, disable/withdrawal, stale upload, publication withdrawal.');
