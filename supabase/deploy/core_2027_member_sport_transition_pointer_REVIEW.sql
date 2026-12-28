-- REVIEW only: staged member sporting principal pointer, no public projection or new athlete.
begin;
create table kx_club_fighter_private.member_sport_transition_config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into kx_club_fighter_private.member_sport_transition_config values(true,false);
alter table kx_club_fighter_private.member_sport_transition_config enable row level security;
revoke all on kx_club_fighter_private.member_sport_transition_config from public,anon,authenticated,service_role;
create table kx_club_fighter_private.member_sport_transition_candidates (
 id uuid primary key default gen_random_uuid(),account_id uuid not null unique references public.perfiles(id) on delete cascade,
 club_id uuid not null,socio_id uuid not null,grant_id uuid not null references kx_club_fighter_private.publication_grants(id),
 evidence_kind text not null check(evidence_kind in ('sport_document','prior_verified_age')),
 source_revision bigint not null check(source_revision>0),revision bigint not null check(revision>0),
 prepared_by uuid references public.perfiles(id) on delete set null,prepared_at timestamptz not null default now(),revoked_at timestamptz,
 unique(club_id,socio_id),foreign key(club_id,socio_id) references kx_club_fighter_private.member_sport_records(club_id,socio_id) on delete cascade
);
alter table kx_club_fighter_private.member_sport_transition_candidates enable row level security;
revoke all on kx_club_fighter_private.member_sport_transition_candidates from public,anon,authenticated,service_role;
create table kx_club_fighter_private.member_sport_transition_audit(
 id uuid primary key default gen_random_uuid(),candidate_id uuid not null references kx_club_fighter_private.member_sport_transition_candidates(id) on delete cascade,
 revision bigint not null,actor uuid references public.perfiles(id) on delete set null,
 action text not null check(action in ('prepare','revoke')),created_at timestamptz not null default now(),unique(candidate_id,revision)
);
alter table kx_club_fighter_private.member_sport_transition_audit enable row level security;
revoke all on kx_club_fighter_private.member_sport_transition_audit from public,anon,authenticated,service_role;
-- Typed source choice; never silently fall back to another source after withdrawal.
create function kx_club_fighter_private.member_transition_age_ok(p_account uuid,p_grant uuid,p_kind text) returns boolean language sql stable security definer set search_path='' as $$
 select case p_kind when 'sport_document' then kx_club_fighter_private.sport_doc_age_current(p_account,p_grant) when 'prior_verified_age' then kx_club_fighter_private.member_adult_current(p_account,p_grant) else false end
$$;
create function kx_club_fighter_private.member_transition_ready(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_club_fighter_private.member_sport_transition_candidates c
 join kx_club_fighter_private.member_sport_records r on r.club_id=c.club_id and r.socio_id=c.socio_id and r.linked_account=c.account_id and r.revision=c.source_revision
 join public.socios s on s.id=c.socio_id and s.club_id=c.club_id and s.perfil_id=c.account_id and s.estado='activo'
 join kx_club_fighter_private.publication_grants g on g.id=c.grant_id and g.account_id=c.account_id and g.club_id=c.club_id and g.socio_id=c.socio_id
 where c.id=p_id and c.revoked_at is null and exists(select 1 from kx_club_fighter_private.member_sport_transition_config where singleton and enabled)
 and kx_club_fighter_private.grant_current(g.id) and kx_club_fighter_private.member_transition_age_ok(c.account_id,c.grant_id,c.evidence_kind)
 and not exists(select 1 from public.kx_sport_athletes_r280 a where a.account_id=c.account_id))
$$;
create function public.kx_member_sport_transition_read_20237(p_club uuid,p_socio uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.socios;r kx_club_fighter_private.member_sport_records;c kx_club_fighter_private.member_sport_transition_candidates;g uuid;
begin
 if not coalesce(kx_club_fighter_private.member_record_actor(p_club),false) then raise exception 'MEMBER_TRANSITION_FORBIDDEN';end if;
 select * into s from public.socios where club_id=p_club and id=p_socio and estado='activo';if not found then raise exception 'MEMBER_TRANSITION_FORBIDDEN';end if;
 select * into r from kx_club_fighter_private.member_sport_records where club_id=p_club and socio_id=p_socio;
 select * into c from kx_club_fighter_private.member_sport_transition_candidates where club_id=p_club and socio_id=p_socio and account_id=s.perfil_id;
 select x.id into g from kx_club_fighter_private.publication_grants x where x.club_id=p_club and x.socio_id=p_socio and x.account_id=s.perfil_id and kx_club_fighter_private.grant_current(x.id) order by x.id limit 1;
 return jsonb_build_object('member',s.id,'candidate',c.id,'revision',coalesce(c.revision,0),'source_revision',r.revision,'grant',g,
 'enabled',exists(select 1 from kx_club_fighter_private.member_sport_transition_config where singleton and enabled), 'ready',kx_club_fighter_private.member_transition_ready(c.id),'published',false,
 'source_kind',c.evidence_kind,'source_current',coalesce(c.id is not null and c.revoked_at is null and kx_club_fighter_private.member_transition_age_ok(c.account_id,c.grant_id,c.evidence_kind),false),
 'sport_document_ready',coalesce(kx_club_fighter_private.member_transition_age_ok(s.perfil_id,g,'sport_document'),false),
 'prior_verified_age_ready',coalesce(kx_club_fighter_private.member_transition_age_ok(s.perfil_id,g,'prior_verified_age'),false),
 'canonical_exists',exists(select 1 from public.kx_sport_athletes_r280 a where a.account_id=s.perfil_id),
 'linked',coalesce(s.perfil_id is not null and r.linked_account=s.perfil_id,false));
end$$;
create function public.kx_member_sport_transition_prepare_20237(p_club uuid,p_socio uuid,p_grant uuid,p_source text,p_source_revision bigint,p_revision bigint,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.socios;r kx_club_fighter_private.member_sport_records;c kx_club_fighter_private.member_sport_transition_candidates;cid uuid;
begin
 if not coalesce(kx_club_fighter_private.member_record_actor(p_club),false) or p_confirm is distinct from true or p_source is null or p_source not in ('sport_document','prior_verified_age') then raise exception 'MEMBER_TRANSITION_FORBIDDEN';end if;
 perform 1 from kx_club_fighter_private.member_sport_transition_config where singleton and enabled for share;if not found then raise exception 'MEMBER_TRANSITION_DISABLED';end if;
 select * into s from public.socios where club_id=p_club and id=p_socio and estado='activo' for update;if not found or s.perfil_id is null then raise exception 'MEMBER_TRANSITION_LINK_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended(s.perfil_id::text,702));
 perform 1 from kx_club_fighter_private.publication_grants g where g.id=p_grant and g.club_id=p_club and g.socio_id=p_socio and g.account_id=s.perfil_id for share;
 if not found or not kx_club_fighter_private.grant_current(p_grant) or not kx_club_fighter_private.member_transition_age_ok(s.perfil_id,p_grant,p_source) then raise exception 'MEMBER_TRANSITION_EVIDENCE_REQUIRED';end if;
 select * into r from kx_club_fighter_private.member_sport_records where club_id=p_club and socio_id=p_socio for share;
 if not found or r.linked_account is distinct from s.perfil_id or r.revision is distinct from p_source_revision then raise exception 'MEMBER_TRANSITION_STALE';end if;
 if exists(select 1 from public.kx_sport_athletes_r280 a where a.account_id=s.perfil_id) then raise exception 'MEMBER_TRANSITION_RECONCILE';end if;
 select * into c from kx_club_fighter_private.member_sport_transition_candidates where account_id=s.perfil_id for update;
 if found and (c.club_id<>p_club or c.socio_id<>p_socio) then raise exception 'MEMBER_TRANSITION_RECONCILE';end if;
 if exists(select 1 from kx_club_fighter_private.member_sport_transition_candidates old where old.club_id=p_club and old.socio_id=p_socio and old.account_id<>s.perfil_id) then raise exception 'MEMBER_TRANSITION_RECONCILE';end if;
 if p_revision is distinct from coalesce(c.revision,0) then raise exception 'MEMBER_TRANSITION_STALE';end if;
 if c.id is not null and c.revoked_at is null and c.grant_id=p_grant and c.evidence_kind=p_source and c.source_revision=p_source_revision then return public.kx_member_sport_transition_read_20237(p_club,p_socio);end if;
 insert into kx_club_fighter_private.member_sport_transition_candidates(account_id,club_id,socio_id,grant_id,evidence_kind,source_revision,revision,prepared_by) values(s.perfil_id,p_club,p_socio,p_grant,p_source,p_source_revision,p_revision+1,auth.uid())
 on conflict(account_id) do update set grant_id=excluded.grant_id,evidence_kind=excluded.evidence_kind,source_revision=excluded.source_revision,revision=excluded.revision,prepared_by=excluded.prepared_by,prepared_at=now(),revoked_at=null returning id into cid;
 insert into kx_club_fighter_private.member_sport_transition_audit(candidate_id,revision,actor,action) values(cid,p_revision+1,auth.uid(),'prepare');
 return public.kx_member_sport_transition_read_20237(p_club,p_socio);
end$$;
create function public.kx_member_sport_transition_revoke_20237(p_candidate uuid,p_revision bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare c kx_club_fighter_private.member_sport_transition_candidates;u uuid:=auth.uid();
begin
 select * into c from kx_club_fighter_private.member_sport_transition_candidates where id=p_candidate;
 if not found or not(coalesce(u=c.account_id and kx_event_publication_private.session_live() and kx_sport_record_private.account_live(u),false) or coalesce(kx_club_fighter_private.member_record_actor(c.club_id),false)) then raise exception 'MEMBER_TRANSITION_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(c.account_id::text,702));
 select * into c from kx_club_fighter_private.member_sport_transition_candidates where id=p_candidate for update;
 if not found or p_revision is distinct from c.revision then raise exception 'MEMBER_TRANSITION_STALE';end if;if c.revoked_at is not null then return true;end if;
 update kx_club_fighter_private.member_sport_transition_candidates set revoked_at=now(),revision=revision+1 where id=p_candidate;
 insert into kx_club_fighter_private.member_sport_transition_audit(candidate_id,revision,actor,action) values(p_candidate,p_revision+1,u,'revoke');return true;
end$$;
revoke all on function kx_club_fighter_private.member_transition_age_ok(uuid,uuid,text),kx_club_fighter_private.member_transition_ready(uuid),public.kx_member_sport_transition_read_20237(uuid,uuid),public.kx_member_sport_transition_prepare_20237(uuid,uuid,uuid,text,bigint,bigint,boolean),public.kx_member_sport_transition_revoke_20237(uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function public.kx_member_sport_transition_read_20237(uuid,uuid),public.kx_member_sport_transition_prepare_20237(uuid,uuid,uuid,text,bigint,bigint,boolean),public.kx_member_sport_transition_revoke_20237(uuid,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
