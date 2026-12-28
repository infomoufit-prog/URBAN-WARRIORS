-- PHASE 1 REVIEW ONLY. No account creation, membership grant, or changes to existing age policy.
-- A guardian requests an independently credentialed minor's account, then the club attests
-- specific documentary authorization. Both are distinct from the card/photo consents.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.crear_perfil_usuario()'::regprocedure) is distinct from '70b824dc56f221fe54f03440a3c93534'
 or (select md5(prosrc) from pg_proc where oid='public.app_kombax_account_birth_date_set_r117(date)'::regprocedure) is distinct from '09f10648e8a16d1369feb828c1b8ad84'
 then raise exception 'JUVENILE_SOURCE_DRIFT';end if;
end$$;
create schema kx_juvenile_private;
revoke all on schema kx_juvenile_private from public,anon,authenticated,service_role;
create table kx_juvenile_private.config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
alter table kx_juvenile_private.config enable row level security;
revoke all on kx_juvenile_private.config from public,anon,authenticated,service_role;
insert into kx_juvenile_private.config(singleton) values(true);
create table kx_juvenile_private.requests(
 id uuid primary key default gen_random_uuid(), club_id uuid not null, socio_id uuid not null,
 guardian_id uuid not null, tutor_link_id uuid not null, dob date not null,
 -- Only a per-request digest, no plaintext child contact or reusable invitation secret.
 email_digest bytea not null check(octet_length(email_digest)=32),
 consent_version text not null check(consent_version='juvenile-private-club-access-v1'),
 state text not null default 'pending' check(state in ('pending','reviewed','revoked')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default(now()+interval '30 days'),
 revision integer not null default 1 check(revision>=1), reviewer uuid, evidence_id uuid, evidence_day date,
 reviewed_at timestamptz, revoked_at timestamptz,
 check ((reviewed_at is null)=(reviewer is null)), check ((evidence_id is null)=(reviewer is null)),
 check ((evidence_day is null)=(reviewer is null)), check (reviewer is null or reviewer<>guardian_id),
 -- reserved for the subsequent independently approved provisioning migration only.
 juvenile_account uuid unique check(juvenile_account is distinct from guardian_id)
);
alter table kx_juvenile_private.requests enable row level security;
revoke all on kx_juvenile_private.requests from public,anon,authenticated,service_role;
create unique index kx_juvenile_one_open on kx_juvenile_private.requests(club_id,socio_id) where state in ('pending','reviewed');
create table kx_juvenile_private.audit(id uuid primary key default gen_random_uuid(), request_id uuid not null references kx_juvenile_private.requests(id), actor uuid not null, action text not null check(action in ('request','review','revoke')), created_at timestamptz not null default now());
alter table kx_juvenile_private.audit enable row level security;
revoke all on kx_juvenile_private.audit from public,anon,authenticated,service_role;

create function kx_juvenile_private.eligible(p_club uuid,p_socio uuid,p_guardian uuid,p_link uuid,p_dob date) returns boolean language sql stable security definer set search_path='' as $$
 select p_link is not null and p_dob is not null
 and p_dob between (kx_club_card_private.today()-interval '16 years'+interval '1 day')::date and (kx_club_card_private.today()-interval '14 years')::date
 and exists(select 1 from public.socios s where s.club_id=p_club and s.id=p_socio and s.fecha_nacimiento=p_dob and s.perfil_id is null and s.kombax_acceso_modo='tutor')
 and kx_club_card_private.guardian_link(p_club,p_socio,p_guardian)=p_link
$$;
create function kx_juvenile_private.document_current(p_club uuid,p_socio uuid,p_doc uuid,p_day date) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.documentos_socios d where d.club_id=p_club and d.socio_id=p_socio and d.id=p_doc and d.tipo='autorizacion' and d.estado='vigente' and d.ciclo_estado='activo' and d.fecha_documento=p_day and p_day<=kx_club_card_private.today() and p_day>=kx_club_card_private.today()-365)
$$;
create function kx_juvenile_private.projection(r kx_juvenile_private.requests) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'state',case when r.state='revoked' then 'revoked' when r.expires_at<=now() then 'expired' when kx_juvenile_private.eligible(r.club_id,r.socio_id,r.guardian_id,r.tutor_link_id,r.dob) is not true then 'unavailable' when r.state='reviewed' and kx_juvenile_private.document_current(r.club_id,r.socio_id,r.evidence_id,r.evidence_day) is not true then 'unavailable' else r.state end,'revision',r.revision,'expires_at',r.expires_at,'account_enabled',false)
$$;

create function public.kx_juvenile_request_v1(p_club uuid,p_socio uuid,p_child_email text,p_version text,p_consent boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();s public.socios;l uuid;r kx_juvenile_private.requests;email text:=lower(btrim(coalesce(p_child_email,'')));own_email text;
begin
 perform kx_club_card_private.require_live_write(false);
 if not exists(select 1 from kx_juvenile_private.config where singleton and enabled) then raise exception 'JUVENILE_DISABLED';end if;
 if p_version is distinct from 'juvenile-private-club-access-v1' or p_consent is not true or length(email) not between 6 and 254 or email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'JUVENILE_CONSENT_REQUIRED';end if;
 select lower(btrim(coalesce(a.email,''))) into own_email from auth.users a where a.id=u;
 if own_email='' or own_email=email then raise exception 'JUVENILE_DISTINCT_EMAIL_REQUIRED';end if;
 perform kx_club_card_private.lock_active_club(p_club);
 select * into s from public.socios where club_id=p_club and id=p_socio for update;
 l:=kx_club_card_private.guardian_link(p_club,p_socio,u);
 if not found or kx_juvenile_private.eligible(p_club,p_socio,u,l,s.fecha_nacimiento) is not true then raise exception 'JUVENILE_UNAVAILABLE' using errcode='42501';end if;
 perform 1 from public.tutores_socios where id=l and tutor_perfil_id=u and club_id=p_club and socio_id=p_socio for share;
 if not found then raise exception 'JUVENILE_UNAVAILABLE' using errcode='42501';end if;
 select * into r from kx_juvenile_private.requests where club_id=p_club and socio_id=p_socio and state in ('pending','reviewed') for update;
 if found then
  if r.expires_at<=now() OR kx_juvenile_private.eligible(p_club,p_socio,r.guardian_id,r.tutor_link_id,r.dob) is not true then
   update kx_juvenile_private.requests set state='revoked',revoked_at=now(),revision=revision+1 where id=r.id;
   insert into kx_juvenile_private.audit(request_id,actor,action) values(r.id,u,'revoke');
  elsif r.guardian_id=u and r.email_digest=sha256(convert_to(r.id::text||':'||email,'utf8')) then return kx_juvenile_private.projection(r);
  else raise exception 'JUVENILE_REQUEST_CONFLICT'; end if;
 end if;
 if (select count(*) from kx_juvenile_private.requests where club_id=p_club and socio_id=p_socio and created_at>now()-interval '1 day')>=5 then raise exception 'JUVENILE_REQUEST_LIMIT';end if;
 r.id:=gen_random_uuid();
 insert into kx_juvenile_private.requests(id,club_id,socio_id,guardian_id,tutor_link_id,dob,email_digest,consent_version) values(r.id,p_club,p_socio,u,l,s.fecha_nacimiento,sha256(convert_to(r.id::text||':'||email,'utf8')),p_version) returning * into r;
 insert into kx_juvenile_private.audit(request_id,actor,action) values(r.id,u,'request');
 return kx_juvenile_private.projection(r);
end$$;
create function public.kx_juvenile_review_v1(p_club uuid,p_request uuid,p_revision integer,p_document uuid,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r kx_juvenile_private.requests;d date;
begin
 perform kx_club_card_private.require_live_write(false);
 perform kx_club_card_private.lock_manager(p_club,u);
 if not exists(select 1 from kx_juvenile_private.config where singleton and enabled) then raise exception 'JUVENILE_DISABLED';end if;
 if p_confirm is not true then raise exception 'JUVENILE_DOCUMENT_SCOPE_REQUIRED';end if;
 select * into r from kx_juvenile_private.requests where id=p_request and club_id=p_club for update;
 if not found or r.guardian_id=u or r.state<>'pending' or r.revision is distinct from p_revision or r.expires_at<=now() or kx_juvenile_private.eligible(r.club_id,r.socio_id,r.guardian_id,r.tutor_link_id,r.dob) is not true then raise exception 'JUVENILE_UNAVAILABLE' using errcode='42501';end if;
 select fecha_documento into d from public.documentos_socios where id=p_document and club_id=p_club and socio_id=r.socio_id for share;
 if not found or kx_juvenile_private.document_current(p_club,r.socio_id,p_document,d) is not true then raise exception 'JUVENILE_DOCUMENT_SCOPE_REQUIRED';end if;
 -- Explicit confirmation attests this exact document covers a separate juvenile account,
 -- private access only; no generic enrollment/photo or pickup consent inferred.
 update kx_juvenile_private.requests set state='reviewed',reviewer=u,evidence_id=p_document,evidence_day=d,reviewed_at=now(),revision=revision+1 where id=r.id returning * into r;
 insert into kx_juvenile_private.audit(request_id,actor,action) values(r.id,u,'review');
 return kx_juvenile_private.projection(r);
end$$;
create function public.kx_juvenile_status_v1(p_club uuid,p_socio uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r kx_juvenile_private.requests;
begin
 perform kx_club_card_private.require_live(false);
 if not kx_club_card_private.manager(p_club,auth.uid()) and kx_club_card_private.guardian_link(p_club,p_socio,auth.uid()) is null then raise exception 'JUVENILE_UNAVAILABLE' using errcode='42501';end if;
 select * into r from kx_juvenile_private.requests where club_id=p_club and socio_id=p_socio order by created_at desc,id limit 1;
 return case when r.id is null then jsonb_build_object('state','none','account_enabled',false) else kx_juvenile_private.projection(r) end;
end$$;
create function public.kx_juvenile_revoke_v1(p_club uuid,p_request uuid,p_revision integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare r kx_juvenile_private.requests;u uuid:=auth.uid();
begin
 perform kx_club_card_private.require_live_write(false);
 select * into r from kx_juvenile_private.requests where id=p_request and club_id=p_club for update;
 if not found or (r.guardian_id<>u and not kx_club_card_private.manager(p_club,u)) or r.revision is distinct from p_revision or r.state='revoked' then raise exception 'JUVENILE_UNAVAILABLE' using errcode='42501';end if;
 update kx_juvenile_private.requests set state='revoked',revoked_at=now(),revision=revision+1 where id=r.id returning * into r;
 insert into kx_juvenile_private.audit(request_id,actor,action) values(r.id,u,'revoke');
 return kx_juvenile_private.projection(r);
end$$;
-- Future provisioned juvenile DOB cannot be changed through self-service or metadata.
-- Correction must be separately reviewed and implemented by a controlled documentary procedure.
create function kx_juvenile_private.lock_linked_dob() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.fecha_nacimiento is distinct from old.fecha_nacimiento and exists(select 1 from kx_juvenile_private.requests r where r.juvenile_account=old.perfil_id) then raise exception 'JUVENILE_DOB_DOCUMENTARY_CORRECTION_REQUIRED';end if;
 return new;
end$$;
create trigger kx_juvenile_lock_linked_dob before update of fecha_nacimiento on public.kombax_account_private_r117 for each row execute function kx_juvenile_private.lock_linked_dob();
revoke all on all functions in schema kx_juvenile_private from public,anon,authenticated,service_role;
revoke all on function public.kx_juvenile_request_v1(uuid,uuid,text,text,boolean),public.kx_juvenile_review_v1(uuid,uuid,integer,uuid,boolean),public.kx_juvenile_status_v1(uuid,uuid),public.kx_juvenile_revoke_v1(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.kx_juvenile_request_v1(uuid,uuid,text,text,boolean),public.kx_juvenile_review_v1(uuid,uuid,integer,uuid,boolean),public.kx_juvenile_status_v1(uuid,uuid),public.kx_juvenile_revoke_v1(uuid,uuid,integer) to authenticated;
commit;
