// Disposable PG and exact previously read live consumer function (fixture only).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {openIsolatedPg} from '../../scripts/test-embedded-pg-helper.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Requires pinned embedded PG; no remote connection');
const sql=await fs.readFile(new URL('./club-team-owner-wrapper.sql.reference',import.meta.url),'utf8');
const consumer=await fs.readFile(new URL('./club-team-consumer.sql.reference',import.meta.url),'utf8');
const {db,secondConnection:other}=await openIsolatedPg({label:'kx-owner-club-team'});
const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};const deny=async(p,re)=>{await assert.rejects(p,re);checks++};
const auth=async(c,uid=U(1),owner=true)=>c.query("select set_config('kx.test_uid',$1,false),set_config('kx.test_owner',$2,false)",[uid,String(owner)]);
const call=async(c,args)=>(await c.query('select public.app_kx_owner_club_public_permission_review($1,$2,$3,$4,$5,$6,$7,$8) as result',args)).rows[0].result;
const permitted=async(c,club,key)=>(await c.query('select public.app_kombax_club_permiso_v051($1,$2) as allowed',[club,key])).rows[0].allowed;
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema kx_event_publication_private;
 create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('kx.test_uid',true),'')::uuid $f$;
 create function kx_event_publication_private.owner_live() returns boolean language sql stable as $f$ select auth.uid() is not null and auth.uid()='00000000-0000-4000-8000-000000000001' and coalesce(current_setting('kx.test_owner',true),'')='true' $f$;
 create table public.clubes(id uuid primary key,activo boolean not null);
 create table public.miembros_club(id uuid primary key default gen_random_uuid(), club_id uuid not null,perfil_id uuid not null,rol text not null,coordinacion boolean default false,activo boolean not null,unique(club_id,perfil_id,rol));
 create table public.kombax_club_team_permissions(id uuid primary key default gen_random_uuid(),club_id uuid not null,perfil_id uuid not null,permiso text not null check(permiso in ('social.act_as_club','profile.public.manage','showcase.manage','relations.manage','contacts.manage')),activo boolean not null,concedido_por uuid,creado_en timestamptz not null default now(),actualizado_en timestamptz not null default now(),unique(club_id,perfil_id,permiso));
 create table public.kombax_actor_audit(id bigint generated always as identity primary key,actor_perfil_id uuid not null,club_id uuid,accion text not null,objeto_tipo text,objeto_id uuid,detalle jsonb not null);
 revoke all on public.kombax_club_team_permissions,public.kombax_actor_audit from public,anon,authenticated;`);
 await db.exec(consumer);await db.exec(sql);
 await db.query("insert into public.clubes values($1,true),($2,true),($3,false)",[U(20),U(21),U(22)]);
 await db.query("insert into public.miembros_club(club_id,perfil_id,rol,activo) values($1,$2,'monitor',true),($1,$3,'alumno',true),($1,$4,'direccion',true)",[U(20),U(2),U(3),U(4)]);
 // Separate inactive-club member; avoid conflating ID of club and profile.
 await db.query("insert into public.miembros_club(club_id,perfil_id,rol,activo) values($1,$2,'monitor',true)",[U(22),U(2)]);
 await auth(db);await auth(other);
 const acl=(await db.query("select has_function_privilege('authenticated','public.app_kx_owner_club_public_permission_review(uuid,uuid,text,boolean,boolean,uuid,text,boolean)','execute') auth,has_function_privilege('anon','public.app_kx_owner_club_public_permission_review(uuid,uuid,text,boolean,boolean,uuid,text,boolean)','execute') anon")).rows[0];eq(acl,{auth:false,anon:false});
 const args=[U(20),U(2),'showcase.manage',true,null,U(100),'Prueba de permiso público',true];
 await deny(call(db,args),/OWNER_CLUB_PERMISSION_REVIEW_OFF/);
 // Explicit isolated-only gate exercise; never execute on remote.
 await db.exec('update kx_owner_club_team_review.gate set enabled=true where singleton');
 await auth(db,U(9),true);await deny(call(db,args),/OWNER_AAL2_LIVE_SESSION_REQUIRED/);
 await auth(db,U(1),false);await deny(call(db,args),/OWNER_AAL2_LIVE_SESSION_REQUIRED/);await auth(db);
 await deny(call(db,[U(21),U(2),'showcase.manage',true,null,U(101),'Tenant sin membresía',true]),/OWNER_CLUB_PERMISSION_SCOPE_DENIED/);
 await deny(call(db,[U(20),U(3),'showcase.manage',true,null,U(102),'Alumno sin rol de equipo',true]),/OWNER_CLUB_PERMISSION_SCOPE_DENIED/);
 await deny(call(db,[U(22),U(2),'showcase.manage',true,null,U(103),'Club inactivo prueba',true]),/OWNER_CLUB_PERMISSION_SCOPE_DENIED/);
 await deny(call(db,[U(20),U(2),'club.manage',true,null,U(104),'No ampliar rol privado',true]),/OWNER_CLUB_PERMISSION_INVALID/);
 const concurrent=await Promise.all([call(db,args),call(other,args)]);eq(concurrent[0],concurrent[1]);eq(concurrent[0].expiry_supported,false);
 eq((await db.query('select count(*)::int n from public.kombax_actor_audit')).rows[0].n,1);
 await deny(call(db,[...args.slice(0,2),'contacts.manage',...args.slice(3)]),/OWNER_CLUB_PERMISSION_REQUEST_CONFLICT/);
 await deny(call(db,[U(20),U(2),'showcase.manage',false,null,U(105),'Estado anterior incorrecto',true]),/OWNER_CLUB_PERMISSION_STALE/);
 await auth(other,U(2),false);eq(await permitted(other,U(20),'showcase.manage'),true);eq(await permitted(other,U(20),'contacts.manage'),false);eq(await permitted(other,U(21),'showcase.manage'),false);
 const rev=[U(20),U(2),'showcase.manage',false,true,U(106),'Revocación explícita de prueba',true];
 eq((await call(db,rev)).activo,false);eq((await call(db,rev)).activo,false);eq(await permitted(other,U(20),'showcase.manage'),false);
 // Revoking an explicit row must not erase authority deriving independently from Direction.
 eq((await call(db,[U(20),U(4),'showcase.manage',true,null,U(107),'Prueba dirección',true])).activo,true);
 eq((await call(db,[U(20),U(4),'showcase.manage',false,true,U(108),'Retirar fila explícita',true])).activo,false);
 await auth(other,U(4),false);eq(await permitted(other,U(20),'showcase.manage'),true);
 eq((await db.query("select count(*)::int n from public.miembros_club where rol='direccion'")).rows[0].n,1);
 await db.exec('update kx_owner_club_team_review.gate set enabled=false where singleton');await deny(call(db,args),/OWNER_CLUB_PERMISSION_REVIEW_OFF/);
 console.log('PASS '+checks+' club permission wrapper fixture checks, exact existing consumer, no role/tenant/expiry expansion');
}finally{await db.close()}
