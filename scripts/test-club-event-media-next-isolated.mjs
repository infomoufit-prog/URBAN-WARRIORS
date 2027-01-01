import assert from 'node:assert/strict';
import fs from 'node:fs';
import jpeg from 'jpeg-js';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-club-event-media'});
try{
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const c=id(1), other=id(2), e=id(3), e2=id(4), r=id(5), r2=id(6), ext=id(7), holder=id(8), staff=id(9), monitor=id(10), outsider=id(11), parent=id(12), s=id(13), s2=id(14), minor=id(15), rm=id(16), rev=id(17), rev2=id(18),owner=id(99);
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_fed_event_transfer_private;create schema kx_event_publication_private;create schema kx_sport_record_private;create schema kx_club_fighter_private;create schema kx_enrollment_sheet_private;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('session_id',current_setting('fixture.session',true),'aal',current_setting('fixture.aal',true)) $$;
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


await db.exec(`create schema kx_club_event_cover_20235;create schema storage;create table kx_club_event_cover_20235.versions(event_id uuid,club_id uuid);create table kx_club_event_cover_20235.selected(event_id uuid,club_id uuid,mode text);create table storage.objects(bucket_id text);create table public.kombax_platform_admins(perfil_id uuid,activo boolean,nivel text);insert into auth.users values('${owner}',null,now(),false,null);insert into auth.sessions values('${owner}','${owner}',null);insert into public.kombax_platform_admins values('${owner}',true,'owner');`);
await db.exec(fs.readFileSync('docs/review/club-event-media-next_REVIEW.sql','utf8'));
let n=0;const pass=x=>{n++;console.log('PASS',x)};const admin=async sql=>{await db.exec('reset role');return db.exec(sql)};const as=async (u,role='authenticated',live=true,aal='aal1')=>db.exec(`reset role;select set_config('request.jwt.claim.sub','${u||''}',false);select set_config('fixture.session','${live?u||'':id(97)}',false);select set_config('fixture.aal','${aal}',false);set role ${role}`);
const q=async(fn,params,conn=db)=>(await conn.query('select public.'+fn+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') v',params)).rows[0].v;
const coverCard=(known=null,ev=e,cl=c)=>q('kx_club_event_media_cover_card_next',[cl,ev,known]);const list=(ev=e,cl=c)=>q('kx_club_event_media_list_next',[cl,ev]);const read=(slot,rev,ev=e,cl=c)=>q('kx_club_event_media_read_next',[cl,ev,slot,rev]);const remove=(slot,rev)=>q('kx_club_event_media_remove_next',[c,e,slot,rev]);
const deny=async(fn,l)=>{await assert.rejects(fn);pass(l)};
const data=jpeg.encode({width:960,height:540,data:Buffer.alloc(960*540*4,80)},75).data,b64=data.toString('base64'),b64b=jpeg.encode({width:960,height:540,data:Buffer.alloc(960*540*4,150)},75).data.toString('base64');
let epoch;const upload=(slot,expected,req,photo=b64,actor=staff,sess=staff,confirm=true,ep=epoch,conn=db)=>q('kx_club_event_media_upload_next',[actor,sess,c,e,slot,ep,expected,req,'internal-nonpersonal-v1',confirm,photo],conn);
const policy=(expected,enabled,expiry=new Date(Date.now()+70*86400000).toISOString())=>q('kx_club_event_media_policy_next',[c,expected,enabled,expiry,true]);const policyStatus=()=>q('kx_club_event_media_policy_status_next',[c]);const activate=(ev=e,cl=c,confirm=true)=>q('kx_club_event_media_activate_next',[cl,ev,confirm,'internal-nonpersonal-v1']);
const ownerGrant=async()=>{await as(owner,'authenticated',true,'aal2');const old=await policyStatus();return policy(old.epoch,true);};
const enable=async()=>{await admin('update kx_club_event_media_next.maintenance set enabled=true,last_success=now()');await as(staff);return activate()};
const total=async()=>{await admin('select 1');return Number((await db.query('select count(*) n from kx_club_event_media_next.images')).rows[0].n)};
await as(staff);await deny(()=>list(),'install OFF, no media');await as(null,'anon');await deny(()=>list(),'anonymous no read');await deny(()=>coverCard(),'anonymous cover thumbnail denied');
await as(staff);await deny(()=>policy(null,true),'staff cannot grant club rollout');await as(owner);await deny(()=>policy(null,true),'Owner AAL1 denied');assert.equal((await policyStatus()).needs_owner_mfa,true);assert.equal((await policyStatus()).epoch,undefined);pass('Owner AAL1 receives no policy details, MFA hint only');await as(owner,'authenticated',true,'aal2');await deny(()=>policy(null,true,new Date(Date.now()+91*86400000).toISOString()),'Owner grant expiry bounded');let pol=await policy(null,true);assert.equal(pol.enabled,true);pass('true Owner AAL2 grants only exact club');await deny(()=>policy(null,true),'stale Owner grant denied');await deny(()=>policy(pol.epoch,true,new Date(Date.now()+86400000).toISOString()),'shorten requires explicit revocation; no surprise data purge');await admin('update kx_club_event_media_next.maintenance set enabled=true,last_success=now()');await as(staff);assert.equal((await list()).can_activate,true);await deny(()=>activate(e,c,false),'explicit event purpose required');await deny(()=>activate(e,other),'manager cannot activate another club');await as(holder);await deny(()=>activate(),'member cannot activate event');await enable();await as(staff);const meta=await list();epoch=meta.epoch;assert.deepEqual(meta.items,[]);assert.equal(meta.can_manage,true);assert.ok(Date.parse(meta.expires_at)>Date.now());pass('exact event active and empty with authoritative expiry');
assert.equal((await list(e2)).can_activate,true);pass('own second event not activated and no images');await deny(()=>list(e,other),'different tenant denied');await deny(()=>upload(0,null,id(31)),'staff cannot bypass service sanitizer');
await as(null,'service_role');await deny(()=>upload(0,null,id(31),b64,outsider,outsider),'outsider upload denied');await deny(()=>upload(0,null,id(31),b64,monitor,monitor),'monitor upload denied');await deny(()=>upload(0,null,id(31),b64,staff,id(99)),'wrong session denied');await deny(()=>upload(0,null,id(31),b64,staff,staff,false),'permission checkbox required');await deny(()=>upload(31,null,id(31)),'album limit slot 31 rejected');await deny(()=>upload(0,null,id(31),b64,staff,staff,true,id(99)),'stale activation denied');await deny(()=>upload(0,null,id(31),'/9j/2Q=='),'malformed JPEG denied');const exif=Buffer.concat([data.subarray(0,2),Buffer.from([255,225,0,6,69,88,73,70]),data.subarray(2)]).toString('base64');await deny(()=>upload(0,null,id(31),exif),'metadata rejected');
let cover=(await upload(0,null,id(31))).revision;pass('cover saved by actual staff');assert.equal((await upload(0,null,id(31))).revision,cover);pass('request replay same digest/session');await deny(()=>upload(0,null,id(31),b64b),'request replay different image rejected');let gallery=(await upload(1,null,id(32))).revision;pass('independent gallery slot saved');
await as(staff);assert.equal((await list()).items.length,2);assert.equal((await read(0,cover)).jpeg,b64);assert.equal((await read(1,gallery)).jpeg,b64);pass('staff read exact content, metadata list excludes bytes');await as(holder);const thumb=await coverCard();assert.equal(thumb.jpeg,b64);assert.equal(thumb.revision,cover);assert.deepEqual(Object.keys(thumb).sort(),['club','event','expires_at','jpeg','revision']);assert.equal((await coverCard(cover)).jpeg,null);assert.equal((await coverCard(id(77))).jpeg,null);pass('cover thumbnail exact metadata-only renewal, no gallery');assert.deepEqual((await list()).items,[{slot:0,revision:cover}]);assert.equal((await read(0,cover)).jpeg,b64);await deny(()=>read(1,gallery),'ordinary member cover only; gallery denied');await deny(()=>remove(0,cover),'member cannot remove');await as(parent);assert.deepEqual((await list()).items,[{slot:0,revision:cover}]);await deny(()=>read(1,gallery),'family cover only, gallery denied');await as(outsider);await deny(()=>list(),'other tenant no access');assert.equal(await coverCard(),null);pass('other tenant cover no projection');await as(staff,'authenticated',false);await deny(()=>list(),'stale session denied');
await as(null,'service_role');await deny(()=>upload(0,null,id(33),b64b),'stale replacement denied');let cover2=(await upload(0,cover,id(33),b64b)).revision;assert.notEqual(cover2,cover);pass('replacement new revision');await as(staff);assert.equal((await read(0,cover)).jpeg,null);assert.equal((await read(0,cover2)).jpeg,b64b);pass('old revision no bytes');assert.equal(await remove(0,cover),false);assert.equal(await remove(0,cover2),true);assert.equal((await read(0,cover2)).jpeg,null);pass('remove exact revision only');
await admin(`update miembros_club set activo=false where perfil_id='${staff}' and club_id='${c}'`);await as(staff);await deny(()=>list(),'revoked staff denied');await as(null,'service_role');await deny(()=>upload(0,null,id(34)),'revoked writer denied');await admin(`update miembros_club set activo=true where perfil_id='${staff}' and club_id='${c}'`);
await deny(()=>admin(`insert into kx_club_event_cover_20235.versions values('${e}','${c}')`),'activated event excludes stale legacy writer');
await admin(`update eventos_competicion set fecha=fecha+1 where id='${e}'`);assert.equal(await total(),0);await as(staff);assert.equal((await list()).can_activate,true);pass('reschedule retires bytes and turns activation off');await enable();await as(staff);const fresh=(await list()).epoch;assert.notEqual(fresh,epoch);pass('fresh activation new epoch');await as(null,'service_role');await deny(()=>upload(0,null,id(35)),'old epoch cannot resurrect');epoch=fresh;await upload(0,null,id(36));
await admin(`update kx_club_event_media_next.maintenance set last_success=now()-interval '3 hours'`);await as(staff);await deny(()=>list(),'stale maintenance blocks reads');await as(null,'service_role');await deny(()=>upload(1,null,id(37)),'stale maintenance blocks writes');await admin(`update kx_club_event_media_next.activation set enabled=false,expires_at=now()-interval '1 second' where event_id='${e}'`);assert.equal(await total(),0);pass('expiry change purges bytes');
await enable();await as(staff);epoch=(await list()).epoch;await as(null,'service_role');await upload(1,null,id(38));await admin(`update kx_club_event_media_next.images set expires_at=now()-interval '1 second'`);await as(staff);assert.deepEqual((await list()).items,[]);pass('expired content no projection');await admin('select kx_club_event_media_next.tick()');assert.equal(await total(),0);pass('bounded tick physically purges expired content');
await as(staff);await deny(()=>activate(e2,other),'cross-tenant activation denied');await as(owner,'authenticated',true,'aal2');const pstate=await policyStatus();await deny(()=>admin(`insert into kx_club_event_media_next.activation(event_id,club_id,enabled,policy_epoch,expires_at) values('${e2}','${c}',true,'${pstate.epoch}',now()+interval '61 days')`),'activation cannot be unbounded');
await enable();await as(staff);epoch=(await list()).epoch;await as(null,'service_role');await upload(30,null,id(55));await admin(`update clubes set activo=false where id='${c}'`);assert.equal(await total(),0);await admin(`update clubes set activo=true where id='${c}'`);await as(staff);await deny(()=>list(),'club inactive ABA cannot restore images');await ownerGrant();
if(secondConnection){await enable();await as(staff);epoch=(await list()).epoch;await as(null,'service_role');await secondConnection.query('set role service_role');await db.exec('begin');const v=(await upload(0,null,id(60))).revision;const pending=upload(0,null,id(61),b64b,staff,staff,true,epoch,secondConnection).then(()=>false,()=>true);await db.exec("reset role");assert.equal(await waitForLock(db,secondConnection),true);await db.exec('commit');assert.equal(await pending,true);pass('native concurrent save same slot serialized; stale rejected');await as(staff);assert.equal((await read(0,v)).jpeg,b64);await admin('begin');await admin(`update eventos_competicion set fecha=fecha+1 where id='${e}'`);const late=upload(1,null,id(62),b64,staff,staff,true,epoch,secondConnection).then(()=>false,()=>true);assert.equal(await waitForLock(db,secondConnection),true);await db.exec('commit');assert.equal(await late,true);assert.equal(await total(),0);pass('native reschedule racing upload rejects old epoch and purges');}
await enable();await as(staff);epoch=(await list()).epoch;await as(null,'service_role');await upload(0,null,id(39));await as(owner,'authenticated',true,'aal2');const oldPolicy=await policyStatus();await policy(oldPolicy.epoch,false);assert.equal(await total(),0);await as(staff);await deny(()=>list(),'Owner revocation purges and blocks rollout');await ownerGrant();await enable();await as(staff);assert.notEqual((await list()).epoch,epoch);pass('Owner regrant requires new event activation epoch');await admin(fs.readFileSync('docs/review/club-event-media-next_DISABLE.sql','utf8'));assert.equal(await total(),0);assert.ok(Number((await db.query('select count(*) n from kx_club_event_media_next.audit')).rows[0].n)>0);pass('rollback removes bytes retains audit');await as(null,'service_role');await deny(()=>upload(0,null,id(40)),'rollback service ACL denied');
await admin(`insert into kx_club_event_cover_20235.versions values('${e}','${c}')`);pass('legacy guard inert after rollback');
console.log('TOTAL',n);
}finally{await db.close()}
