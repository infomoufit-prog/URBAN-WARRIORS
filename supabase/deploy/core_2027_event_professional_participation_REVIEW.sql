-- Prepared only. Participant requests use the established athlete registry;
-- coach requests are deliberately separate, never fight entries or staff/access grants.
BEGIN;
CREATE SCHEMA kx_event_professional_20235;
REVOKE ALL ON SCHEMA kx_event_professional_20235 FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_event_professional_20235.coach_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES public.kombax_eventos_publicos(id),
 profile_id uuid NOT NULL, actor_type text NOT NULL CHECK(actor_type IN ('club','federacion','profesional','marca')), declared_role text NOT NULL, social_id uuid NOT NULL REFERENCES public.kombax_social_perfiles(id),
 applicant_id uuid NOT NULL, state text NOT NULL DEFAULT 'pendiente' CHECK(state IN ('pendiente','aceptada','rechazada','retirada')),
 created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, reviewed_by uuid,
 UNIQUE(event_id,actor_type,profile_id)
);
ALTER TABLE kx_event_professional_20235.coach_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_event_professional_20235.coach_requests FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_event_professional_20235.is_open(e public.kombax_eventos_publicos)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT e.visibilidad IN ('publico','kombax') AND e.estado='inscripciones_abiertas'
 AND (e.inscripciones_abren_en IS NULL OR e.inscripciones_abren_en<=now())
 AND (e.inscripciones_cierran_en IS NULL OR e.inscripciones_cierran_en>=now())
 AND (e.fecha_fin IS NULL OR e.fecha_fin>now())
 AND NOT EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions x WHERE x.event_id=e.id)
$$;
REVOKE ALL ON FUNCTION kx_event_professional_20235.is_open(public.kombax_eventos_publicos) FROM PUBLIC,anon,authenticated,service_role;
-- Resolve exact identity, never infer authority from a profile name.
CREATE FUNCTION kx_event_professional_20235.actor_social(a uuid,t text,p uuid)
RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT s.id FROM public.kombax_social_perfiles s WHERE s.visible AND s.estado='activo'
 AND ((t='club' AND s.sujeto_tipo='club' AND s.club_id=p
 AND EXISTS(SELECT 1 FROM public.clubes c JOIN public.miembros_club m ON m.club_id=c.id WHERE c.id=p AND c.activo AND m.perfil_id=a AND m.activo AND (m.rol IN ('direccion','secretaria','comunicacion') OR coalesce(m.coordinacion,false))))
 OR (t IN ('federacion','competidor','profesional','marca') AND s.sujeto_tipo='perfil_directo' AND s.perfil_directo_id=p
 AND EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=p AND d.perfil_id=a AND d.tipo=t AND d.estado='activo')))
 ORDER BY s.id LIMIT 1
$$;
CREATE FUNCTION kx_event_professional_20235.roles(t text,p uuid)
RETURNS text[] LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE t WHEN 'club' THEN ARRAY['club'] WHEN 'federacion' THEN ARRAY['federacion'] WHEN 'marca' THEN ARRAY['patrocinador'] WHEN 'competidor' THEN ARRAY['competidor']
 WHEN 'profesional' THEN ARRAY(SELECT DISTINCT x FROM (
 SELECT especialidad_principal x FROM public.kombax_profesional_perfiles_v196 WHERE perfil_directo_id=p
 UNION SELECT especialidad_codigo FROM public.kombax_profesional_especialidades_secundarias_v196 WHERE perfil_directo_id=p
 ) z WHERE x IN ('entrenador','representante_manager','medico_sanitario','arbitro_juez') ORDER BY x)
 ELSE ARRAY[]::text[] END
$$;
REVOKE ALL ON FUNCTION kx_event_professional_20235.actor_social(uuid,text,uuid),kx_event_professional_20235.roles(text,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.app_kx_event_professional_participation_20235(p_event uuid,p_profile uuid,p_action text,p_role text DEFAULT NULL,p_request uuid DEFAULT NULL,p_decision text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); ev public.kombax_eventos_publicos; d public.perfiles_kombax_directos; sp public.kombax_social_perfiles;
 roles text[]; selected_role text; athlete public.kombax_evento_participantes_publicos; coach kx_event_professional_20235.coach_requests; result jsonb;
BEGIN
 IF a IS NULL OR NOT coalesce(kx_event_publication_private.session_live(),false) THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO ev FROM public.kombax_eventos_publicos WHERE id=p_event;
 IF ev.id IS NULL THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action IN ('organizer_list','organizer_review') THEN
   IF p_role NOT IN ('club','perfil_directo') OR p_role IS DISTINCT FROM ev.creador_tipo
    OR p_profile IS DISTINCT FROM (CASE WHEN p_role='club' THEN ev.creador_club_id ELSE ev.creador_perfil_directo_id END)
    OR NOT coalesce(kx_event_work_r321.eligible_creator_20233(ev.id,a,p_role,p_profile),false)
    OR NOT coalesce(public.app_kombax_evento_puede_gestionar_v160(ev.id),false) THEN
      RAISE EXCEPTION 'EVENT_PARTICIPATION_DENIED' USING ERRCODE='42501';
   END IF;
   IF p_action='organizer_review' THEN
      IF p_decision NOT IN ('aceptada','rechazada') OR p_request IS NULL THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_INVALID'; END IF;
      SELECT * INTO coach FROM kx_event_professional_20235.coach_requests WHERE event_id=p_event AND id=p_request FOR UPDATE;
      IF coach.id IS NULL OR coach.state<>'pendiente' THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_CHANGED'; END IF;
      IF p_decision='aceptada' AND (ev.estado IN ('cancelado','finalizado') OR ev.fecha_fin<=now() OR EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions x WHERE x.event_id=ev.id)
          OR NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=coach.applicant_id AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false) AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<=now()))
          OR kx_event_professional_20235.actor_social(coach.applicant_id,coach.actor_type,coach.profile_id) IS DISTINCT FROM coach.social_id OR NOT (coach.declared_role=ANY(kx_event_professional_20235.roles(coach.actor_type,coach.profile_id)))) THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_CHANGED'; END IF;
      UPDATE kx_event_professional_20235.coach_requests SET state=p_decision,reviewed_by=a,reviewed_at=now() WHERE id=coach.id;
   END IF;
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',s.nombre_publico,'state',r.state,'declared_role',r.declared_role) ORDER BY r.created_at DESC),'[]'::jsonb) INTO result
     FROM (SELECT * FROM kx_event_professional_20235.coach_requests WHERE event_id=p_event ORDER BY created_at DESC LIMIT 100) r
     JOIN public.kombax_social_perfiles s ON s.id=r.social_id;
   RETURN jsonb_build_object('event_id',p_event,'requests',result);
 END IF;
 IF p_action NOT IN ('mine','request','withdraw') OR p_role NOT IN ('competidor','profesional','club','federacion','marca') THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_INVALID'; END IF;
 SELECT * INTO sp FROM public.kombax_social_perfiles WHERE id=kx_event_professional_20235.actor_social(a,p_role,p_profile);
 IF sp.id IS NULL OR NOT coalesce(public.app_kombax_eventos_puede_actuar_social_v160(sp.id),false) THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_DENIED' USING ERRCODE='42501'; END IF;
 roles:=kx_event_professional_20235.roles(p_role,p_profile);
 IF cardinality(roles)=0 THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_ROLE_REQUIRED'; END IF;
 IF ev.visibilidad NOT IN ('publico','kombax') OR ev.publicado_en IS NULL OR ev.publicado_en>now() OR public.app_kombax_event_visibility_mode_v236(ev.id) NOT IN ('public','kombax') OR NOT coalesce(public.app_kombax_event_can_view_v236(ev.id),false) THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action='request' AND NOT coalesce(kx_event_professional_20235.is_open(ev),false) THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_CLOSED'; END IF;
 IF p_role='competidor' THEN
   -- Serialize with same identity requests; unique constraint also denies legacy concurrency.
   PERFORM pg_advisory_xact_lock(hashtextextended('event-self:'||p_event::text||':'||sp.id::text,0));
   SELECT * INTO athlete FROM public.kombax_evento_participantes_publicos WHERE evento_id=p_event AND competidor_social_profile_id=sp.id AND estado_inscripcion<>'retirada' LIMIT 1;
   IF p_action='request' AND athlete.id IS NULL THEN
     INSERT INTO public.kombax_evento_participantes_publicos(evento_id,origen,competidor_social_profile_id,presentado_por_social_profile_id,nombre_publico,estado_inscripcion,visible_publico,creado_por)
     VALUES(p_event,'kombax',sp.id,sp.id,sp.nombre_publico,'pendiente',true,a) ON CONFLICT DO NOTHING RETURNING * INTO athlete;
     IF athlete.id IS NULL THEN SELECT * INTO athlete FROM public.kombax_evento_participantes_publicos WHERE evento_id=p_event AND competidor_social_profile_id=sp.id AND estado_inscripcion<>'retirada' LIMIT 1; END IF;
   END IF;
   IF p_action='withdraw' THEN
     IF athlete.id IS NULL OR athlete.estado_inscripcion<>'pendiente' OR athlete.presentado_por_social_profile_id IS DISTINCT FROM sp.id THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_CHANGED'; END IF;
     UPDATE public.kombax_evento_participantes_publicos SET estado_inscripcion='retirada',actualizado_en=now() WHERE id=athlete.id AND estado_inscripcion='pendiente' RETURNING * INTO athlete;
     IF athlete.id IS NULL THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_CHANGED'; END IF;
   END IF;
   RETURN jsonb_build_object('event_id',p_event,'profile_id',p_profile,'role',p_role,'state',coalesce(athlete.estado_inscripcion,'none'),'can_request',coalesce(kx_event_professional_20235.is_open(ev),false));
 END IF;
 IF p_action='request' THEN
   selected_role:=coalesce(p_decision,CASE WHEN cardinality(roles)=1 THEN roles[1] END);
   IF selected_role IS NULL OR NOT (selected_role=ANY(roles)) THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_ROLE_REQUIRED'; END IF;
   INSERT INTO kx_event_professional_20235.coach_requests(event_id,profile_id,actor_type,declared_role,social_id,applicant_id)
    VALUES(p_event,p_profile,p_role,selected_role,sp.id,a) ON CONFLICT(event_id,actor_type,profile_id) DO NOTHING;
 END IF;
 SELECT * INTO coach FROM kx_event_professional_20235.coach_requests WHERE event_id=p_event AND actor_type=p_role AND profile_id=p_profile;
 IF p_action='withdraw' THEN
   IF coach.id IS NULL OR coach.state<>'pendiente' THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_CHANGED'; END IF;
   UPDATE kx_event_professional_20235.coach_requests SET state='retirada',reviewed_at=now(),reviewed_by=a WHERE id=coach.id AND state='pendiente' RETURNING * INTO coach;
   IF coach.id IS NULL THEN RAISE EXCEPTION 'EVENT_PARTICIPATION_CHANGED'; END IF;
 END IF;
 RETURN jsonb_build_object('event_id',p_event,'profile_id',p_profile,'role',p_role,'state',coalesce(coach.state,'none'),'roles',to_jsonb(roles),'declared_role',coach.declared_role,'can_request',coalesce(kx_event_professional_20235.is_open(ev),false));
END $$;
REVOKE ALL ON FUNCTION public.app_kx_event_professional_participation_20235(uuid,uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_professional_participation_20235(uuid,uuid,text,text,uuid,text) TO authenticated;
-- Keep club/federation registration paths and organizer operations; external
-- personal professionals must use the private declared-role request instead.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.app_kombax_eventos_actor_puede_participar_v161(uuid,uuid)') AND md5(prosrc)='648a822c23b1ec972d1f328fe97adfaf') THEN RAISE EXCEPTION 'EVENT_LEGACY_PARTICIPATION_CONTRACT_CHANGED'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.app_kombax_eventos_actor_puede_participar_v161(p_evento_id uuid,p_social_profile_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_tipo text; v_evt public.kombax_eventos_publicos;
BEGIN
 IF auth.uid() IS NULL OR p_evento_id IS NULL OR p_social_profile_id IS NULL THEN RETURN false; END IF;
 IF NOT public.app_kombax_eventos_puede_actuar_social_v160(p_social_profile_id) THEN RETURN false; END IF;
 SELECT public.app_kombax_social_tipo_v051(sp.id) INTO v_tipo FROM public.kombax_social_perfiles sp WHERE sp.id=p_social_profile_id AND sp.visible AND sp.estado='activo';
 IF v_tipo NOT IN ('club','federacion','profesional','competidor') OR v_tipo IS NULL THEN RETURN false; END IF;
 SELECT * INTO v_evt FROM public.kombax_eventos_publicos WHERE id=p_evento_id;
 IF v_evt.id IS NULL THEN RETURN false; END IF;
 IF public.app_kombax_evento_puede_gestionar_v160(p_evento_id) THEN RETURN true; END IF;
 IF v_tipo='profesional' THEN RETURN false; END IF;
 IF v_evt.estado<>'inscripciones_abiertas' THEN RETURN false; END IF;
 RETURN v_evt.visibilidad IN ('publico','kombax') AND coalesce(public.app_kombax_event_can_view_v236(v_evt.id),false);
END $$;
COMMIT;
