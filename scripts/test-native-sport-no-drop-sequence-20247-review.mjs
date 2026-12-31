import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.KX_PGLITE_PATH||'@electric-sql/pglite');
const db=new PGlite();
const A='10000000-0000-4000-8000-000000000001',B='10000000-0000-4000-8000-000000000002',MON='10000000-0000-4000-8000-000000000003',P='10000000-0000-4000-8000-000000000004';
const C='20000000-0000-4000-8000-000000000001',D='20000000-0000-4000-8000-000000000002',M='30000000-0000-4000-8000-000000000001',MIN='30000000-0000-4000-8000-000000000002',NO='30000000-0000-4000-8000-000000000003',OTHER='30000000-0000-4000-8000-000000000004',T='40000000-0000-4000-8000-000000000001';
let seq=0,checks=0;const id=()=>`50000000-0000-4000-8000-${String(++seq).padStart(12,'0')}`,token=n=>String(n).padStart(64,'a').slice(-64),hash=t=>createHash('sha256').update(t).digest('hex');
const settings={title:'Asociación club · DEMO 20235',controller:'Club Demo',contact:'demo@example.invalid',address:'Calle Demo',terms:'Condiciones de prueba',retention:'Durante la relación de prueba',recipients:'Personal autorizado del club',fee:'Descuento acordado 5 €',public_channels:'https://demo.invalid/club',guardian_expected:'Madre Demo'};
const strokes=[[[.1,.2],[.4,.7],[.9,.2]]];
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_event_publication_private;create schema kx_fed_event_transfer_private;
create function kx_fed_event_transfer_private.active_account(uuid) returns boolean language sql stable as $$select $1 is not null and coalesce(current_setting('app.disabled',true),'')<>$1::text$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create function kx_event_publication_private.session_live() returns boolean language sql stable as $$select auth.uid() is not null and current_setting('app.live',true)='yes'$$;
create function kx_event_publication_private.owner_live() returns boolean language sql stable as $$select current_setting('app.owner',true)='yes'$$;
create table clubes(id uuid primary key,nombre text,logo_url text,cif text,activo boolean);
create table miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean,coordinacion boolean);
create table socios(id uuid primary key,club_id uuid,nombre text,apellidos text,fecha_nacimiento date,fecha_alta date,telefono text,email text,tutor_nombre text,contacto_emergencia text,telefono_emergencia text,tarifa_id uuid,estado text,unique(club_id,id));
create table tarifas(id uuid,club_id uuid,nombre text,importe numeric,periodicidad text,matricula numeric);
create table disciplinas(id uuid,club_id uuid,nombre text);
create table grupos(id uuid,club_id uuid,nombre text);
create table socio_disciplinas(club_id uuid,socio_id uuid,disciplina_id uuid,grupo_id uuid,activa boolean);
insert into clubes values('${C}','Club Demo','/assets/kombax-symbol.png','G00000000',true),('${D}','Otro Club',null,null,true);
insert into miembros_club values('${C}','${A}','direccion',true,false),('${D}','${B}','direccion',true,false),('${C}','${MON}','monitor',true,false),('${C}','${P}','alumno',true,false);
insert into socios values('${M}','${C}','Alumno','Demo','1990-01-01','2026-12-01',null,null,null,null,null,'${T}','activo'),('${MIN}','${C}','Menor','Demo','2015-01-01','2026-12-01',null,null,'Madre Demo',null,null,null,'activo'),('${NO}','${C}','Sin','Fecha',null,'2026-12-01',null,null,null,null,null,null,'activo'),('${OTHER}','${D}','Otro','Alumno','1990-01-01','2026-12-01',null,null,null,null,null,null,'activo');
insert into tarifas values('${T}','${C}','Cuota club',25,'mensual',10);
`);
await db.exec(read('supabase/deploy/core_2027_member_enrollment_sheet_20235_REVIEW.sql','utf8'));

const FOUNDATION=read('docs/review/native-sport-scope-20247_REVIEW.sql','utf8');
const STAGE=read('docs/review/native-sport-transport-20247_REVIEW.sql','utf8');
await db.exec(read('supabase/deploy/core_2027_enrollment_pending_signature_20236_REVIEW.sql','utf8'));
await db.exec(read('supabase/deploy/core_2027_enrollment_document_fields_20246_REVIEW.sql','utf8'));
await db.exec(`
alter table public.socios add column perfil_id uuid;
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
insert into public.kombax_account_private_r117 values('${P}','1990-01-01');
update public.socios set perfil_id='${P}' where id='${M}';
create schema kx_club_fighter_private;
create function kx_club_fighter_private.active_holder(uuid,uuid,uuid) returns boolean language sql stable as $$ select exists(select 1 from public.socios s where s.club_id=$1 and s.id=$2 and s.perfil_id=$3 and s.estado='activo') $$;
create function kx_club_fighter_private.publication_notice() returns text language sql immutable set search_path='' as $$
 select 'Autorizo a este club, de forma opcional y revocable, a crear, editar y publicar mi ficha deportiva digital en Descubrir, también sin registro: nombre deportivo, disciplinas, nivel, club y categoría de peso si se indica. No autoriza foto, edad, contacto, historial, documentos, publicidad en Google, ni licencias. No es el carnet privado de club ni Sport ID. Puedo retirar este permiso sin dejar el club.'::text
$$;
create table kx_club_fighter_private.publication_grants(
 id uuid primary key default gen_random_uuid(), club_id uuid not null,
 socio_id uuid not null, account_id uuid not null,
 source text not null check(source in ('holder','invitation','document_attested','external_document_attested')),
 grant_actor uuid not null, document_id uuid,
 document_date date, external_reference uuid, evidence_valid_until date, invitation_id uuid,
 version text not null check(version='club-directory-delegation-v1-20261226'),
 notice_digest bytea not null, granted_at timestamptz not null default clock_timestamp(), revoked_at timestamptz,
 revision integer not null default 1 check(revision>=1), last_published_at timestamptz,
 check((source='document_attested')=(document_id is not null)),
 check((source='external_document_attested')=(external_reference is not null and evidence_valid_until is not null)),
 check((source in ('document_attested','external_document_attested'))=(document_date is not null)),
 check(source<>'external_document_attested' or (isfinite(document_date) and isfinite(evidence_valid_until) and evidence_valid_until between document_date and (document_date+interval '1 year')::date)),
 check((source='invitation')=(invitation_id is not null)),
 check(case when source in ('document_attested','external_document_attested') then grant_actor<>account_id else grant_actor=account_id end)
);
create function kx_club_fighter_private.grant_current(uuid) returns boolean language sql stable as $$select exists(select 1 from kx_club_fighter_private.publication_grants where id=$1)$$;
create function kx_club_fighter_private.member_transition_age_ok(uuid,uuid,text) returns boolean language sql stable as $$select current_setting('app.verified',true)='yes'$$;
`);
await db.exec(FOUNDATION);await db.exec(STAGE);
await db.exec(`
alter table public.socios add column kombax_acceso_estado text;
alter table public.socios add column kombax_acceso_modo text;
update public.socios set kombax_acceso_estado='activo',kombax_acceso_modo='alumno' where id='${M}';
create table auth.users(id uuid primary key,deleted_at timestamptz,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
insert into auth.users values('${A}',null,now(),false,null),('${P}',null,now(),false,null);
create or replace function kx_club_fighter_private.active_holder(p_club uuid,p_socio uuid,p_account uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.socios s join public.clubes c on c.id=s.club_id and c.activo
 join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id
 join auth.users u on u.id=s.perfil_id and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and coalesce(u.banned_until,'-infinity')<=now()
 where s.id=p_socio and s.club_id=p_club and s.perfil_id=p_account and s.estado='activo' and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
 and (s.fecha_nacimiento is null or s.fecha_nacimiento<=(current_date-interval '18 years')::date) and a.fecha_nacimiento<=(current_date-interval '18 years')::date)
$$;
create schema kx_sport_record_private;create function kx_sport_record_private.account_live(a uuid) returns boolean language sql stable as $$select exists(select 1 from auth.users where id=a and deleted_at is null and email_confirmed_at is not null)$$;
create table public.kx_sport_athletes_r280(account_id uuid,competitor_id uuid);
create table public.documentos_socios(id uuid primary key,club_id uuid,socio_id uuid,fecha_documento date,estado text,ciclo_estado text,tipo text);
create function kx_club_fighter_private.valid_document(c uuid,s uuid,d uuid,day date) returns boolean language sql stable as $$select exists(select 1 from public.documentos_socios where id=d and club_id=c and socio_id=s and fecha_documento=day and estado='vigente' and ciclo_estado='activo' and tipo in ('autorizacion','consentimiento','contrato_alta','inscripcion_asociacion') and day<=current_date)$$;
create function kx_club_fighter_private.manager(c uuid,u uuid) returns boolean language sql stable as $$select exists(select 1 from public.miembros_club where club_id=c and perfil_id=u and activo and rol in ('direccion','secretaria'))$$;
create function kx_club_fighter_private.member_record_actor(p_club uuid) returns boolean language sql stable set search_path='' as $$
 select kx_club_fighter_private.manager(p_club,auth.uid()) and kx_event_publication_private.session_live() and kx_sport_record_private.account_live(auth.uid())
$$;
create table kx_club_fighter_private.publication_config(singleton bool,enabled bool);insert into kx_club_fighter_private.publication_config values(true,true);

create unique index fixture_grant_unique on kx_club_fighter_private.publication_grants(account_id) where revoked_at is null;
create table kx_club_fighter_private.publication_audit(grant_id uuid,actor uuid,operation text);
create table kx_club_fighter_private.publication_choices(account_id uuid,club_id uuid,socio_id uuid,allowed bool);
create schema kx_fed_directory_private;create table kx_fed_directory_private.grants(account_id uuid,revoked_at timestamptz);
create schema kx_directory;create table kx_directory.profiles(slug text,revoked_at timestamptz);create table kx_directory.self_publication_v1(account_id uuid,slug text);
create function kx_club_fighter_private.revoke_grant(g uuid,a uuid,reason text) returns boolean language plpgsql as $$begin update kx_club_fighter_private.publication_grants set revoked_at=now() where id=g and revoked_at is null;return found;end$$;
create table kx_club_fighter_private.member_sport_records(club_id uuid,socio_id uuid,linked_account uuid,revision bigint,fights int,wins int,losses int,draws int,no_contests int,primary key(club_id,socio_id));insert into kx_club_fighter_private.member_sport_records values('${C}','${M}','${P}',1,0,0,0,0,0);
create function kx_club_fighter_private.member_portrait_subject_20241(p_club uuid,p_socio uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.socios s join kx_club_fighter_private.member_sport_records r on r.club_id=s.club_id and r.socio_id=s.id join public.clubes c on c.id=s.club_id and c.activo where s.club_id=p_club and s.id=p_socio and s.estado='activo' and s.fecha_nacimiento between (current_date-interval '120 years')::date and (current_date-interval '18 years')::date and r.linked_account is not distinct from s.perfil_id and (s.perfil_id is null or (s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno' and kx_sport_record_private.account_live(s.perfil_id) and exists(select 1 from public.kombax_account_private_r117 a where a.perfil_id=s.perfil_id and a.fecha_nacimiento=s.fecha_nacimiento and a.fecha_nacimiento<=(current_date-interval '18 years')::date) and exists(select 1 from public.miembros_club m where m.club_id=s.club_id and m.perfil_id=s.perfil_id and m.activo and m.rol='alumno') and (select count(*) from public.socios ss where ss.club_id=s.club_id and ss.perfil_id=s.perfil_id)=1 and not exists(select 1 from public.kx_sport_athletes_r280 a where a.account_id=s.perfil_id))))
$$;
create table kx_club_fighter_private.member_portrait_config_20241(singleton bool,private_enabled bool,public_enabled bool);insert into kx_club_fighter_private.member_portrait_config_20241 values(true,false,false);
create table kx_club_fighter_private.member_portraits_20241(club_id uuid not null,socio_id uuid not null,account_id uuid,evidence_doc uuid,evidence_ref uuid unique,evidence_date date not null,evidence_until date,actor uuid not null,created_at timestamptz not null default now(),revoked_at timestamptz,revision uuid not null default gen_random_uuid(),jpeg bytea check(jpeg is null or (octet_length(jpeg) between 4 and 131072 and substring(jpeg,1,2)=decode('ffd8','hex') and substring(jpeg,octet_length(jpeg)-1,2)=decode('ffd9','hex'))),primary key(club_id,socio_id),foreign key(club_id,socio_id) references kx_club_fighter_private.member_sport_records(club_id,socio_id) on delete cascade,check((evidence_doc is null)<>(evidence_ref is null)),check(evidence_ref is null or (evidence_until is not null and isfinite(evidence_date) and isfinite(evidence_until) and evidence_until between evidence_date and (evidence_date+interval '1 year')::date)));
create table kx_club_fighter_private.portrait_20241(grant_id uuid,created_at timestamptz default now(),jpeg bytea,revoked_at timestamptz,revision uuid);
create table kx_club_fighter_private.member_sport_transition_candidates(id uuid primary key,club_id uuid,socio_id uuid,account_id uuid,grant_id uuid,source_revision bigint);
create table kx_club_fighter_private.member_directory_publications(candidate_id uuid,slug text,revision bigint);
create view kx_directory.member_sports_only_20237 as select slug from kx_club_fighter_private.member_directory_publications;
create table kx_club_fighter_private.member_public_extras_20241(candidate_id uuid primary key,publication_revision bigint,record_revision bigint,proof_epoch text,grant_id uuid,photo_revision uuid,totals bool,actor uuid,revoked_at timestamptz);
create function kx_club_fighter_private.member_extras_proof_epoch_20241(uuid) returns text language sql stable as $$select 'synthetic-proof-epoch'::text$$;
`);

// Exact production helper body before canary; exact initial public RPC bodies restored first.
await db.exec("create function kx_club_fighter_private.member_portrait_current_20241(p_club uuid,p_socio uuid) returns boolean language sql stable security definer set search_path='' as $$\n select exists(select 1 from kx_club_fighter_private.member_portraits_20241 w join public.socios s on s.id=w.socio_id and s.club_id=w.club_id and s.perfil_id is not distinct from w.account_id where w.club_id=p_club and w.socio_id=p_socio and w.revoked_at is null and exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and private_enabled) and kx_club_fighter_private.member_portrait_subject_20241(p_club,p_socio) and (w.evidence_doc is not null and kx_club_fighter_private.valid_document(p_club,p_socio,w.evidence_doc,w.evidence_date) or w.evidence_ref is not null and w.evidence_until>=current_date))\n$$;");
const original=read('docs/review/private-photo-canary-20245_ROLLBACK_NO_DROP.sql','utf8').replace(/^begin;[\s\S]*?(?=CREATE OR REPLACE FUNCTION)/m,'').replace(/\ncommit;\s*$/m,'');
await db.exec(original);
await db.exec("revoke all on function public.kx_member_sport_portrait_status_20241(uuid,uuid),public.kx_member_sport_portrait_attest_20241(uuid,uuid,uuid,uuid,date,date,boolean),public.kx_member_sport_portrait_save_20241(uuid,uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;grant execute on function public.kx_member_sport_portrait_status_20241(uuid,uuid),public.kx_member_sport_portrait_attest_20241(uuid,uuid,uuid,uuid,date,date,boolean) to authenticated;grant execute on function public.kx_member_sport_portrait_save_20241(uuid,uuid,uuid,uuid,uuid,text) to service_role;");
const names=['kx_member_sport_portrait_status_20241','kx_member_sport_portrait_attest_20241','kx_member_sport_portrait_save_20241'];
const publicDefs=async()=> (await db.query("select proname,pg_get_functiondef(p.oid) def,proacl::text acl from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname=any($1::text[]) order by proname",[names])).rows;
const before=await publicDefs();assert.equal(before.length,3);
await db.exec(read('docs/review/private-photo-canary-20245_REVIEW.sql','utf8'));
await db.query("insert into kx_club_fighter_private.member_portrait_canary_20245(club_id,socio_id,actor_id,expires_at,approval_ref) values($1,$2,$3,clock_timestamp()+interval '10 minutes','DEMO SYNTHETIC TEST')",[C,M,A]);
const reuse=read('docs/review/native-sport-reuse-20247_REVIEW.sql','utf8');
await assert.rejects(db.exec(reuse),/NATIVE_SCOPE_CANARY_REVOKE_FIRST/);await db.exec('rollback');
await db.exec('update kx_club_fighter_private.member_portrait_canary_20245 set revoked_at=clock_timestamp()');
await assert.rejects(db.exec(reuse),/NATIVE_SCOPE_CANARY_ROLLBACK_FIRST/);await db.exec('rollback');
await db.exec(read('docs/review/private-photo-canary-20245_ROLLBACK_NO_DROP.sql','utf8'));
assert.deepEqual(await publicDefs(),before);
await db.exec(reuse);
assert.deepEqual(await publicDefs(),before);
const result=await db.query("select (select count(*)::int from kx_club_fighter_private.member_portrait_canary_20245 where revoked_at is not null) audit_count,(select enabled from kx_enrollment_sheet_private.sport_scope_gate_20247) native_enabled,(select private_enabled from kx_club_fighter_private.member_portrait_config_20241) private_enabled,(select public_enabled from kx_club_fighter_private.member_portrait_config_20241) public_enabled");
assert.deepEqual(result.rows[0],{audit_count:1,native_enabled:false,private_enabled:false,public_enabled:false});
for(const role of ['anon','authenticated','service_role'])for(const name of ['current','write_gate','enabled']){const r=await db.query("select has_function_privilege($1,$2,'execute') ok",[role,'kx_club_fighter_private.member_portrait_private_'+name+'_20245(uuid,uuid,uuid)']);assert.equal(r.rows[0].ok,false);}
const referenced=(await db.query("select count(*)::int c from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosrc like '%member_portrait_private_%20245%'")).rows[0];assert.equal(referenced.c,0);
console.log('PASS actual native scope + transport + canary active reject + revoked but modified reject + no-drop originals/ACL exact + actual native reuse migration + retained audit/helpers, globals OFF');await db.close();
