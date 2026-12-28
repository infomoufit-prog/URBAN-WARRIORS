-- PHASE 3 REVIEW: closed provisioning registry and security boundary.
-- No changes to Auth trigger, PostgREST configuration, provider hooks, existing APIs or roles.
-- No grants to callers. Do not apply alone or activate before exact integrated tests.
begin;
create table kx_juvenile_private.provision_config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
alter table kx_juvenile_private.provision_config enable row level security;
revoke all on kx_juvenile_private.provision_config from public,anon,authenticated,service_role;
insert into kx_juvenile_private.provision_config(singleton) values(true);
create table kx_juvenile_private.tickets(
 id uuid primary key default gen_random_uuid(), request_id uuid not null references kx_juvenile_private.requests(id), request_revision integer not null check(request_revision>0),
 token_digest bytea not null unique check(octet_length(token_digest)=32), issued_at timestamptz not null default now(), expires_at timestamptz not null,
 reservation_digest bytea unique check(reservation_digest is null or octet_length(reservation_digest)=32),
 reserved_at timestamptz, reserved_until timestamptz, consumed_at timestamptz, revoked_at timestamptz,
 check((reservation_digest is null)=(reserved_until is null)), check((reservation_digest is null)=(reserved_at is null)), check(consumed_at is null or reservation_digest is not null)
);
alter table kx_juvenile_private.tickets enable row level security;
revoke all on kx_juvenile_private.tickets from public,anon,authenticated,service_role;
create unique index kx_juvenile_one_open_ticket on kx_juvenile_private.tickets(request_id) where consumed_at is null and revoked_at is null;
create table kx_juvenile_private.registry(
 account_id uuid primary key, request_id uuid not null unique references kx_juvenile_private.requests(id), ticket_id uuid not null unique references kx_juvenile_private.tickets(id),
 club_id uuid not null, socio_id uuid not null, guardian_id uuid not null, tutor_link_id uuid not null, dob date not null,
 request_revision integer not null, registered_at timestamptz not null default now(), access_until date not null,
 check(account_id<>guardian_id), unique(club_id,socio_id)
);
alter table kx_juvenile_private.registry enable row level security;
revoke all on kx_juvenile_private.registry from public,anon,authenticated,service_role;

create function kx_juvenile_private.review_current(r kx_juvenile_private.requests) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(r.state='reviewed' and r.revision>=2 and r.expires_at>now() and r.reviewer is not null and
 kx_juvenile_private.eligible(r.club_id,r.socio_id,r.guardian_id,r.tutor_link_id,r.dob) and
 kx_juvenile_private.document_current(r.club_id,r.socio_id,r.evidence_id,r.evidence_day),false)
$$;
create function kx_juvenile_private.registry_current(p_actor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_juvenile_private.registry g join kx_juvenile_private.requests r on r.id=g.request_id
 join public.kombax_account_private_r117 a on a.perfil_id=g.account_id and a.fecha_nacimiento=g.dob
 where g.account_id=p_actor and r.juvenile_account=g.account_id and r.state='reviewed' and r.revision=g.request_revision
 and (r.club_id,r.socio_id,r.guardian_id,r.tutor_link_id,r.dob)=(g.club_id,g.socio_id,g.guardian_id,g.tutor_link_id,g.dob)
 and g.access_until>=kx_club_card_private.today() and kx_club_card_private.account_valid(g.account_id)
 and kx_juvenile_private.eligible(g.club_id,g.socio_id,g.guardian_id,g.tutor_link_id,g.dob)
 and kx_juvenile_private.document_current(g.club_id,g.socio_id,r.evidence_id,r.evidence_day))
$$;

-- These three routines are private server-only primitives. A later trusted server
-- must authorize the actual guardian/manager caller and obtain cryptographically
-- random tokens. No raw email or bearer token is persisted. Existing approval
-- expiry is a provisioning deadline, not a grandfathered consent period.
create function kx_juvenile_private.issue_ticket(p_request uuid,p_revision integer,p_child_email text,p_token_hash text) returns uuid language plpgsql security definer set search_path='' as $$
declare r kx_juvenile_private.requests; t uuid; email text:=lower(btrim(coalesce(p_child_email,'')));
begin
 if not exists(select 1 from kx_juvenile_private.provision_config where singleton and enabled) or p_token_hash is null or p_token_hash!~'^[a-f0-9]{64}$' then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 select * into r from kx_juvenile_private.requests where id=p_request for update;
 if not found or r.revision is distinct from p_revision or not kx_juvenile_private.review_current(r) or r.juvenile_account is not null or r.email_digest is distinct from sha256(convert_to(r.id::text||':'||email,'utf8')) then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 if exists(select 1 from kx_juvenile_private.registry where request_id=r.id or (club_id=r.club_id and socio_id=r.socio_id)) then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 if (select count(*) from kx_juvenile_private.tickets where request_id=r.id and issued_at>now()-interval '1 day')>=5 then raise exception 'JUVENILE_PROVISION_LIMIT';end if;
 update kx_juvenile_private.tickets set revoked_at=now() where request_id=r.id and consumed_at is null and revoked_at is null;
 insert into kx_juvenile_private.tickets(request_id,request_revision,token_digest,expires_at) values(r.id,r.revision,decode(p_token_hash,'hex'),least(r.expires_at,now()+interval '24 hours')) returning id into t;
 return t;
end$$;
create function kx_juvenile_private.reserve_ticket(p_token text,p_child_email text,p_nonce_hash text) returns uuid language plpgsql security definer set search_path='' as $$
declare t kx_juvenile_private.tickets;r kx_juvenile_private.requests;email text:=lower(btrim(coalesce(p_child_email,'')));
begin
 if not exists(select 1 from kx_juvenile_private.provision_config where singleton and enabled) or p_token is null or p_token!~'^[a-f0-9]{64}$' or p_nonce_hash is null or p_nonce_hash!~'^[a-f0-9]{64}$' then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 select * into t from kx_juvenile_private.tickets where token_digest=sha256(convert_to(p_token,'utf8'));
 if not found then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 -- Shared lock order with issue and bind: request, then ticket.
 select * into r from kx_juvenile_private.requests where id=t.request_id for update;
 select * into t from kx_juvenile_private.tickets where id=t.id for update;
 if t.revoked_at is not null or t.consumed_at is not null or t.reservation_digest is not null or t.expires_at<=now() or t.request_revision<>r.revision or not kx_juvenile_private.review_current(r) or r.juvenile_account is not null or r.email_digest is distinct from sha256(convert_to(r.id::text||':'||email,'utf8')) then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 update kx_juvenile_private.tickets set reservation_digest=decode(p_nonce_hash,'hex'),reserved_at=clock_timestamp(),reserved_until=least(t.expires_at,now()+interval '10 minutes') where id=t.id;
 return t.id;
end$$;
create function kx_juvenile_private.bind_reserved(p_ticket uuid,p_nonce text,p_actor uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare t kx_juvenile_private.tickets;r kx_juvenile_private.requests;email text;b date;
begin
 if not exists(select 1 from kx_juvenile_private.provision_config where singleton and enabled) or p_actor is null or p_nonce is null or p_nonce!~'^[a-f0-9]{64}$' then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 select * into t from kx_juvenile_private.tickets where id=p_ticket;
 if not found then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 select * into r from kx_juvenile_private.requests where id=t.request_id for update;
 select * into t from kx_juvenile_private.tickets where id=p_ticket for update;
 if t.revoked_at is not null or t.consumed_at is not null or t.reserved_until is null or t.reserved_until<=now() or t.expires_at<=now() or t.reservation_digest is distinct from sha256(convert_to(p_nonce,'utf8')) or t.request_revision<>r.revision or not kx_juvenile_private.review_current(r) or r.juvenile_account is not null or p_actor=r.guardian_id then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 -- A new account can be reserved before confirmation (invite acceptance).
 -- Access still requires account_valid() and live session. Provenance must come
 -- from the trusted admin creation transaction; never read user_metadata.
 select lower(btrim(coalesce(u.email,''))),a.fecha_nacimiento into email,b from auth.users u join public.kombax_account_private_r117 a on a.perfil_id=u.id
 where u.id=p_actor and u.deleted_at is null and not coalesce(u.is_anonymous,false)
 and (u.banned_until is null or u.banned_until<=now()) and u.created_at>=t.reserved_at
 and u.raw_app_meta_data->>'kx_juvenile_ticket'=t.id::text
 and u.raw_app_meta_data->>'kx_juvenile_nonce_digest'=encode(t.reservation_digest,'hex')
 for update of u,a;
 if not found or b is distinct from r.dob or r.email_digest is distinct from sha256(convert_to(r.id::text||':'||email,'utf8')) then raise exception 'JUVENILE_PROVISION_DENIED';end if;
 -- An existing ordinary account/role/direct identity never becomes a juvenile
 -- through this primitive. The future trusted Auth transaction must additionally
 -- certify account creation provenance before the first token can be issued.
 if exists(select 1 from public.socios where perfil_id=p_actor) or exists(select 1 from public.miembros_club where perfil_id=p_actor) or exists(select 1 from public.perfiles_kombax_directos where perfil_id=p_actor) or exists(select 1 from public.kombax_platform_admins where perfil_id=p_actor) then raise exception 'JUVENILE_EXISTING_ACCESS_DENIED';end if;
 insert into kx_juvenile_private.registry(account_id,request_id,ticket_id,club_id,socio_id,guardian_id,tutor_link_id,dob,request_revision,access_until)
 values(p_actor,r.id,t.id,r.club_id,r.socio_id,r.guardian_id,r.tutor_link_id,r.dob,r.revision,least(r.evidence_day+365,(r.dob+interval '16 years'-interval '1 day')::date));
 update kx_juvenile_private.requests set juvenile_account=p_actor where id=r.id;
 update kx_juvenile_private.tickets set consumed_at=now() where id=t.id;
 update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)-'kx_juvenile_ticket'-'kx_juvenile_nonce_digest' where id=p_actor;
 return p_actor;
end$$;
-- Trusted hook prototype only: DO NOT install or grant to supabase_auth_admin yet.
-- Persistent registration stays quarantined at 16+ until an explicit reviewed transition.
create function kx_juvenile_private.token_claims(event jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid; claims jsonb; born date;
begin
 u:=nullif(event->>'user_id','')::uuid;claims:=event->'claims';
 if u is null or jsonb_typeof(claims) is distinct from 'object' or claims->>'sub' is distinct from u::text then raise exception 'JUVENILE_HOOK_INVALID';end if;
 if exists(select 1 from kx_juvenile_private.registry where account_id=u) then
  claims:=jsonb_set(claims,'{role}',to_jsonb('kx_juvenile'::text),true);
  if jsonb_typeof(claims->'app_metadata')='object' then claims:=jsonb_set(claims,'{app_metadata}',(claims->'app_metadata')-'kx_juvenile_ticket'-'kx_juvenile_nonce_digest',false);end if;
  return jsonb_set(event,'{claims}',claims,false);
 end if;
 select fecha_nacimiento into born from public.kombax_account_private_r117 where perfil_id=u;
 if born is not null and born>(kx_club_card_private.today()-interval '16 years')::date then raise exception 'JUVENILE_REGISTRY_REQUIRED';end if;
 if claims->>'role'='kx_juvenile' then raise exception 'JUVENILE_REGISTRY_REQUIRED';end if;
 return event;
end$$;

-- PostgREST pre-request prototype. NO ALTER ROLE, NO hook binding, NO grants.
-- Registry is authoritative even when an old JWT still says authenticated.
-- Exact allowlist; no generic legacy handlers, query-string tricks or direct tables.
create function kx_juvenile_private.data_request_guard() returns void language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); role_claim text:=auth.jwt()->>'role'; p text:=current_setting('request.path',true); m text:=current_setting('request.method',true); born date;
begin
 if not exists(select 1 from kx_juvenile_private.registry where account_id=u) then
  select fecha_nacimiento into born from public.kombax_account_private_r117 where perfil_id=u;
  if role_claim='kx_juvenile' or (born is not null and born>(kx_club_card_private.today()-interval '16 years')::date) then raise exception 'JUVENILE_REGISTRY_REQUIRED' using errcode='42501';end if;
  return;
 end if;
 if role_claim is distinct from 'kx_juvenile' or not kx_club_card_private.session_valid() or m is distinct from 'POST' or p is null or p not in ('/rpc/kx_juvenile_self_context_v2','/rpc/kx_juvenile_self_status_v2') then raise exception 'JUVENILE_LEGACY_DENIED' using errcode='42501';end if;
 if p<>'/rpc/kx_juvenile_self_status_v2' and not kx_juvenile_private.registry_current(u) then raise exception 'JUVENILE_SCOPE_UNAVAILABLE' using errcode='42501';end if;
end$$;

-- Only status and minimal exact context. No profile/contact, finances, others'
-- records, global identity or public assets. Later grant ONLY to kx_juvenile role
-- after role/provider policy proof. Endpoint independently enforces session/role
-- even if a hook is misconfigured.
create function public.kx_juvenile_self_status_v2() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if (auth.jwt()->>'role') is distinct from 'kx_juvenile' or not kx_club_card_private.session_valid() or not exists(select 1 from kx_juvenile_private.registry where account_id=u) then raise exception 'JUVENILE_SCOPE_UNAVAILABLE' using errcode='42501';end if;
 return jsonb_build_object('active',kx_juvenile_private.registry_current(u),'scope','juvenile_private','public_access',false,'commercial_access',false);
end$$;
create function public.kx_juvenile_self_context_v2() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();g kx_juvenile_private.registry;
begin
 if (auth.jwt()->>'role') is distinct from 'kx_juvenile' or not kx_club_card_private.session_valid() or not kx_juvenile_private.registry_current(u) then raise exception 'JUVENILE_SCOPE_UNAVAILABLE' using errcode='42501';end if;
 select * into g from kx_juvenile_private.registry where account_id=u;
 return jsonb_build_object('club_id',g.club_id,'member_id',g.socio_id,'scope','juvenile_private','read_only',true);
end$$;
-- Generic trusted service-side check for all LEGACY user endpoints, even if a
-- token bears the old role. Caller must obtain actor and role from verified
-- credentials, never request JSON; webhook/system auth is a separate boundary.
create function kx_juvenile_private.legacy_edge_allowed(p_actor uuid,p_verified_role text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(p_actor is not null and p_verified_role='authenticated' and kx_club_card_private.account_valid(p_actor)
 and not exists(select 1 from kx_juvenile_private.registry where account_id=p_actor)
 and not exists(select 1 from public.kombax_account_private_r117 where perfil_id=p_actor and fecha_nacimiento>(kx_club_card_private.today()-interval '16 years')::date),false)
$$;

revoke all on all functions in schema kx_juvenile_private from public,anon,authenticated,service_role;
revoke all on function public.kx_juvenile_self_context_v2(),public.kx_juvenile_self_status_v2() from public,anon,authenticated,service_role;
commit;
