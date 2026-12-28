-- REVIEW only: account-bound, purpose-scoped adult evidence; uses existing verified age proof without copying identity documents.
-- Never activates publication nor creates or updates an athlete, profile, grant, buyer request, or user.
begin;
create table kx_club_fighter_private.member_adult_evidence_config (
 singleton boolean primary key default true check(singleton), enabled boolean not null default false
);
insert into kx_club_fighter_private.member_adult_evidence_config values(true,false);
alter table kx_club_fighter_private.member_adult_evidence_config enable row level security;
revoke all on kx_club_fighter_private.member_adult_evidence_config from public,anon,authenticated,service_role;
create table kx_club_fighter_private.member_adult_evidence (
 account_id uuid primary key references public.perfiles(id) on delete cascade,
 grant_id uuid not null references kx_club_fighter_private.publication_grants(id),
 source_kind text not null check(source_kind='buyer_verified_age_review'),
 source_request uuid not null, source_document uuid not null,
 source_verified_at timestamptz not null, choice_revision bigint not null check(choice_revision>0), owner_id uuid references public.perfiles(id) on delete set null,
 decision_at timestamptz not null default now(), expires_at timestamptz not null,
 policy_version text not null check(policy_version='member-sport-age-review-20237-v1'),
 revision bigint not null check(revision>0), revoked_at timestamptz,
 check(expires_at>decision_at and expires_at<=decision_at+interval '1 year')
);
alter table kx_club_fighter_private.member_adult_evidence enable row level security;
revoke all on kx_club_fighter_private.member_adult_evidence from public,anon,authenticated,service_role;
create table kx_club_fighter_private.member_age_reuse_choices (
 account_id uuid primary key references public.perfiles(id) on delete cascade,
 grant_id uuid not null references kx_club_fighter_private.publication_grants(id),
 source_request uuid not null, source_document uuid not null, source_verified_at timestamptz not null,
 purpose text not null check(purpose='member-sport-age-review-20237-v1'),
 revision bigint not null check(revision>0), authorized_at timestamptz not null default now(), revoked_at timestamptz
);
alter table kx_club_fighter_private.member_age_reuse_choices enable row level security;
revoke all on kx_club_fighter_private.member_age_reuse_choices from public,anon,authenticated,service_role;
create table kx_club_fighter_private.member_adult_evidence_audit (
 id uuid primary key default gen_random_uuid(), account_id uuid not null references public.perfiles(id) on delete cascade,
 revision bigint not null, actor uuid references public.perfiles(id) on delete set null,
 operation text not null check(operation in ('approve','revoke')), created_at timestamptz not null default now(),
 unique(account_id,revision)
);
alter table kx_club_fighter_private.member_adult_evidence_audit enable row level security;
revoke all on kx_club_fighter_private.member_adult_evidence_audit from public,anon,authenticated,service_role;
create function kx_club_fighter_private.member_age_owner() returns boolean language sql stable set search_path='' as $$
 select coalesce(public.app_kombax_es_platform_admin_v055() and kx_event_publication_private.session_live() and auth.jwt()->>'aal'='aal2'
 and kx_sport_record_private.account_live(auth.uid()) and exists(select 1 from public.kombax_platform_admins a where a.perfil_id=auth.uid() and a.activo and a.nivel='owner'),false)
$$;
create function kx_club_fighter_private.member_age_source(p_account uuid,p_request uuid,p_document uuid,p_verified_at timestamptz) returns boolean language sql stable security definer set search_path='' as $$
 select exists(
 select 1 from private.kx_core_buyer_age_verification v
 join kombax_marketplace.buyer_identity_requests r on r.id=v.request_id and r.user_id=v.account_id
 join kombax_marketplace.buyer_identity_documents d on d.request_id=r.id and d.user_id=r.user_id and d.id=p_document
 join public.kombax_account_private_r117 a on a.perfil_id=v.account_id and a.fecha_nacimiento=v.verified_dob
 where v.account_id=p_account and r.id=p_request and v.verified_at=p_verified_at and v.verified_by is not null
 and v.verified_at<=now() and r.status='verified' and r.reviewed_at<=v.verified_at and r.reviewed_by is not null
 and d.document_type='identity' and d.status='active' and (d.expires_at is null or d.expires_at>now())
 and v.verified_dob<=(current_date-interval '18 years')::date and v.verified_dob>=(current_date-interval '120 years')::date
 and kx_sport_record_private.account_live(p_account)
 and not exists(select 1 from public.socios s where s.perfil_id=p_account and s.estado='activo' and s.fecha_nacimiento is not null and s.fecha_nacimiento<>v.verified_dob)
 and not exists(select 1 from public.perfiles_kombax_directos dp where dp.perfil_id=p_account and dp.estado='activo' and dp.fecha_nacimiento_verificada is not null and dp.fecha_nacimiento_verificada<>v.verified_dob)
 )
$$;
-- Holder's permission to reuse one specific age-verification proof for this purpose.
create function public.kx_member_sport_age_holder_read_20237(p_grant uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();c kx_club_fighter_private.member_age_reuse_choices;
begin
 if u is null or not kx_event_publication_private.session_live() or not kx_sport_record_private.account_live(u) or not exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=p_grant and g.account_id=u) then raise exception 'MEMBER_AGE_HOLDER_REQUIRED';end if;
 select * into c from kx_club_fighter_private.member_age_reuse_choices where account_id=u;
 return jsonb_build_object('grant',p_grant,'revision',coalesce(c.revision,0),'authorized',coalesce(c.grant_id=p_grant and c.revoked_at is null,false),'current',kx_club_fighter_private.member_adult_current(u,p_grant),'sources',coalesce((select jsonb_agg(jsonb_build_object('request',v.request_id,'document',d.id,'verified_at',v.verified_at) order by v.verified_at desc,d.id) from private.kx_core_buyer_age_verification v join kombax_marketplace.buyer_identity_documents d on d.request_id=v.request_id and d.user_id=v.account_id where v.account_id=u and kx_club_fighter_private.member_age_source(u,v.request_id,d.id,v.verified_at)), '[]'::jsonb));
end$$;
create function public.kx_member_sport_age_holder_choice_20237(p_grant uuid,p_revision bigint,p_request uuid,p_document uuid,p_verified_at timestamptz,p_policy text,p_authorize boolean,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();c kx_club_fighter_private.member_age_reuse_choices;
begin
 if p_confirm is distinct from true or p_authorize is null or p_policy is distinct from 'member-sport-age-review-20237-v1' or u is null or not kx_event_publication_private.session_live() or not kx_sport_record_private.account_live(u) or not exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=p_grant and g.account_id=u) then raise exception 'MEMBER_AGE_HOLDER_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,702));
 select * into c from kx_club_fighter_private.member_age_reuse_choices where account_id=u for update;
 if p_revision is distinct from coalesce(c.revision,0) then raise exception 'MEMBER_AGE_STALE';end if;
 if not p_authorize then
 if c.account_id is null or c.grant_id is distinct from p_grant then raise exception 'MEMBER_AGE_HOLDER_REQUIRED';end if;
 update kx_club_fighter_private.member_age_reuse_choices set revoked_at=now(),revision=revision+1 where account_id=u and revoked_at is null;
 else
 perform 1 from kx_club_fighter_private.member_adult_evidence_config where singleton and enabled for share;if not found then raise exception 'MEMBER_AGE_DISABLED';end if;
 if not kx_club_fighter_private.grant_current(p_grant) or not kx_club_fighter_private.member_age_source(u,p_request,p_document,p_verified_at) then raise exception 'MEMBER_AGE_SOURCE_REQUIRED';end if;
 insert into kx_club_fighter_private.member_age_reuse_choices(account_id,grant_id,source_request,source_document,source_verified_at,purpose,revision) values(u,p_grant,p_request,p_document,p_verified_at,p_policy,p_revision+1)
 on conflict(account_id) do update set grant_id=excluded.grant_id,source_request=excluded.source_request,source_document=excluded.source_document,source_verified_at=excluded.source_verified_at,revision=excluded.revision,authorized_at=now(),revoked_at=null;
 end if;
 return public.kx_member_sport_age_holder_read_20237(p_grant);
end$$;
create function kx_club_fighter_private.member_age_choice_current(p_account uuid,p_grant uuid,p_request uuid,p_document uuid,p_verified_at timestamptz,p_owner_decision timestamptz default null) returns boolean language sql stable set search_path='' as $$
select exists(select 1 from kx_club_fighter_private.member_age_reuse_choices c where c.account_id=p_account and c.grant_id=p_grant and c.source_request=p_request and c.source_document=p_document and c.source_verified_at=p_verified_at and c.revoked_at is null and (p_owner_decision is null or c.authorized_at<=p_owner_decision))
$$;
-- Internal gate only. No public consumer is changed by this migration.
create function kx_club_fighter_private.member_adult_current(p_account uuid,p_grant uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_club_fighter_private.member_adult_evidence e join kx_club_fighter_private.publication_grants g on g.id=e.grant_id and g.account_id=e.account_id
 where e.account_id=p_account and e.grant_id=p_grant and e.revoked_at is null and e.expires_at>now()
 and exists(select 1 from kx_club_fighter_private.member_adult_evidence_config where singleton and enabled)
 and kx_club_fighter_private.grant_current(g.id) and g.source in ('holder','invitation','document_attested','external_document_attested')
 and kx_club_fighter_private.member_age_choice_current(e.account_id,e.grant_id,e.source_request,e.source_document,e.source_verified_at,e.decision_at)
 and exists(select 1 from kx_club_fighter_private.member_age_reuse_choices c where c.account_id=e.account_id and c.revision=e.choice_revision)
 and kx_club_fighter_private.member_age_source(e.account_id,e.source_request,e.source_document,e.source_verified_at))
$$;
-- Owner reads only eligible reference IDs and decision state. No DOB, evidence contents or storage path.
create function public.kx_member_sport_age_owner_read_20237(p_account uuid,p_grant uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare e kx_club_fighter_private.member_adult_evidence;
 begin
 if not kx_club_fighter_private.member_age_owner() or p_account is null or p_account=auth.uid() or not exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=p_grant and g.account_id=p_account) then raise exception 'MEMBER_AGE_OWNER_REQUIRED';end if;
 select * into e from kx_club_fighter_private.member_adult_evidence where account_id=p_account;
 return jsonb_build_object('account',p_account,'grant',p_grant,'revision',coalesce(e.revision,0),'has_decision',coalesce(e.account_id is not null and e.grant_id=p_grant and e.revoked_at is null,false),'current',kx_club_fighter_private.member_adult_current(p_account,p_grant),'grant_current',kx_club_fighter_private.grant_current(p_grant),'enabled',exists(select 1 from kx_club_fighter_private.member_adult_evidence_config where singleton and enabled),
 'sources',coalesce((select jsonb_agg(jsonb_build_object('request',v.request_id,'document',d.id,'verified_at',v.verified_at,'kind','buyer_verified_age_review') order by v.verified_at desc,d.id) from private.kx_core_buyer_age_verification v join kombax_marketplace.buyer_identity_documents d on d.request_id=v.request_id and d.user_id=v.account_id
 where v.account_id=p_account and kx_club_fighter_private.member_age_choice_current(p_account,p_grant,v.request_id,d.id,v.verified_at) and kx_club_fighter_private.member_age_source(p_account,v.request_id,d.id,v.verified_at)), '[]'::jsonb));
 end$$;
create function public.kx_member_sport_age_owner_decide_20237(p_account uuid,p_grant uuid,p_revision bigint,p_request uuid,p_document uuid,p_verified_at timestamptz,p_expires_at timestamptz,p_policy text,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare e kx_club_fighter_private.member_adult_evidence;u uuid:=auth.uid();n bigint;choice_rev bigint;
begin
 if not kx_club_fighter_private.member_age_owner() or p_account is null or p_account=u or p_confirm is distinct from true or p_policy is distinct from 'member-sport-age-review-20237-v1' then raise exception 'MEMBER_AGE_OWNER_REQUIRED';end if;
 perform 1 from kx_club_fighter_private.member_adult_evidence_config where singleton and enabled for share;if not found then raise exception 'MEMBER_AGE_DISABLED';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text,702));
 perform 1 from kx_club_fighter_private.publication_grants g where g.id=p_grant and g.account_id=p_account for share;
 if not found or not kx_club_fighter_private.grant_current(p_grant) then raise exception 'MEMBER_AGE_PUBLIC_SCOPE_REQUIRED';end if;
 perform 1 from private.kx_core_buyer_age_verification v where v.request_id=p_request and v.account_id=p_account and v.verified_at=p_verified_at for share;if not found then raise exception 'MEMBER_AGE_SOURCE_REQUIRED';end if;
 perform 1 from kombax_marketplace.buyer_identity_requests r where r.id=p_request and r.user_id=p_account for share;if not found then raise exception 'MEMBER_AGE_SOURCE_REQUIRED';end if;
 perform 1 from kombax_marketplace.buyer_identity_documents d where d.id=p_document and d.request_id=p_request and d.user_id=p_account for share;if not found then raise exception 'MEMBER_AGE_SOURCE_REQUIRED';end if;
 if not kx_club_fighter_private.member_age_choice_current(p_account,p_grant,p_request,p_document,p_verified_at) or not kx_club_fighter_private.member_age_source(p_account,p_request,p_document,p_verified_at) or p_expires_at is null or p_expires_at<=now() or p_expires_at>now()+interval '1 year' then raise exception 'MEMBER_AGE_SOURCE_REQUIRED';end if;
 select c.revision into choice_rev from kx_club_fighter_private.member_age_reuse_choices c where c.account_id=p_account and c.grant_id=p_grant and c.revoked_at is null for share;
 if choice_rev is null then raise exception 'MEMBER_AGE_SOURCE_REQUIRED';end if;
 select * into e from kx_club_fighter_private.member_adult_evidence where account_id=p_account for update;
 if p_revision is distinct from coalesce(e.revision,0) then raise exception 'MEMBER_AGE_STALE';end if;n:=p_revision+1;
 insert into kx_club_fighter_private.member_adult_evidence(account_id,grant_id,source_kind,source_request,source_document,source_verified_at,choice_revision,owner_id,expires_at,policy_version,revision) values(p_account,p_grant,'buyer_verified_age_review',p_request,p_document,p_verified_at,choice_rev,u,p_expires_at,p_policy,n)
 on conflict(account_id) do update set grant_id=excluded.grant_id,source_request=excluded.source_request,source_document=excluded.source_document,source_verified_at=excluded.source_verified_at,choice_revision=excluded.choice_revision,owner_id=excluded.owner_id,decision_at=now(),expires_at=excluded.expires_at,revision=excluded.revision,revoked_at=null;
 insert into kx_club_fighter_private.member_adult_evidence_audit(account_id,revision,actor,operation) values(p_account,n,u,'approve');
 return public.kx_member_sport_age_owner_read_20237(p_account,p_grant);
end$$;
-- Minimal queue of cases explicitly chosen by holders; only authenticated strong Owner.
create function public.kx_member_sport_age_owner_queue_20237(p_offset integer default 0,p_limit integer default 30) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_club_fighter_private.member_age_owner() then raise exception 'MEMBER_AGE_OWNER_REQUIRED';end if;
 if not exists(select 1 from kx_club_fighter_private.member_adult_evidence_config where singleton and enabled) then return '[]'::jsonb;end if;
 return coalesce((select jsonb_agg(to_jsonb(x)) from (
 select c.account_id as account,c.grant_id as "grant",c.authorized_at as requested_at,
 coalesce(e.revision,0) as revision,kx_club_fighter_private.member_adult_current(c.account_id,c.grant_id) as current,
 coalesce(e.account_id is not null and e.revoked_at is null,false) as has_decision
 from kx_club_fighter_private.member_age_reuse_choices c left join kx_club_fighter_private.member_adult_evidence e on e.account_id=c.account_id
 where c.account_id<>auth.uid() and (c.revoked_at is null or (e.account_id is not null and e.revoked_at is null))
 order by c.authorized_at,c.account_id limit greatest(1,least(coalesce(p_limit,30),50)) offset greatest(0,least(coalesce(p_offset,0),10000))
 ) x),'[]'::jsonb);
end$$;
-- Holder or strong Owner can revoke without needing an active source or feature gate.
create function public.kx_member_sport_age_revoke_20237(p_account uuid,p_revision bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare e kx_club_fighter_private.member_adult_evidence;u uuid:=auth.uid();
begin
 if p_account is null or not(coalesce(u=p_account and kx_event_publication_private.session_live() and kx_sport_record_private.account_live(u),false) or kx_club_fighter_private.member_age_owner()) then raise exception 'MEMBER_AGE_REVOKE_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text,702));
 select * into e from kx_club_fighter_private.member_adult_evidence where account_id=p_account for update;if not found or p_revision is distinct from e.revision then raise exception 'MEMBER_AGE_STALE';end if;
 if e.revoked_at is not null then return true;end if;
 update kx_club_fighter_private.member_adult_evidence set revoked_at=now(),revision=revision+1 where account_id=p_account;
 insert into kx_club_fighter_private.member_adult_evidence_audit(account_id,revision,actor,operation) values(p_account,e.revision+1,u,'revoke');return true;
end$$;
revoke all on function kx_club_fighter_private.member_age_owner(),kx_club_fighter_private.member_age_source(uuid,uuid,uuid,timestamptz),kx_club_fighter_private.member_adult_current(uuid,uuid),public.kx_member_sport_age_owner_read_20237(uuid,uuid),public.kx_member_sport_age_owner_decide_20237(uuid,uuid,bigint,uuid,uuid,timestamptz,timestamptz,text,boolean),public.kx_member_sport_age_revoke_20237(uuid,bigint),public.kx_member_sport_age_holder_read_20237(uuid),public.kx_member_sport_age_holder_choice_20237(uuid,bigint,uuid,uuid,timestamptz,text,boolean,boolean),kx_club_fighter_private.member_age_choice_current(uuid,uuid,uuid,uuid,timestamptz,timestamptz),public.kx_member_sport_age_owner_queue_20237(integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.kx_member_sport_age_owner_read_20237(uuid,uuid),public.kx_member_sport_age_owner_decide_20237(uuid,uuid,bigint,uuid,uuid,timestamptz,timestamptz,text,boolean),public.kx_member_sport_age_revoke_20237(uuid,bigint),public.kx_member_sport_age_holder_read_20237(uuid),public.kx_member_sport_age_holder_choice_20237(uuid,bigint,uuid,uuid,timestamptz,text,boolean,boolean),public.kx_member_sport_age_owner_queue_20237(integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;
