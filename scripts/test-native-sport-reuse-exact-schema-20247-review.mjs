import {installNativeClubValidationFixture,testNativeClubValidationPrivateAndPublic,testNativeClubValidationWithdrawn} from './fixtures/native-club-coexist-20247.mjs';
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
await db.exec(read('docs/review/native-sport-reuse-20247_REVIEW.sql','utf8'));
await installNativeClubValidationFixture(db,{C,M,P});
const q=async(sql,params=[])=> (await db.query('select '+sql+' v',params)).rows[0].v;
const pass=(ok,msg)=>{assert.ok(ok,msg);checks++;};
const denied=async(fn,pattern)=>{await assert.rejects(fn,pattern);checks++;};
const exec=sql=>db.exec(sql);
const R=id(), tt=token(1),G=id();
const actor=a=>exec(`reset role;set app.actor='${a}';set app.live='yes';set app.verified='yes'`);
await actor(A);
const snapshot=()=>q('kx_enrollment_sheet_private.sport_snapshot_20247($1,$2,$3,$4::jsonb)',[C,M,R,JSON.stringify(settings)]);
await denied(snapshot,/ENROLLMENT_SPORT_SCOPE_DISABLED/);
const cap=(v='ES-20235.3')=>q('public.app_kx_enrollment_sheet_sport_capability_20247($1,$2,$3)',[C,M,v]);
pass(await cap()===false,'disabled capability');
await exec('grant execute on function public.app_kx_enrollment_sheet_sport_guest_20247(text,text) to anon');await denied(()=>exec(read('docs/review/activate-native-sport-enrollment-20247_REVIEW.sql','utf8')),/NATIVE_SCOPE_ACTIVATION_ACL_DRIFT/);await exec('rollback');pass(await cap()===false,'ACL drift cannot activate native scope');await exec('revoke execute on function public.app_kx_enrollment_sheet_sport_guest_20247(text,text) from anon');await exec(read('docs/review/activate-native-sport-enrollment-20247_REVIEW.sql','utf8'));pass(await cap()===true,'exact native initial activation guard readback');
await denied(()=>q('kx_enrollment_sheet_private.sport_snapshot_20247($1,$2,$3,$4::jsonb)',[C,MIN,R,JSON.stringify(settings)]),/HOLDER_REQUIRED/);
await actor(B);await denied(snapshot,/SCOPE_DISABLED/);await actor(A);
pass(await cap()===true&&await cap('ES-20235.2')===false,'exact client negotiation');
const s=await snapshot();pass(s.version==='ES-20235.3'&&!JSON.stringify(s).includes(P)&&s.sport_fiche_notice.includes('No autoriza foto, edad, contacto, historial'),'versioned frozen notices no raw account');
const h=await q('kx_enrollment_sheet_private.hash($1::jsonb)',[JSON.stringify(s)]);
const d=await q('public.app_kx_enrollment_sheet_sport_draft_20247($1,$2,$3,$4::jsonb,null,true,\'ES-20235.3\')',[C,M,R,JSON.stringify(settings)]);
pass(d.snapshot_hash===h&&d.state==='pending','private draft');
pass((await q('public.app_kx_enrollment_sheet_sport_draft_20247($1,$2,$3,$4::jsonb,null,true,\'ES-20235.3\')',[C,M,R,JSON.stringify(settings)])).id===R,'idempotent draft');
await q('public.app_kx_enrollment_sheet_resume_20236($1,$2,$3,$4,$5,true,true)',[C,M,R,h,hash(tt)]);
await actor('');await denied(()=>q('public.app_kx_enrollment_sheet_sign_20235($1,$2,$3,$4,true,true,false,false,$5::jsonb,true)',[tt,h,'Alumno Demo','titular',JSON.stringify(strokes)]),/ENROLLMENT_SPORT_CHOICE_REQUIRED/);
await actor(A);
const evid=(scope='basic_public',who=P,rid=R)=>q('kx_enrollment_sheet_private.sport_native_proof_20247($1,$2,$3,$4,$5)',[C,M,who,rid,scope]);
pass(await evid()===false,'pending rejected');
await actor('');
await denied(()=>q('public.app_kx_enrollment_sheet_guest_20235($1)',[tt]),/UNAVAILABLE/);
const guest=(v='ES-20235.3')=>q('public.app_kx_enrollment_sheet_sport_guest_20247($1,$2)',[tt,v]);
await denied(guest,/UNAVAILABLE/);
await actor(A);await denied(guest,/UNAVAILABLE/);
await actor(B);await denied(guest,/UNAVAILABLE/);
await actor(P);await denied(()=>guest('ES-20235.2'),/UNAVAILABLE/);
pass((await guest()).id===R,'bound holder can read with exact version');
const sign=(basic,privatePhoto,publicPhoto,rel='titular')=>q('public.app_kx_enrollment_sheet_sport_sign_20247($1,$2,$3,$4,true,true,false,false,$5::jsonb,true,$6,$7,$8,\'ES-20235.3\')',[tt,h,'Alumno Demo',rel,JSON.stringify(strokes),basic,privatePhoto,publicPhoto]);
await actor(B);await denied(()=>sign(true,true,true),/UNAVAILABLE/);await actor(P);
await denied(()=>sign(false,true,true),/CHOICE_REQUIRED/);
await denied(()=>sign(true,false,true),/CHOICE_REQUIRED/);
await denied(()=>sign(null,true,false),/CHOICE_REQUIRED/);
await denied(()=>sign(true,true,false,'tutor_legal'),/SIGNER_MISMATCH/);
const sealed=await sign(true,true,true);
pass(sealed.state==='signed'&&sealed.signer.method==='authenticated_holder_handover_simple'&&sealed.signer.sport_fiche_public===true&&sealed.signer.sport_fiche_portrait_private===true&&sealed.signer.sport_fiche_portrait_public===true,'actual seal 3 choices');
await denied(()=>sign(true,true,true),/UNAVAILABLE/);
await actor(A);pass(await evid()===false,'PDF required');
const {enrollmentSheetPdf}=await import('../web/js/core/enrollment-sheet-pdf.js');
const bytes=Buffer.from(await (await enrollmentSheetPdf(sealed)).arrayBuffer());
const archived=await q('public.app_kx_enrollment_sheet_archive_pdf_20235($1,$2,$3,$4,$5,true)',[C,M,R,sealed.evidence_hash,bytes.toString('base64')]);
pass(archived?.created===true&&typeof archived.pdf_hash==='string','actual PDF renderer archived via native RPC');

pass(await evid()===true&&await evid('private_portrait')===true&&await evid('public_portrait')===true,'all 3 native scopes without grant or age evidence yet');
pass(await evid('basic_public',B)===false&&await evid('basic_public',P,id())===false,'wrong holder or record');
await denied(()=>db.query("update kx_enrollment_sheet_private.records set pdf_bytes=convert_to('%PDF-ALTERED','UTF8') where id=$1",[R]),/ENROLLMENT_SPORT_SEALED/);
await denied(()=>db.query("update kx_enrollment_sheet_private.records set signer=signer||'{\"sport_fiche_public\":false}'::jsonb where id=$1",[R]),/ENROLLMENT_SPORT_SEALED/);
const ownStatus=()=>q('public.kx_member_sport_enrollment_holder_status_20247($1,$2)',[C,M]);await actor(B);await denied(ownStatus,/NOT_AUTHORIZED/);await actor(P);let own=await ownStatus();pass(own.record===R&&own.can_sign===true&&own.basic_public===true&&own.private_portrait===true&&own.public_portrait===true,'bound holder own status');await actor(A);
const reuse=(r=R)=>q('public.kx_member_sport_enrollment_reuse_20247($1,$2,$3)',[C,M,r]);const reusePhoto=(r=R)=>q('public.kx_member_sport_enrollment_reuse_photo_20247($1,$2,$3)',[C,M,r]);
await actor(B);await denied(reuse,/NOT_AUTHORIZED/);await actor(P);await denied(reuse,/NOT_AUTHORIZED/);await actor(A);
await denied(()=>reuse(id()),/NATIVE_ENROLLMENT_SCOPE_REQUIRED/);
const nativeGrant=await reuse();pass(typeof nativeGrant==='string'&&await reuse()===nativeGrant,'native grant idempotent');pass(await q('kx_club_fighter_private.grant_current($1)',[nativeGrant])===true,'native grant current via proof');
pass(await q("(select source='enrollment_signed' and document_id is null and external_reference is null and grant_actor=$2 and enrollment_record_id=$3 from kx_club_fighter_private.publication_grants where id=$1)",[nativeGrant,P,R])===true,'native source, not fake external or archived docs');
await denied(reusePhoto,/MEMBER_PORTRAIT_FORBIDDEN/);
await exec('update kx_club_fighter_private.member_portrait_config_20241 set private_enabled=true');
pass(await reusePhoto()===true&&await reusePhoto()===true,'native photo reuse idempotent');
pass(await q('kx_club_fighter_private.member_portrait_current_20241($1,$2)',[C,M])===true,'private photo current via signed source');
await db.query("update kx_club_fighter_private.member_portraits_20241 set jpeg=decode('ffd8ffd9','hex') where socio_id=$1",[M]);
const cid=id(),slug='km-'+'a'.repeat(32);
await db.query('insert into kx_club_fighter_private.member_sport_transition_candidates values($1,$2,$3,$4,$5,1)',[cid,C,M,P,nativeGrant]);
await db.query('insert into kx_club_fighter_private.member_directory_publications values($1,$2,1)',[cid,slug]);
const extra=()=>q('public.kx_member_sport_enrollment_reuse_public_photo_20247($1,$2,$3)',[C,M,R]);
await denied(extra,/MEMBER_PUBLIC_EXTRAS_FORBIDDEN/);await exec('update kx_club_fighter_private.member_portrait_config_20241 set public_enabled=true');
await denied(()=>q('public.kx_member_sport_public_extras_attest_20241($1,$2,true,true,true)',[C,M]),/NATIVE_ENROLLMENT_SCOPE_REQUIRED/);
pass(await extra()===true,'native public portrait only; synthetic verified publication fixture');
pass((await q('public.kx_member_sport_public_extras_20241($1)',[slug])).photo==='/9j/2Q==','public photo projection no totals');
pass((await q('public.kx_member_sport_public_extras_20241($1)',[slug])).totals===null,'totals excluded');
await testNativeClubValidationPrivateAndPublic(db,{A,P,C,M,cid,slug,actor,pass});
await actor(B);await denied(()=>q('public.kx_member_sport_enrollment_withdraw_20247($1,$2)',[R,'public_portrait']),/NOT_AUTHORIZED/);
await actor(P);pass(await q('public.kx_member_sport_enrollment_withdraw_20247($1,$2)',[R,'public_portrait'])===true,'holder withdraw public portrait without owner');
pass(await q('public.kx_member_sport_public_extras_20241($1)',[slug])===null,'public immediately hidden');
pass(await q('kx_club_fighter_private.member_portrait_current_20241($1,$2)',[C,M])===true,'private remains');
await actor(A);
await db.query('update kx_enrollment_sheet_private.sport_bindings_20247 set portrait_withdrawn_at=now() where record_id=$1',[R]);
pass(await evid()===true&&await evid('private_portrait')===true&&await evid('public_portrait')===false,'public portrait withdrawal preserves private and basic');
await db.query('update kx_enrollment_sheet_private.sport_bindings_20247 set private_portrait_withdrawn_at=now() where record_id=$1',[R]);
pass(await evid()===true&&await evid('private_portrait')===false&&await evid('public_portrait')===false,'private withdrawal leaves basic');
await exec('update kx_enrollment_sheet_private.sport_scope_gate_20247 set enabled=false');pass(await evid()===false,'gate off fails closed');
await exec('update kx_enrollment_sheet_private.sport_scope_gate_20247 set enabled=true');
await db.query('update kx_enrollment_sheet_private.sport_bindings_20247 set basic_withdrawn_at=now() where record_id=$1',[R]);pass(await evid()===false,'basic withdrawal');
pass(await q('kx_club_fighter_private.grant_current($1)',[nativeGrant])===false,'native public proof revoke invalidates grant');
pass(await q('kx_club_fighter_private.member_portrait_current_20241($1,$2)',[C,M])===false,'private revoke invalidates saved photo');
const purged=await q('public.kx_sport_fiche_portrait_cleanup_20241(10)');pass(purged.member_purged===1,'native withdrawn image purged');
await exec('update kx_enrollment_sheet_private.sport_scope_gate_20247 set enabled=false');
await db.query('update kx_club_fighter_private.publication_grants set revoked_at=now() where id=$1',[nativeGrant]);
const insertExternal=()=>db.query("insert into kx_club_fighter_private.publication_grants(club_id,socio_id,account_id,source,grant_actor,document_date,external_reference,evidence_valid_until,version,notice_digest) values($1,$2,$3,'external_document_attested',$4,current_date,$5,current_date+30,'club-directory-delegation-v1-20261226',sha256(convert_to('DEMO exact publication notice excludes photo','UTF8'))) returning id",[C,M,P,A,id()]);
await denied(insertExternal,/NATIVE_ENROLLMENT_SCOPE_DENIED/);
// Simulate a valid external evidence row that preceded withdrawal (isolated fixture only).
await exec('alter table kx_club_fighter_private.publication_grants disable trigger kx_sport_grant_negative_guard_20247');
const extGrant=(await insertExternal()).rows[0].id;
await exec('alter table kx_club_fighter_private.publication_grants enable trigger kx_sport_grant_negative_guard_20247');
pass(await q('kx_club_fighter_private.grant_current($1)',[extGrant])===false,'valid legacy external grant cannot bypass explicit holder withdrawal with new gate OFF');
await db.query("update kx_club_fighter_private.member_portraits_20241 set enrollment_record_id=null,evidence_ref=$2,evidence_until=current_date+30,revoked_at=null,jpeg=decode('ffd8ffd9','hex') where socio_id=$1",[M,id()]);
pass(await q('kx_club_fighter_private.member_portrait_current_20241($1,$2)',[C,M])===false,'valid legacy private evidence cannot bypass explicit holder withdrawal with gate OFF');
const purgedLegacy=await q('public.kx_sport_fiche_portrait_cleanup_20241(10)');pass(purgedLegacy.member_purged===1,'legacy withdrawn bytes purge; evidence retained');
await exec('update kx_enrollment_sheet_private.sport_scope_gate_20247 set enabled=true');await actor(A);const rNo=id(),tokNo=token(987);const dNo=await q("public.app_kx_enrollment_sheet_sport_draft_20247($1,$2,$3,$4::jsonb,null,true,'ES-20235.3')",[C,M,rNo,JSON.stringify(settings)]);
await q('public.app_kx_enrollment_sheet_resume_20236($1,$2,$3,$4,$5,true,true)',[C,M,rNo,dNo.snapshot_hash,hash(tokNo)]);
await actor(P);const no=await q("public.app_kx_enrollment_sheet_sport_sign_20247($1,$2,$3,$4,true,true,false,false,$5::jsonb,true,false,false,false,'ES-20235.3')",[tokNo,dNo.snapshot_hash,'Alumno Demo','titular',JSON.stringify(strokes)]);
pass(no.signer.sport_fiche_public===false&&no.signer.sport_fiche_portrait_private===false&&no.signer.sport_fiche_portrait_public===false,'genuine latest No decisions');
await exec(read('docs/review/disable-native-sport-enrollment-20247_REVIEW.sql','utf8'));
pass(await q("kx_enrollment_sheet_private.sport_native_negative_20247($1,$2,$3,'basic_public')",[C,M,P])===true,'latest No effective without PDF materialization and even gate OFF');
pass(await q('kx_club_fighter_private.grant_current($1)',[extGrant])===false,'external grant still cannot bypass newly signed No');
await testNativeClubValidationWithdrawn(db,{A,C,M,slug,actor,pass});
await db.close();console.log('PASS '+checks+' SQL focused checks; native proof no grant and no independent age proof inference');
