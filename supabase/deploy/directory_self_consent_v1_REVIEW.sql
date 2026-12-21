-- Additive self-service consent for adult verified competitors. No existing records are copied.
begin;
create table if not exists kx_directory.self_publication_v1 (
 slug text primary key references kx_directory.profiles(slug) on delete restrict,
 account_id uuid references public.perfiles(id) on delete set null,
 competitor_id uuid unique references public.perfiles_kombax_directos(id) on delete set null,
 consent_version text not null default 'directory-public-v1',
 consent_at timestamptz not null default statement_timestamp()
);
alter table kx_directory.self_publication_v1 enable row level security;
revoke all on kx_directory.self_publication_v1 from public,anon,authenticated;
grant usage on schema kx_directory to authenticated;
create or replace function kx_directory.self_status_v1(p_competitor uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); l kx_directory.self_publication_v1%rowtype; a public.kx_sport_athletes_r280%rowtype; p public.perfiles_kombax_directos%rowtype;
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into p from public.perfiles_kombax_directos where id=p_competitor and perfil_id=u and tipo='competidor';
 if not found then raise exception 'DIRECTORY_PROFILE_REQUIRED'; end if;
 select * into a from public.kx_sport_athletes_r280 where competitor_id=p_competitor and account_id=u;
 select * into l from kx_directory.self_publication_v1 where competitor_id=p_competitor and account_id=u;
 return jsonb_build_object('eligible',coalesce(a.visible and p.publico and p.estado='activo' and p.moderacion_estado='normal' and p.verificacion_estado='verificado' and p.fecha_nacimiento_verificada <= (current_date-interval '18 years')::date and a.competition_level in ('amateur','professional'),false),
 'name',a.display_name,'country',a.country_code,'region',a.zone,'club',a.public_club,'disciplines',a.declared_disciplines,
 'mode',a.competition_level,'published',l.slug is not null and exists(select 1 from public.kx_directory_profile_v1(l.slug)),
 'slug',l.slug,'saved',case when l.slug is not null then (select jsonb_build_object('country',d.training_country,'region',d.training_region,'club',d.public_club,'mode',d.mode,'name',d.public_name) from kx_directory.profiles d where d.slug=l.slug) else null end);
end $$;
create or replace function kx_directory.self_publish_v1(p_competitor uuid,p_consent boolean,p_country boolean,p_region boolean,p_club boolean,p_discipline text,p_weight numeric) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a public.kx_sport_athletes_r280%rowtype; p public.perfiles_kombax_directos%rowtype; l kx_directory.self_publication_v1%rowtype; v_slug text; v_mode text; v_country text; v_region text; v_club text; v_now timestamptz:=statement_timestamp(); v_discipline text:=nullif(btrim(coalesce(p_discipline,'')),'');
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 if p_consent is distinct from true then raise exception 'DIRECTORY_CONSENT_REQUIRED';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_competitor::text,701));
 select * into p from public.perfiles_kombax_directos where id=p_competitor and perfil_id=u and tipo='competidor' and estado='activo' and publico and moderacion_estado='normal' and verificacion_estado='verificado' and fecha_nacimiento_verificada<=(current_date-interval '18 years')::date;
 if not found then raise exception 'DIRECTORY_ELIGIBILITY_REQUIRED'; end if;
 select * into a from public.kx_sport_athletes_r280 where competitor_id=p_competitor and account_id=u and visible;
 if not found or length(btrim(coalesce(a.display_name,''))) not between 1 and 90 then raise exception 'DIRECTORY_CARD_REQUIRED';end if;
 if a.competition_level not in ('amateur','professional') or a.competition_level is null then raise exception 'DIRECTORY_LEVEL_REQUIRED';end if;
 v_mode:=a.competition_level;
 if (v_discipline is null)<>(p_weight is null) or (v_discipline is not null and (length(v_discipline)>80 or p_weight<=0 or p_weight>400 or p_weight<>round(p_weight,2))) then raise exception 'DIRECTORY_CATEGORY_INVALID';end if;
 if v_discipline is not null and not exists(select 1 from unnest(coalesce(a.declared_disciplines,array[]::text[])) d where lower(btrim(d))=lower(v_discipline)) then raise exception 'DIRECTORY_DISCIPLINE_REQUIRED';end if;
 v_country:=case when p_country and a.country_code~'^[A-Z]{2}$' then a.country_code else null end;
 v_region:=case when p_region then nullif(left(btrim(coalesce(a.zone,'')),80),'') else null end;
 v_club:=case when p_club then nullif(left(btrim(coalesce(a.public_club,'')),90),'') else null end;
 select * into l from kx_directory.self_publication_v1 where competitor_id=p_competitor and account_id=u for update;
 if found then
  v_slug:=l.slug;
  update kx_directory.profiles set public_name=btrim(a.display_name),training_country=v_country,training_region=v_region,public_club=v_club,mode=v_mode,representation_source='self_reported',issuer=null,adult_verified_at=v_now,public_opt_in_at=v_now,google_opt_in_at=null,matching_opt_in_at=null,matching_regions=array[]::text[],revoked_at=null where slug=v_slug;
  update kx_directory.self_publication_v1 set consent_at=v_now where slug=v_slug;
 else
  v_slug:='kx-'||replace(gen_random_uuid()::text,'-','');
  insert into kx_directory.profiles(slug,public_name,training_country,training_region,public_club,mode,adult_verified_at,public_opt_in_at) values(v_slug,btrim(a.display_name),v_country,v_region,v_club,v_mode,v_now,v_now);
  insert into kx_directory.self_publication_v1(slug,account_id,competitor_id,consent_at) values(v_slug,u,p_competitor,v_now);
 end if;
 -- Replace only the explicitly re-consented categories of this user's own projection.
 delete from kx_directory.categories where profile_slug=v_slug;
 if v_discipline is not null then insert into kx_directory.categories(profile_slug,discipline,category_kg,mode) values(v_slug,v_discipline,p_weight,v_mode);end if;
 return jsonb_build_object('published',true,'slug',v_slug);
end $$;
create or replace function kx_directory.self_withdraw_v1(p_competitor uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); v_slug text;
begin
 if u is null then raise exception 'AUTH_REQUIRED';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_competitor::text,701));
 select slug into v_slug from kx_directory.self_publication_v1 where competitor_id=p_competitor and account_id=u;
 if v_slug is not null then update kx_directory.profiles set revoked_at=clock_timestamp(),google_opt_in_at=null,matching_opt_in_at=null,matching_regions=array[]::text[] where slug=v_slug;end if;
 return jsonb_build_object('published',false);
end $$;
revoke all on function kx_directory.self_status_v1(uuid),kx_directory.self_publish_v1(uuid,boolean,boolean,boolean,boolean,text,numeric),kx_directory.self_withdraw_v1(uuid) from public,anon,authenticated;
grant execute on function kx_directory.self_status_v1(uuid),kx_directory.self_publish_v1(uuid,boolean,boolean,boolean,boolean,text,numeric),kx_directory.self_withdraw_v1(uuid) to authenticated;
create or replace function public.kx_directory_self_status_v1(p_competitor uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kx_directory.self_status_v1(p_competitor)$$;
create or replace function public.kx_directory_self_publish_v1(p_competitor uuid,p_consent boolean,p_country boolean,p_region boolean,p_club boolean,p_discipline text,p_weight numeric) returns jsonb language sql security invoker set search_path='' as $$select kx_directory.self_publish_v1(p_competitor,p_consent,p_country,p_region,p_club,p_discipline,p_weight)$$;
create or replace function public.kx_directory_self_withdraw_v1(p_competitor uuid) returns jsonb language sql security invoker set search_path='' as $$select kx_directory.self_withdraw_v1(p_competitor)$$;
revoke all on function public.kx_directory_self_status_v1(uuid),public.kx_directory_self_publish_v1(uuid,boolean,boolean,boolean,boolean,text,numeric),public.kx_directory_self_withdraw_v1(uuid) from public,anon,authenticated;
grant execute on function public.kx_directory_self_status_v1(uuid),public.kx_directory_self_publish_v1(uuid,boolean,boolean,boolean,boolean,text,numeric),public.kx_directory_self_withdraw_v1(uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.kx_directory_search_v1(p_query text DEFAULT NULL::text, p_country text DEFAULT NULL::text, p_region text DEFAULT NULL::text, p_discipline text DEFAULT NULL::text, p_min_kg numeric DEFAULT NULL::numeric, p_max_kg numeric DEFAULT NULL::numeric, p_mode text DEFAULT NULL::text, p_matching_only boolean DEFAULT false, p_matching_region text DEFAULT NULL::text, p_limit integer DEFAULT 24, p_offset integer DEFAULT 0, p_slug text DEFAULT NULL::text, p_club text DEFAULT NULL::text, p_issuer text DEFAULT NULL::text)
 RETURNS TABLE(slug text, public_name text, training_country text, training_region text, public_club text, mode text, categories jsonb, matching_available boolean, google_indexable boolean, issuer text, representation_source text, matching_regions text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select a.slug,a.public_name,a.training_country,a.training_region,a.public_club,a.mode,
  coalesce((select jsonb_agg(jsonb_build_object('discipline',c.discipline,'category_kg',c.category_kg,'mode',c.mode)
     order by c.discipline,c.category_kg,c.mode) from kx_directory.categories c where c.profile_slug=a.slug),'[]'::jsonb),
  coalesce(a.matching_opt_in_at >= a.public_opt_in_at and a.matching_opt_in_at <= statement_timestamp(),false),
  coalesce(a.google_opt_in_at >= a.public_opt_in_at and a.google_opt_in_at <= statement_timestamp(),false),
  a.issuer,a.representation_source,
  case when a.matching_opt_in_at >= a.public_opt_in_at and a.matching_opt_in_at <= statement_timestamp() then a.matching_regions else '{}'::text[] end
 from kx_directory.profiles a
 where a.revoked_at is null
  and (not exists(select 1 from kx_directory.self_publication_v1 l where l.slug=a.slug)
    or exists(select 1 from kx_directory.self_publication_v1 l
       join public.perfiles_kombax_directos p on p.id=l.competitor_id and p.perfil_id=l.account_id
       join public.kx_sport_athletes_r280 x on x.competitor_id=p.id and x.account_id=l.account_id
       where l.slug=a.slug and p.tipo='competidor' and p.estado='activo' and p.publico and p.moderacion_estado='normal'
       and p.verificacion_estado='verificado' and p.fecha_nacimiento_verificada <= (current_date-interval '18 years')::date and x.visible))
  and a.adult_verified_at <= statement_timestamp()
  and a.public_opt_in_at >= a.adult_verified_at and a.public_opt_in_at <= statement_timestamp()
  and (p_slug is null or a.slug=p_slug)
  and (nullif(btrim(p_query),'') is null or (length(p_query)<=100 and
   (strpos(translate(lower(a.public_name),'áéíóúüñàèìòùç','aeiouunaeiouc'),translate(lower(btrim(p_query)),'áéíóúüñàèìòùç','aeiouunaeiouc'))>0 or strpos(translate(lower(coalesce(a.public_club,'')),'áéíóúüñàèìòùç','aeiouunaeiouc'),translate(lower(btrim(p_query)),'áéíóúüñàèìòùç','aeiouunaeiouc'))>0)))
  and (p_country is null or a.training_country=upper(btrim(p_country)))
  and (p_region is null or p_region='' or (length(p_region)<=80 and strpos(translate(lower(coalesce(a.training_region,'')),'áéíóúüñàèìòùç','aeiouunaeiouc'),translate(lower(btrim(p_region)),'áéíóúüñàèìòùç','aeiouunaeiouc'))>0))
  and (p_club is null or p_club='' or (length(p_club)<=80 and strpos(translate(lower(coalesce(a.public_club,'')),'áéíóúüñàèìòùç','aeiouunaeiouc'),translate(lower(btrim(p_club)),'áéíóúüñàèìòùç','aeiouunaeiouc'))>0))
  and (p_issuer is null or p_issuer='' or (length(p_issuer)<=80 and strpos(translate(lower(coalesce(a.issuer,'')),'áéíóúüñàèìòùç','aeiouunaeiouc'),translate(lower(btrim(p_issuer)),'áéíóúüñàèìòùç','aeiouunaeiouc'))>0))
  and (not coalesce(p_matching_only,false) or a.matching_opt_in_at >= a.public_opt_in_at and a.matching_opt_in_at <= statement_timestamp())
  and (p_matching_region is null or (a.matching_opt_in_at >= a.public_opt_in_at and a.matching_opt_in_at <= statement_timestamp() and p_matching_region=any(a.matching_regions)))
  and (p_min_kg is null or p_min_kg between 0 and 400)
  and (p_max_kg is null or p_max_kg between 0 and 400)
  and (p_min_kg is null or p_max_kg is null or p_min_kg<=p_max_kg)
  and (p_mode is null or p_mode in ('amateur','professional'))
  and (
    (p_discipline is null and p_min_kg is null and p_max_kg is null and (p_mode is null or a.mode=p_mode))
    or exists (select 1 from kx_directory.categories c where c.profile_slug=a.slug
     and (p_discipline is null or lower(c.discipline)=lower(btrim(p_discipline)))
     and (p_min_kg is null or c.category_kg>=p_min_kg)
     and (p_max_kg is null or c.category_kg<=p_max_kg)
     and (p_mode is null or c.mode=p_mode))
  )
 order by a.public_name,a.slug
 limit least(greatest(coalesce(p_limit,24),1),50)
 offset least(greatest(coalesce(p_offset,0),0),10000)
$function$
;
commit;
