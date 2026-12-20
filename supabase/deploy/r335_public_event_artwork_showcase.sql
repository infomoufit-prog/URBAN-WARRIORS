-- R335: public event artwork and published, non-demo product previews. No private data mutation.
CREATE OR REPLACE FUNCTION public.app_kx_public_showcase_detail_r330(p_id uuid)
 RETURNS TABLE(id uuid, nombre text, resumen text, descripcion text, imagen_url text, precio_orientativo numeric, moneda text, marca_nombre text, categoria_nombre text, categoria_slug text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select e.id,e.nombre,e.resumen,e.descripcion,e.imagen_url,e.precio_orientativo,e.moneda,m.nombre,c.nombre,c.slug
 from public.kombax_showcase_elementos e
 join public.kombax_showcase_marcas m on m.id=e.marca_id and m.estado='publicada'
 left join public.kombax_showcase_categorias c on c.id=e.categoria_id
 where e.id=p_id and e.estado='publicado' and e.publicado_en<=now()
 and coalesce(m.sujeto_tipo,'')<>'profesional'
 and coalesce(c.slug,'') not in ('servicios','servicios-profesionales')
 and nullif(btrim(e.nombre),'') is not null
 -- A published catalog item can be displayed without a description if it has an image or price.
 and (nullif(btrim(coalesce(nullif(btrim(e.resumen),''),e.descripcion)),'') is not null or nullif(btrim(e.imagen_url),'') is not null or e.precio_orientativo is not null)
 and coalesce(e.slug,'') not in ('urban-warriors-guantes-integrales-elite-r19-demo','urban-warriors-casco-integral-pro-r19-demo','urban-performance-whey-recovery-r19-demo')
 and coalesce(e.slug,'') !~* '(^|-)demo($|-)'
 and concat_ws(' ',e.nombre,e.resumen) !~* '(\[QA(\s+TEST)?\]|QA[-_ ]TEST|\mfictici[oa]\M|\mde demostraci[oó]n\M)'
 and not exists(select 1 from kombax_moderation.content_state cms where cms.channel='showcase' and cms.content_id=e.id and cms.state in ('hidden','deleted'));
$function$;

create or replace function public.app_kx_public_event_assets_r335(p_ids uuid[])
returns table(id uuid,poster_url text,banner_url text,description text,venue text,organizer text)
language sql stable security definer set search_path='' as $$
 select e.id,e.cartel_url,e.banner_url,e.descripcion,e.lugar_nombre,e.organizador_nombre
 from public.kombax_eventos_publicos e
 where e.id=any(p_ids) and cardinality(p_ids)<=24
 and exists(select 1 from public.app_kx_public_events_explorer_r316(e.id,'','',1,0));
$$;
revoke all on function public.app_kx_public_event_assets_r335(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_event_assets_r335(uuid[]) to anon,authenticated;
