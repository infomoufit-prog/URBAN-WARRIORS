-- REVIEW after core_2027_federation_event_transfer_REVIEW.sql.
-- Live R261 read body fingerprint verified separately: bbf2686e9a72bb4c04ebe622c59c6fdf.
-- No legacy writer or publication function is replaced (live writer differs from archive).
-- Existing legitimate own-club event manager can read their own exact confirmed
-- rows. No external organizer receives private participants, ages, weight,
-- licenses or member IDs through this old institutional share mechanism.
BEGIN;
DO $guard$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.app_kombax_event_connection_participants_v261(uuid)'::regprocedure)
 IS DISTINCT FROM 'bbf2686e9a72bb4c04ebe622c59c6fdf' THEN
   RAISE EXCEPTION 'KX_EVENT_LEGACY_PARTICIPANT_READ_SCHEMA_DRIFT';
 END IF;
END $guard$;
CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private.legacy_participants(p_connection_id uuid,p_event_id uuid,p_side text,p_actor_type text,p_actor_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $s$
DECLARE
 v_c public.kombax_event_connections_v220%ROWTYPE;e public.kombax_eventos_publicos%ROWTYPE;
 d public.perfiles_kombax_directos%ROWTYPE;
 own_club boolean:=false;organizer boolean:=false;available boolean:=false;chosen_own boolean:=false;
 total integer:=0;rows jsonb:='[]';withheld boolean:=true;
BEGIN
 IF NOT kx_fed_event_transfer_private.active_account(auth.uid()) THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501';END IF;
 SELECT * INTO v_c FROM public.kombax_event_connections_v220 c WHERE c.id=p_connection_id;
 IF v_c.id IS NULL THEN RAISE EXCEPTION 'KOMBAX_CONNECTION_NOT_FOUND' USING ERRCODE='42501';END IF;
 SELECT * INTO e FROM public.kombax_eventos_publicos x WHERE x.id=v_c.public_event_id;
 own_club:=EXISTS(SELECT 1 FROM public.clubes c WHERE c.id=v_c.owner_club_id AND c.activo)
 AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=v_c.owner_club_id AND m.perfil_id=auth.uid() AND m.activo AND (m.rol::text IN('direccion','secretaria','monitor') OR coalesce(m.coordinacion,false)))
 AND coalesce(public.app_puede_gestionar_eventos_v033(v_c.owner_club_id),false);
 organizer:=e.id IS NOT NULL AND coalesce(public.app_kombax_evento_puede_gestionar_v160(e.id),false);
 IF p_side='legacy' THEN
   -- The historical signature has no active-workspace information. Do not
   -- assume an actor with two roles intended to open private club details.
   chosen_own:=own_club AND NOT organizer;
   IF NOT (own_club OR organizer) THEN RAISE EXCEPTION 'KOMBAX_CONNECTION_PERMISSION_REQUIRED' USING ERRCODE='42501';END IF;
 ELSE
   IF p_event_id IS DISTINCT FROM v_c.public_event_id OR p_actor_id IS NULL OR p_actor_type IS NULL OR p_actor_type NOT IN('club','perfil_directo') OR p_side IS NULL OR p_side NOT IN('club','organizer') THEN RAISE EXCEPTION 'KOMBAX_CONNECTION_SCOPE_REQUIRED' USING ERRCODE='42501';END IF;
   IF p_side='club' THEN
     IF NOT own_club OR p_actor_type<>'club' OR p_actor_id IS DISTINCT FROM v_c.owner_club_id THEN RAISE EXCEPTION 'KOMBAX_CONNECTION_PERMISSION_REQUIRED' USING ERRCODE='42501';END IF;
     chosen_own:=true;
   ELSE
     IF NOT organizer OR NOT coalesce(public.app_kombax_eventos_sujeto_puede_organizar_v160(p_actor_type,p_actor_id),false)
     OR NOT coalesce(((e.creador_tipo=p_actor_type AND (CASE WHEN p_actor_type='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END)=p_actor_id)
       OR EXISTS(SELECT 1 FROM public.kombax_evento_entidades ee CROSS JOIN LATERAL public.app_kombax_eventos_social_subject_v160(ee.social_profile_id) ss
          WHERE ee.evento_id=e.id AND ee.estado='aceptada' AND ee.puede_gestionar AND ss.sujeto_tipo=p_actor_type AND ss.sujeto_id=p_actor_id AND public.app_kombax_eventos_puede_actuar_social_v160(ee.social_profile_id))),false) THEN RAISE EXCEPTION 'KOMBAX_CONNECTION_PERMISSION_REQUIRED' USING ERRCODE='42501';END IF;
     chosen_own:=false;
   END IF;
 END IF;
 available:=v_c.authorization_status='approved' AND v_c.status='connected' AND v_c.authorized_by IS NOT NULL AND v_c.authorized_at IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.clubes c WHERE c.id=v_c.owner_club_id AND c.activo)
 AND EXISTS(SELECT 1 FROM public.eventos_competicion ce WHERE ce.id=v_c.internal_event_id AND ce.club_id=v_c.owner_club_id AND ce.estado IN('abierto','cerrado','finalizado') AND ce.ciclo_estado='activo')
 AND e.estado IN('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado')
 AND NOT EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions a WHERE a.event_id=e.id);
 -- A federation organizer additionally needs the current principal's authority
 -- and explicit current institutional consent. Affiliation alone is insufficient.
 IF NOT chosen_own AND organizer AND e.creador_tipo='perfil_directo' THEN
   SELECT * INTO d FROM public.perfiles_kombax_directos WHERE id=e.creador_perfil_directo_id;
   IF d.id IS NULL OR d.estado<>'activo' OR d.moderacion_estado<>'normal' THEN available:=false;
   ELSIF d.tipo='federacion' THEN
     available:=available AND d.perfil_id=auth.uid() AND (p_side='legacy' OR (p_actor_type='perfil_directo' AND p_actor_id=d.id)) AND kx_fed_event_transfer_private.organizer_eligible(d.id)
      AND EXISTS(SELECT 1 FROM public.kombax_federation_club_relationships_v200 r
        JOIN kx_fed_aff_private.terms t ON t.relationship_id=r.id AND t.club_id=r.club_id AND t.federation_profile_id=r.federation_profile_id AND t.ended_at IS NULL AND current_date BETWEEN t.valid_from AND t.valid_until
        JOIN kx_fed_coord_private.links l ON l.relationship_id=r.id AND l.relationship_version=r.updated_at AND l.federation_enabled AND l.club_enabled
        WHERE r.club_id=v_c.owner_club_id AND r.federation_profile_id=d.id AND r.status='active');
   END IF;
 END IF;
 IF coalesce(available,false) THEN
   SELECT count(*)::integer INTO total FROM public.kombax_event_connection_participant_shares_v261 s
    JOIN public.evento_participantes ep ON ep.id=s.internal_participant_id AND ep.evento_id=v_c.internal_event_id AND ep.club_id=v_c.owner_club_id AND ep.estado='confirmado'
    WHERE s.connection_id=v_c.id;
   IF chosen_own THEN
     -- Preserve the club's own authorized event-management fields. An unrelated
     -- license must never be reached via a stale or forged share reference.
     SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
       'share_id',s.internal_participant_id,'internal_participant_id',ep.id,'socio_id',ep.socio_id,
       'name',trim(concat_ws(' ',ep.nombre,ep.apellidos)),'club_name',coalesce(nullif(ep.club_origen,''),cl.nombre),
       'discipline',ep.disciplina_texto,'category',ep.categoria_texto,'event_weight_kg',ep.peso,'grade',ep.grado_texto,'age',ep.edad,
       'registration_status',ep.estado,
       'license',CASE WHEN l.id IS NULL THEN NULL ELSE jsonb_build_object(
        'id',l.id,'number',l.license_number,'discipline',l.discipline,'category',l.category,'season',l.season,'status',l.status,
        'verification_status',l.verification_status,'valid_from',l.valid_from,'expires_at',l.expires_at) END,
       'shared_at',s.shared_at,'updated_at',s.updated_at
     )) ORDER BY ep.nombre,ep.apellidos,ep.id),'[]'::jsonb) INTO rows
     FROM public.kombax_event_connection_participant_shares_v261 s
     JOIN public.evento_participantes ep ON ep.id=s.internal_participant_id AND ep.evento_id=v_c.internal_event_id AND ep.club_id=v_c.owner_club_id AND ep.estado='confirmado'
     JOIN public.clubes cl ON cl.id=v_c.owner_club_id
     LEFT JOIN public.kombax_federation_licenses_v200 l ON l.id=s.license_id AND l.club_id=v_c.owner_club_id AND l.holder_club_member_id=ep.socio_id AND l.status='active' AND l.verification_status='verified'
     WHERE s.connection_id=v_c.id;
     withheld:=false;
   END IF;
 END IF;
 RETURN jsonb_build_object('connection_id',v_c.id,'authorization_status',v_c.authorization_status,'status',v_c.status,
 'visibility',CASE WHEN chosen_own THEN 'own' ELSE 'aggregate' END,'total',total,'withheld',withheld,'participants',rows);
END $s$;
REVOKE ALL ON FUNCTION kx_fed_event_transfer_private.legacy_participants(uuid,uuid,text,text,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.app_kombax_event_connection_participants_v261(p_connection_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $s$
 SELECT kx_fed_event_transfer_private.legacy_participants(p_connection_id,NULL,'legacy',NULL,NULL)
$s$;
CREATE OR REPLACE FUNCTION public.app_kx_event_connection_participants_scoped_v1(p_connection_id uuid,p_event_id uuid,p_side text,p_actor_type text,p_actor_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $s$
BEGIN
 IF p_side IS NULL OR p_side NOT IN('club','organizer') THEN RAISE EXCEPTION 'KOMBAX_CONNECTION_SCOPE_REQUIRED' USING ERRCODE='42501';END IF;
 RETURN kx_fed_event_transfer_private.legacy_participants(p_connection_id,p_event_id,p_side,p_actor_type,p_actor_id);
END $s$;
REVOKE ALL ON FUNCTION public.app_kombax_event_connection_participants_v261(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kombax_event_connection_participants_v261(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.app_kx_event_connection_participants_scoped_v1(uuid,uuid,text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_event_connection_participants_scoped_v1(uuid,uuid,text,text,uuid) TO authenticated;
COMMENT ON FUNCTION public.app_kx_event_connection_participants_scoped_v1(uuid,uuid,text,text,uuid) IS 'Scope-bound own club or aggregate organizer read; no nominal organizer transfer.';
COMMIT;
