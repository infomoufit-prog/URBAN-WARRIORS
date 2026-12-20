-- Previous public explorer definitions. Restore only after reviewing current production state. No content rows affected.
CREATE OR REPLACE FUNCTION public.app_kx_public_events_explorer_r316(p_id uuid DEFAULT NULL::uuid, p_query text DEFAULT ''::text, p_type text DEFAULT ''::text, p_limit integer DEFAULT 18, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, name text, kind text, city text, start_at timestamp with time zone, end_at timestamp with time zone, status text, summary text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select e.id,e.nombre,e.tipo,e.municipio,e.fecha_inicio,e.fecha_fin,e.estado,e.resumen from public.kombax_eventos_publicos e where exists(select 1 from kx_public_explorer_r316.modes m where m.kind='events' and m.enabled) and e.visibilidad='publico' and e.publicado_en<=now() and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo') and e.fecha_inicio>=now() and (p_id is null or e.id=p_id) and (coalesce(p_type,'')='' or e.tipo=p_type) and (coalesce(p_query,'')='' or position(lower(left(p_query,100)) in lower(concat_ws(' ',e.nombre,e.municipio,e.tipo)))>0) order by e.fecha_inicio,e.id limit least(24,greatest(1,coalesce(p_limit,18))) offset least(1000,greatest(0,coalesce(p_offset,0)));
$function$;

CREATE OR REPLACE FUNCTION public.app_kx_public_media_lookup_r316(p_id uuid)
 RETURNS TABLE(media_key text, kind text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select e.media_key,e.kind from kx_public_explorer_r316.editorial e where e.id=p_id and exists(select 1 from kx_public_explorer_r316.modes m where m.kind='social' and m.enabled) and e.explicit_public and e.approved and e.adult_safe_no_personal_data and e.published_at<=now() and e.withdrawn_at is null;
$function$;

CREATE OR REPLACE FUNCTION public.app_kx_public_social_explorer_r316(p_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 18, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, title text, caption text, kind text, published_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select e.id,e.title,e.caption,e.kind,e.published_at from kx_public_explorer_r316.editorial e where exists(select 1 from kx_public_explorer_r316.modes m where m.kind='social' and m.enabled) and e.explicit_public and e.approved and e.adult_safe_no_personal_data and e.published_at<=now() and e.withdrawn_at is null and (p_id is null or e.id=p_id) order by e.published_at desc,e.id limit least(24,greatest(1,coalesce(p_limit,18))) offset least(1000,greatest(0,coalesce(p_offset,0)));
$function$;
-- To close public modes without deleting data:
-- update kx_public_explorer_r316.modes set enabled=false where kind in ('social','events');
