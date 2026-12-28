-- REVIEW only. Single Descubrir read projection for eligible member sporting records; no athlete or social identity creation.
-- Gate OFF. No data backfill. Original read branches stay intact, scoped writes remain private.
begin;
create table kx_club_fighter_private.member_directory_config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into kx_club_fighter_private.member_directory_config values(true,false);
alter table kx_club_fighter_private.member_directory_config enable row level security;
revoke all on kx_club_fighter_private.member_directory_config from public,anon,authenticated,service_role;
create table kx_club_fighter_private.member_directory_publications(
 candidate_id uuid primary key references kx_club_fighter_private.member_sport_transition_candidates(id) on delete cascade,
 slug text not null unique check(slug~'^km-[a-f0-9]{32}$'),
 candidate_revision bigint not null check(candidate_revision>0),revision bigint not null check(revision>0),published_at timestamptz not null default now(),published_by uuid references public.perfiles(id) on delete set null,revoked_at timestamptz
);
alter table kx_club_fighter_private.member_directory_publications enable row level security;
revoke all on kx_club_fighter_private.member_directory_publications from public,anon,authenticated,service_role;
create table kx_club_fighter_private.member_directory_audit(
 id uuid primary key default gen_random_uuid(),candidate_id uuid not null references kx_club_fighter_private.member_sport_transition_candidates(id) on delete cascade,revision bigint not null,actor uuid references public.perfiles(id) on delete set null,operation text not null check(operation in ('publish','withdraw')),created_at timestamptz not null default now(),unique(candidate_id,revision)
);
alter table kx_club_fighter_private.member_directory_audit enable row level security;
revoke all on kx_club_fighter_private.member_directory_audit from public,anon,authenticated,service_role;
-- A narrow, query-time projection. No account IDs, internal IDs, DOB, stats, history, image, licence, QR, contact, matching or index opt-in.
create view kx_directory.member_sports_only_20237 as
 select p.slug,r.sporting_name as public_name,cl.nombre as public_club,r.discipline,r.category_kg,p.published_at
 from kx_club_fighter_private.member_directory_publications p
 join kx_club_fighter_private.member_sport_transition_candidates c on c.id=p.candidate_id and c.revision=p.candidate_revision
 join kx_club_fighter_private.member_sport_records r on r.club_id=c.club_id and r.socio_id=c.socio_id and r.revision=c.source_revision and r.linked_account=c.account_id
 join public.clubes cl on cl.id=c.club_id and cl.activo
 where p.revoked_at is null and exists(select 1 from kx_club_fighter_private.member_directory_config where singleton and enabled)
 and kx_club_fighter_private.member_transition_ready(c.id)
 and length(btrim(r.sporting_name)) between 1 and 90 and length(btrim(cl.nombre)) between 1 and 90 and cl.nombre !~ '[[:cntrl:]]'
 and not exists(select 1 from kx_directory.profiles old where old.slug=p.slug)
 and not exists(select 1 from kx_directory.self_publication_v1 old where old.account_id=c.account_id);
revoke all on kx_directory.member_sports_only_20237 from public,anon,authenticated,service_role;
-- The existing search still applies all privacy, filter and pagination conditions on both typed sources.
create view kx_directory.directory_profiles_20237 as
 select slug,public_name,training_country,training_region,public_club,mode,representation_source,issuer,adult_verified_at,public_opt_in_at,google_opt_in_at,matching_opt_in_at,matching_regions,revoked_at from kx_directory.profiles
 union all select slug,public_name,null::text,null::text,public_club,'amateur'::text,'club_confirmed'::text,public_club,published_at,published_at,null::timestamptz,null::timestamptz,array[]::text[],null::timestamptz from kx_directory.member_sports_only_20237;
create view kx_directory.directory_categories_20237 as
 select profile_slug,discipline,category_kg,mode from kx_directory.categories
 union all select slug,discipline,category_kg,'amateur'::text from kx_directory.member_sports_only_20237 where category_kg is not null;
revoke all on kx_directory.directory_profiles_20237,kx_directory.directory_categories_20237 from public,anon,authenticated,service_role;
create function public.kx_member_sport_public_status_20237(p_club uuid,p_socio uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c kx_club_fighter_private.member_sport_transition_candidates;p kx_club_fighter_private.member_directory_publications;
begin
 if not coalesce(kx_club_fighter_private.member_record_actor(p_club),false) then raise exception 'MEMBER_PUBLIC_FORBIDDEN';end if;
 select cc.* into c from kx_club_fighter_private.member_sport_transition_candidates cc join public.socios s on s.id=cc.socio_id and s.club_id=cc.club_id and s.perfil_id=cc.account_id and s.estado='activo' where cc.club_id=p_club and cc.socio_id=p_socio;
 select * into p from kx_club_fighter_private.member_directory_publications where candidate_id=c.id;
 return jsonb_build_object('member',p_socio,'candidate',c.id,'candidate_revision',c.revision,'publication_revision',coalesce(p.revision,0),'ready',kx_club_fighter_private.member_transition_ready(c.id),'enabled',exists(select 1 from kx_club_fighter_private.member_directory_config where singleton and enabled),'published',exists(select 1 from kx_directory.member_sports_only_20237 d where d.slug=p.slug), 'slug',case when exists(select 1 from kx_directory.member_sports_only_20237 d where d.slug=p.slug) then p.slug end);
end$$;
create function public.kx_member_sport_public_set_20237(p_club uuid,p_socio uuid,p_candidate uuid,p_candidate_revision bigint,p_publication_revision bigint,p_publish boolean,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_club_fighter_private.member_sport_transition_candidates;p kx_club_fighter_private.member_directory_publications;n bigint;slug_value text;
begin
 if not coalesce(kx_club_fighter_private.member_record_actor(p_club),false) or p_confirm is distinct from true or p_publish is null then raise exception 'MEMBER_PUBLIC_FORBIDDEN';end if;
 select * into c from kx_club_fighter_private.member_sport_transition_candidates where id=p_candidate and club_id=p_club and socio_id=p_socio;
 if not found then raise exception 'MEMBER_PUBLIC_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(c.account_id::text,702));
 select * into c from kx_club_fighter_private.member_sport_transition_candidates where id=p_candidate and club_id=p_club and socio_id=p_socio for update;
 if not found or p_candidate_revision is distinct from c.revision then raise exception 'MEMBER_PUBLIC_STALE';end if;
 select * into p from kx_club_fighter_private.member_directory_publications where candidate_id=c.id for update;
 if p_publication_revision is distinct from coalesce(p.revision,0) then raise exception 'MEMBER_PUBLIC_STALE';end if;
 if not p_publish then
 if p.candidate_id is null or p.revoked_at is not null then return public.kx_member_sport_public_status_20237(p_club,p_socio);end if;
 update kx_club_fighter_private.member_directory_publications set revoked_at=now(),revision=revision+1 where candidate_id=c.id;
 insert into kx_club_fighter_private.member_directory_audit(candidate_id,revision,actor,operation) values(c.id,p.revision+1,auth.uid(),'withdraw');
 return public.kx_member_sport_public_status_20237(p_club,p_socio);
 end if;
 perform 1 from kx_club_fighter_private.member_directory_config where singleton and enabled for share;if not found then raise exception 'MEMBER_PUBLIC_DISABLED';end if;
 if not kx_club_fighter_private.member_transition_ready(c.id) or exists(select 1 from kx_directory.self_publication_v1 old where old.account_id=c.account_id) then raise exception 'MEMBER_PUBLIC_RECONCILE_OR_EVIDENCE';end if;
 if not exists(select 1 from kx_club_fighter_private.member_sport_records r join public.clubes cl on cl.id=r.club_id and cl.activo where r.club_id=c.club_id and r.socio_id=c.socio_id and r.revision=c.source_revision and length(btrim(r.sporting_name)) between 1 and 90 and length(btrim(cl.nombre)) between 1 and 90 and cl.nombre !~ '[[:cntrl:]]') then raise exception 'MEMBER_PUBLIC_FIELDS';end if;
 if p.candidate_id is not null and p.revoked_at is null and p.candidate_revision=c.revision and exists(select 1 from kx_directory.member_sports_only_20237 d where d.slug=p.slug) then return public.kx_member_sport_public_status_20237(p_club,p_socio);end if;
 slug_value:=coalesce(p.slug,'km-'||replace(gen_random_uuid()::text,'-',''));if exists(select 1 from kx_directory.profiles old where old.slug=slug_value) then raise exception 'MEMBER_PUBLIC_RECONCILE_OR_EVIDENCE';end if;n:=p_publication_revision+1;
 insert into kx_club_fighter_private.member_directory_publications(candidate_id,slug,candidate_revision,revision,published_by) values(c.id,slug_value,c.revision,n,auth.uid())
 on conflict(candidate_id) do update set candidate_revision=excluded.candidate_revision,revision=excluded.revision,published_at=now(),published_by=excluded.published_by,revoked_at=null;
 if not exists(select 1 from kx_directory.member_sports_only_20237 d where d.slug=slug_value) then raise exception 'MEMBER_PUBLIC_RECHECK';end if;
 insert into kx_club_fighter_private.member_directory_audit(candidate_id,revision,actor,operation) values(c.id,n,auth.uid(),'publish');
 return public.kx_member_sport_public_status_20237(p_club,p_socio);
end$$;
revoke all on function public.kx_member_sport_public_status_20237(uuid,uuid),public.kx_member_sport_public_set_20237(uuid,uuid,uuid,bigint,bigint,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.kx_member_sport_public_status_20237(uuid,uuid),public.kx_member_sport_public_set_20237(uuid,uuid,uuid,bigint,bigint,boolean,boolean) to authenticated;
-- Strict compatibility anchors: only shared search input + categories + optional discipline branch.
-- Never weaken the legacy competitor/age/grant predicates. Direct profile_v1 delegates to search_v1.
do $$declare old text;changed text;body text;begin
 select pg_get_functiondef('public.kx_directory_search_v1(text,text,text,text,numeric,numeric,text,boolean,text,integer,integer,text,text,text)'::regprocedure) into old;
 if strpos(old,'from kx_directory.profiles a')=0 or strpos(old,'from kx_directory.categories c')=0 or strpos(old,'or exists (select 1 from kx_directory.categories c')=0 then raise exception 'MEMBER_PUBLIC_SEARCH_DRIFT';end if;
 changed:=replace(old,'from kx_directory.profiles a','from kx_directory.directory_profiles_20237 a');
 changed:=replace(changed,'from kx_directory.categories c','from kx_directory.directory_categories_20237 c');
 changed:=replace(changed,'or exists (select 1 from kx_directory.directory_categories_20237 c','or (p_discipline is not null and p_min_kg is null and p_max_kg is null and (p_mode is null or a.mode=p_mode) and exists(select 1 from kx_directory.member_sports_only_20237 ms where ms.slug=a.slug and lower(btrim(ms.discipline))=lower(btrim(p_discipline)))) or exists (select 1 from kx_directory.directory_categories_20237 c');
 if old=changed or strpos(changed,'member_sports_only_20237')=0 then raise exception 'MEMBER_PUBLIC_SEARCH_DRIFT';end if;execute changed;
 -- Preserve original direct detail branch; append only current member projection.
 select pg_get_functiondef('public.kx_directory_profile_v2(text)'::regprocedure) into old;
 body:='where l.slug is null or (a.visible and a.withdrawn_at is null)';
 if strpos(old,body)=0 or strpos(old,'join kx_directory.profiles p on p.slug=d.slug')=0 then raise exception 'MEMBER_PUBLIC_DETAIL_DRIFT';end if;
 changed:=replace(old,body,body||' union all select to_jsonb(d)||jsonb_build_object(''full_card'',jsonb_build_object(''disciplines'',jsonb_build_array(ms.discipline),''age'',null,''fights'',null,''wins'',null,''losses'',null,''draws'',null,''history'',null,''history_visible'',false,''licenses'',''[]''::jsonb)) from public.kx_directory_profile_v1(p_slug) d join kx_directory.member_sports_only_20237 ms on ms.slug=d.slug');
 if old=changed or strpos(changed,'member_sports_only_20237')=0 then raise exception 'MEMBER_PUBLIC_DETAIL_DRIFT';end if;execute changed;
end$$;
notify pgrst,'reload schema';
commit;
