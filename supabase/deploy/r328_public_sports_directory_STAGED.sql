-- STAGED: apply only after catalog confirms absent and review of explicit adult consent. Empty directory; no existing profiles copied. Never replay the archived source.
begin;
create schema kx_directory;
revoke all on schema kx_directory from public, anon, authenticated;
create table kx_directory.profiles (
 slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$'),
 public_name text not null check (length(btrim(public_name)) between 1 and 90),
 training_country text check (training_country ~ '^[A-Z]{2}$'),
 training_region text check (length(btrim(training_region)) between 1 and 80),
 public_club text check (length(btrim(public_club)) between 1 and 90),
 mode text not null check (mode in ('amateur','professional')),
 representation_source text not null default 'self_reported' check (representation_source in ('self_reported','club_confirmed','federation_confirmed')),
 issuer text check (length(btrim(issuer)) between 1 and 90),
 adult_verified_at timestamptz,
 public_opt_in_at timestamptz,
 google_opt_in_at timestamptz,
 matching_opt_in_at timestamptz,
 matching_regions text[] not null default '{}'
   check (matching_regions <@ array['europe','asia','usa']::text[] and array_position(matching_regions,null) is null),
 revoked_at timestamptz,
 check ((representation_source='self_reported') = (issuer is null))
);
create table kx_directory.categories (
 profile_slug text not null references kx_directory.profiles(slug) on delete restrict,
 discipline text not null check (length(btrim(discipline)) between 1 and 80),
 category_kg numeric(5,2) not null check (category_kg > 0 and category_kg <= 400),
 mode text not null check (mode in ('amateur','professional')),
 primary key(profile_slug,discipline,category_kg,mode)
);
alter table kx_directory.profiles enable row level security;
alter table kx_directory.categories enable row level security;
revoke all on all tables in schema kx_directory from public, anon, authenticated;
create function public.kx_directory_search_v1(
 p_query text default null, p_country text default null, p_region text default null,
 p_discipline text default null, p_min_kg numeric default null, p_max_kg numeric default null,
 p_mode text default null, p_matching_only boolean default false,
 p_matching_region text default null, p_limit integer default 24, p_offset integer default 0,
 p_slug text default null, p_club text default null, p_issuer text default null)
returns table (slug text, public_name text, training_country text, training_region text, public_club text,
 mode text, categories jsonb, matching_available boolean, google_indexable boolean, issuer text,
 representation_source text, matching_regions text[])
language sql stable security definer set search_path = pg_catalog as $$
 select a.slug,a.public_name,a.training_country,a.training_region,a.public_club,a.mode,
  coalesce((select jsonb_agg(jsonb_build_object('discipline',c.discipline,'category_kg',c.category_kg,'mode',c.mode)
     order by c.discipline,c.category_kg,c.mode) from kx_directory.categories c where c.profile_slug=a.slug),'[]'::jsonb),
  coalesce(a.matching_opt_in_at >= a.public_opt_in_at and a.matching_opt_in_at <= statement_timestamp(),false),
  coalesce(a.google_opt_in_at >= a.public_opt_in_at and a.google_opt_in_at <= statement_timestamp(),false),
  a.issuer,a.representation_source,
  case when a.matching_opt_in_at >= a.public_opt_in_at and a.matching_opt_in_at <= statement_timestamp() then a.matching_regions else '{}'::text[] end
 from kx_directory.profiles a
 where a.revoked_at is null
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
$$;
create function public.kx_directory_profile_v1(p_slug text)
returns table (slug text, public_name text, training_country text, training_region text, public_club text,
 mode text, categories jsonb, matching_available boolean, google_indexable boolean, issuer text,
 representation_source text, matching_regions text[])
language sql stable security definer set search_path = pg_catalog as $$
 select * from public.kx_directory_search_v1(p_limit => 1,p_slug => p_slug)
 where p_slug is not null and length(p_slug) between 2 and 64
$$;
revoke all on function public.kx_directory_search_v1(text,text,text,text,numeric,numeric,text,boolean,text,integer,integer,text,text,text) from public;
revoke all on function public.kx_directory_profile_v1(text) from public;
grant execute on function public.kx_directory_search_v1(text,text,text,text,numeric,numeric,text,boolean,text,integer,integer,text,text,text) to anon,authenticated;
grant execute on function public.kx_directory_profile_v1(text) to anon,authenticated;
commit;

