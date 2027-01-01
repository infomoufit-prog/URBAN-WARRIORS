import assert from 'node:assert/strict';
import fs from 'node:fs';
import {openIsolatedPg} from './test-embedded-pg-helper.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-arena-private-portrait'});
try{
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const c=id(1), other=id(2), e=id(3), e2=id(4), r=id(5), r2=id(6), ext=id(7), holder=id(8), staff=id(9), monitor=id(10), outsider=id(11), parent=id(12), s=id(13), s2=id(14), minor=id(15), rm=id(16), rev=id(17), rev2=id(18);
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_fed_event_transfer_private;create schema kx_event_publication_private;create schema kx_sport_record_private;create schema kx_club_fighter_private;create schema kx_enrollment_sheet_private;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('session_id',current_setting('fixture.session',true)) $$;
create table auth.users(id uuid primary key,deleted_at timestamptz,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create function kx_fed_event_transfer_private.active_account(uuid) returns boolean language sql stable as $$ select exists(select 1 from auth.users where id=$1 and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now()) $$;
create function public.app_kombax_support_club_v140(uuid) returns boolean language sql stable as $$ select true $$;
CREATE OR REPLACE FUNCTION kx_event_publication_private.session_live()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s text:=auth.jwt()->>'session_id';begin
 return coalesce(kx_fed_event_transfer_private.active_account(auth.uid()) and s~'^[0-9a-fA-F-]{36}$' and exists(select 1 from auth.sessions a where a.id=s::uuid and a.user_id=auth.uid() and (a.not_after is null or a.not_after>now())),false);
exception when invalid_text_representation then return false;end $function$;
CREATE OR REPLACE FUNCTION kx_sport_record_private.account_live(u uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select exists(select 1 from auth.users where id=u and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now())
$function$;
create table miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text,coordinacion boolean default false);
CREATE OR REPLACE FUNCTION public.app_puede_gestionar_eventos_v033(p_club_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select public.app_kombax_support_club_v140(p_club_id)
    or exists(select 1 from public.miembros_club m where m.club_id=p_club_id and m.perfil_id=auth.uid() and m.activo and (m.rol in ('direccion','secretaria','monitor') or coalesce(m.coordinacion,false)));
$function$;

create table clubes(id uuid primary key,activo boolean);
create table socios(id uuid primary key,club_id uuid,perfil_id uuid,estado text,kombax_acceso_estado text,kombax_acceso_modo text,fecha_nacimiento date);
create table kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);
create table kx_sport_athletes_r280(account_id uuid);
create table eventos_competicion(id uuid primary key,club_id uuid,estado text,ciclo_estado text,fecha date,hora_inicio time,hora_fin time);
create table evento_participantes(id uuid primary key,event_id_dummy uuid,club_id uuid,evento_id uuid,socio_id uuid,externo boolean,estado text);
create table evento_combates(id uuid primary key,club_id uuid,evento_id uuid,participante_a_id uuid,participante_b_id uuid,estado text);
create table kx_club_fighter_private.member_sport_records(club_id uuid,socio_id uuid,linked_account uuid);
create table kx_club_fighter_private.member_portrait_config_20241(singleton boolean,private_enabled boolean,public_enabled boolean);
create table kx_club_fighter_private.member_portraits_20241(club_id uuid,socio_id uuid,account_id uuid,revision uuid,jpeg bytea,revoked_at timestamptz,evidence_doc uuid,evidence_ref uuid,evidence_date date,evidence_until date,enrollment_record_id uuid);
create table kx_enrollment_sheet_private.records(id uuid primary key,club_id uuid,socio_id uuid,state text,snapshot jsonb,evidence_hash text,signed_at timestamptz);
create table kx_enrollment_sheet_private.fixture_scope(club_id uuid,socio_id uuid,account_id uuid,record uuid,private_allowed boolean,negative boolean);
create function kx_club_fighter_private.valid_document(uuid,uuid,uuid,date) returns boolean language sql stable as $$ select false $$;
create function kx_enrollment_sheet_private.sport_native_negative_20247(uuid,uuid,uuid,text) returns boolean language sql stable as $$ select exists(select 1 from kx_enrollment_sheet_private.fixture_scope x where x.club_id=$1 and x.socio_id=$2 and x.account_id=$3 and x.negative) $$;
create function kx_enrollment_sheet_private.sport_native_proof_20247(uuid,uuid,uuid,uuid,text) returns boolean language sql stable as $$ select exists(select 1 from kx_enrollment_sheet_private.fixture_scope x where x.club_id=$1 and x.socio_id=$2 and x.account_id=$3 and x.record=$4 and x.private_allowed and not x.negative) $$;
`);
const exact=(path,name)=>{
 const source=fs.readFileSync(path,'utf8'),re=new RegExp('create (?:or replace )?function '+name.replaceAll('.','\\.')+'\\([^]*?\\$\\$;', 'i'),m=source.match(re);assert.ok(m,name);return m[0];
};
await db.exec(exact('supabase/deploy/core_2027_club_fighter_drafts_REVIEW.sql','kx_club_fighter_private.manager'));
await db.exec(exact('supabase/deploy/core_2027_club_member_sport_record_REVIEW.sql','kx_club_fighter_private.member_record_actor'));
await db.exec(exact('supabase/deploy/core_2027_member_sport_portrait_20241_REVIEW.sql','kx_club_fighter_private.member_portrait_subject_20241'));
await db.exec(exact('docs/review/native-sport-reuse-20247_REVIEW.sql','kx_club_fighter_private.member_portrait_current_20241').replace(/^CREATE OR REPLACE/i,'CREATE'));

await db.exec(`
insert into auth.users select x,null,now(),false,null from unnest(array['${holder}'::uuid,'${staff}'::uuid,'${monitor}'::uuid,'${outsider}'::uuid,'${parent}'::uuid,'${minor}'::uuid]) x;
insert into auth.sessions select id,id,null from auth.users;
insert into clubes values('${c}',true),('${other}',true);
insert into socios values('${s}','${c}','${holder}','activo','activo','alumno',current_date-interval '25 years'),('${s2}','${c}','${minor}','activo','activo','alumno',current_date-interval '15 years');
insert into miembros_club values('${c}','${holder}',true,'alumno',false),('${c}','${staff}',true,'direccion',false),('${c}','${monitor}',true,'monitor',false),('${other}','${outsider}',true,'direccion',false),('${c}','${parent}',true,'familia',false),('${c}','${minor}',true,'alumno',false);
insert into kombax_account_private_r117 select perfil_id,fecha_nacimiento from socios;
insert into eventos_competicion values('${e}','${c}','abierto','activo',current_date+1,'10:00','18:00'),('${e2}','${c}','abierto','activo',current_date+1,'10:00','18:00');
insert into evento_participantes values('${r}',null,'${c}','${e}','${s}',false,'confirmado'),('${r2}',null,'${c}','${e2}','${s}',false,'confirmado'),('${ext}',null,'${c}','${e}',null,true,'confirmado'),('${rm}',null,'${c}','${e}','${s2}',false,'confirmado');
insert into evento_combates values('${id(20)}','${c}','${e}','${r}','${ext}','pendiente');
insert into kx_club_fighter_private.member_sport_records values('${c}','${s}','${holder}'),('${c}','${s2}','${minor}');
insert into kx_club_fighter_private.member_portrait_config_20241 values(true,true,false);
insert into kx_club_fighter_private.member_portraits_20241 values('${c}','${s}','${holder}','${rev}',decode('ffd8ffd9','hex'),null,null,'${id(21)}',current_date,current_date+30,null),('${c}','${s2}','${minor}','${rev2}',decode('ffd8ffd9','hex'),null,null,'${id(22)}',current_date,current_date+30,null);
`);
await db.exec(fs.readFileSync('docs/review/arena-private-portrait-next_REVIEW.sql','utf8'));
let count=0;
const pass=(label)=>{count++;console.log('PASS',label)};
const admin=async sql=>{await db.exec('reset role');return db.exec(sql)};
const as=async (u,role='authenticated',live='live')=>{await db.exec(`reset role;select set_config('request.jwt.claim.sub','${u||''}',false);select set_config('fixture.session','${live==='live'?u||'':id(99)}',false);set role ${role};`);};
const query=async (fn,params)=> (await db.query('select public.'+fn+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') v',params)).rows[0].v;
const status=(reg=r,event=e)=>query('kx_arena_portrait_choice_status_next',[c,event,reg]);
const choice=async(expected,revision,yes,reg=r,event=e,choiceRevision=undefined)=>query('kx_arena_portrait_choice_next',[c,event,reg,expected,revision,yes,true,'arena-internal-staff-portrait-v1',yes?(choiceRevision===undefined?(await status(reg,event)).choice_revision:choiceRevision):null]);
const read=(known={},event=e,ids=[r,ext,rm])=>query('kx_arena_portraits_read_next',[c,event,ids,JSON.stringify(known)]);
const denied=async(fn,label)=>{await assert.rejects(fn);pass(label)};
const noPhoto=async(label)=>{assert.deepEqual((await read()).rows,[]);pass(label)};
await as(null,'anon');await denied(()=>read(),'anon no read');await denied(()=>status(),'anon no status');
await as(staff);await noPhoto('install no activation row: no photo');
await as(holder);assert.equal((await status()).can_authorize,false);pass('no holder grant when activation OFF');
await denied(()=>choice(null,rev,true),'gate OFF grant denied');
await admin(`insert into kx_arena_portrait_private.activation(event_id,club_id,enabled,expires_at) values('${e}','${c}',true,now()+interval '2 days')`);
await as(staff);await noPhoto('source private portrait alone insufficient');
await denied(()=>choice(null,rev,true),'staff cannot self-attest for holder');
await as(parent);await denied(()=>status(),'family cannot see holder choice');await denied(()=>read(),'family no staff photo');
await as(monitor);await denied(()=>read(),'monitor excluded');await as(outsider);await denied(()=>read(),'cross-tenant staff excluded');
await as(minor);assert.equal((await status(rm)).can_authorize,false);pass('minor excluded');await denied(()=>choice(null,rev2,true,rm),'minor no grant');
await as(holder);await denied(()=>status(ext),'external registration no holder');await denied(()=>status(r,e2),'wrong event no access');
assert.equal((await status()).can_authorize,true);pass('eligible linked holder sees exact source only');
await denied(()=>choice(null,rev2,true),'stale/wrong photo revision denied');
const oldChoiceRevision=(await status()).choice_revision;await admin(`update eventos_competicion set hora_fin='16:00' where id='${e}'`);await as(holder);
await denied(()=>choice(null,rev,true,r,e,oldChoiceRevision),'stale explicit choice across event schedule change denied');

let g=(await choice(null,rev,true)).grant;assert.ok(g);pass('explicit holder creates exact grant');
await denied(()=>choice(null,rev,true),'stale grant denied');
assert.equal((await choice(g,rev,true)).grant,g);pass('idempotent active exact grant');
await denied(()=>read(),'holder cannot view private staff Arena photos');
await as(staff);let x=await read();assert.deepEqual(x,{club:c,event:e,rows:[{registration:r,grant:g,photo:'/9j/2Q=='}]});pass('staff exact private source bytes only; other/minor/external absent');
assert.deepEqual((await read({[r]:g})).rows,[{registration:r,grant:g,photo:null}]);pass('query-time validated cached metadata no repeated bytes');
assert.deepEqual((await read({},e2,[r,r2])).rows,[]);pass('same holder different event no photo');
await denied(()=>read({},e,Array.from({length:13},()=>r)),'bounded ids');await denied(()=>read('unsafe'),'known map type denied');
await as(staff,'authenticated','expired');await denied(()=>read(),'expired session staff denied');
await as(holder,'authenticated','expired');await denied(()=>choice(g,null,false),'expired session withdrawal denied');
await as(holder);assert.equal((await choice(g,null,false)).active,false);pass('withdraw explicit holder');
await as(staff);await noPhoto('withdrawal removes read even with cached grant');
await as(holder);g=(await choice(null,rev,true)).grant;await admin(`update evento_participantes set estado='baja' where id='${r}';update evento_participantes set estado='confirmado' where id='${r}'`);
await as(staff);await noPhoto('registration withdrawal/reconfirmation never revives');
await as(holder);g=(await choice(null,rev,true)).grant;await admin(`update eventos_competicion set hora_fin='17:00' where id='${e}'`);await as(staff);await noPhoto('event reschedule retires exact grant');
await as(holder);g=(await choice(null,rev,true)).grant;await admin(`update kx_club_fighter_private.member_portraits_20241 set revision='${rev2}' where socio_id='${s}'`);await as(staff);await noPhoto('source replacement no stale consent');
await as(holder);g=(await choice(g,rev2,true)).grant;
await admin(`update kx_club_fighter_private.member_portrait_config_20241 set private_enabled=false`);await as(staff);await noPhoto('source gate off denies');
await as(holder);assert.equal((await status()).can_withdraw,true);await choice(g,null,false);pass('withdraw available when source gate off');
await admin(`update kx_club_fighter_private.member_portrait_config_20241 set private_enabled=true`);await as(holder);g=(await choice(null,rev2,true)).grant;
await admin(`update kx_arena_portrait_private.activation set enabled=false where event_id='${e}';update kx_arena_portrait_private.activation set enabled=true where event_id='${e}'`);await as(staff);await noPhoto('gate disable/re-enable rotates epoch');
await as(holder);g=(await choice(g,rev2,true)).grant;
await admin(`update socios set perfil_id='${outsider}' where id='${s}';update socios set perfil_id='${holder}' where id='${s}'`);await as(staff);await noPhoto('holder unlink/relink no revival');
await as(holder);g=(await choice(null,rev2,true)).grant;
await admin(`update evento_combates set estado='cancelado' where evento_id='${e}'`);await as(staff);await noPhoto('no active fight no projection');
await admin(`update evento_combates set estado='pendiente' where evento_id='${e}';update eventos_competicion set estado='finalizado' where id='${e}'`);await as(staff);await denied(()=>read(),'finalized event denied');
await admin(`update eventos_competicion set estado='abierto' where id='${e}'`);await as(staff);await noPhoto('event reopen no old consent');
await as(holder);g=(await choice(null,rev2,true)).grant;
await admin(`insert into kx_enrollment_sheet_private.fixture_scope values('${c}','${s}','${holder}','${id(25)}',true,true)`);await as(staff);await noPhoto('native specific negative blocks external source authority');
await as(holder);await choice(g,null,false);await admin('delete from kx_enrollment_sheet_private.fixture_scope');
await admin(`update kx_club_fighter_private.member_portraits_20241 set evidence_ref=null,enrollment_record_id='${id(25)}' where socio_id='${s}';insert into kx_enrollment_sheet_private.fixture_scope values('${c}','${s}','${holder}','${id(25)}',true,false)`);
await as(holder);g=(await choice(null,rev2,true)).grant;await as(staff);assert.equal((await read()).rows[0].grant,g);pass('actual native source current proof plus separate event grant');
await admin(`update kx_enrollment_sheet_private.fixture_scope set private_allowed=false`);await as(staff);await noPhoto('native source revoked at read time');
await as(holder);await choice(g,null,false);await admin(`update kx_enrollment_sheet_private.fixture_scope set private_allowed=true;insert into kx_enrollment_sheet_private.records values('${id(25)}','${c}','${s}','signed','{"version":"ES-20235.3"}','fixture-original',now())`);
await as(holder);g=(await choice(null,rev2,true)).grant;
// A new signed native decision supersedes the event-use source binding even if now positive.
await admin(`insert into kx_enrollment_sheet_private.records values('${id(26)}','${c}','${s}','signed','{"version":"ES-20235.3"}','fixture-new',now()+interval '1 second')`);
await as(staff);await noPhoto('new native signed decision cannot revive old event grant');
await as(holder);g=(await choice(g,rev2,true)).grant;
if(secondConnection){
 // Real native sessions: open source revocation uncommitted; after commit no data can be returned.
 await secondConnection.query('begin');
 await secondConnection.query(`update kx_club_fighter_private.member_portraits_20241 set revoked_at=now() where socio_id='${s}'`);
 await as(staff);assert.equal((await read()).rows.length,1);pass('native MVCC read before committed revoke');
 await secondConnection.query('commit');await noPhoto('native read after committed revoke denied');
 await as(holder);await choice(g,null,false);await admin(`update kx_club_fighter_private.member_portraits_20241 set revoked_at=null,revision='${rev}' where socio_id='${s}'`);
 await as(holder);g=(await choice(null,rev,true)).grant;
 await secondConnection.query('begin');await secondConnection.query(`update evento_participantes set estado='baja' where id='${r}'`);
 await as(staff);assert.equal((await read()).rows.length,1);pass('native old committed registration visible until withdrawal commit');
 await secondConnection.query('commit');await noPhoto('native committed participant withdrawal denied');
 await admin(`update evento_participantes set estado='confirmado' where id='${r}'`);await as(holder);g=(await choice(null,rev,true)).grant;
}
await admin(fs.readFileSync('docs/review/arena-private-portrait-next_DISABLE.sql','utf8'));await as(staff);await denied(()=>read(),'rollback denies projection');
await as(holder);assert.equal((await status()).can_withdraw,true);await choice(g,null,false);pass('rollback preserves withdrawal');
await denied(()=>db.exec('select * from kx_arena_portrait_private.grants'),'private table inaccessible');
await admin('select 1');const a=await db.query('select count(*) n from kx_arena_portrait_private.grants');assert.ok(Number(a.rows[0].n)>5);pass('audit preserved after rollback');
console.log('TOTAL',count);
}finally{await db.close();}
