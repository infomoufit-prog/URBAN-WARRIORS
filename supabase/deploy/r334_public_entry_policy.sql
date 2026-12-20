-- R334 public entry: only curated, expressly public, adult-safe content.
-- The 12-item cap is server-side, including direct IDs and media lookup.
-- No private posts, minors, directory profiles or events are copied or published.
create or replace function public.app_kx_public_social_explorer_r316(p_id uuid default null,p_limit integer default 18,p_offset integer default 0)
returns table(id uuid,title text,caption text,kind text,published_at timestamptz)
language sql stable security definer set search_path='' as $$
 with preview as (
  select e.id,e.title,e.caption,e.kind,e.published_at
  from kx_public_explorer_r316.editorial e
  where exists(select 1 from kx_public_explorer_r316.modes m where m.kind='social' and m.enabled)
    and e.explicit_public and e.approved and e.adult_safe_no_personal_data and e.published_at<=now() and e.withdrawn_at is null
  order by e.published_at desc,e.id limit 12
 )
 select p.id,p.title,p.caption,p.kind,p.published_at from preview p
 where p_id is null or p.id=p_id
 order by p.published_at desc,p.id limit least(12,greatest(1,coalesce(p_limit,12)))
 offset least(12,greatest(0,coalesce(p_offset,0)));
$$;
create or replace function public.app_kx_public_media_lookup_r316(p_id uuid)
returns table(media_key text,kind text) language sql stable security definer set search_path='' as $$
 select e.media_key,e.kind from kx_public_explorer_r316.editorial e
 join public.app_kx_public_social_explorer_r316(p_id,1,0) p on p.id=e.id where e.id=p_id;
$$;
revoke all on function public.app_kx_public_social_explorer_r316(uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_social_explorer_r316(uuid,integer,integer) to anon,authenticated;
revoke all on function public.app_kx_public_media_lookup_r316(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_media_lookup_r316(uuid) to service_role;
-- Do not overwrite an explicit disabled switch. The initial production catalog had no mode rows.
insert into kx_public_explorer_r316.modes(kind,enabled) values ('social',true),('events',true) on conflict(kind) do nothing;

-- Show the public event calendar, including its already-published history. No private events or drafts.
-- No stored status is changed; the UI labels elapsed dates separately.
create or replace function public.app_kx_public_events_explorer_r316(p_id uuid default null,p_query text default '',p_type text default '',p_limit integer default 18,p_offset integer default 0)
returns table(id uuid,name text,kind text,city text,start_at timestamptz,end_at timestamptz,status text,summary text)
language sql stable security definer set search_path='' as $$
 select e.id,e.nombre,e.tipo,e.municipio,e.fecha_inicio,e.fecha_fin,e.estado,e.resumen
 from public.kombax_eventos_publicos e
 where exists(select 1 from kx_public_explorer_r316.modes m where m.kind='events' and m.enabled)
 and e.visibilidad='publico' and e.publicado_en<=now() and e.fecha_inicio is not null
 and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','finalizado')
 and (p_id is null or e.id=p_id)
 and (coalesce(p_type,'')='' or e.tipo=p_type)
 and (coalesce(p_query,'')='' or position(lower(left(p_query,100)) in lower(concat_ws(' ',e.nombre,e.municipio,e.tipo)))>0)
 order by (e.fecha_inicio>=now()) desc,
 case when e.fecha_inicio>=now() then e.fecha_inicio end asc,
 case when e.fecha_inicio<now() then e.fecha_inicio end desc,e.id
 limit least(24,greatest(1,coalesce(p_limit,18))) offset least(1000,greatest(0,coalesce(p_offset,0)));
$$;
revoke all on function public.app_kx_public_events_explorer_r316(uuid,text,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_events_explorer_r316(uuid,text,text,integer,integer) to anon,authenticated;
