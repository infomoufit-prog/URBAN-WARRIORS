import assert from 'node:assert/strict';
import fs from 'node:fs';
import jpeg from 'jpeg-js';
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

`);
const exact=(path,name)=>{
 const source=fs.readFileSync(path,'utf8'),re=new RegExp('create (?:or replace )?function '+name.replaceAll('.','\\.')+'\\([^]*?\\$\\$;', 'i'),m=source.match(re);assert.ok(m,name);return m[0];
};
await db.exec(exact('supabase/deploy/core_2027_club_fighter_drafts_REVIEW.sql','kx_club_fighter_private.manager'));
await db.exec(exact('supabase/deploy/core_2027_club_member_sport_record_REVIEW.sql','kx_club_fighter_private.member_record_actor'));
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

`);

await db.exec(fs.readFileSync('docs/review/arena-private-portrait-next_REVIEW.sql','utf8'));
let count=0;const pass=label=>{count++;console.log('PASS',label)};
const admin=async sql=>{await db.exec('reset role');return db.exec(sql)};
const as=async (u,role='authenticated',live='live')=>{await db.exec(`reset role;select set_config('request.jwt.claim.sub','${u||''}',false);select set_config('fixture.session','${live==='live'?u||'':id(99)}',false);set role ${role};`);};
const query=async (fn,params,conn=db)=>(await conn.query('select public.'+fn+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') v',params)).rows[0].v;
const status=(reg=r,event=e)=>query('kx_arena_portrait_choice_status_next',[c,event,reg]);
const choice=async(expected,revision,yes,reg=r,event=e,choiceRevision=undefined)=>query('kx_arena_portrait_choice_next',[c,event,reg,expected,revision,yes,true,'arena-internal-staff-upload-v2',yes?(choiceRevision===undefined?(await status(reg,event)).choice_revision:choiceRevision):null]);
const read=(known={},event=e,ids=[r,ext,rm])=>query('kx_arena_portraits_read_next',[c,event,ids,JSON.stringify(known)]);
const denied=async(fn,label)=>{await assert.rejects(fn);pass(label)};
const noPhoto=async(label)=>{assert.deepEqual((await read()).rows,[]);pass(label)};
const bytes=jpeg.encode({width:360,height:460,data:Buffer.alloc(360*460*4,90)},86).data,b64=bytes.toString('base64');
const bytes2=jpeg.encode({width:360,height:460,data:Buffer.alloc(360*460*4,120)},86).data,b64b=bytes2.toString('base64');
const upload=(g,expected,req,photo=b64,actor=holder,session=holder,reg=r,event=e,conn=db)=>query('kx_arena_portrait_upload_next',[actor,session,c,event,reg,g,expected,req,photo],conn);
const images=async()=>{await db.exec('reset role');return Number((await db.query('select count(*) n from kx_arena_portrait_private.images')).rows[0].n)};
const purged=async label=>{assert.equal(await images(),0);pass(label)};
const activate=async()=>admin(`insert into kx_arena_portrait_private.activation(event_id,club_id,enabled,expires_at) values('${e}','${c}',true,now()+interval '2 days') on conflict(event_id) do update set enabled=true,expires_at=now()+interval '2 days';update kx_arena_portrait_private.maintenance set enabled=true,last_success=now(),failures=0`);
const grant=async()=>{await as(holder);const st=await status();return (await choice(st.grant,st.revision,true)).grant;};
await as(null,'anon');await denied(()=>read(),'anon no read');await denied(()=>status(),'anon no status');
await as(staff);await noPhoto('install disabled no source');
await as(holder);assert.equal((await status()).can_authorize,false);pass('no holder grant with activation OFF');
await denied(()=>choice(null,null,true),'gate OFF grant denied');
await admin(`insert into kx_arena_portrait_private.activation(event_id,club_id,enabled,expires_at) values('${e}','${c}',true,now()+interval '2 days')`);
await as(holder);assert.equal((await status()).can_authorize,false);pass('maintenance not proven denies new consent');
await activate();
await as(staff);await noPhoto('independent source initially empty');
await denied(()=>choice(null,null,true),'staff cannot self-attest for holder');
await as(parent);await denied(()=>status(),'family cannot see holder choice');await denied(()=>read(),'family no staff photo');
await as(monitor);await denied(()=>read(),'monitor excluded');await as(outsider);await denied(()=>read(),'cross-tenant staff excluded despite support fallback');
await as(minor);assert.equal((await status(rm)).can_authorize,false);pass('minor excluded');await denied(()=>choice(null,null,true,rm),'minor no grant');
await as(holder);await denied(()=>status(ext),'external no holder');await denied(()=>status(r,e2),'wrong event no access');
assert.equal((await status()).can_authorize,true);pass('eligible linked holder independent of historic portrait tables');
const old=(await status()).choice_revision;await admin(`update eventos_competicion set hora_fin='16:00' where id='${e}'`);await as(holder);await denied(()=>choice(null,null,true,r,e,old),'stale event schedule choice denied');
let g=await grant();assert.ok(g);assert.equal((await status()).present,false);assert.equal((await status()).can_upload,true);pass('explicit event consent before bytes');
await as(staff);await noPhoto('consent alone no photo');
await as(holder);await denied(()=>upload(g,null,id(31)),'authenticated cannot invoke service upload directly');
await as(null,'service_role');await denied(()=>upload(g,null,id(31),b64,outsider,outsider),'service wrong actor denied');await denied(()=>upload(g,null,id(31),b64,holder,id(99)),'service wrong session denied');
await denied(()=>upload(id(99),null,id(31)),'service wrong grant denied');
await denied(()=>upload(g,null,id(31),'/9j/2Q=='),'service malformed JPEG denied');
const meta=Buffer.concat([bytes.subarray(0,2),Buffer.from([255,225,0,6,69,88,73,70]),bytes.subarray(2)]).toString('base64');await denied(()=>upload(g,null,id(31),meta),'service EXIF/APP metadata rejected');
const trailing=Buffer.concat([bytes,Buffer.from([255,217])]).toString('base64');await denied(()=>upload(g,null,id(31),trailing),'service trailing bytes rejected');
const badSize=jpeg.encode({width:16,height:16,data:Buffer.alloc(16*16*4)},86).data.toString('base64');await denied(()=>upload(g,null,id(31),badSize),'service wrong dimensions rejected');
let v=(await upload(g,null,id(31))).revision;assert.ok(v);pass('service authorized bounded clean JPEG saved');
assert.equal((await upload(g,null,id(31))).revision,v);pass('same request/digest replay idempotent');
await denied(()=>upload(g,v,id(31),b64b),'same request different bytes denied');
await denied(()=>upload(g,null,id(32)),'stale expected content revision denied');
await as(holder);assert.equal((await status()).revision,v);assert.equal((await status()).present,true);pass('holder readback exact revision, no bytes');
await denied(()=>read(),'holder cannot view staff payout/projection');
await as(staff);assert.deepEqual((await read()).rows,[{registration:r,grant:g,revision:v,photo:b64}]);pass('staff exact independent image');
assert.deepEqual((await read({[r]:v})).rows,[{registration:r,grant:g,revision:v,photo:null}]);pass('current metadata-only read');
assert.deepEqual((await read({},e2,[r,r2])).rows,[]);pass('different event no photo');
await denied(()=>read({},e,Array.from({length:13},()=>r)),'bounded registrations');
await as(null,'service_role');const oldv=v;v=(await upload(g,v,id(32),b64b)).revision;assert.notEqual(v,oldv);pass('replace exact same event grant rotates image revision');
await as(staff);assert.deepEqual((await read({[r]:oldv})).rows,[{registration:r,grant:g,revision:v,photo:b64b}]);pass('old content revision cannot retain old bytes');
await as(holder);await choice(g,null,false);await purged('withdraw atomically purges bytes and request receipt');
await as(staff);await noPhoto('withdraw removes projection');
await as(null,'service_role');await denied(()=>upload(g,v,id(33)),'withdrawn grant cannot upload');
const save=async()=>{const newg=await grant();await as(null,'service_role');return {g:newg,v:(await upload(newg,null,id(31))).revision};};
let z=await save();g=z.g;v=z.v;
await admin(`update evento_participantes set estado='baja' where id='${r}';update evento_participantes set estado='confirmado' where id='${r}'`);await purged('registration ABA purges');
z=await save();await admin(`update eventos_competicion set hora_fin='17:00' where id='${e}'`);await purged('event reschedule purges');
z=await save();await admin(`update socios set perfil_id='${outsider}' where id='${s}';update socios set perfil_id='${holder}' where id='${s}'`);await purged('account link ABA purges');
z=await save();await admin(`update miembros_club set activo=false where club_id='${c}' and perfil_id='${holder}';update miembros_club set activo=true where club_id='${c}' and perfil_id='${holder}'`);await purged('membership ABA purges');
z=await save();await admin(`update kombax_account_private_r117 set fecha_nacimiento=fecha_nacimiento+1 where perfil_id='${holder}';update kombax_account_private_r117 set fecha_nacimiento=fecha_nacimiento-1 where perfil_id='${holder}'`);await purged('account DOB ABA purges');
z=await save();await admin(`update kx_arena_portrait_private.activation set enabled=false where event_id='${e}';update kx_arena_portrait_private.activation set enabled=true where event_id='${e}'`);await purged('gate disable / enable purges, no revive');
z=await save();await admin(`update kx_arena_portrait_private.maintenance set last_success=now()-interval '11 minutes'`);await as(staff);await noPhoto('stale maintenance blocks reads');await as(null,'service_role');await denied(()=>upload(z.g,z.v,id(32)),'stale maintenance blocks save');
await admin('select kx_arena_portrait_private.tick()');await as(staff);assert.equal((await read()).rows.length,1);pass('successful maintenance restores still-current photo only');
await admin(`update auth.sessions set not_after=now()-interval '1 second' where id='${holder}'`);await as(null,'service_role');await denied(()=>upload(z.g,z.v,id(32)),'expired actual source session denies upload');await admin(`update auth.sessions set not_after=null where id='${holder}'`);
await as(staff,'authenticated','expired');await denied(()=>read(),'expired staff session denied');
await admin(`update auth.users set banned_until=now()+interval '1 day' where id='${holder}'`);await as(staff);await noPhoto('inactive holder source denied');await admin('select kx_arena_portrait_private.tick()');await purged('bounded cleanup purges invalid account source');await admin(`update auth.users set banned_until=null where id='${holder}'`);
z=await save();await admin(`update evento_combates set estado='cancelado' where evento_id='${e}'`);await as(staff);await noPhoto('not in noncancelled bout no projection');await admin(`update evento_combates set estado='pendiente' where evento_id='${e}'`);
await admin(`update eventos_competicion set estado='finalizado' where id='${e}'`);await purged('finalized event purges');await admin(`update eventos_competicion set estado='abierto' where id='${e}'`);
z=await save();await admin(`update kx_arena_portrait_private.grants set granted_at=now()-interval '2 days',expires_at=now()-interval '1 day' where id='${z.g}'`);await as(staff);await noPhoto('expired grant hides even before maintenance');await admin('select kx_arena_portrait_private.tick()');await purged('expiry tick purges bytes');
if(secondConnection){
 // Native two-session race: upload first holds grant/registration, withdrawal must wait and purge.
 g=await grant();await as(null,'service_role');await db.exec('begin');v=(await upload(g,null,id(31))).revision;
 await secondConnection.query(`select set_config('request.jwt.claim.sub','${holder}',false);select set_config('fixture.session','${holder}',false);set role authenticated`);
 const withdrawing=query('kx_arena_portrait_choice_next',[c,e,r,g,null,false,true,'arena-internal-staff-upload-v2',null],secondConnection);
 let finished=false;withdrawing.then(()=>finished=true);await new Promise(ok=>setTimeout(ok,80));assert.equal(finished,false);
 await db.exec('commit');await withdrawing;await purged('native upload versus withdrawal serializes and purges');
 // Withdrawal first denies any late service upload after commit.
 g=await grant();await as(holder);await db.exec('begin');await choice(g,null,false);
 await secondConnection.query('reset role;set role service_role');const late=upload(g,null,id(32),b64,holder,holder,r,e,secondConnection);const reject=assert.rejects(late);await db.exec('commit');await reject;await purged('native withdrawal before late upload denies');
}
z=await save();await admin(fs.readFileSync('docs/review/arena-private-portrait-next_DISABLE.sql','utf8'));await purged('rollback deletes event-only image and digest');
await as(staff);await denied(()=>read(),'rollback revokes read');await as(null,'service_role');await denied(()=>upload(z.g,z.v,id(32)),'rollback revokes service upload');
await as(holder);assert.equal((await status()).active,false);pass('rollback status available; event grant retired');
await denied(()=>db.exec('select * from kx_arena_portrait_private.images'),'private image table inaccessible');
await admin('select 1');const a=await db.query('select count(*) n,count(purged_at) p from kx_arena_portrait_private.grants');assert.ok(Number(a.rows[0].p)>5);pass('audit preserved without image bytes/digests');
console.log('TOTAL',count);
}finally{await db.close();}
