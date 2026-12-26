-- REVIEW only; no migration/deploy activation. No bucket or additional compute provisioned.
-- Optional independently published adult JPEG. One current bounded portrait per public slug.
begin;
create table kx_directory.web_portrait_gate_v1(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_directory.web_portrait_gate_v1(singleton,enabled) values(true,false);
create table kx_directory.web_portrait_v1(
 slug text primary key references kx_directory.self_publication_v1(slug) on delete cascade,
 publication_at timestamptz not null, revision uuid not null default gen_random_uuid(),
 consent_version text not null check(consent_version='directory-web-photo-v1'),
 jpeg bytea check(octet_length(jpeg) between 4 and 131072 and substring(jpeg,1,2)=decode('ffd8','hex') and substring(jpeg,octet_length(jpeg)-1,2)=decode('ffd9','hex')),
 consent_at timestamptz not null default statement_timestamp()
);
alter table kx_directory.web_portrait_gate_v1 enable row level security;
alter table kx_directory.web_portrait_v1 enable row level security;
revoke all on kx_directory.web_portrait_gate_v1,kx_directory.web_portrait_v1 from public,anon,authenticated,service_role;
-- This function exposes no account identifiers through the public wrapper.
create function kx_directory.web_portrait_eligible_v1(p_slug text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(exists(select 1 from kx_directory.profiles d
 join kx_directory.self_publication_v1 l on l.slug=d.slug
 join public.perfiles_kombax_directos p on p.id=l.competitor_id and p.perfil_id=l.account_id
 join public.kx_sport_athletes_r280 a on a.competitor_id=p.id and a.account_id=l.account_id
 join auth.users u on u.id=l.account_id
 join public.kombax_account_private_r117 k on k.perfil_id=l.account_id
 where d.slug=p_slug and d.revoked_at is null and d.public_opt_in_at<=statement_timestamp()
 and d.adult_verified_at<=d.public_opt_in_at and l.consent_at=d.public_opt_in_at
 and p.tipo='competidor' and p.publico and p.estado='activo' and p.moderacion_estado='normal'
 and p.verificacion_estado='verificado' and p.fecha_nacimiento_verificada<=current_date-interval '18 years'
 and k.fecha_nacimiento<=current_date-interval '18 years' and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and coalesce(u.banned_until,'-infinity')<=now()
 and a.visible and a.withdrawn_at is null and a.competition_level in ('amateur','professional')
 and public.kx_directory_profile_v2(d.slug) is not null),false)
$$;
create function public.kx_directory_web_portrait_v1(p_slug text)
returns text language sql stable security definer set search_path='' as $$
 select replace(encode(w.jpeg,'base64'),chr(10),'') from kx_directory.web_portrait_v1 w
 join kx_directory.profiles d on d.slug=w.slug and d.public_opt_in_at=w.publication_at
 where w.slug=p_slug and p_slug~'^kx-[a-f0-9]{32}$'
 and exists(select 1 from kx_directory.web_portrait_gate_v1 where singleton and enabled)
 and kx_directory.web_portrait_eligible_v1(w.slug)
$$;
create function kx_directory.web_portrait_session_v1(p_actor uuid,p_session uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_actor and (s.not_after is null or s.not_after>statement_timestamp()))
$$;
create function public.kx_directory_web_portrait_status_v1(p_competitor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); l kx_directory.self_publication_v1%rowtype; d kx_directory.profiles%rowtype; w kx_directory.web_portrait_v1%rowtype;
begin
 if u is null then raise exception 'AUTH_REQUIRED';end if;
 select * into l from kx_directory.self_publication_v1 where competitor_id=p_competitor and account_id=u;
 if not found then return jsonb_build_object('eligible',false,'present',false);end if;
 select * into d from kx_directory.profiles where slug=l.slug;
 select * into w from kx_directory.web_portrait_v1 where slug=l.slug;
 return jsonb_build_object('eligible',kx_directory.web_portrait_eligible_v1(l.slug) and exists(select 1 from kx_directory.web_portrait_gate_v1 where singleton and enabled),
 'slug',l.slug,'publication_at',d.public_opt_in_at,'revision',w.revision,'present',w.jpeg is not null);
end$$;
-- Only the Edge service may submit validated/reencoded JPEG; client cannot bypass sanitizer.
create function public.kx_directory_web_portrait_save_v1(p_actor uuid,p_session uuid,p_competitor uuid,p_publication_at timestamptz,p_expected_revision uuid,p_jpeg text,p_consent_version text)
returns boolean language plpgsql security definer set search_path='' as $$
declare l kx_directory.self_publication_v1%rowtype; d kx_directory.profiles%rowtype; current_rev uuid; bytes bytea;
begin
 if not kx_directory.web_portrait_session_v1(p_actor,p_session) or p_consent_version is distinct from 'directory-web-photo-v1' then raise exception 'PORTRAIT_UNAVAILABLE';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_competitor::text,701));
 perform 1 from auth.sessions where id=p_session and user_id=p_actor and (not_after is null or not_after>statement_timestamp()) for share;
 if not found then raise exception 'PORTRAIT_UNAVAILABLE';end if;
 perform 1 from kx_directory.web_portrait_gate_v1 where singleton and enabled for share;
 if not found then raise exception 'PORTRAIT_UNAVAILABLE';end if;
 select * into l from kx_directory.self_publication_v1 where competitor_id=p_competitor and account_id=p_actor for share;
 if not found then raise exception 'PORTRAIT_UNAVAILABLE';end if;
 select * into d from kx_directory.profiles where slug=l.slug and public_opt_in_at=p_publication_at for share;
 if not found then raise exception 'PORTRAIT_UNAVAILABLE';end if;
 -- Lock exact eligibility sources before writing; concurrent invalidation triggers
 -- will either precede this check or wait and erase the saved portrait.
 perform 1 from public.perfiles_kombax_directos where id=l.competitor_id and perfil_id=p_actor for share;
 perform 1 from public.kx_sport_athletes_r280 where competitor_id=l.competitor_id and account_id=p_actor for share;
 perform 1 from public.kombax_account_private_r117 where perfil_id=p_actor for share;
 perform 1 from auth.users where id=p_actor for share;
 if not kx_directory.web_portrait_eligible_v1(l.slug) then raise exception 'PORTRAIT_UNAVAILABLE';end if;
 select revision into current_rev from kx_directory.web_portrait_v1 where slug=l.slug for update;
 if current_rev is distinct from p_expected_revision then raise exception 'PORTRAIT_STALE';end if;
 if length(p_jpeg)>174764 or p_jpeg is null or p_jpeg!~'^[A-Za-z0-9+/]+={0,2}$' then raise exception 'PORTRAIT_INVALID';end if;
 bytes:=decode(p_jpeg,'base64');
 insert into kx_directory.web_portrait_v1(slug,publication_at,consent_version,jpeg) values(l.slug,d.public_opt_in_at,p_consent_version,bytes)
 on conflict(slug) do update set publication_at=excluded.publication_at,revision=gen_random_uuid(),consent_at=statement_timestamp(),jpeg=excluded.jpeg,consent_version=excluded.consent_version;
 return true;
end$$;
-- Withdrawal uses authenticated actor, independent of feature gate, age and publication.
create function public.kx_directory_web_portrait_remove_v1(p_competitor uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null then raise exception 'AUTH_REQUIRED';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_competitor::text,701));
 insert into kx_directory.web_portrait_v1(slug,publication_at,consent_version,jpeg)
 select l.slug,d.public_opt_in_at,'directory-web-photo-v1',null from kx_directory.self_publication_v1 l join kx_directory.profiles d on d.slug=l.slug
 where l.competitor_id=p_competitor and l.account_id=u
 on conflict(slug) do update set jpeg=null,revision=gen_random_uuid();
 return true;
end$$;
-- A normal edit of the same continuously public card preserves the holder's photo.
-- Renewal after revocation cannot revive a previous portrait. Rotate the revision on edit.
create function kx_directory.web_portrait_publication_changed_v1()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.revoked_at is not null or old.revoked_at is not null then
  delete from kx_directory.web_portrait_v1 where slug=old.slug;
 elsif new.public_opt_in_at is distinct from old.public_opt_in_at then
  update kx_directory.web_portrait_v1 set publication_at=new.public_opt_in_at,revision=gen_random_uuid() where slug=old.slug;
 end if;return new;
end$$;
create function kx_directory.web_portrait_identity_changed_v1()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.account_id is distinct from old.account_id or new.competitor_id is distinct from old.competitor_id
 or ((to_jsonb(old)->>'delegation_id') is distinct from (to_jsonb(new)->>'delegation_id') and to_jsonb(new)->>'delegation_id' is not null) then
 delete from kx_directory.web_portrait_v1 where slug=old.slug;
 end if;return new;
end$$;
create trigger kx_directory_web_portrait_identity_changed after update of account_id,competitor_id,consent_at on kx_directory.self_publication_v1 for each row execute function kx_directory.web_portrait_identity_changed_v1();
create trigger kx_directory_web_portrait_publication_changed after update of public_opt_in_at,revoked_at on kx_directory.profiles for each row execute function kx_directory.web_portrait_publication_changed_v1();
-- Independent card/profile visibility or age invalidation must never revive an old photo.
create function kx_directory.web_portrait_card_changed_v1()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  delete from kx_directory.web_portrait_v1 w using kx_directory.self_publication_v1 l where w.slug=l.slug and l.competitor_id=old.competitor_id and l.account_id=old.account_id;return old;
 end if;
 if not coalesce(new.visible,false) or new.withdrawn_at is not null or new.account_id is distinct from old.account_id or new.competitor_id is distinct from old.competitor_id then
  delete from kx_directory.web_portrait_v1 w using kx_directory.self_publication_v1 l where w.slug=l.slug and l.competitor_id=old.competitor_id and l.account_id=old.account_id;
 end if;return new;
end$$;
create trigger kx_directory_web_portrait_card_changed after update of visible,withdrawn_at,competitor_id,account_id or delete on public.kx_sport_athletes_r280 for each row execute function kx_directory.web_portrait_card_changed_v1();
create function kx_directory.web_portrait_profile_changed_v1()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  delete from kx_directory.web_portrait_v1 w using kx_directory.self_publication_v1 l where w.slug=l.slug and l.competitor_id=old.id and l.account_id=old.perfil_id;return old;
 end if;
 if new.perfil_id is distinct from old.perfil_id or new.tipo is distinct from 'competidor' or not coalesce(new.publico,false)
 or new.estado is distinct from 'activo' or new.moderacion_estado is distinct from 'normal' or new.verificacion_estado is distinct from 'verificado'
 or new.fecha_nacimiento_verificada is null or new.fecha_nacimiento_verificada>current_date-interval '18 years' then
  delete from kx_directory.web_portrait_v1 w using kx_directory.self_publication_v1 l where w.slug=l.slug and l.competitor_id=old.id and l.account_id=old.perfil_id;
 end if;return new;
end$$;
create trigger kx_directory_web_portrait_profile_changed after update of perfil_id,tipo,publico,estado,moderacion_estado,verificacion_estado,fecha_nacimiento_verificada or delete on public.perfiles_kombax_directos for each row execute function kx_directory.web_portrait_profile_changed_v1();
-- Account age/auth invalidation purges only the linked account's public portrait.
create function kx_directory.web_portrait_account_age_changed_v1()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  delete from kx_directory.web_portrait_v1 w using kx_directory.self_publication_v1 l where w.slug=l.slug and l.account_id=old.perfil_id;return old;
 end if;
 if new.perfil_id is distinct from old.perfil_id or new.fecha_nacimiento is null or new.fecha_nacimiento>current_date-interval '18 years' then
  delete from kx_directory.web_portrait_v1 w using kx_directory.self_publication_v1 l where w.slug=l.slug and l.account_id=old.perfil_id;
 end if;return new;
end$$;
create trigger kx_directory_web_portrait_account_age_changed after update of perfil_id,fecha_nacimiento or delete on public.kombax_account_private_r117 for each row execute function kx_directory.web_portrait_account_age_changed_v1();
create function kx_directory.web_portrait_auth_changed_v1()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  delete from kx_directory.web_portrait_v1 w using kx_directory.self_publication_v1 l where w.slug=l.slug and l.account_id=old.id;return old;
 end if;
 if new.deleted_at is not null or new.email_confirmed_at is null or coalesce(new.is_anonymous,false) or coalesce(new.banned_until,'-infinity')>statement_timestamp() then
  delete from kx_directory.web_portrait_v1 w using kx_directory.self_publication_v1 l where w.slug=l.slug and l.account_id=old.id;
 end if;return new;
end$$;
create trigger kx_directory_web_portrait_auth_changed after update of deleted_at,email_confirmed_at,is_anonymous,banned_until or delete on auth.users for each row execute function kx_directory.web_portrait_auth_changed_v1();
revoke all on function kx_directory.web_portrait_eligible_v1(text),kx_directory.web_portrait_session_v1(uuid,uuid),kx_directory.web_portrait_publication_changed_v1(),kx_directory.web_portrait_identity_changed_v1(),kx_directory.web_portrait_card_changed_v1(),kx_directory.web_portrait_profile_changed_v1(),kx_directory.web_portrait_account_age_changed_v1(),kx_directory.web_portrait_auth_changed_v1() from public,anon,authenticated,service_role;
revoke all on function public.kx_directory_web_portrait_v1(text),public.kx_directory_web_portrait_status_v1(uuid),public.kx_directory_web_portrait_save_v1(uuid,uuid,uuid,timestamptz,uuid,text,text),public.kx_directory_web_portrait_remove_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_directory_web_portrait_v1(text) to anon,authenticated;
grant execute on function public.kx_directory_web_portrait_status_v1(uuid),public.kx_directory_web_portrait_remove_v1(uuid) to authenticated;
grant execute on function public.kx_directory_web_portrait_save_v1(uuid,uuid,uuid,timestamptz,uuid,text,text) to service_role;
notify pgrst,'reload schema';
commit;
