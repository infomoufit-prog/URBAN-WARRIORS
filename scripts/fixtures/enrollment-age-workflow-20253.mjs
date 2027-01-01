import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openIsolatedPg} from '../test-embedded-pg-helper.mjs';
// Synthetic users/session rows, exact live authority predicates and source/transition/directory SQL; native grant and legacy proof interfaces are modeled.
export async function makeEnrollmentAgeWorkflowFixture(){
const {db,secondConnection}=await openIsolatedPg({label:'kx-enrollment-age-review'}),id=n=>'86000000-0000-4000-8000-'+String(n).padStart(12,'0'),C=id(1),M=id(2),A=id(3),R=id(4),G=id(5),OTHER=id(6),MAN=id(11),FOREIGN=id(12),OWNER=id(13), B=id(14),T=id(15),H=id(16);
const q=async(sql,args=[])=>db.query(sql,args);const value=async(sql,args=[])=>Object.values((await q(sql,args)).rows[0]||{})[0];
try{
 // Synthetic schema with exact live role/session/holder predicates, account epoch and hash validator. Native grant/source interfaces remain modeled, no real data.
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema kx_enrollment_sheet_private;create schema kx_club_fighter_private;create schema auth;create schema kx_event_publication_private;create schema kx_sport_record_private;create schema kx_fed_event_transfer_private;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal',current_setting('app.aal',true),'session_id',case when current_setting('app.live',true)='yes' then auth.uid() else null end)$$;
 create table auth.users(id uuid primary key,deleted_at timestamptz,email_confirmed_at timestamptz default now(),is_anonymous boolean default false,banned_until timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create table public.clubes(id uuid primary key,nombre text,activo boolean);
 create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text);
 create table public.kombax_platform_admins(perfil_id uuid,activo boolean,nivel text);
 create function kx_fed_event_transfer_private.active_account(p_actor uuid) returns boolean language sql stable set search_path='' as $$select exists(select 1 from auth.users a where a.id=p_actor and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()) and not coalesce(a.is_anonymous,false))$$;
 create function kx_event_publication_private.session_live() returns boolean language plpgsql stable security definer set search_path='' as $$declare s text:=auth.jwt()->>'session_id';begin
 return coalesce(kx_fed_event_transfer_private.active_account(auth.uid()) and s~'^[0-9a-fA-F-]{36}$' and exists(select 1 from auth.sessions a where a.id=s::uuid and a.user_id=auth.uid() and (a.not_after is null or a.not_after>now())),false);
 exception when invalid_text_representation then return false;end$$;
 create function kx_sport_record_private.account_live(u uuid) returns boolean language sql stable set search_path='' as $$select exists(select 1 from auth.users where id=u and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now())$$;
 create function kx_club_fighter_private.manager(p_club uuid,p_actor uuid) returns boolean language sql stable set search_path='' as $$select exists(select 1 from public.clubes c join public.miembros_club m on m.club_id=c.id where c.id=p_club and c.activo and m.perfil_id=p_actor and m.activo and m.rol in ('direccion','secretaria'))$$;
 create function kx_club_fighter_private.member_record_actor(p_club uuid) returns boolean language sql stable set search_path='' as $$select kx_club_fighter_private.manager(p_club,auth.uid()) and kx_event_publication_private.session_live() and kx_sport_record_private.account_live(auth.uid())$$;
 -- Pre-security platform admin source is a model of verified active admin row; exact Owner predicate additionally enforces AAL2 and live account.
 create function public.app_kombax_es_platform_admin_v055() returns boolean language sql stable as $$select exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo)$$;
 create function kx_club_fighter_private.member_age_owner() returns boolean language sql stable set search_path='' as $$select coalesce(public.app_kombax_es_platform_admin_v055() and kx_event_publication_private.session_live() and auth.jwt()->>'aal'='aal2' and kx_sport_record_private.account_live(auth.uid()) and exists(select 1 from public.kombax_platform_admins a where a.perfil_id=auth.uid() and a.activo and a.nivel='owner'),false)$$;
 create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,estado text,fecha_nacimiento date,nombre text,apellidos text,kombax_acceso_estado text default 'activo',kombax_acceso_modo text default 'alumno');
 create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date,actualizado_en timestamptz);
 create table public.perfiles_kombax_directos(perfil_id uuid,estado text,fecha_nacimiento_verificada date);
  create table kx_enrollment_sheet_private.records(id uuid primary key,club_id uuid,socio_id uuid,state text,snapshot jsonb,snapshot_hash text,signed_at timestamptz,signer jsonb,strokes jsonb,evidence_hash text,pdf_bytes bytea,pdf_hash text,pdf_archived_at timestamptz);
 create table kx_enrollment_sheet_private.sport_bindings_20247(record_id uuid,account_id uuid,club_id uuid,socio_id uuid,basic_withdrawn_at timestamptz,integrity_valid boolean);
 create table kx_club_fighter_private.publication_grants(id uuid primary key,club_id uuid,socio_id uuid,account_id uuid,valid boolean,revoked_at timestamptz,source text default 'external_document_attested',document_id uuid,document_date date,evidence_valid_until date default current_date+365,enrollment_record_id uuid);
 create table kx_enrollment_sheet_private.fixture_native_negatives(club_id uuid,socio_id uuid,account_id uuid,scope text,negative boolean);
 create function kx_club_fighter_private.active_holder(p_club uuid,p_socio uuid,p_account uuid) returns boolean language sql stable set search_path='' as $$select exists(select 1 from public.socios s join public.clubes c on c.id=s.club_id and c.activo
 join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id join auth.users u on u.id=s.perfil_id and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and coalesce(u.banned_until,'-infinity')<=now()
 where s.id=p_socio and s.club_id=p_club and s.perfil_id=p_account and s.estado='activo' and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno' and (s.fecha_nacimiento is null or s.fecha_nacimiento<=(current_date-interval '18 years')::date) and a.fecha_nacimiento<=(current_date-interval '18 years')::date)$$;
 -- Exact live grant predicate. Native proof/negative and document validation are modeled interfaces; existing native tests exercise actual underlying migrations separately.
 create function kx_enrollment_sheet_private.sport_native_negative_20247(c uuid,m uuid,a uuid,scope text) returns boolean language sql stable as $$select exists(select 1 from kx_enrollment_sheet_private.fixture_native_negatives n where n.club_id=c and n.socio_id=m and n.account_id=a and n.scope=$4 and n.negative)$$;
 create function kx_club_fighter_private.valid_document(c uuid,m uuid,d uuid,dd date) returns boolean language sql stable as $$select false$$;
 create function kx_enrollment_sheet_private.sport_native_proof_20247(c uuid,m uuid,a uuid,rid uuid,scope text) returns boolean language sql stable as $$select exists(select 1 from kx_enrollment_sheet_private.sport_bindings_20247 b where b.record_id=rid and b.club_id=c and b.socio_id=m and b.account_id=a and b.basic_withdrawn_at is null and b.integrity_valid)$$;
 create function kx_club_fighter_private.grant_current(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=p_id and g.revoked_at is null
 and kx_club_fighter_private.active_holder(g.club_id,g.socio_id,g.account_id)
 and not kx_enrollment_sheet_private.sport_native_negative_20247(g.club_id,g.socio_id,g.account_id,'basic_public')
 and (g.source<>'document_attested' or kx_club_fighter_private.valid_document(g.club_id,g.socio_id,g.document_id,g.document_date))
 and (g.source<>'external_document_attested' or g.evidence_valid_until>=current_date)
 and (g.source<>'enrollment_signed' or kx_enrollment_sheet_private.sport_native_proof_20247(g.club_id,g.socio_id,g.account_id,g.enrollment_record_id,'basic_public')))$$;
 create function kx_enrollment_sheet_private.sport_binding_integrity_20247(r kx_enrollment_sheet_private.records) returns boolean language sql stable as $$select exists(select 1 from kx_enrollment_sheet_private.sport_bindings_20247 b where b.record_id=r.id and b.integrity_valid)$$;
 `);
 const ageSql=readFileSync('supabase/deploy/core_2027_member_sport_document_age_REVIEW.sql','utf8');
 const epoch=ageSql.match(/create function kx_club_fighter_private\.sport_doc_age_account_epoch\([\s\S]*?\$\$;/i);assert.ok(epoch);await db.exec(epoch[0]);
 await db.exec(`insert into public.clubes values('${C}','DEMO Club',true),('${OTHER}','DEMO Otro club',true);
 insert into auth.users(id) values('${A}'),('${MAN}'),('${OWNER}'),('${FOREIGN}'),('${B}');
 insert into auth.sessions select id,id,null from auth.users;
 insert into public.miembros_club values('${C}','${MAN}',true,'direccion'),('${OTHER}','${FOREIGN}',true,'secretaria');
 insert into public.kombax_platform_admins values('${MAN}',true,'owner'),('${OWNER}',true,'owner');`);
 const legacy=readFileSync('supabase/deploy/core_2027_member_enrollment_sheet_20235_REVIEW.sql','utf8');
 for(const name of ['hash','valid_strokes']){const match=legacy.match(new RegExp('create function kx_enrollment_sheet_private\\.'+name+'\\([\\s\\S]*?\\$\\$;', 'i'));assert.ok(match,name);await db.exec(match[0]);}
 await db.exec(readFileSync('docs/review/enrollment-age-reference-20253_REVIEW.sql','utf8'));
 await q("insert into public.socios values($1,$2,$3,'activo','1990-01-01','Persona','DEMO')",[M,C,A]);await q("insert into public.kombax_account_private_r117 values($1,'1990-01-01',now())",[A]);await q("insert into kx_club_fighter_private.publication_grants values($1,$2,$3,$4,true)",[G,C,M,A]);
 const seed=async(record=R,version='ES-20235.1',opt={})=>{
   const snapshot={version,dob:opt.dob||'1990-01-01',minor:opt.minor??false,member_name:'Persona DEMO'};
   const signer={name:opt.name||'Persona DEMO',relationship:opt.rel||'titular',terms_accepted:true,privacy_read:true,personal_signature:true,public_image:false,method:version==='ES-20235.3'?'authenticated_holder_handover_simple':'in_person_handover_simple',identity_check:version==='ES-20235.3'?'authenticated_bound_holder':'declared_by_club'};
   const strokes=opt.strokes||[[[0.1,0.1],[0.2,0.2]]];
   await q(`insert into kx_enrollment_sheet_private.records(id,club_id,socio_id,state,snapshot,snapshot_hash,signed_at,signer,strokes)
   values($1,$2,$3,$4,$5,kx_enrollment_sheet_private.hash($5),now()-$6::interval,$7,$8)
   on conflict(id) do update set state=excluded.state,snapshot=excluded.snapshot,snapshot_hash=excluded.snapshot_hash,signed_at=excluded.signed_at,signer=excluded.signer,strokes=excluded.strokes`,[record,C,M,opt.state||'signed',JSON.stringify(snapshot),opt.signedDays||'1 day',JSON.stringify(signer),JSON.stringify(strokes)]);
   await q(`update kx_enrollment_sheet_private.records r set evidence_hash=kx_enrollment_sheet_private.hash(jsonb_build_object('id',r.id,'club_id',r.club_id,'socio_id',r.socio_id,'snapshot_hash',r.snapshot_hash,'signer',r.signer,'strokes',r.strokes,'signed_at',r.signed_at)) where r.id=$1`,[record]);
   await q("update kx_enrollment_sheet_private.records set pdf_bytes=convert_to('%PDF-'||repeat('x',100)||E'\\n%KOMBAX-EVIDENCE:'||evidence_hash||E'\\n','UTF8'),pdf_archived_at=now() where id=$1",[record]);
   await q("update kx_enrollment_sheet_private.records set pdf_hash=encode(sha256(pdf_bytes),'hex') where id=$1",[record]);
 };


 await seed();
 await db.exec(`create schema kx_directory;
 create table public.perfiles(id uuid primary key);
 create table public.kx_sport_athletes_r280(account_id uuid unique,competitor_id uuid not null unique,visible boolean default true,withdrawn_at timestamptz);
 create table kx_club_fighter_private.member_sport_records(club_id uuid,socio_id uuid,linked_account uuid,revision bigint,sporting_name text,discipline text,category_kg numeric,primary key(club_id,socio_id));
 create function kx_club_fighter_private.sport_doc_age_current(a uuid,g uuid) returns boolean language sql stable as $$select a='${B}' and g='${H}'$$;
 create function kx_club_fighter_private.member_adult_current(a uuid,g uuid) returns boolean language sql stable as $$select false$$;
 create table kx_directory.profiles(slug text primary key,public_name text,training_country text,training_region text,public_club text,mode text,representation_source text,issuer text,adult_verified_at timestamptz,public_opt_in_at timestamptz,google_opt_in_at timestamptz,matching_opt_in_at timestamptz,matching_regions text[] default '{}',revoked_at timestamptz);
create table kx_directory.categories(profile_slug text,discipline text,category_kg numeric,mode text);
create table kx_directory.self_publication_v1(slug text,account_id uuid,competitor_id uuid);
create function public.kx_directory_search_v1(p_query text default null,p_country text default null,p_region text default null,p_discipline text default null,p_min_kg numeric default null,p_max_kg numeric default null,p_mode text default null,p_matching_only boolean default false,p_matching_region text default null,p_limit integer default 24,p_offset integer default 0,p_slug text default null,p_club text default null,p_issuer text default null)
 returns table(slug text,public_name text,training_country text,training_region text,public_club text,mode text,categories jsonb,matching_available boolean,google_indexable boolean,issuer text,representation_source text,matching_regions text[])
 language sql stable security definer set search_path='pg_catalog' as $$
 select a.slug,a.public_name,a.training_country,a.training_region,a.public_club,a.mode,coalesce((select jsonb_agg(jsonb_build_object('discipline',c.discipline,'category_kg',c.category_kg,'mode',c.mode)) from kx_directory.categories c where c.profile_slug=a.slug),'[]'::jsonb),
 a.matching_opt_in_at is not null,a.google_opt_in_at is not null,a.issuer,a.representation_source,a.matching_regions
 from kx_directory.profiles a where a.revoked_at is null and a.adult_verified_at<=now() and a.public_opt_in_at>=a.adult_verified_at and a.public_opt_in_at<=now()
 and (p_slug is null or p_slug=a.slug) and (p_query is null or a.public_name ilike '%'||p_query||'%') and (p_club is null or a.public_club=p_club) and (p_country is null or a.training_country=p_country) and (p_region is null or a.training_region=p_region) and (p_issuer is null or a.issuer=p_issuer)
 and (not coalesce(p_matching_only,false) or a.matching_opt_in_at is not null) and (p_matching_region is null or p_matching_region=any(a.matching_regions))
 and ((p_discipline is null and p_min_kg is null and p_max_kg is null and (p_mode is null or a.mode=p_mode)) or exists (select 1 from kx_directory.categories c where c.profile_slug=a.slug and (p_discipline is null or lower(c.discipline)=lower(p_discipline)) and(p_min_kg is null or c.category_kg>=p_min_kg) and(p_max_kg is null or c.category_kg<=p_max_kg) and(p_mode is null or c.mode=p_mode)))
 order by a.public_name,a.slug limit least(greatest(coalesce(p_limit,24),1),50) offset greatest(coalesce(p_offset,0),0)
 $$;
 create function public.kx_directory_profile_v1(p_slug text) returns table(slug text,public_name text,training_country text,training_region text,public_club text,mode text,categories jsonb,matching_available boolean,google_indexable boolean,issuer text,representation_source text,matching_regions text[]) language sql stable security definer set search_path='' as $$select * from public.kx_directory_search_v1(p_limit=>1,p_slug=>p_slug) where p_slug is not null$$;
 create function public.kx_directory_profile_v2(p_slug text) returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(d)||jsonb_build_object('full_card',null) from public.kx_directory_profile_v1(p_slug) d
 join kx_directory.profiles p on p.slug=d.slug
 left join kx_directory.self_publication_v1 l on l.slug=d.slug
 left join public.kx_sport_athletes_r280 a on a.competitor_id=l.competitor_id and a.account_id=l.account_id
 where l.slug is null or (a.visible and a.withdrawn_at is null)
 $$;

 insert into public.perfiles values('${A}'),('${MAN}'),('${OWNER}'),('${B}');
 insert into public.socios values('${T}','${C}','${B}','activo','1991-01-01','Otro','DEMO');insert into public.kombax_account_private_r117 values('${B}','1991-01-01',now());
 insert into kx_club_fighter_private.publication_grants values('${H}','${C}','${T}','${B}',true);
 insert into kx_club_fighter_private.member_sport_records values('${C}','${M}','${A}',1,'DEMO Deportista','Boxeo',65),('${C}','${T}','${B}',1,'DEMO Otro','Muay Thai',null);
 `);
 for(const signature of ['public.kx_directory_search_v1(text,text,text,text,numeric,numeric,text,boolean,text,integer,integer,text,text,text)','public.kx_directory_profile_v1(text)','public.kx_directory_profile_v2(text)'])await db.exec('revoke all on function '+signature+' from PUBLIC,anon,authenticated,service_role;grant execute on function '+signature+' to anon,authenticated');
 await db.exec(readFileSync('supabase/deploy/core_2027_member_sport_transition_pointer_REVIEW.sql','utf8'));
 await db.exec(readFileSync('supabase/deploy/core_2027_member_sport_directory_projection_REVIEW.sql','utf8'));
 await db.exec(readFileSync('docs/review/enrollment-age-workflow-20253_REVIEW.sql','utf8'));
 const priorAcl=await value("select proacl::text from pg_proc where oid='kx_club_fighter_private.member_transition_ready(uuid)'::regprocedure");
 await db.exec(readFileSync('docs/review/enrollment-age-publication-20253_REVIEW.sql','utf8'));
 const act=(a,role='authenticated',live='yes',aal='aal2')=>db.exec(`reset role;set app.actor='${a}';set app.live='${live}';set app.aal='${aal}';set role ${role}`);
 return {db,secondConnection,id,C,M,A,R,G,OTHER,MAN,FOREIGN,OWNER,B,T,H,act,q,value,seed,priorAcl};
}catch(error){await db.close();throw error;}
}
