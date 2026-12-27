CREATE OR REPLACE FUNCTION public.app_kx_public_showcase_browse_r335(p_id uuid DEFAULT NULL::uuid, p_query text DEFAULT ''::text, p_categoria text DEFAULT NULL::text, p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 24)
 RETURNS TABLE(id uuid, slug text, nombre text, resumen text, descripcion text, imagen_url text, precio_orientativo numeric, moneda text, marca_nombre text, categoria_nombre text, categoria_slug text, sujeto_tipo text, publicado_en timestamp with time zone, demo boolean, can_continue boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
