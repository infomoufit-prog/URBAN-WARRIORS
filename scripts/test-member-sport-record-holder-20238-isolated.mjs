// Synthetic isolated contract of the exact 20238 read RPC; no production API or data.
// Reuse the existing club-card ACL helper bodies. Public projection validity is independently tested in its own suite.
import assert from 'node:assert/strict';import fs from 'node:fs';import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),id=n=>'83000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [A,G,X,C,C2,M,N,W,D,R,F]=Array.from({length:11},(_,i)=>id(i+1));
let checks=0;const e=s=>db.exec(s),q=async(s,p=[])=> (await db.query(s,p)).rows[0].v,eq=(a,b)=>{assert.deepEqual(a,b);checks++};
const actor=async u=>{await e('reset role');await db.query("select set_config('app.uid',$1,false)",[u]);await e('set role authenticated')};
const read=(c=C,s=M)=>q('select public.kx_member_sport_record_holder_20238($1,$2) v',[c,s]);
try{
await e(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_event_publication_private;create schema kx_sport_record_private;create schema kx_club_card_private;create schema kx_club_fighter_private;create schema kx_directory;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
create function kx_event_publication_private.session_live() returns boolean language sql stable as $$select coalesce(current_setting('app.off',true),'')<>'true'$$;
create table public.perfiles(id uuid primary key,active boolean default true);
create function kx_sport_record_private.account_live(u uuid) returns boolean language sql stable as $$select exists(select 1 from public.perfiles where id=u and active)$$;
create table public.clubes(id uuid primary key,activo boolean);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
create function kx_club_card_private.today() returns date language sql stable as $$select current_date$$;
create function kx_club_card_private.adult_account(u uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento<=(current_date-interval '18 years')::date)$$;
create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,estado text,fecha_alta date,fecha_baja date,fecha_nacimiento date,kombax_acceso_estado text,kombax_acceso_modo text);
create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean);
create table public.tutores_socios(id uuid primary key,club_id uuid,socio_id uuid,tutor_perfil_id uuid);
create table kx_club_card_private.guardian_requests(id uuid primary key,club_id uuid,socio_id uuid,guardian_user uuid,state text,expires_on date,tutor_link_id uuid,reviewed_at timestamptz);
create table public.kx_sport_athletes_r280(account_id uuid unique,competitor_id uuid,withdrawn_at timestamptz,display_name text,declared_disciplines text[],fights int,wins int,losses int,draws int,no_contests int);
create table kx_club_fighter_private.member_sport_records(club_id uuid,socio_id uuid,linked_account uuid,revision bigint,sporting_name text,discipline text,category_kg numeric,fights int,wins int,losses int,draws int,no_contests int,primary key(club_id,socio_id));
create table kx_club_fighter_private.member_sport_transition_candidates(id uuid,club_id uuid,socio_id uuid,account_id uuid,source_revision bigint);
create table kx_club_fighter_private.member_directory_publications(candidate_id uuid,slug text);
create table kx_directory.fixture_public(slug text,live boolean);
create view kx_directory.member_sports_only_20237 as select slug from kx_directory.fixture_public where live;
create table kx_directory.self_publication_v1(slug text,account_id uuid,competitor_id uuid);
create function public.kx_directory_profile_v2(s text) returns jsonb language sql stable as $$select jsonb_build_object('slug',slug) from kx_directory.fixture_public where live and slug=s$$;
insert into public.perfiles(id) values ('${A}'),('${G}'),('${X}');
insert into public.clubes values ('${C}',true),('${C2}',true);
insert into public.kombax_account_private_r117 values ('${A}',current_date-interval '24 years'),('${G}',current_date-interval '40 years'),('${X}',current_date-interval '24 years');
insert into public.socios values ('${M}','${C}','${A}','activo',current_date-60,null,current_date-interval '24 years','activo','alumno'),('${N}','${C}',null,'activo',current_date-60,null,current_date-interval '12 years','activo','alumno'),('${W}','${C2}','${X}','activo',current_date-60,null,current_date-interval '24 years','activo','alumno');
insert into public.miembros_club values ('${C}','${A}','alumno',true),('${C}','${G}','familia',true),('${C2}','${X}','alumno',true);
insert into public.tutores_socios values ('${D}','${C}','${N}','${G}');
insert into kx_club_card_private.guardian_requests values ('${R}','${C}','${N}','${G}','verified',current_date+30,'${D}',now());
insert into kx_club_fighter_private.member_sport_records values ('${C}','${M}','${A}',1,'DEMO adulto','Boxeo',70,4,2,1,1,0),('${C}','${N}',null,1,'DEMO tutor','Judo',40,2,1,1,0,0);
insert into kx_club_fighter_private.member_sport_transition_candidates values ('${F}','${C}','${M}','${A}',1);
insert into kx_club_fighter_private.member_directory_publications values ('${F}','km-0123456789abcdef0123456789abcdef');
insert into kx_directory.fixture_public values ('km-0123456789abcdef0123456789abcdef',true),('kx-0123456789abcdef0123456789abcdef',true);
`);
const acl=fs.readFileSync('supabase/deploy/core_2027_club_card_private_REVIEW.sql','utf8');
for(const name of ['member_valid','is_minor','adult_holder','guardian_link','guardian_current','guardian_id']){
const m=acl.match(new RegExp('CREATE FUNCTION kx_club_card_private\\.'+name+'\\([\\s\\S]*?\\n\\$\\$;'));assert.ok(m,name);await e(m[0]);}
await e(fs.readFileSync('supabase/deploy/core_2027_member_sport_record_holder_20238_REVIEW.sql','utf8'));
await actor(A);let r=await read();eq(r.record.sporting_name,'DEMO adulto');eq(r.source,'member');eq(r.slug,'km-0123456789abcdef0123456789abcdef');eq(r.club_id,C);eq(r.member_id,M);eq(Object.keys(r).sort(),['club_id','member_id','record','slug','source']);eq(await read(C,N),null);eq(await read(C2,W),null);eq(await read(null,null),null);eq(await read(C,null),null);
await actor(G);r=await read(C,N);eq(r.record.sporting_name,'DEMO tutor');eq(r.slug,null);eq(await read(),null);eq(await read(C2,W),null);
await actor(X);eq(await read(),null);eq(await read(C,N),null);eq(await read(C2,W),null);
await e("reset role;update kx_directory.fixture_public set live=false where slug like 'km-%'");await actor(A);eq((await read()).slug,null);eq((await read()).record.fights,4);
await e("reset role;update kx_club_card_private.guardian_requests set state='revoked'");await actor(G);eq(await read(C,N),null);
await e("reset role;update public.miembros_club set activo=false where perfil_id='"+A+"'");await actor(A);eq(await read(),null);await e("reset role;update public.miembros_club set activo=true where perfil_id='"+A+"';update kx_club_fighter_private.member_sport_records set linked_account='"+X+"' where socio_id='"+M+"'");await actor(A);eq(await read(),null);
await e("reset role;update kx_club_fighter_private.member_sport_records set linked_account='"+A+"' where socio_id='"+M+"';insert into public.kx_sport_athletes_r280 values ('"+A+"','"+D+"',null,'DEMO canonical',array['Boxeo'],6,3,2,1,0),('"+X+"','"+R+"',null,'DEMO independent',array['Judo'],1,1,0,0,0);insert into kx_directory.self_publication_v1 values ('kx-0123456789abcdef0123456789abcdef','"+A+"','"+D+"')");
await actor(A);eq((await read()).source,'canonical');eq((await read()).record.sporting_name,'DEMO canonical');eq((await read(null,null)).slug,'kx-0123456789abcdef0123456789abcdef');await actor(X);eq((await read(null,null)).record.sporting_name,'DEMO independent');eq((await read(null,null)).slug,null);
await e("reset role;update public.kx_sport_athletes_r280 set withdrawn_at=now() where account_id='"+A+"'");await actor(A);eq(await read(),null);eq(await read(null,null),null);
await e("reset role;update public.perfiles set active=false where id='"+X+"'");await actor(X);eq(await read(null,null),null);
await e("reset role;update public.perfiles set active=true where id='"+X+"';select set_config('app.off','true',false)");await actor(X);eq(await read(null,null),null);
await e('reset role');for(const role of ['anon','service_role'])eq(await q("select has_function_privilege($1,'public.kx_member_sport_record_holder_20238(uuid,uuid)','execute') v",[role]),false);eq(await q("select has_function_privilege('authenticated','public.kx_member_sport_record_holder_20238(uuid,uuid)','execute') v"),true);
console.log('PASS '+checks+' holder sport record SQL isolated checks (exact ACL body, private guardian, unrelated denied, revocation, canonical, no-public-link)');
}finally{await db.close();}
