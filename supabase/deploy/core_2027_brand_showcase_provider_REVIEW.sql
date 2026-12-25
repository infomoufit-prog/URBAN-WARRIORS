-- REVIEW ONLY: no production changes. Read exact provider; never calls auto-provisioning v048 or seller_entry_fix14.
BEGIN;
CREATE OR REPLACE FUNCTION public.app_kx_brand_showcase_provider_v1(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
 u uuid:=auth.uid();
 p public.perfiles_kombax_directos%ROWTYPE;
 m public.kombax_showcase_marcas%ROWTYPE;
 exact_seller boolean;
 identity_editor boolean;
 identity_admin boolean;
 capacity jsonb;
 catalog_limit integer;
 catalog_unlimited boolean;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users au WHERE au.id=u AND au.deleted_at IS NULL AND (au.banned_until IS NULL OR au.banned_until<=now()) AND NOT coalesce(au.is_anonymous,false)) THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM public.perfiles_kombax_directos d WHERE d.id=p_profile_id AND d.tipo='marca';
 -- Match verified, active workspace prerequisites; fail closed for draft, closed,
 -- unverified, suspended or moderated profiles. Draft setup stays in explicit seller entry.
 IF NOT FOUND OR p.estado IS DISTINCT FROM 'activo' OR p.verificacion_estado IS DISTINCT FROM 'verificado' OR coalesce(p.workflow_estado,'') NOT IN ('verified','limited') OR p.moderacion_estado IS DISTINCT FROM 'normal' OR NOT coalesce(public.app_kombax_puede_gestionar_perfil_v070(p_profile_id,'read'),false) THEN RAISE EXCEPTION 'KX_BRAND_SHOWCASE_DENIED' USING ERRCODE='42501'; END IF;
 IF (SELECT count(*) FROM public.kombax_showcase_marcas x WHERE x.perfil_directo_id=p_profile_id AND x.sujeto_tipo='marca')<>1 THEN RETURN NULL; END IF;
 SELECT * INTO m FROM public.kombax_showcase_marcas x WHERE x.perfil_directo_id=p_profile_id AND x.sujeto_tipo='marca';
 IF m.estado IS DISTINCT FROM 'publicada' OR m.verificada IS DISTINCT FROM true THEN RAISE EXCEPTION 'KX_BRAND_SHOWCASE_DENIED' USING ERRCODE='42501'; END IF;
 -- Explicit relationships prevent support/moderator shortcuts from becoming ordinary
 -- private Brand access. Catalog editors do not implicitly gain payment permission.
 exact_seller:=EXISTS(SELECT 1 FROM public.kombax_showcase_gestores g WHERE g.marca_id=m.id AND g.perfil_id=u AND g.activo AND g.rol IN ('responsable','editor'));
 identity_editor:=p.perfil_id=u OR EXISTS(SELECT 1 FROM public.kombax_perfil_gestores g WHERE g.perfil_directo_id=p.id AND g.perfil_id=u AND g.estado='activo' AND g.rol IN ('owner','admin','editor'));
 identity_admin:=p.perfil_id=u OR EXISTS(SELECT 1 FROM public.kombax_perfil_gestores g WHERE g.perfil_directo_id=p.id AND g.perfil_id=u AND g.estado='activo' AND g.rol IN ('owner','admin'));
 IF NOT coalesce(public.app_kombax_showcase_puede_gestionar_v045(m.id),false) OR NOT (identity_editor OR exact_seller) THEN RAISE EXCEPTION 'KX_BRAND_SHOWCASE_DENIED' USING ERRCODE='42501'; END IF;
 -- Same canonical capacity as v048 R101; never invent 30 slots for a zero or
 -- missing quota. Null means unlimited ONLY with the explicit canonical flag.
 capacity:=kombax_commercial.provider_showcase_capacity_r72(m.id);
 catalog_unlimited:=coalesce((capacity->>'unlimited')::boolean,false) AND capacity ? 'total_limit' AND capacity->'total_limit'='null'::jsonb;
 catalog_limit:=CASE WHEN catalog_unlimited THEN NULL ELSE greatest(coalesce(nullif(capacity->>'total_limit','')::integer,0),0) END;
 RETURN jsonb_build_object('id',m.id,'perfil_directo_id',m.perfil_directo_id,'sujeto_tipo',m.sujeto_tipo,'slug',m.slug,'nombre',m.nombre,'descripcion',m.descripcion,'logo_url',m.logo_url,'banner_url',m.banner_url,'web_url',m.web_url,'contacto_url',m.contacto_url,'verificada',m.verificada,'estado',m.estado,'limite_visible',catalog_limit,'catalog_unlimited',catalog_unlimited,'can_manage_commerce',(identity_admin OR exact_seller) AND coalesce(kombax_payments.can_manage_provider(u,m.id),false),'publicados',(SELECT count(*) FROM public.kombax_showcase_elementos e WHERE e.marca_id=m.id AND e.estado='publicado'));
END $$;
REVOKE ALL ON FUNCTION public.app_kx_brand_showcase_provider_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_brand_showcase_provider_v1(uuid) TO authenticated;
COMMIT;
