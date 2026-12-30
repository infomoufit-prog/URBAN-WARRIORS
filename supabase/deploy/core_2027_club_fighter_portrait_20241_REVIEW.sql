-- Review only. Explicit photo scope of previously attested written authority. No activation or backfill.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_directory_web_portrait_v1(text)'::regprocedure) is distinct from '374f56a01cedc53709f373ac891ad45d' or (select md5(prosrc) from pg_proc where oid='public.kx_directory_web_portrait_status_v1(uuid)'::regprocedure) is distinct from '5fe4dbc9ef0ad2b2bc07acaa0ac953f1' then raise exception 'CLUB_PORTRAIT_SOURCE_DRIFT';end if;
end$$;
create table kx_club_fighter_private.portrait_config_20241(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_club_fighter_private.portrait_config_20241 values(true,false);
create table kx_club_fighter_private.portrait_20241(grant_id uuid primary key references kx_club_fighter_private.publication_grants(id),slug text not null,actor uuid not null,created_at timestamptz not null default now(),revoked_at timestamptz,revision uuid not null default gen_random_uuid(),jpeg bytea check(jpeg is null or (octet_length(jpeg) between 4 and 131072 and substring(jpeg,1,2)=decode('ffd8','hex') and substring(jpeg,octet_length(jpeg)-1,2)=decode('ffd9','hex'))));
alter table kx_club_fighter_private.portrait_config_20241 enable row level security;
alter table kx_club_fighter_private.portrait_20241 enable row level security;
revoke all on kx_club_fighter_private.portrait_20241,kx_club_fighter_private.portrait_config_20241 from public,anon,authenticated,service_role;
-- Exact current public delegated adult card, never private member draft or self portrait.
create function kx_club_fighter_private.portrait_eligible_20241(p_grant uuid,p_slug text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_club_fighter_private.publication_grants g join kx_directory.self_publication_v1 l on l.delegation_id=g.id and l.account_id=g.account_id and l.slug=p_slug where g.id=p_grant and g.source in ('document_attested','external_document_attested') and kx_club_fighter_private.grant_current(g.id) and kx_directory.web_portrait_eligible_v1(l.slug) and exists(select 1 from kx_club_fighter_private.portrait_config_20241 where singleton and enabled) and exists(select 1 from kx_directory.web_portrait_gate_v1 where singleton and enabled) and not exists(select 1 from kx_directory.web_portrait_v1 w where w.slug=l.slug))
$$;
create function public.kx_club_fighter_portrait_status_20241(p_club uuid,p_socio uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g kx_club_fighter_private.publication_grants;l kx_directory.self_publication_v1;r kx_club_fighter_private.portrait_20241;gate_on boolean;
begin
 if not coalesce(kx_club_fighter_private.manager(p_club,auth.uid()),false) or not kx_directory.web_portrait_session_v1(auth.uid(),nullif(auth.jwt()->>'session_id','')::uuid) then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 select * into g from kx_club_fighter_private.publication_grants where club_id=p_club and socio_id=p_socio and revoked_at is null;
 select * into l from kx_directory.self_publication_v1 where delegation_id=g.id;
 select * into r from kx_club_fighter_private.portrait_20241 where grant_id=g.id;
 gate_on:=exists(select 1 from kx_club_fighter_private.portrait_config_20241 where singleton and enabled) and exists(select 1 from kx_directory.web_portrait_gate_v1 where singleton and enabled);
 return jsonb_build_object('enabled',gate_on,'grant',g.id,'slug',l.slug,'publication_at',l.consent_at,'eligible',coalesce(kx_club_fighter_private.portrait_eligible_20241(g.id,l.slug),false) and (r.grant_id is null or (r.revoked_at is null and r.slug=l.slug)),'documented',g.source in ('document_attested','external_document_attested'),'attested',r.grant_id is not null and r.revoked_at is null,'revoked',r.revoked_at is not null,'revision',r.revision,'present',r.jpeg is not null and kx_club_fighter_private.portrait_eligible_20241(g.id,l.slug));
end$$;
create function public.kx_club_fighter_portrait_attest_20241(p_club uuid,p_socio uuid,p_grant uuid,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare st jsonb;competitor uuid;
begin
 st:=public.kx_club_fighter_portrait_status_20241(p_club,p_socio);
 if p_confirm is distinct from true or st->>'grant' is distinct from p_grant::text or not coalesce((st->>'eligible')::boolean,false) then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 select competitor_id into competitor from kx_directory.self_publication_v1 where delegation_id=p_grant;
 if competitor is null then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(competitor::text,701));
 perform pg_advisory_xact_lock(hashtextextended(p_grant::text,741));
 st:=public.kx_club_fighter_portrait_status_20241(p_club,p_socio);
 if not coalesce((st->>'eligible')::boolean,false) or st->>'grant' is distinct from p_grant::text then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 insert into kx_club_fighter_private.portrait_20241(grant_id,slug,actor) values(p_grant,st->>'slug',auth.uid()) on conflict(grant_id) do nothing;
 return public.kx_club_fighter_portrait_status_20241(p_club,p_socio);
end$$;
-- Service-only sanitizer transport binds actor+session and exact publication/portrait revisions.
create function public.kx_club_fighter_portrait_save_20241(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_grant uuid,p_publication_at timestamptz,p_expected_revision uuid,p_jpeg text) returns boolean language plpgsql security definer set search_path='' as $$
declare r kx_club_fighter_private.portrait_20241;l kx_directory.self_publication_v1;g kx_club_fighter_private.publication_grants;b bytea;competitor uuid;
begin
 if not coalesce(kx_club_fighter_private.manager(p_club,p_actor),false) or not kx_directory.web_portrait_session_v1(p_actor,p_session) or not exists(select 1 from auth.users u where u.id=p_actor and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and coalesce(u.banned_until,'-infinity')<=now()) then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 select competitor_id into competitor from kx_directory.self_publication_v1 where delegation_id=p_grant;
 if competitor is null then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(competitor::text,701));
 perform pg_advisory_xact_lock(hashtextextended(p_grant::text,741));
 perform 1 from auth.sessions where id=p_session and user_id=p_actor and (not_after is null or not_after>statement_timestamp()) for share;
 if not found then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 perform 1 from public.miembros_club where club_id=p_club and perfil_id=p_actor and activo and rol in ('direccion','secretaria') for share;
 if not found then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 select * into g from kx_club_fighter_private.publication_grants where id=p_grant and club_id=p_club and socio_id=p_socio for share;
 if not found then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 select * into l from kx_directory.self_publication_v1 where delegation_id=p_grant and consent_at=p_publication_at for share;
 if not found or not kx_club_fighter_private.portrait_eligible_20241(p_grant,l.slug) then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 select * into r from kx_club_fighter_private.portrait_20241 where grant_id=p_grant and slug=l.slug and revoked_at is null for update;
 if not found or r.revision is distinct from p_expected_revision then raise exception 'CLUB_PORTRAIT_STALE';end if;
 if p_jpeg is null or length(p_jpeg)>174764 or p_jpeg!~'^[A-Za-z0-9+/]+={0,2}$' then raise exception 'CLUB_PORTRAIT_INVALID';end if;
 b:=decode(p_jpeg,'base64');
 update kx_club_fighter_private.portrait_20241 set jpeg=b,revision=gen_random_uuid() where grant_id=p_grant;
 return true;
end$$;
create function public.kx_club_fighter_portrait_remove_20241(p_grant uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare g kx_club_fighter_private.publication_grants;
begin
 select * into g from kx_club_fighter_private.publication_grants where id=p_grant;
 if not found or auth.uid() is null or not (g.account_id=auth.uid() or kx_club_fighter_private.manager(g.club_id,auth.uid())) or not kx_directory.web_portrait_session_v1(auth.uid(),nullif(auth.jwt()->>'session_id','')::uuid) then raise exception 'CLUB_PORTRAIT_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_grant::text,741));
 update kx_club_fighter_private.portrait_20241 set jpeg=null,revoked_at=coalesce(revoked_at,now()),revision=gen_random_uuid() where grant_id=p_grant;
 return true;
end$$;
-- Existing holder upload/remove wins, and cannot be undone by the club.
create function kx_club_fighter_private.portrait_self_changed_20241() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update kx_club_fighter_private.portrait_20241 set jpeg=null,revoked_at=coalesce(revoked_at,now()),revision=gen_random_uuid() where slug=coalesce(new.slug,old.slug) and revoked_at is null;return coalesce(new,old);
end$$;
create trigger kx_club_portrait_self_changed_20241 after insert or update or delete on kx_directory.web_portrait_v1 for each row execute function kx_club_fighter_private.portrait_self_changed_20241();
create function kx_club_fighter_private.portrait_publication_changed_20241() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or new.revoked_at is not null then update kx_club_fighter_private.portrait_20241 set jpeg=null,revoked_at=coalesce(revoked_at,now()),revision=gen_random_uuid() where slug=old.slug and revoked_at is null;end if;return coalesce(new,old);
end$$;
create trigger kx_club_portrait_publication_changed_20241 after update of revoked_at or delete on kx_directory.profiles for each row execute function kx_club_fighter_private.portrait_publication_changed_20241();
create function kx_club_fighter_private.portrait_grant_revoked_20241() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.revoked_at is not null then update kx_club_fighter_private.portrait_20241 set jpeg=null,revoked_at=coalesce(revoked_at,now()),revision=gen_random_uuid() where grant_id=new.id and revoked_at is null;end if;return new;
end$$;
create trigger kx_club_portrait_grant_revoked_20241 after update of revoked_at on kx_club_fighter_private.publication_grants for each row execute function kx_club_fighter_private.portrait_grant_revoked_20241();
-- An invalidated identity or age never resurrects an old club portrait on restoration.
create function kx_club_fighter_private.portrait_identity_invalidated_20241() returns trigger language plpgsql security definer set search_path='' as $$
declare actor_account uuid;actor_competitor uuid;
begin
 if tg_table_name='users' then actor_account:=old.id;
 elsif tg_table_name='kombax_account_private_r117' then actor_account:=old.perfil_id;
 elsif tg_table_name='perfiles_kombax_directos' then actor_account:=old.perfil_id;actor_competitor:=old.id;
 elsif tg_table_name='kx_sport_athletes_r280' then actor_account:=old.account_id;actor_competitor:=old.competitor_id;
 end if;
 update kx_club_fighter_private.portrait_20241 r set jpeg=null,revoked_at=coalesce(r.revoked_at,now()),revision=gen_random_uuid()
 where r.revoked_at is null and exists(select 1 from kx_club_fighter_private.publication_grants g left join kx_directory.self_publication_v1 l on l.delegation_id=g.id where g.id=r.grant_id and g.account_id=actor_account and (actor_competitor is null or l.competitor_id=actor_competitor) and not kx_directory.web_portrait_eligible_v1(r.slug));
 return coalesce(new,old);
end$$;
create trigger kx_club_portrait_identity_20241 after update of perfil_id,tipo,publico,estado,moderacion_estado,verificacion_estado,fecha_nacimiento_verificada or delete on public.perfiles_kombax_directos for each row execute function kx_club_fighter_private.portrait_identity_invalidated_20241();
create trigger kx_club_portrait_age_20241 after update of fecha_nacimiento or delete on public.kombax_account_private_r117 for each row execute function kx_club_fighter_private.portrait_identity_invalidated_20241();
create trigger kx_club_portrait_auth_20241 after update of deleted_at,email_confirmed_at,is_anonymous,banned_until or delete on auth.users for each row execute function kx_club_fighter_private.portrait_identity_invalidated_20241();
create trigger kx_club_portrait_athlete_20241 after update of visible,withdrawn_at,competitor_id,account_id or delete on public.kx_sport_athletes_r280 for each row execute function kx_club_fighter_private.portrait_identity_invalidated_20241();
-- Holder can see and remove the club photo without any grant or gate dependency.
create or replace function public.kx_directory_web_portrait_status_v1(p_competitor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); l kx_directory.self_publication_v1%rowtype; d kx_directory.profiles%rowtype; w kx_directory.web_portrait_v1%rowtype;
begin
 if u is null then raise exception 'AUTH_REQUIRED';end if;
 select * into l from kx_directory.self_publication_v1 where competitor_id=p_competitor and account_id=u;
 if not found then return jsonb_build_object('eligible',false,'present',false);end if;
 select * into d from kx_directory.profiles where slug=l.slug;
 select * into w from kx_directory.web_portrait_v1 where slug=l.slug;
 return jsonb_build_object('eligible',kx_directory.web_portrait_eligible_v1(l.slug) and exists(select 1 from kx_directory.web_portrait_gate_v1 where singleton and enabled),'slug',l.slug,'publication_at',d.public_opt_in_at,'revision',w.revision,'present',w.jpeg is not null or exists(select 1 from kx_club_fighter_private.portrait_20241 r where r.grant_id=l.delegation_id and r.slug=l.slug and r.jpeg is not null and r.revoked_at is null));
end$$;
-- Read-only public endpoint continues to prioritize holder photo. No storage URLs or identity IDs exposed.
create or replace function public.kx_directory_web_portrait_v1(p_slug text) returns text language sql stable security definer set search_path='' as $$
 select coalesce((select replace(encode(w.jpeg,'base64'),chr(10),'') from kx_directory.web_portrait_v1 w join kx_directory.profiles d on d.slug=w.slug and d.public_opt_in_at=w.publication_at where w.slug=p_slug and p_slug~'^kx-[a-f0-9]{32}$' and exists(select 1 from kx_directory.web_portrait_gate_v1 where singleton and enabled) and kx_directory.web_portrait_eligible_v1(w.slug)),(select replace(encode(r.jpeg,'base64'),chr(10),'') from kx_club_fighter_private.portrait_20241 r where r.slug=p_slug and p_slug~'^kx-[a-f0-9]{32}$' and r.revoked_at is null and kx_club_fighter_private.portrait_eligible_20241(r.grant_id,r.slug)))
$$;
revoke all on function kx_club_fighter_private.portrait_eligible_20241(uuid,text),kx_club_fighter_private.portrait_self_changed_20241(),kx_club_fighter_private.portrait_publication_changed_20241(),kx_club_fighter_private.portrait_grant_revoked_20241(),kx_club_fighter_private.portrait_identity_invalidated_20241(),public.kx_club_fighter_portrait_status_20241(uuid,uuid),public.kx_club_fighter_portrait_attest_20241(uuid,uuid,uuid,boolean),public.kx_club_fighter_portrait_save_20241(uuid,uuid,uuid,uuid,uuid,timestamptz,uuid,text),public.kx_club_fighter_portrait_remove_20241(uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_fighter_portrait_status_20241(uuid,uuid),public.kx_club_fighter_portrait_attest_20241(uuid,uuid,uuid,boolean),public.kx_club_fighter_portrait_remove_20241(uuid) to authenticated;
grant execute on function public.kx_club_fighter_portrait_save_20241(uuid,uuid,uuid,uuid,uuid,timestamptz,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
