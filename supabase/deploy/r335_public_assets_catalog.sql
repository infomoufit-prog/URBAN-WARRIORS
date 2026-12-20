-- Additive read-only guest projection. Existing checkout and account detail policies are unchanged.
create function public.app_kx_public_event_visuals_r335(p_id uuid default null,p_query text default '',p_type text default '',p_limit integer default 18,p_offset integer default 0)
returns table(id uuid,name text,kind text,city text,start_at timestamptz,end_at timestamptz,status text,summary text,poster_url text,banner_url text,description text,venue text)
language sql stable security definer set search_path='' as $$
 select r.id,r.name,r.kind,r.city,r.start_at,r.end_at,r.status,r.summary,case when e.cartel_url ~* '^(\./|/)?assets/demo-events/(noche-impacto-barcelona|urban-warriors-jiujitsu-interclub|urban-warriors-muay-thai-seminar)/(poster|banner)\.webp$' or e.cartel_url ~* '^https://poggsobhtutbuagjiydc\.supabase\.co/storage/v1/object/public/(kombax-public-media|club-public-media)/[a-z0-9/_.-]+\.(webp|png|jpe?g)$' then e.cartel_url else null end,case when e.banner_url ~* '^(\./|/)?assets/demo-events/(noche-impacto-barcelona|urban-warriors-jiujitsu-interclub|urban-warriors-muay-thai-seminar)/(poster|banner)\.webp$' or e.banner_url ~* '^https://poggsobhtutbuagjiydc\.supabase\.co/storage/v1/object/public/(kombax-public-media|club-public-media)/[a-z0-9/_.-]+\.(webp|png|jpe?g)$' then e.banner_url else null end,e.descripcion,e.lugar_nombre
 from public.app_kx_public_events_explorer_r316(p_id,p_query,p_type,p_limit,p_offset) r
 join public.kombax_eventos_publicos e on e.id=r.id
$$;
revoke all on function public.app_kx_public_event_visuals_r335(uuid,text,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_event_visuals_r335(uuid,text,text,integer,integer) to anon,authenticated;

-- Published non-commercial demonstration products can be browsed with a visible demo label.
-- QA, withdrawn, hidden, draft, future and service records remain excluded.
create function public.app_kx_public_showcase_browse_r335(p_id uuid default null,p_query text default '',p_categoria text default null,p_cursor timestamptz default null,p_cursor_id uuid default null,p_limit integer default 24)
returns table(id uuid,slug text,nombre text,resumen text,descripcion text,imagen_url text,precio_orientativo numeric,moneda text,marca_nombre text,categoria_nombre text,categoria_slug text,sujeto_tipo text,publicado_en timestamptz,demo boolean,can_continue boolean)
language sql stable security definer set search_path='' as $$
 select e.id,e.slug,e.nombre,e.resumen,e.descripcion,case when e.imagen_url ~* '^https://poggsobhtutbuagjiydc\.supabase\.co/storage/v1/object/public/(kombax-public-media|club-public-media)/[a-z0-9/_.-]+\.(webp|png|jpe?g)$' or e.imagen_url ~* '^https://[a-z0-9.-]+/[^?#@]+\.(webp|png|jpe?g)$' and e.imagen_url !~* '/storage/v1/object/(sign|authenticated)/' then e.imagen_url else null end,e.precio_orientativo,e.moneda,m.nombre,c.nombre,c.slug,m.sujeto_tipo,e.publicado_en,d.is_demo,
 (not d.is_demo and exists(select 1 from public.app_kx_public_showcase_detail_r330(e.id)))
 from public.kombax_showcase_elementos e
 join public.kombax_showcase_marcas m on m.id=e.marca_id and m.estado='publicada'
 left join public.kombax_showcase_categorias c on c.id=e.categoria_id
 cross join lateral (select concat_ws(' ',e.slug,e.nombre,m.nombre) ~* '(^|[^[:alnum:]])demo($|[^[:alnum:]])' or concat_ws(' ',e.nombre,e.resumen) ~* '(\mfictici[oa]\M|\mde demostraci[oó]n\M)' as is_demo) d
 where e.estado='publicado' and e.publicado_en<=now()
 and nullif(btrim(e.nombre),'') is not null
 and coalesce(m.sujeto_tipo,'')<>'profesional'
 and coalesce(c.slug,'') not in ('servicios','servicios-profesionales')
 and coalesce(e.safety_status,'')='allowed'
 and (not d.is_demo or not coalesce(e.commerce_enabled,false))
 and concat_ws(' ',e.slug,e.nombre,e.resumen,m.nombre) !~* '(\[QA(\s+TEST)?\]|QA[-_ ]TEST)'
 and not exists(select 1 from kombax_moderation.content_state cms where cms.channel='showcase' and cms.content_id=e.id and cms.state in ('hidden','deleted'))
 and (p_id is null or e.id=p_id)
 and (coalesce(p_query,'')='' or position(lower(left(p_query,100)) in lower(concat_ws(' ',e.nombre,e.resumen,m.nombre)))>0)
 and (p_categoria is null or c.slug=p_categoria)
 and (p_cursor is null or (e.publicado_en,e.id)<(p_cursor,p_cursor_id))
 order by e.publicado_en desc,e.id desc limit least(24,greatest(1,coalesce(p_limit,24)))
$$;
revoke all on function public.app_kx_public_showcase_browse_r335(uuid,text,text,timestamptz,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_showcase_browse_r335(uuid,text,text,timestamptz,uuid,integer) to anon,authenticated;
