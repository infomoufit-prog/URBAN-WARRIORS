-- REVIEW ONLY: federation portrait transport and projection. All gates remain OFF.
begin;
-- Exact 20249 foundation check names; refuses drift.
alter table kx_fed_portrait_private.config drop constraint config_transport_enabled_check,drop constraint config_public_enabled_check;
alter table kx_fed_portrait_private.config add constraint config_transport_requires_attestation check(not transport_enabled or attestation_enabled),add constraint config_public_requires_transport check(not public_enabled or transport_enabled);
create table kx_fed_portrait_private.images(
 grant_id uuid primary key references kx_fed_portrait_private.grants(id),revision uuid not null default gen_random_uuid(),
 jpeg bytea check(jpeg is null or (octet_length(jpeg) between 4 and 131072 and substring(jpeg,1,2)=decode('ffd8','hex') and substring(jpeg,octet_length(jpeg)-1,2)=decode('ffd9','hex'))),
 publication_revision uuid,directory_revision integer,publication_at timestamptz,slug text,updated_at timestamptz not null default clock_timestamp(),
 check((publication_revision is null and directory_revision is null and publication_at is null and slug is null) or (publication_revision=revision and directory_revision is not null and publication_at is not null and slug~'^kx-[a-f0-9]{32}$' and jpeg is not null)));
alter table kx_fed_portrait_private.images enable row level security;
revoke all on kx_fed_portrait_private.images from public,anon,authenticated,service_role;
create function kx_fed_portrait_private.gate(p_mode text) returns boolean language sql stable set search_path='' as $$
 select coalesce((select case p_mode when 'attest' then attestation_enabled when 'transport' then attestation_enabled and transport_enabled when 'public' then attestation_enabled and transport_enabled and public_enabled else false end from kx_fed_portrait_private.config where singleton),false)
$$;
create function kx_fed_portrait_private.manager_scope(p_fed uuid,p_directory uuid,p_actor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_fed_directory_private.grants d where d.id=p_directory and d.federation_id=p_fed and d.actor_id=p_actor and d.account_id<>p_actor and kx_fed_directory_private.current_grant(d.id) and kx_fed_directory_private.authority(p_fed,p_actor))
$$;
create function public.kx_federation_portrait_status_20250(p_fed uuid,p_directory uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();p kx_fed_portrait_private.grants;i kx_fed_portrait_private.images;allowed boolean;valid boolean;
begin
 if not kx_event_publication_private.session_live() or not kx_fed_directory_private.authority(p_fed,u) or not exists(select 1 from kx_fed_directory_private.grants d where d.id=p_directory and d.federation_id=p_fed and d.actor_id=u) then raise exception 'NOT_AUTHORIZED';end if;
 select * into p from kx_fed_portrait_private.grants where directory_grant_id=p_directory;
 if found then select * into i from kx_fed_portrait_private.images where grant_id=p.id;end if;
 allowed:=kx_fed_portrait_private.manager_scope(p_fed,p_directory,u);valid:=coalesce(kx_fed_portrait_private.current_scope(p.id),false);
 return jsonb_build_object('directory',p_directory,'slug',(select x.slug from kx_fed_portrait_private.publication(p_directory) x),'grant',p.id,'eligible',allowed and kx_fed_portrait_private.gate('transport') and valid,'can_attest',allowed and kx_fed_portrait_private.gate('attest') and p.id is null,'attested',valid,'revoked',p.revoked_at is not null,'enabled',kx_fed_portrait_private.gate('transport'),'public_enabled',kx_fed_portrait_private.gate('public'),'revision',i.revision,'present',allowed and valid and kx_fed_portrait_private.gate('transport') and i.jpeg is not null,'published',allowed and valid and i.publication_revision is not null and public.kx_federation_portrait_public_20250(i.slug) is not null,'stored',i.jpeg is not null,'photo',case when allowed and valid and kx_fed_portrait_private.gate('transport') and i.jpeg is not null then replace(encode(i.jpeg,'base64'),chr(10),'') end);
end$$;
create function public.kx_federation_portrait_attest_20250(p_fed uuid,p_directory uuid,p_reference uuid,p_signed date,p_until date,p_version text,p_confirm boolean) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if not kx_event_publication_private.session_live() then raise exception 'NOT_AUTHORIZED';end if;
 return kx_fed_portrait_private.attest(p_fed,p_directory,p_reference,p_signed,p_until,p_version,p_confirm);
end$$;
-- Edge-only write. The sanitized JPEG never enters the public storage bucket.
create function public.kx_federation_portrait_save_20250(p_actor uuid,p_session uuid,p_fed uuid,p_directory uuid,p_grant uuid,p_expected_revision uuid,p_jpeg text) returns boolean language plpgsql security definer set search_path='' as $$
declare d kx_fed_directory_private.grants;p kx_fed_portrait_private.grants;i kx_fed_portrait_private.images;b bytea;
begin
 perform 1 from kx_fed_portrait_private.config where singleton and attestation_enabled and transport_enabled for share;if not found then raise exception 'FED_PORTRAIT_DISABLED';end if;
 if not kx_directory.web_portrait_session_v1(p_actor,p_session) or not kx_fed_portrait_private.manager_scope(p_fed,p_directory,p_actor) then raise exception 'NOT_AUTHORIZED';end if;
 select * into d from kx_fed_directory_private.grants where id=p_directory and federation_id=p_fed;
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 perform pg_advisory_xact_lock(hashtextextended(d.competitor_id::text,701));perform pg_advisory_xact_lock(hashtextextended(d.account_id::text,702));
 perform kx_fed_directory_private.lock_scope(d.federation_id,d.competitor_id,d.athlete_id,d.account_id,d.licence_id,p_actor);
 perform 1 from auth.sessions where id=p_session and user_id=p_actor and (not_after is null or not_after>statement_timestamp()) for share;if not found then raise exception 'NOT_AUTHORIZED';end if;
 select * into d from kx_fed_directory_private.grants where id=p_directory and federation_id=p_fed for share;
 select * into p from kx_fed_portrait_private.grants where id=p_grant and directory_grant_id=p_directory and actor_id=p_actor for update;
 if not found or not kx_fed_portrait_private.manager_scope(p_fed,p_directory,p_actor) or not kx_fed_portrait_private.current_scope(p.id) then raise exception 'NOT_AUTHORIZED';end if;
 select * into i from kx_fed_portrait_private.images where grant_id=p.id for update;
 if i.revision is distinct from p_expected_revision then raise exception 'FED_PORTRAIT_REVISION';end if;
 if p_jpeg is null or length(p_jpeg)>174764 or length(p_jpeg)%4<>0 or p_jpeg!~'^[A-Za-z0-9+/]+={0,2}$' then raise exception 'FED_PORTRAIT_INVALID';end if;
 b:=decode(p_jpeg,'base64');
 insert into kx_fed_portrait_private.images(grant_id,jpeg) values(p.id,b) on conflict(grant_id) do update set jpeg=excluded.jpeg,revision=gen_random_uuid(),publication_revision=null,directory_revision=null,publication_at=null,slug=null,updated_at=clock_timestamp();
 insert into kx_fed_portrait_private.audit(grant_id,actor,operation) values(p.id,p_actor,'portrait.saved');
 return true;
end$$;
-- Exact published basic federation profile. No automatic promotion of a private image.
create function kx_fed_portrait_private.publication(p_directory uuid) returns table(slug text,revision integer,publication_at timestamptz) language sql stable security definer set search_path='' as $$
 select d.slug,g.revision,d.public_opt_in_at from kx_fed_directory_private.grants g join kx_directory.self_publication_v1 l on l.federation_delegation_id=g.id and l.account_id=g.account_id and l.competitor_id=g.competitor_id join kx_directory.profiles d on d.slug=l.slug
 where g.id=p_directory and kx_fed_directory_private.current_grant(g.id) and g.published_at is not null and d.revoked_at is null and d.representation_source='federation_confirmed' and d.public_opt_in_at=g.published_at and l.consent_at=d.public_opt_in_at and d.slug~'^kx-[a-f0-9]{32}$' and public.kx_directory_profile_v2(d.slug) is not null
$$;
create function public.kx_federation_portrait_public_20250(p_slug text) returns text language sql stable security definer set search_path='' as $$
 select replace(encode(i.jpeg,'base64'),chr(10),'') from kx_fed_portrait_private.images i join kx_fed_portrait_private.grants p on p.id=i.grant_id join kx_fed_portrait_private.publication(p.directory_grant_id) d on d.slug=i.slug and d.revision=i.directory_revision and d.publication_at=i.publication_at
 where i.slug=p_slug and p_slug~'^kx-[a-f0-9]{32}$' and i.jpeg is not null and i.publication_revision=i.revision and kx_fed_portrait_private.current_scope(p.id) and kx_fed_portrait_private.gate('public')
$$;
create function public.kx_federation_portrait_publish_20250(p_fed uuid,p_directory uuid,p_grant uuid,p_revision uuid,p_confirm boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();d kx_fed_directory_private.grants;p kx_fed_portrait_private.grants;i kx_fed_portrait_private.images;pub record;
begin
 if p_confirm is distinct from true or not kx_event_publication_private.session_live() or not kx_fed_portrait_private.manager_scope(p_fed,p_directory,u) then raise exception 'NOT_AUTHORIZED';end if;
 perform 1 from kx_fed_portrait_private.config where singleton and attestation_enabled and transport_enabled and public_enabled for share;if not found then raise exception 'FED_PORTRAIT_DISABLED';end if;
 select * into d from kx_fed_directory_private.grants where id=p_directory and federation_id=p_fed;
 perform pg_advisory_xact_lock(hashtextextended(d.competitor_id::text,701));perform pg_advisory_xact_lock(hashtextextended(d.account_id::text,702));
 perform kx_fed_directory_private.lock_scope(d.federation_id,d.competitor_id,d.athlete_id,d.account_id,d.licence_id,u);
 perform 1 from kx_fed_directory_private.grants where id=p_directory and federation_id=p_fed for share;
 select * into p from kx_fed_portrait_private.grants where id=p_grant and directory_grant_id=p_directory and actor_id=u for share;
 if not found or not kx_fed_portrait_private.current_scope(p.id) or not kx_event_publication_private.session_live() then raise exception 'NOT_AUTHORIZED';end if;
 select * into i from kx_fed_portrait_private.images where grant_id=p.id for update;
 if not found or i.revision is distinct from p_revision or i.jpeg is null then raise exception 'FED_PORTRAIT_REVISION';end if;
 select * into pub from kx_fed_portrait_private.publication(p_directory);
 if not found then raise exception 'FED_PORTRAIT_PUBLICATION_REQUIRED';end if;
 update kx_fed_portrait_private.images set publication_revision=revision,directory_revision=pub.revision,publication_at=pub.publication_at,slug=pub.slug where grant_id=p.id;
 insert into kx_fed_portrait_private.audit(grant_id,actor,operation) values(p.id,u,'portrait.published');return true;
end$$;
create function public.kx_federation_portrait_revoke_20250(p_grant uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin if not kx_event_publication_private.session_live() then raise exception 'NOT_AUTHORIZED';end if;return kx_fed_portrait_private.revoke(p_grant);end$$;
-- Holder may see metadata only, withdrawal independent of gates. No document refs, bytes or account IDs in result.
create function public.kx_federation_portrait_mine_20250() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('grant',p.id,'directory',d.id,'active',kx_fed_portrait_private.current_scope(p.id),'stored',i.jpeg is not null,'revoked',p.revoked_at is not null) order by p.granted_at desc),'[]'::jsonb) from kx_fed_portrait_private.grants p join kx_fed_directory_private.grants d on d.id=p.directory_grant_id left join kx_fed_portrait_private.images i on i.grant_id=p.id where d.account_id=auth.uid() and kx_event_publication_private.session_live()
$$;
create function kx_fed_portrait_private.erase_on_revoke() returns trigger language plpgsql security definer set search_path='' as $$
begin if old.revoked_at is null and new.revoked_at is not null then update kx_fed_portrait_private.images set jpeg=null,revision=gen_random_uuid(),publication_revision=null,directory_revision=null,publication_at=null,slug=null where grant_id=new.id;end if;return new;end$$;
create trigger kx_fed_portrait_erase_on_revoke after update of revoked_at on kx_fed_portrait_private.grants for each row execute function kx_fed_portrait_private.erase_on_revoke();
-- Gate OFF alone is not a purge reason. Bounded worker independently erases expired/invalid scope and preserves audit.
create function public.kx_federation_portrait_cleanup_20250(p_limit integer default 50) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;begin
 with invalid as (select p.id from kx_fed_portrait_private.grants p join kx_fed_portrait_private.images i on i.grant_id=p.id where i.jpeg is not null and not kx_fed_portrait_private.current_scope(p.id) order by p.granted_at,p.id limit greatest(1,least(coalesce(p_limit,50),100)) for update of p skip locked)
  ,changed as (update kx_fed_portrait_private.grants p set revoked_at=clock_timestamp() from invalid x where p.id=x.id and p.revoked_at is null returning p.id)
 insert into kx_fed_portrait_private.audit(grant_id,actor,operation) select id,null,'scope.cleanup' from changed;
 get diagnostics n=row_count;return n;
end$$;
revoke all on all functions in schema kx_fed_portrait_private from public,anon,authenticated,service_role;
revoke all on function public.kx_federation_portrait_status_20250(uuid,uuid),public.kx_federation_portrait_attest_20250(uuid,uuid,uuid,date,date,text,boolean),public.kx_federation_portrait_save_20250(uuid,uuid,uuid,uuid,uuid,uuid,text),public.kx_federation_portrait_publish_20250(uuid,uuid,uuid,uuid,boolean),public.kx_federation_portrait_public_20250(text),public.kx_federation_portrait_revoke_20250(uuid),public.kx_federation_portrait_mine_20250(),public.kx_federation_portrait_cleanup_20250(integer) from public,anon,authenticated,service_role;
grant execute on function public.kx_federation_portrait_status_20250(uuid,uuid),public.kx_federation_portrait_attest_20250(uuid,uuid,uuid,date,date,text,boolean),public.kx_federation_portrait_publish_20250(uuid,uuid,uuid,uuid,boolean),public.kx_federation_portrait_revoke_20250(uuid),public.kx_federation_portrait_mine_20250() to authenticated;
grant execute on function public.kx_federation_portrait_save_20250(uuid,uuid,uuid,uuid,uuid,uuid,text),public.kx_federation_portrait_cleanup_20250(integer) to service_role;
grant execute on function public.kx_federation_portrait_public_20250(text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
