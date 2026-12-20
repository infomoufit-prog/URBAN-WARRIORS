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
 select e.id,case when e.cartel_url ~ '^(\./|/)?assets/demo-events/(noche-impacto-barcelona|urban-warriors-jiujitsu-interclub|urban-warriors-muay-thai-seminar)/(poster|banner)\.webp$' or e.cartel_url ~ '^https://poggsobhtutbuagjiydc\.supabase\.co/storage/v1/object/public/(kombax-public-media|club-public-media)/[^?#]+$' then e.cartel_url else null end,case when e.banner_url ~ '^(\./|/)?assets/demo-events/(noche-impacto-barcelona|urban-warriors-jiujitsu-interclub|urban-warriors-muay-thai-seminar)/(poster|banner)\.webp$' or e.banner_url ~ '^https://poggsobhtutbuagjiydc\.supabase\.co/storage/v1/object/public/(kombax-public-media|club-public-media)/[^?#]+$' then e.banner_url else null end,e.descripcion,e.lugar_nombre,e.organizador_nombre
 from public.kombax_eventos_publicos e
 where e.id=any(p_ids) and cardinality(p_ids)<=24
 and exists(select 1 from public.app_kx_public_events_explorer_r316(e.id,'','',1,0));
$$;
revoke all on function public.app_kx_public_event_assets_r335(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_event_assets_r335(uuid[]) to anon,authenticated;

-- Minimal guest list; share the exact eligibility predicate with product detail.
-- Cursor ordering does not depend on paid promotions, so pagination cannot skip older promoted records.
create or replace function public.app_kx_public_showcase_list_r335(p_query text default '',p_categoria text default null,p_cursor timestamptz default null,p_cursor_id uuid default null,p_limit integer default 24)
returns table(id uuid,slug text,nombre text,resumen text,descripcion text,imagen_url text,precio_orientativo numeric,moneda text,marca_nombre text,categoria_nombre text,categoria_slug text,publicado_en timestamptz)
language sql stable security definer set search_path='' as $$
 select d.id,e.slug,d.nombre,d.resumen,d.descripcion,d.imagen_url,d.precio_orientativo,d.moneda,d.marca_nombre,d.categoria_nombre,d.categoria_slug,e.publicado_en
 from public.kombax_showcase_elementos e
 cross join lateral public.app_kx_public_showcase_detail_r330(e.id) d
 where e.estado='publicado' and e.publicado_en<=now()
 and (coalesce(btrim(p_query),'')='' or position(lower(left(btrim(p_query),100)) in lower(concat_ws(' ',d.nombre,d.resumen,d.descripcion,d.marca_nombre)))>0)
 and (coalesce(p_categoria,'')='' or d.categoria_slug=p_categoria)
 and (p_cursor is null or e.publicado_en<p_cursor or (e.publicado_en=p_cursor and e.id<p_cursor_id))
 order by e.publicado_en desc,e.id desc limit least(24,greatest(1,coalesce(p_limit,24)));
$$;
revoke all on function public.app_kx_public_showcase_list_r335(text,text,timestamptz,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_showcase_list_r335(text,text,timestamptz,uuid,integer) to anon,authenticated;
