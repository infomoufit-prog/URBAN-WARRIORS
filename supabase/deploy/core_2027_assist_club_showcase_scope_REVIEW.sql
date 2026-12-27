-- REVIEW ONLY: read existing exact club provider. No provisioning, no mutations or commerce activation.
BEGIN;
CREATE FUNCTION public.app_kx_assist_club_showcase_provider_v1(p_club_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); m public.kombax_showcase_marcas%ROWTYPE;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND NOT coalesce(a.is_anonymous,false)) THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.clubes c JOIN public.miembros_club mc ON mc.club_id=c.id WHERE c.id=p_club_id AND c.activo AND mc.perfil_id=u AND mc.activo AND (mc.rol IN ('direccion','secretaria','comunicacion') OR mc.coordinacion IS TRUE)) THEN RAISE EXCEPTION 'KX_ASSIST_CLUB_SHOWCASE_DENIED' USING ERRCODE='42501'; END IF;
 IF NOT (coalesce(kombax_commercial.active_plan_r64('club',p_club_id),'') IN ('club','premium','enterprise','club_saas','club_pro') OR EXISTS(SELECT 1 FROM public.kombax_solicitudes_alta a WHERE a.club_id=p_club_id AND a.tipo='club' AND a.estado='verified')) THEN RAISE EXCEPTION 'KX_ASSIST_CLUB_SHOWCASE_DENIED' USING ERRCODE='42501'; END IF;
 IF (SELECT count(*) FROM public.kombax_showcase_marcas x WHERE x.club_id=p_club_id AND x.sujeto_tipo='club' AND x.perfil_directo_id IS NULL)<>1 THEN RETURN NULL; END IF;
 SELECT * INTO m FROM public.kombax_showcase_marcas x WHERE x.club_id=p_club_id AND x.sujeto_tipo='club' AND x.perfil_directo_id IS NULL;
 IF m.estado IS DISTINCT FROM 'publicada' OR m.verificada IS DISTINCT FROM true OR NOT coalesce(public.app_kombax_showcase_puede_gestionar_v045(m.id),false) THEN RAISE EXCEPTION 'KX_ASSIST_CLUB_SHOWCASE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',m.id,'club_id',p_club_id,'sujeto_tipo','club','nombre',m.nombre,'verificada',m.verificada,'estado',m.estado);
END $$;
REVOKE ALL ON FUNCTION public.app_kx_assist_club_showcase_provider_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_assist_club_showcase_provider_v1(uuid) TO authenticated;
COMMIT;
