-- REVIEW after 20211 event model, institutional coordination/licence, sport control,
-- matchmaking-control 20212 bridge and DEMO communications. Read-only aggregate sporting report.
-- No roster, names, personal data, weight values, license IDs, QR, or payment data.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_event_comp_report_private;
REVOKE ALL ON SCHEMA kx_event_comp_report_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE IF NOT EXISTS kx_event_comp_report_private.config(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_event_comp_report_private.config(singleton,enabled) VALUES(true,false) ON CONFLICT(singleton) DO NOTHING;
ALTER TABLE kx_event_comp_report_private.config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_event_comp_report_private FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.app_kx_event_federated_competition_report_v1(p_event uuid,p_actor_type text,p_actor_id uuid,p_detail boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE u uuid:=kx_event_sport_control_private.auth_live(); e public.kombax_eventos_publicos%ROWTYPE; m kx_event_model_private.settings%ROWTYPE;
 enabled boolean; coord_on boolean; sport_on boolean; match_on boolean; demo_on boolean; control_current boolean:=false; terminal boolean; live_scope jsonb; result jsonb; digest text;
BEGIN
 IF p_event IS NULL OR p_actor_id IS NULL OR p_actor_type IS NULL OR p_actor_type NOT IN('club','perfil_directo') OR p_detail IS NULL THEN RAISE EXCEPTION 'KX_COMP_REPORT_FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT c.enabled INTO enabled FROM kx_event_comp_report_private.config c WHERE c.singleton FOR SHARE;
 IF NOT coalesce(enabled,false) THEN RAISE EXCEPTION 'KX_COMP_REPORT_DISABLED' USING ERRCODE='42501';END IF;
 IF p_actor_type='club' THEN
   PERFORM 1 FROM public.clubes c WHERE c.id=p_actor_id AND c.activo FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'KX_COMP_REPORT_FORBIDDEN' USING ERRCODE='42501';END IF;
   PERFORM 1 FROM public.miembros_club a WHERE a.club_id=p_actor_id AND a.perfil_id=u AND a.activo AND (a.rol::text IN('direccion','secretaria') OR coalesce(a.coordinacion,false)) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'KX_COMP_REPORT_FORBIDDEN' USING ERRCODE='42501';END IF;
 ELSE
   PERFORM 1 FROM public.perfiles_kombax_directos d WHERE d.id=p_actor_id AND d.perfil_id=u AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal' AND d.workflow_estado IN('verified','limited') FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'KX_COMP_REPORT_FORBIDDEN' USING ERRCODE='42501';END IF;
 END IF;
 -- The authoritative control helper also locks the event; take the same lock once.
 SELECT * INTO e FROM public.kombax_eventos_publicos x WHERE x.id=p_event FOR UPDATE;
 SELECT * INTO m FROM kx_event_model_private.settings x WHERE x.event_id=p_event FOR SHARE;
 IF e.id IS NULL OR m.event_id IS NULL OR m.event_class IS DISTINCT FROM 'federated' OR m.organizer_type IS DISTINCT FROM p_actor_type OR m.organizer_id IS DISTINCT FROM p_actor_id OR NOT coalesce(kx_event_fed_coord_private.organizer(p_event,p_actor_type,p_actor_id),false) THEN RAISE EXCEPTION 'KX_COMP_REPORT_FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT c.enabled INTO coord_on FROM kx_event_fed_coord_private.config c WHERE c.singleton FOR SHARE;
 SELECT c.enabled INTO sport_on FROM kx_event_sport_control_private.config c WHERE c.singleton FOR SHARE;
 SELECT c.enabled INTO match_on FROM kx_event_match_private.release c WHERE c.singleton FOR SHARE;
 SELECT c.enabled INTO demo_on FROM kx_event_comms_demo_private.config c WHERE c.singleton FOR SHARE;
 coord_on:=coalesce(coord_on,false);sport_on:=coalesce(sport_on,false);match_on:=coalesce(match_on,false);demo_on:=coalesce(demo_on,false);
 terminal:=e.estado IN('cancelado','finalizado') OR EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions la WHERE la.event_id=p_event);
 IF coord_on AND sport_on AND NOT terminal THEN
   BEGIN
     live_scope:=kx_event_sport_control_private.scope('kombax_event',p_event,p_actor_type,p_actor_id,false);
     control_current:=coalesce(live_scope->'can_write'='true'::jsonb AND live_scope->'classification_known'='true'::jsonb AND live_scope->'federation_required'='true'::jsonb AND live_scope->'docs_required'='true'::jsonb,false);
   EXCEPTION WHEN insufficient_privilege THEN control_current:=false;
   END;
 END IF;
 IF demo_on THEN
   PERFORM 1 FROM kx_event_comms_demo_private.pilot a WHERE a.actor=u AND a.side='event' AND a.subject=p_event AND a.actor_type=p_actor_type AND a.actor_id=p_actor_id FOR SHARE;
   demo_on:=FOUND;
 END IF;
 -- A single projection snapshot. Exact accepted canonical registrations, never
 -- union in club proposals or infer approvals from an institutional invitation.
 WITH registration_counts AS (
   SELECT count(*)::int total,count(*) FILTER(WHERE r.estado_inscripcion='aceptada')::int accepted,count(*) FILTER(WHERE r.estado_inscripcion='pendiente')::int pending,count(*) FILTER(WHERE r.estado_inscripcion='rechazada')::int rejected,count(*) FILTER(WHERE r.estado_inscripcion='retirada')::int withdrawn
   FROM public.kombax_evento_participantes_publicos r WHERE r.evento_id=p_event
 ), accepted AS MATERIALIZED (
   SELECT r.id,CASE WHEN coord_on THEN coalesce(public.app_kx_event_federated_license_valid_v1(p_event,r.id,p_actor_type,p_actor_id),false) ELSE NULL END licence_valid,
   CASE WHEN control_current THEN EXISTS(SELECT 1 FROM kx_event_license_private.consents c WHERE c.event_id=p_event AND c.registration_id=r.id AND c.withdrawn_at IS NULL AND kx_event_match_private.control_stamp(p_event,r.id,p_actor_type,p_actor_id,c.federation_id) IS NOT NULL) ELSE NULL END current_control_proven,
   EXISTS(SELECT 1 FROM public.kombax_event_official_weigh_ins_v218 w WHERE w.event_source='kombax_event' AND w.public_event_id=p_event AND w.public_participant_id=r.id AND w.weighed_at<=now()) officially_weighed
   FROM public.kombax_evento_participantes_publicos r WHERE r.evento_id=p_event AND r.estado_inscripcion='aceptada'
 ), sport_rows AS MATERIALIZED (
   SELECT a.id,a.licence_valid,a.officially_weighed,a.current_control_proven,c.arrived_at,c.document_review,c.license_review,c.weight_review,c.incident_code,coalesce(c.decision,'pending') recorded_decision
   FROM accepted a LEFT JOIN kx_event_sport_control_private.controls c ON c.event_source='kombax_event' AND c.event_id=p_event AND c.registration_id=a.id
 ), sporting AS (
   SELECT count(*) FILTER(WHERE licence_valid)::int licence_valid,count(*) FILTER(WHERE officially_weighed)::int officially_weighed,count(*) FILTER(WHERE arrived_at IS NOT NULL)::int arrivals,count(*) FILTER(WHERE current_control_proven AND recorded_decision='apt')::int apt,count(*) FILTER(WHERE recorded_decision='not_apt')::int not_apt,count(*) FILTER(WHERE recorded_decision='apt')::int recorded_apt,count(*) FILTER(WHERE recorded_decision='pending')::int recorded_pending,count(*) FILTER(WHERE document_review='pass')::int document_pass,count(*) FILTER(WHERE weight_review='pass')::int weight_pass,count(*) FILTER(WHERE incident_code IS NOT NULL AND incident_code<>'none')::int incidents
   FROM sport_rows
 ), institution_rows AS MATERIALIZED (
   SELECT i.kind,i.status,kx_event_fed_coord_private.invitation_current(i) is_current,i.capacity
   FROM kx_event_fed_coord_private.invitations i WHERE i.event_id=p_event AND i.organizer_type=p_actor_type AND i.organizer_id=p_actor_id AND coord_on
 ), institution AS (
   SELECT count(*) FILTER(WHERE kind='aval' AND status='accepted' AND is_current)::int aval_accepted,count(*) FILTER(WHERE kind='club_participation' AND status='accepted' AND is_current)::int club_accepted,count(*) FILTER(WHERE status='pending' AND is_current)::int pending,count(*) FILTER(WHERE status IN('pending','accepted') AND NOT is_current)::int stale,count(*) FILTER(WHERE status='rejected')::int rejected,count(*) FILTER(WHERE status IN('withdrawn','cancelled'))::int ended
   FROM institution_rows
 ), matchmaking AS (
   SELECT count(*)::int recorded,count(*) FILTER(WHERE CASE WHEN control_current AND NOT terminal AND p.invalidated_at IS NULL AND p.federation_evidence IS NOT NULL AND EXISTS(SELECT 1 FROM accepted a WHERE a.id=p.anchor_id) AND EXISTS(SELECT 1 FROM accepted a WHERE a.id=p.candidate_id) AND EXISTS(SELECT 1 FROM public.kombax_evento_combates_publicos c WHERE c.id=p.fight_id AND c.evento_id=p_event AND c.participante_a_id=p.anchor_id AND c.participante_b_id=p.candidate_id AND c.estado='propuesto' AND NOT c.visible_publico) THEN p.federation_evidence IS NOT DISTINCT FROM kx_event_match_private.pair_stamp(p_event,p.anchor_id,p.candidate_id,p_actor_type,p_actor_id,p.rules) ELSE false END)::int current_private
   FROM kx_event_match_private.proposals p WHERE p.event_id=p_event AND p.subject_type=p_actor_type AND p.subject_id=p_actor_id AND match_on
 ), communications AS (
   SELECT count(*) FILTER(WHERE a.status='draft')::int drafts,count(*) FILTER(WHERE a.status='approved')::int approved,count(*) FILTER(WHERE a.status='cancelled')::int cancelled,count(*) FILTER(WHERE a.status='simulated')::int simulated,count(*) FILTER(WHERE a.status='simulated' AND a.simulated_read_at IS NOT NULL)::int read_simulations
   FROM kx_event_comms_demo_private.messages a WHERE demo_on AND a.actor=u AND a.side='event' AND a.subject=p_event AND a.actor_type=p_actor_type AND a.actor_id=p_actor_id
 ), audit_counts AS (
   SELECT count(*)::int operations,max(a.created_at) last_at FROM kx_event_sport_control_private.audit a WHERE sport_on AND a.event_source='kombax_event' AND a.event_id=p_event
 ), life AS (
   SELECT jsonb_build_object('operation',a.operation,'at',a.created_at) item FROM kx_event_lifecycle_private.actions a WHERE a.event_id=p_event
 )
 SELECT jsonb_build_object('report_version','federated_competition_20212_v1','event_id',p_event,'actor_type',p_actor_type,'actor_id',p_actor_id,'detail',p_detail,'privacy','aggregate_only',
 'event',jsonb_build_object('name',e.nombre,'state',e.estado,'type',e.tipo,'class',m.event_class,'audience',m.audience,'model_revision',m.revision,'starts_at',e.fecha_inicio,'ends_at',e.fecha_fin,'lifecycle',(SELECT item FROM life)),
 'sources',jsonb_build_object('registrations',true,'institution',coord_on,'licences',coord_on,'official_weighings',true,'sport_control',sport_on,'control_current',control_current,'matchmaking',match_on,'communications_demo',demo_on),
 'registrations',jsonb_build_object('total',r.total,'accepted',r.accepted),
 'institution',CASE WHEN coord_on THEN jsonb_build_object('aval_accepted',i.aval_accepted,'clubs_accepted',i.club_accepted) ELSE NULL END,
 'licences',CASE WHEN coord_on THEN jsonb_build_object('verified_consent',s.licence_valid,'not_verified',r.accepted-s.licence_valid) ELSE NULL END,
 'official_weighings',jsonb_build_object('recorded',s.officially_weighed,'missing',r.accepted-s.officially_weighed),
 'sport_control',CASE WHEN sport_on THEN jsonb_build_object('arrived',s.arrivals,'apt',CASE WHEN control_current THEN s.apt ELSE NULL END,'not_apt',s.not_apt,'pending',CASE WHEN control_current THEN r.accepted-s.apt-s.not_apt ELSE NULL END,'recorded_apt',s.recorded_apt,'recorded_pending',s.recorded_pending) ELSE NULL END,
 'matchmaking',CASE WHEN match_on THEN jsonb_build_object('recorded',ma.recorded,'current_private',CASE WHEN terminal THEN 0 WHEN control_current THEN ma.current_private ELSE NULL END,'not_current_private',CASE WHEN terminal THEN ma.recorded WHEN control_current THEN ma.recorded-ma.current_private ELSE NULL END,'official_results_included',false) ELSE NULL END,
 'communications_demo',CASE WHEN demo_on THEN jsonb_build_object('simulated_messages',co.simulated,'simulated_deliveries',co.simulated*3,'simulated_reads',co.read_simulations,'delivery_mode','simulation_only') ELSE NULL END,
 'breakdown',CASE WHEN p_detail THEN jsonb_build_object('registrations',jsonb_build_object('pending',r.pending,'rejected',r.rejected,'withdrawn',r.withdrawn,'other',r.total-r.accepted-r.pending-r.rejected-r.withdrawn),
 'institution',CASE WHEN coord_on THEN jsonb_build_object('pending',i.pending,'stale',i.stale,'rejected',i.rejected,'ended',i.ended) ELSE NULL END,
 'sport_control',CASE WHEN sport_on THEN jsonb_build_object('document_pass',s.document_pass,'weight_pass',s.weight_pass,'incidents',s.incidents,'audit_operations',au.operations,'last_operation_at',au.last_at) ELSE NULL END,
 'communications_demo',CASE WHEN demo_on THEN jsonb_build_object('drafts',co.drafts,'approved',co.approved,'cancelled',co.cancelled) ELSE NULL END) ELSE NULL END)
 INTO result FROM registration_counts r CROSS JOIN sporting s CROSS JOIN institution i CROSS JOIN matchmaking ma CROSS JOIN communications co CROSS JOIN audit_counts au;
 -- Digest of this aggregate snapshot, NOT signature or proof of official result.
 digest:=encode(sha256(convert_to(result::text,'UTF8')),'hex');
 RETURN result||jsonb_build_object('snapshot_key',digest,'generated_at',statement_timestamp());
END $s$;
REVOKE ALL ON FUNCTION public.app_kx_event_federated_competition_report_v1(uuid,text,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_federated_competition_report_v1(uuid,text,uuid,boolean) TO authenticated;
COMMENT ON FUNCTION public.app_kx_event_federated_competition_report_v1(uuid,text,uuid,boolean) IS 'Read-only, exact principal federated competition aggregate; no personal records or finances; demo delivery/reads explicitly simulated. Snapshot fingerprint is not a signature.';
COMMIT;
