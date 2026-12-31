-- Review only. Read-only aggregate projection; no public RPC or direct grant.
-- Existing organizer list, event visibility, bilateral term and registration sources are reused.
BEGIN;
CREATE SCHEMA kx_fed_comp_scope_review;
REVOKE ALL ON SCHEMA kx_fed_comp_scope_review FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_fed_comp_scope_review.config(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_fed_comp_scope_review.config VALUES(true,false);
ALTER TABLE kx_fed_comp_scope_review.config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_fed_comp_scope_review.config FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_fed_comp_scope_review.published_event(e uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND v.publicado_en IS NOT NULL AND v.publicado_en<=now()
 AND v.visibilidad='publico' AND public.app_kombax_event_visibility_mode_v236(v.id)='public'
 AND v.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado')
 AND NOT EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions a WHERE a.event_id=e))
$$;
CREATE FUNCTION kx_fed_comp_scope_review.affiliation(f uuid,c uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.kombax_federation_club_relationships_v200 r
 JOIN kx_fed_aff_private.terms t ON t.relationship_id=r.id AND t.federation_profile_id=f AND t.club_id=c
 JOIN kx_fed_aff_private.requests q ON q.id=t.request_id AND q.status='accepted' AND q.federation_profile_id=f AND q.club_id=c AND q.decided_at IS NOT NULL
 JOIN kx_fed_coord_private.links l ON l.relationship_id=r.id AND l.relationship_version=r.updated_at AND l.club_enabled AND l.federation_enabled
 WHERE r.federation_profile_id=f AND r.club_id=c AND r.status='active' AND t.ended_at IS NULL AND current_date BETWEEN t.valid_from AND t.valid_until)
$$;
CREATE FUNCTION kx_fed_comp_scope_review.sanctioned(e uuid,f uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 -- Authority requires a current accepted institutional aval. Public-only view
 -- until an independently authorized aggregate report exists. No desk permission.
 SELECT EXISTS(SELECT 1 FROM kx_event_publication_private.authority(e) a WHERE a.federation_id=f)
 AND EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND NOT(v.creador_tipo='perfil_directo' AND v.creador_perfil_directo_id=f))
 AND kx_fed_comp_scope_review.published_event(e)
$$;
CREATE FUNCTION kx_fed_comp_scope_review.own_regs(e uuid,c uuid,f uuid) RETURNS TABLE(registration uuid) LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT DISTINCT x.registration FROM(
 SELECT s.source_id AS registration FROM kx_fed_event_transfer_private.self_registrations(c,e) s
 UNION
 SELECT q.registration_id AS registration FROM kx_event_club_reg_private.proposals q
 WHERE q.event_id=e AND q.club_id=c AND q.federation_id=f AND q.status='registered' AND q.registration_id IS NOT NULL AND kx_event_club_reg_private.club_view_current(q)
 ) x
 JOIN public.kombax_evento_participantes_publicos p ON p.id=x.registration AND p.evento_id=e AND p.estado_inscripcion='aceptada'
$$;
CREATE FUNCTION kx_fed_comp_scope_review.public_official(e uuid,own uuid[] DEFAULT NULL) RETURNS bigint LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT count(DISTINCT b.id) FROM public.kombax_evento_combates_publicos b
 JOIN public.kombax_evento_participantes_publicos r ON r.id=b.participante_a_id AND r.evento_id=e AND r.visible_publico AND r.estado_inscripcion='aceptada'
 JOIN public.kombax_evento_participantes_publicos s ON s.id=b.participante_b_id AND s.evento_id=e AND s.visible_publico AND s.estado_inscripcion='aceptada'
 WHERE b.evento_id=e AND b.visible_publico AND b.estado='finalizado' AND b.resultado_estado='oficial' AND b.resultado_publicado_en IS NOT NULL AND b.resultado_publicado_en<=now()
 AND kx_fed_comp_scope_review.published_event(e)
 AND (own IS NULL OR b.participante_a_id=ANY(own) OR b.participante_b_id=ANY(own))
$$;
CREATE FUNCTION kx_fed_comp_scope_review.snapshot(p_fed uuid,p_club uuid,p_side text,p_year integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE gate boolean; owned jsonb:='[]'; other jsonb:='[]'; out jsonb:='[]'; result jsonb; a uuid:=auth.uid(); rel uuid; term uuid; request uuid;
BEGIN
 IF a IS NULL OR NOT coalesce(kx_event_publication_private.session_live(),false) OR NOT coalesce(kx_fed_event_transfer_private.active_account(a),false) OR p_fed IS NULL
 OR p_side IS NULL OR p_side NOT IN('federation','club') OR p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2100 THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT enabled INTO gate FROM kx_fed_comp_scope_review.config WHERE singleton FOR SHARE;
 IF gate IS DISTINCT FROM true THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_side='federation' THEN
  IF p_club IS NOT NULL OR NOT coalesce(kx_fed_event_transfer_private.actor_allowed('federation',p_fed),false) THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
  -- Call the existing organizer-scoped calendar. Never copy plans, actor ids,
  -- registration identities or raw payload. The current backend is capped 150.
  result:=public.app_kx_fed_competitions_v1(p_fed,'list',NULL,NULL,NULL,NULL);
  IF result->>'federation_id' IS DISTINCT FROM p_fed::text OR jsonb_typeof(result->'events') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'SCOPE_UNAVAILABLE'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('event',x->'id','name',x->'name','role','organized','starts_at',x->'starts_at','status',x->'status',
   'can_open_canonical',true,'can_operate_desk',false,'registration_count',x->'registration_accepted','current_license_count',NULL,
   'scheduled_count',x->'scheduled_matches','official_count',x->'official_results','provisional_count',x->'provisional_results','fully_validated_count',NULL)),'[]') INTO owned
  FROM jsonb_array_elements(result->'events') x WHERE extract(year FROM ((x->>'starts_at')::timestamptz AT TIME ZONE 'Europe/Madrid'))=p_year;
  SELECT coalesce(jsonb_agg(z.row),'[]') INTO other FROM(
   SELECT jsonb_build_object('event',e.id,'name',e.nombre,'role','sanctioned','starts_at',e.fecha_inicio,'status',e.estado,
   'can_open_canonical',false,'can_operate_desk',false,'registration_count',NULL,'current_license_count',NULL,'scheduled_count',NULL,
   'official_count',kx_fed_comp_scope_review.public_official(e.id),'provisional_count',NULL,'fully_validated_count',NULL) AS row
   FROM public.kombax_eventos_publicos e WHERE extract(year FROM (e.fecha_inicio AT TIME ZONE 'Europe/Madrid'))=p_year AND kx_fed_comp_scope_review.sanctioned(e.id,p_fed)
   ORDER BY e.fecha_inicio,e.id LIMIT 150
  ) z;
  out:=owned||other;
  IF NOT coalesce(kx_fed_event_transfer_private.actor_allowed('federation',p_fed),false) THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 ELSE
  IF p_club IS NULL OR NOT coalesce(kx_fed_event_transfer_private.actor_allowed('club',p_club),false)
  OR NOT coalesce(kx_fed_event_transfer_private.organizer_eligible(p_fed),false) OR NOT kx_fed_comp_scope_review.affiliation(p_fed,p_club) THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
  -- Read-side synchronization follows the existing relationship -> term -> link order.
  SELECT r.id INTO rel FROM public.kombax_federation_club_relationships_v200 r WHERE r.status='active' AND r.club_id=p_club AND r.federation_profile_id=p_fed FOR SHARE;
  SELECT t.id,t.request_id INTO term,request FROM kx_fed_aff_private.terms t WHERE t.relationship_id=rel AND t.club_id=p_club AND t.federation_profile_id=p_fed AND t.ended_at IS NULL AND current_date BETWEEN t.valid_from AND t.valid_until FOR SHARE;
  IF term IS NULL OR request IS NULL THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM kx_fed_coord_private.links l WHERE l.relationship_id=rel AND l.club_enabled AND l.federation_enabled FOR SHARE;
  IF NOT FOUND OR NOT kx_fed_comp_scope_review.affiliation(p_fed,p_club) THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
  -- No broad private event grant from an affiliation. Only already-public
  -- events belonging to this federation or currently sanctioned by it.
  SELECT coalesce(jsonb_agg(z.row),'[]') INTO out FROM(
   SELECT jsonb_build_object('event',e.id,'name',e.nombre,'role','club_read_only','starts_at',e.fecha_inicio,'status',e.estado,
   'can_open_canonical',false,'can_operate_desk',false,'registration_count',cardinality(r.ids),'current_license_count',
   (SELECT count(*) FROM unnest(r.ids) v(id) WHERE coalesce(public.app_kx_event_federated_license_valid_v1(e.id,v.id,'club',p_club,p_fed),false)),
   'scheduled_count',NULL,'official_count',kx_fed_comp_scope_review.public_official(e.id,r.ids),'provisional_count',NULL,'fully_validated_count',NULL) AS row
   FROM public.kombax_eventos_publicos e
   CROSS JOIN LATERAL(SELECT coalesce(array_agg(x.registration),ARRAY[]::uuid[]) ids FROM kx_fed_comp_scope_review.own_regs(e.id,p_club,p_fed)x) r
   WHERE extract(year FROM (e.fecha_inicio AT TIME ZONE 'Europe/Madrid'))=p_year AND kx_fed_comp_scope_review.published_event(e.id)
   AND ((e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=p_fed) OR kx_fed_comp_scope_review.sanctioned(e.id,p_fed))
   ORDER BY e.fecha_inicio,e.id LIMIT 150
  ) z;
  IF NOT coalesce(kx_fed_event_transfer_private.actor_allowed('club',p_club),false) OR NOT kx_fed_comp_scope_review.affiliation(p_fed,p_club) THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 END IF;
 -- No counts presented as complete across paginated/capped results. Do not
 -- export yet: an explicit report adapter must re-read this exact scope.
 RETURN jsonb_build_object('side',p_side,'year',p_year,'coverage','visible_window_only','events',out,'total_complete',false,'can_export',false);
END $$;
-- Complete annual counts of the authorized current scope, NOT of the current
-- calendar page. Separate counts for organized/endorsed and completed championships.
CREATE FUNCTION kx_fed_comp_scope_review.annual(p_fed uuid,p_club uuid,p_side text,p_year integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ignored jsonb; out jsonb;
BEGIN
 -- Reuse the exact gate and affiliation/actor guards; this obtains the same row
 -- locks and fails closed before counting. Discard its limited page.
 ignored:=kx_fed_comp_scope_review.snapshot(p_fed,p_club,p_side,p_year);
 WITH authorized AS MATERIALIZED(
 SELECT e.id,e.tipo,e.estado,e.fecha_inicio,
  CASE WHEN p_side='club' THEN 'club_read_only' WHEN e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=p_fed THEN 'organized' ELSE 'sanctioned' END role
 FROM public.kombax_eventos_publicos e
 WHERE extract(year FROM e.fecha_inicio AT TIME ZONE 'Europe/Madrid')=p_year
 AND e.tipo IN('open','interclub','velada','campeonato','torneo','federativo','exhibicion')
 AND (
 (p_side='federation' AND ((e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=p_fed AND coalesce(public.app_kombax_evento_puede_gestionar_v160(e.id),false)) OR kx_fed_comp_scope_review.sanctioned(e.id,p_fed)))
 OR (p_side='club' AND kx_fed_comp_scope_review.published_event(e.id) AND ((e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=p_fed) OR kx_fed_comp_scope_review.sanctioned(e.id,p_fed))))
 ),
 month_counts AS (
 SELECT m.month,count(a.id) events,count(a.id) FILTER(WHERE a.tipo='campeonato' AND a.estado<>'cancelado') championships,count(a.id) FILTER(WHERE a.tipo='campeonato' AND a.estado='finalizado') championships_finished
 FROM generate_series(1,12) m(month) LEFT JOIN authorized a ON extract(month FROM a.fecha_inicio AT TIME ZONE 'Europe/Madrid')=m.month GROUP BY m.month
 ),
 totals AS (
 SELECT count(*) events,count(*) FILTER(WHERE tipo='campeonato' AND estado<>'cancelado') championships,count(*) FILTER(WHERE tipo='campeonato' AND estado='finalizado') championships_finished,
 count(*) FILTER(WHERE estado='cancelado') cancelled,count(*) FILTER(WHERE role='organized') organized,count(*) FILTER(WHERE role='sanctioned') sanctioned FROM authorized)
 SELECT jsonb_build_object('side',p_side,'year',p_year,'coverage','complete_current_authorized_scope','historical_sanctions','current_authority_only',
  'undated_excluded',true,'calendar_page_independent',true,'totals',to_jsonb(totals),'months',(SELECT jsonb_agg(to_jsonb(m) ORDER BY month) FROM month_counts m),'can_export',false) INTO out FROM totals;
 IF p_side='club' THEN
   IF NOT kx_fed_comp_scope_review.affiliation(p_fed,p_club) OR NOT coalesce(kx_fed_event_transfer_private.actor_allowed('club',p_club),false) THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 ELSE
   IF NOT coalesce(kx_fed_event_transfer_private.actor_allowed('federation',p_fed),false) THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN out;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_fed_comp_scope_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
