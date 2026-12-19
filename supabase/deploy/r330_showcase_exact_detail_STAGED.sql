-- STAGED, new functions only. Apply after catalog confirms names absent.
-- Existing app_kombax_showcase_list_v054 remains unchanged.
begin;
create function public.app_kx_public_showcase_detail_r330(p_id uuid)
returns table(id uuid,nombre text,resumen text,descripcion text,imagen_url text,precio_orientativo numeric,moneda text,marca_nombre text,categoria_nombre text,categoria_slug text)
language sql stable security definer set search_path='' as $$
 select e.id,e.nombre,e.resumen,e.descripcion,e.imagen_url,e.precio_orientativo,e.moneda,m.nombre,c.nombre,c.slug
 from public.kombax_showcase_elementos e
 join public.kombax_showcase_marcas m on m.id=e.marca_id and m.estado='publicada'
 left join public.kombax_showcase_categorias c on c.id=e.categoria_id
 where e.id=p_id and e.estado='publicado' and e.publicado_en<=now()
 and coalesce(m.sujeto_tipo,'')<>'profesional'
 and coalesce(c.slug,'') not in ('servicios','servicios-profesionales')
 and nullif(btrim(e.nombre),'') is not null
 and nullif(btrim(coalesce(nullif(btrim(e.resumen),''),e.descripcion)),'') is not null
 and coalesce(e.slug,'') not in ('urban-warriors-guantes-integrales-elite-r19-demo','urban-warriors-casco-integral-pro-r19-demo','urban-performance-whey-recovery-r19-demo')
 and coalesce(e.slug,'') !~* '(^|-)demo($|-)'
 and concat_ws(' ',e.nombre,e.resumen) !~* '(\[QA(\s+TEST)?\]|QA[-_ ]TEST|\mfictici[oa]\M|\mde demostraci[oó]n\M)'
 and not exists(select 1 from kombax_moderation.content_state cms where cms.channel='showcase' and cms.content_id=e.id and cms.state in ('hidden','deleted'));
$$;
revoke all on function public.app_kx_public_showcase_detail_r330(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_showcase_detail_r330(uuid) to anon,authenticated;

-- Authenticated detail retains the product's already-public commercial/action fields.
-- Does not read another user's saves; no private account fields and no purchase.
create function public.app_kx_showcase_account_detail_r330(p_id uuid)
returns table(id uuid,slug text,nombre text,resumen text,descripcion text,imagen_url text,galeria jsonb,precio_orientativo numeric,moneda text,visitar_url text,donde_encontrar_url text,contacto_url text,marca_id uuid,marca_nombre text,marca_verificada boolean,categoria_slug text,categoria_nombre text,cta_tipo text,cta_label text,guardado boolean,proveedor_social_id uuid,sujeto_tipo text)
language sql stable security definer set search_path='' as $$
 select e.id,e.slug,e.nombre,e.resumen,e.descripcion,e.imagen_url,e.galeria,e.precio_orientativo,e.moneda,
 e.visitar_url,e.donde_encontrar_url,e.contacto_url,m.id,m.nombre,m.verificada,c.slug,c.nombre,e.cta_tipo,e.cta_label,
 exists(select 1 from public.kombax_showcase_guardados g where g.perfil_id=auth.uid() and g.elemento_id=e.id),
 case when m.sujeto_tipo='club' then (select sp.id from public.kombax_social_perfiles sp where sp.sujeto_tipo='club' and sp.club_id=m.club_id and sp.estado='activo' limit 1)
 else (select sp.id from public.kombax_social_perfiles sp where sp.sujeto_tipo='perfil_directo' and sp.perfil_directo_id=m.perfil_directo_id and sp.estado='activo' limit 1) end,
 m.sujeto_tipo
 from public.kombax_showcase_elementos e
 join public.kombax_showcase_marcas m on m.id=e.marca_id and m.estado='publicada'
 left join public.kombax_showcase_categorias c on c.id=e.categoria_id
 where e.id=p_id and auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')<>'true'
 and exists(select 1 from public.app_kx_public_showcase_detail_r330(p_id));
$$;
revoke all on function public.app_kx_showcase_account_detail_r330(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_showcase_account_detail_r330(uuid) to authenticated;
commit;
