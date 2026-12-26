-- One explicit, informed action saves and publishes an adult's own sports card.
-- No historic data backfilled; the existing v1/v2 and withdrawal remain compatible.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_sport_save_geo_r280(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,text[])'::regprocedure) is distinct from '08d7566783c9e1dcf89788545c3ef8f3'
 or (select md5(prosrc) from pg_proc where oid='public.kx_directory_self_publish_v2(uuid,boolean,boolean,boolean,boolean,text,numeric,boolean)'::regprocedure) is distinct from '2afbc7d971f01fe9191f46fc288f1d66'
 or (select md5(prosrc) from pg_proc where oid='public.kx_directory_self_status_v1(uuid)'::regprocedure) is distinct from '9c8c3dae97efa87c2d48d6eb12f7df0d'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_save_r280(uuid,text,text,boolean,boolean,integer,integer,integer,integer)'::regprocedure) is distinct from '220080f14afc9b53fef29619fb4acab8'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_save_card_r280(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text)'::regprocedure) is distinct from 'e157ea8d81fdafc2d65493e95801dab4'
 or (select md5(prosrc) from pg_proc where oid='public.kx_directory_profile_v2(text)'::regprocedure) is distinct from '15ba0822fe7414a6e7fc083a20a135f9'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_digital_lifecycle_v1(uuid,uuid,text)'::regprocedure) is distinct from 'f0780f097493fc905963773ccd36cb9f'
 then raise exception 'DIRECTORY_V3_SOURCE_DRIFT';end if;
end$$;
alter table kx_directory.self_publication_v1 add column notice_v3_version text, add column notice_v3_at timestamptz;
create function public.kx_directory_self_status_v3(p_competitor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); p public.perfiles_kombax_directos%rowtype; a public.kx_sport_athletes_r280%rowtype; s jsonb; category jsonb; l kx_directory.self_publication_v1%rowtype;
begin
 if u is null then raise exception 'AUTH_REQUIRED';end if;
 select * into p from public.perfiles_kombax_directos where id=p_competitor and perfil_id=u and tipo='competidor';
 if not found then raise exception 'DIRECTORY_PROFILE_REQUIRED';end if;
 select * into a from public.kx_sport_athletes_r280 where account_id=u;
 s:=public.kx_directory_self_status_v1(p_competitor);
 select * into l from kx_directory.self_publication_v1 where competitor_id=p_competitor and account_id=u;
 if coalesce((s->>'published')::boolean,false) then select jsonb_build_object('discipline',c.discipline,'weight',c.category_kg) into category from kx_directory.categories c where c.profile_slug=l.slug order by c.discipline,c.category_kg limit 1;end if;
 return s||jsonb_build_object('can_publish',coalesce(p.publico and p.estado='activo' and p.moderacion_estado='normal' and p.verificacion_estado='verificado' and p.fecha_nacimiento_verificada<=current_date-interval '18 years' and (a.id is null or (a.competitor_id=p_competitor and a.withdrawn_at is null)) and exists(select 1 from auth.users where id=u and deleted_at is null and coalesce(banned_until,'-infinity')<=now()) and exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento<=current_date-interval '18 years'),false),'reason',case when a.id is not null and a.competitor_id is distinct from p_competitor then 'other_card' when a.withdrawn_at is not null then 'withdrawn' when p.estado is distinct from 'activo' or p.moderacion_estado is distinct from 'normal' then 'inactive' when not coalesce(p.publico,false) then 'private_identity' when p.verificacion_estado is distinct from 'verificado' or p.fecha_nacimiento_verificada is null then 'verify_identity' when p.fecha_nacimiento_verificada>current_date-interval '18 years' or not exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento<=current_date-interval '18 years') then 'adult_required' when not exists(select 1 from auth.users where id=u and deleted_at is null and coalesce(banned_until,'-infinity')<=now()) then 'inactive' else 'ready' end,'category',category,'full_card',coalesce((s->>'published')::boolean and exists(select 1 from kx_directory.profiles where slug=l.slug and l.full_card_opt_in_at>=public_opt_in_at and l.full_card_opt_in_at<=statement_timestamp()),false),'notice_version','directory-public-v3-20261226','notice_confirmed',l.notice_v3_version='directory-public-v3-20261226' and l.notice_v3_at=l.consent_at);
end$$;
create function public.kx_sport_save_publish_v3(p_competitor uuid,p_name text,p_zone text,p_publish boolean,p_social boolean,p_fights integer,p_wins integer,p_losses integer,p_draws integer,p_show_age boolean,p_show_history boolean,p_allow_opponent_link boolean,p_level text,p_club text,p_country text,p_disciplines text[],p_web_country boolean,p_web_region boolean,p_web_club boolean,p_category_discipline text,p_category_weight numeric,p_notice_version text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a public.kx_sport_athletes_r280%rowtype; s jsonb; aid uuid; result jsonb;
begin
 if u is null or p_publish is null then raise exception 'AUTH_REQUIRED';end if;
 perform 1 from auth.users where id=u and deleted_at is null and coalesce(banned_until,'-infinity')<=now() for share;
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_competitor::text,701));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,702));
 perform 1 from public.perfiles_kombax_directos where id=p_competitor and perfil_id=u and tipo='competidor' and estado='activo' and moderacion_estado='normal' for share;
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 select * into a from public.kx_sport_athletes_r280 where account_id=u for update;
 if found and (a.competitor_id is distinct from p_competitor or a.withdrawn_at is not null) then raise exception 'DIRECTORY_CARD_REQUIRED';end if;
 s:=public.kx_directory_self_status_v3(p_competitor);
 if p_publish then
  if p_notice_version is distinct from 'directory-public-v3-20261226' then raise exception 'DIRECTORY_NOTICE_REQUIRED';end if;
  if (s->>'can_publish')::boolean is distinct from true then raise exception 'DIRECTORY_ELIGIBILITY_REQUIRED';end if;
  if p_level is null or p_level not in ('amateur','professional') then raise exception 'DIRECTORY_LEVEL_REQUIRED';end if;
  if p_web_country is null or p_web_region is null or p_web_club is null then raise exception 'DIRECTORY_CONSENT_REQUIRED';end if;
 else
  if (s->>'published')::boolean is true then raise exception 'DIRECTORY_USE_WITHDRAW';end if;
 end if;
 aid:=public.kx_sport_save_geo_r280(p_competitor,p_name,p_zone,p_publish,case when p_publish then p_social else false end,p_fights,p_wins,p_losses,p_draws,case when p_publish then p_show_age else false end,case when p_publish then p_show_history else false end,case when p_publish then p_allow_opponent_link else false end,p_level,p_club,p_country,p_disciplines);
 if not exists(select 1 from public.kx_sport_athletes_r280 where id=aid and account_id=u and competitor_id=p_competitor and withdrawn_at is null) then raise exception 'DIRECTORY_CARD_REQUIRED';end if;
 if p_publish then
  result:=public.kx_directory_self_publish_v2(p_competitor,true,p_web_country,p_web_region,p_web_club,p_category_discipline,p_category_weight,true);
  update kx_directory.self_publication_v1 set notice_v3_version=p_notice_version,notice_v3_at=consent_at where competitor_id=p_competitor and account_id=u and slug=result->>'slug';
  if not found or not exists(select 1 from public.kx_directory_profile_v2(result->>'slug') q where q is not null and q->'full_card' <> 'null'::jsonb) then raise exception 'DIRECTORY_PUBLICATION_FAILED';end if;
  return result||jsonb_build_object('id',aid);
 end if;
 return jsonb_build_object('id',aid,'published',false);
end$$;
revoke all on function public.kx_directory_self_status_v3(uuid),public.kx_sport_save_publish_v3(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,text[],boolean,boolean,boolean,text,numeric,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_directory_self_status_v3(uuid),public.kx_sport_save_publish_v3(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,text[],boolean,boolean,boolean,text,numeric,text) to authenticated;
notify pgrst,'reload schema';
commit;
