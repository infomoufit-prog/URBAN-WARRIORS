-- Entirely additive. No existing Social content is copied or promoted; empty curated feed by default.
begin;
create schema kx_public_explorer_r316;
revoke all on schema kx_public_explorer_r316 from public,anon,authenticated,service_role;
create table kx_public_explorer_r316.modes(kind text primary key check(kind in ('social','events')),enabled boolean not null default false);
alter table kx_public_explorer_r316.modes enable row level security;
create table kx_public_explorer_r316.editorial(id uuid primary key default gen_random_uuid(),title text not null check(length(btrim(title)) between 1 and 160),caption text not null default '' check(length(caption)<=1000),kind text not null check(kind in ('photo','video')),explicit_public boolean not null default false,approved boolean not null default false,adult_safe_no_personal_data boolean not null default false,published_at timestamptz,withdrawn_at timestamptz,media_key text generated always as(id::text||case kind when 'photo' then '.webp' else '.mp4' end) stored unique);
alter table kx_public_explorer_r316.editorial enable row level security;
revoke all on all tables in schema kx_public_explorer_r316 from public,anon,authenticated,service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kx-public-explorer-r316','kx-public-explorer-r316',false,4194304,array['image/webp','video/mp4']) on conflict(id) do nothing;
do $$ begin if not exists(select 1 from storage.buckets where id='kx-public-explorer-r316' and not public and file_size_limit=4194304 and allowed_mime_types=array['image/webp','video/mp4']) then raise exception 'PUBLIC_EXPLORER_BUCKET_CONFIGURATION';end if;end $$;
create policy kx_public_explorer_r316_no_client on storage.objects as restrictive for all to anon,authenticated using(bucket_id<>'kx-public-explorer-r316') with check(bucket_id<>'kx-public-explorer-r316');
create function public.app_kx_public_social_explorer_r316(p_id uuid default null,p_limit integer default 18,p_offset integer default 0) returns table(id uuid,title text,caption text,kind text,published_at timestamptz) language sql stable security definer set search_path='' as $$
 select e.id,e.title,e.caption,e.kind,e.published_at from kx_public_explorer_r316.editorial e where exists(select 1 from kx_public_explorer_r316.modes m where m.kind='social' and m.enabled) and e.explicit_public and e.approved and e.adult_safe_no_personal_data and e.published_at<=now() and e.withdrawn_at is null and (p_id is null or e.id=p_id) order by e.published_at desc,e.id limit least(24,greatest(1,coalesce(p_limit,18))) offset least(1000,greatest(0,coalesce(p_offset,0)));
$$;
create function public.app_kx_public_media_lookup_r316(p_id uuid) returns table(media_key text,kind text) language sql stable security definer set search_path='' as $$
 select e.media_key,e.kind from kx_public_explorer_r316.editorial e where e.id=p_id and exists(select 1 from kx_public_explorer_r316.modes m where m.kind='social' and m.enabled) and e.explicit_public and e.approved and e.adult_safe_no_personal_data and e.published_at<=now() and e.withdrawn_at is null;
$$;
create function public.app_kx_public_events_explorer_r316(p_id uuid default null,p_query text default '',p_type text default '',p_limit integer default 18,p_offset integer default 0) returns table(id uuid,name text,kind text,city text,start_at timestamptz,end_at timestamptz,status text,summary text) language sql stable security definer set search_path='' as $$
 select e.id,e.nombre,e.tipo,e.municipio,e.fecha_inicio,e.fecha_fin,e.estado,e.resumen from public.kombax_eventos_publicos e where exists(select 1 from kx_public_explorer_r316.modes m where m.kind='events' and m.enabled) and e.visibilidad='publico' and e.publicado_en<=now() and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo') and e.fecha_inicio>=now() and (p_id is null or e.id=p_id) and (coalesce(p_type,'')='' or e.tipo=p_type) and (coalesce(p_query,'')='' or position(lower(left(p_query,100)) in lower(concat_ws(' ',e.nombre,e.municipio,e.tipo)))>0) order by e.fecha_inicio,e.id limit least(24,greatest(1,coalesce(p_limit,18))) offset least(1000,greatest(0,coalesce(p_offset,0)));
$$;
revoke all on function public.app_kx_public_social_explorer_r316(uuid,integer,integer),public.app_kx_public_events_explorer_r316(uuid,text,text,integer,integer),public.app_kx_public_media_lookup_r316(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_social_explorer_r316(uuid,integer,integer),public.app_kx_public_events_explorer_r316(uuid,text,text,integer,integer) to anon,authenticated;
grant execute on function public.app_kx_public_media_lookup_r316(uuid) to service_role;
commit;

