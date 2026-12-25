-- REVIEW after 20211 federated license + verified publication policy 20212.
-- Two actors: authorized club proposes; exact adult holder grants registration
-- and event-specific license check. No real verification, ticket or payment.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_event_club_reg_private;
REVOKE ALL ON SCHEMA kx_event_club_reg_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE IF NOT EXISTS kx_event_club_reg_private.config(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_event_club_reg_private.config VALUES(true,false) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS kx_event_club_reg_private.proposals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id uuid NOT NULL REFERENCES public.kombax_eventos_publicos(id),club_id uuid NOT NULL,holder_id uuid NOT NULL,holder_profile_id uuid NOT NULL,
 license_id uuid NOT NULL,member_id uuid NOT NULL,federation_id uuid NOT NULL,competitor_social_id uuid NOT NULL,club_social_id uuid NOT NULL,scope_version text NOT NULL,
 event_name text NOT NULL,club_name text NOT NULL,federation_name text NOT NULL,discipline text NOT NULL,category text NOT NULL,declared_weight numeric(6,2) NOT NULL CHECK(declared_weight>0 AND declared_weight<500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','confirming','registered','consent_withdrawn','rejected','withdrawn','cancelled')),
 revision int NOT NULL DEFAULT 1 CHECK(revision>0),registration_id uuid UNIQUE,
 created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),decided_by uuid,decided_at timestamptz,
 CHECK((status='registered' AND registration_id IS NOT NULL) OR status<>'registered')
);
CREATE UNIQUE INDEX IF NOT EXISTS kx_event_club_reg_live_holder ON kx_event_club_reg_private.proposals(event_id,club_id,holder_id) WHERE status IN('pending','confirming','registered','consent_withdrawn');
CREATE INDEX IF NOT EXISTS kx_event_club_reg_by_club ON kx_event_club_reg_private.proposals(club_id,event_id);
CREATE TABLE IF NOT EXISTS kx_event_club_reg_private.requests(
 id uuid PRIMARY KEY, actor uuid NOT NULL,subject_type text NOT NULL,subject_id uuid NOT NULL,event_id uuid NOT NULL,operation text NOT NULL,digest text NOT NULL,
 proposal_id uuid REFERENCES kx_event_club_reg_private.proposals(id),revision int,created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE kx_event_club_reg_private.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_club_reg_private.proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_club_reg_private.requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_event_club_reg_private FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION kx_event_club_reg_private.holder(p_profile uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT kx_fed_event_transfer_private.active_account(p_actor) AND EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=p_profile AND d.perfil_id=p_actor AND d.tipo='competidor' AND d.estado='activo' AND d.moderacion_estado='normal' AND d.workflow_estado NOT IN('archived','suspended','closed','archivado','suspendido','cerrado'))
$s$;
CREATE OR REPLACE FUNCTION kx_event_club_reg_private.enabled() RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT EXISTS(SELECT 1 FROM kx_event_club_reg_private.config WHERE enabled) AND EXISTS(SELECT 1 FROM kx_event_fed_coord_private.config WHERE enabled)
$s$;
-- Exact canonical source, only own active adult club member, identity and license.
-- No weight/history/medical data from member roster; declared weight supplied and
-- confirmed by both actors, checked against verified policy. The official weight
-- remains a separate controlled weigh-in.
CREATE OR REPLACE FUNCTION kx_event_club_reg_private.source(p_event uuid,p_club uuid,p_license uuid,p_weight numeric DEFAULT NULL)
RETURNS TABLE(holder_id uuid,holder_profile_id uuid,member_id uuid,federation_id uuid,competitor_social_id uuid,club_social_id uuid,holder_name text,
 discipline text,category text,weight_min numeric,weight_max numeric,capacity int,scope_version text)
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT s.perfil_id,d.id,s.id,l.federation_profile_id,sp.id,cp.id,sp.nombre_publico,l.discipline,l.category,
 (pol.v->>'weight_min')::numeric,(pol.v->>'weight_max')::numeric,x.capacity,
 encode(sha256(convert_to(jsonb_build_array(m.revision,kx_event_fed_coord_private.event_version(e),x.id,x.revision,t.id,k.epoch,l.updated_at,s.actualizado_en,d.id,d.perfil_id,sp.id,cp.id,pol.v->>'policy_version',round(p_weight,2))::text,'UTF8')),'hex')
 FROM public.kombax_federation_licenses_v200 l
 JOIN public.socios s ON s.id=l.holder_club_member_id AND s.club_id=l.club_id AND s.perfil_id=l.holder_profile_id
 JOIN public.perfiles_kombax_directos d ON d.id=l.holder_direct_profile_id AND d.perfil_id=s.perfil_id AND d.tipo='competidor'
 JOIN public.kombax_account_private_r117 a ON a.perfil_id=d.perfil_id AND a.fecha_nacimiento=s.fecha_nacimiento
 JOIN public.kombax_social_perfiles sp ON sp.perfil_directo_id=d.id AND sp.sujeto_tipo='perfil_directo' AND sp.estado='activo' AND sp.visible
 JOIN public.kombax_social_perfiles cp ON cp.club_id=s.club_id AND cp.sujeto_tipo='club' AND cp.estado='activo' AND cp.visible
 JOIN public.clubes cl ON cl.id=s.club_id AND cl.activo
 JOIN public.kombax_eventos_publicos e ON e.id=p_event
 JOIN kx_event_model_private.settings m ON m.event_id=e.id AND m.event_class='federated' AND m.organizer_type=e.creador_tipo AND m.organizer_id=CASE WHEN e.creador_tipo='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END
 JOIN kx_event_fed_coord_private.invitations x ON x.event_id=e.id AND x.target_id=l.club_id AND x.kind='club_participation' AND x.status='accepted' AND x.target_social_id=cp.id
 JOIN public.kombax_federation_club_relationships_v200 r ON r.club_id=l.club_id AND r.federation_profile_id=l.federation_profile_id AND r.status='active'
 JOIN kx_fed_aff_private.terms t ON t.relationship_id=r.id AND t.club_id=l.club_id AND t.federation_profile_id=l.federation_profile_id AND t.ended_at IS NULL AND current_date BETWEEN t.valid_from AND t.valid_until
 JOIN kx_fed_coord_private.links k ON k.relationship_id=r.id AND k.relationship_version=r.updated_at AND k.club_enabled AND k.federation_enabled
 CROSS JOIN LATERAL (SELECT kx_event_publication_private.registration_policy(e.id,l.discipline,l.category) v) pol
 WHERE l.id=p_license AND l.club_id=p_club AND l.status='active' AND l.verification_status='verified' AND l.valid_from<=current_date
 AND e.fecha_inicio IS NOT NULL AND l.valid_from<=e.fecha_inicio::date AND l.expires_at>=greatest(current_date,coalesce(e.fecha_fin,e.fecha_inicio)::date)
 AND s.estado='activo' AND s.kombax_acceso_estado='activo' AND s.kombax_acceso_modo='alumno' AND kx_event_club_reg_private.holder(d.id,d.perfil_id)
 AND EXISTS(SELECT 1 FROM auth.users au WHERE au.id=d.perfil_id AND au.email_confirmed_at IS NOT NULL)
 AND a.fecha_nacimiento BETWEEN (current_date-interval '120 years')::date AND (current_date-interval '18 years')::date
 AND NOT EXISTS(SELECT 1 FROM public.socios sx WHERE sx.club_id=p_club AND sx.perfil_id=d.perfil_id AND sx.estado='activo' AND sx.id<>s.id)
 AND NOT EXISTS(SELECT 1 FROM public.kombax_social_perfiles spx WHERE spx.perfil_directo_id=d.id AND spx.sujeto_tipo='perfil_directo' AND spx.estado='activo' AND spx.visible AND spx.id<>sp.id)
 AND NOT EXISTS(SELECT 1 FROM public.kombax_social_perfiles cpx WHERE cpx.club_id=s.club_id AND cpx.sujeto_tipo='club' AND cpx.estado='activo' AND cpx.visible AND cpx.id<>cp.id)
 AND kx_event_fed_coord_private.invitation_current(x)
 AND (
   (e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=l.federation_profile_id AND kx_fed_event_transfer_private.organizer_eligible(l.federation_profile_id))
   OR EXISTS(SELECT 1 FROM kx_event_fed_coord_private.invitations av WHERE av.event_id=e.id AND av.kind='aval' AND av.status='accepted' AND av.target_id=l.federation_profile_id AND kx_event_fed_coord_private.invitation_current(av))
 )
 AND ((m.audience='public' AND e.visibilidad='publico' AND public.app_kombax_event_visibility_mode_v236(e.id)='public') OR (m.audience='selected_clubs' AND e.visibilidad='invitacion' AND public.app_kombax_event_visibility_mode_v236(e.id)='selected_clubs' AND EXISTS(SELECT 1 FROM public.kombax_event_visibility_clubs_v236 vc WHERE vc.event_id=e.id AND vc.club_id=p_club)))
 AND e.estado IN('inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') AND e.publicado_en IS NOT NULL AND e.publicado_en<=now()
 AND NOT EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions ac WHERE ac.event_id=e.id)
 AND EXISTS(SELECT 1 FROM kx_event_fed_coord_private.config c WHERE c.enabled) AND pol.v->>'eligible'='true' AND pol.v->>'federation_id'=l.federation_profile_id::text AND length(coalesce(pol.v->>'policy_version',''))>0
 AND (pol.v->>'weight_min')::numeric>0 AND (pol.v->>'weight_max')::numeric<500 AND (pol.v->>'weight_min')::numeric<=(pol.v->>'weight_max')::numeric
 AND extract(year FROM age(e.fecha_inicio::date,a.fecha_nacimiento)) BETWEEN (pol.v->>'age_min')::int AND coalesce((pol.v->>'age_max')::int,120)
 AND (p_weight IS NULL OR (p_weight BETWEEN (pol.v->>'weight_min')::numeric AND (pol.v->>'weight_max')::numeric AND p_weight=round(p_weight,2)))
$s$;
CREATE OR REPLACE FUNCTION kx_event_club_reg_private.capacity_ok(p_event uuid,p_club uuid,p_capacity int,p_exclude uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT (SELECT count(*) FROM kx_event_club_reg_private.proposals z WHERE z.event_id=p_event AND z.club_id=p_club AND z.status IN('pending','confirming') AND z.id IS DISTINCT FROM p_exclude)
 + (SELECT count(*) FROM public.kombax_evento_participantes_publicos p JOIN public.kombax_social_perfiles sp ON sp.id=p.club_social_profile_id AND sp.club_id=p_club AND sp.sujeto_tipo='club' WHERE p.evento_id=p_event AND p.estado_inscripcion IN('pendiente','aceptada')) < p_capacity
$s$;
-- Canonical row insertion only during authorized holder confirmation, no public
-- visibility or automatic acceptance; historic rows remain unchanged.
CREATE OR REPLACE FUNCTION kx_event_club_reg_private.guard_registration() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE q kx_event_club_reg_private.proposals%ROWTYPE;e public.kombax_eventos_publicos%ROWTYPE;
BEGIN
 IF TG_OP='UPDATE' THEN
  SELECT * INTO q FROM kx_event_club_reg_private.proposals x WHERE x.registration_id=OLD.id;
  IF q.id IS NOT NULL THEN
   IF NEW.evento_id IS DISTINCT FROM OLD.evento_id OR NEW.origen IS DISTINCT FROM OLD.origen OR NEW.competidor_social_profile_id IS DISTINCT FROM OLD.competidor_social_profile_id OR NEW.presentado_por_social_profile_id IS DISTINCT FROM OLD.presentado_por_social_profile_id OR NEW.club_social_profile_id IS DISTINCT FROM OLD.club_social_profile_id OR NEW.creado_por IS DISTINCT FROM OLD.creado_por OR NEW.disciplina IS DISTINCT FROM OLD.disciplina OR NEW.categoria IS DISTINCT FROM OLD.categoria OR NEW.peso IS DISTINCT FROM OLD.peso OR NEW.visible_publico THEN RAISE EXCEPTION 'KX_EVENT_REG_EXACT_CONSENT_REQUIRED' USING ERRCODE='42501';END IF;
   IF NEW.estado_inscripcion='aceptada' AND OLD.estado_inscripcion IS DISTINCT FROM NEW.estado_inscripcion THEN
    SELECT * INTO e FROM public.kombax_eventos_publicos ep WHERE ep.id=OLD.evento_id;
    PERFORM kx_event_club_reg_private.lock_source(e.id,q.club_id,q.license_id);
    PERFORM 1 FROM kx_event_license_private.consents c WHERE c.event_id=e.id AND c.registration_id=OLD.id AND c.holder_id=q.holder_id FOR SHARE;
    IF NOT public.app_kx_event_federated_license_valid_v1(e.id,OLD.id,e.creador_tipo,CASE WHEN e.creador_tipo='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END,q.federation_id) THEN RAISE EXCEPTION 'KX_EVENT_REG_LICENSE_REQUIRED' USING ERRCODE='42501';END IF;
   END IF;
  ELSIF NEW.estado_inscripcion='aceptada' AND OLD.estado_inscripcion IS DISTINCT FROM NEW.estado_inscripcion AND EXISTS(SELECT 1 FROM kx_event_model_private.settings m WHERE m.event_id=NEW.evento_id AND m.event_class='federated') THEN
   RAISE EXCEPTION 'KX_EVENT_REG_EXPLICIT_HOLDER_REQUIRED' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
 END IF;
 IF EXISTS(SELECT 1 FROM kx_event_model_private.settings m WHERE m.event_id=NEW.evento_id AND m.event_class='federated') AND NOT EXISTS(
  SELECT 1 FROM kx_event_club_reg_private.proposals pr WHERE pr.event_id=NEW.evento_id AND pr.status='confirming' AND pr.holder_id=auth.uid() AND pr.competitor_social_id=NEW.competidor_social_profile_id AND pr.competitor_social_id=NEW.presentado_por_social_profile_id AND pr.club_social_id=NEW.club_social_profile_id AND pr.declared_weight=NEW.peso AND pr.discipline=NEW.disciplina AND pr.category=NEW.categoria AND NEW.creado_por=pr.holder_id AND NEW.estado_inscripcion='pendiente' AND NEW.origen='kombax' AND NOT NEW.visible_publico
 ) THEN RAISE EXCEPTION 'KX_EVENT_REG_EXPLICIT_HOLDER_REQUIRED' USING ERRCODE='42501';END IF;
 RETURN NEW;
END $s$;
DROP TRIGGER IF EXISTS kx_event_club_reg_insert_guard ON public.kombax_evento_participantes_publicos;
CREATE TRIGGER kx_event_club_reg_insert_guard BEFORE INSERT OR UPDATE ON public.kombax_evento_participantes_publicos FOR EACH ROW EXECUTE FUNCTION kx_event_club_reg_private.guard_registration();
-- Stabilize delegated consent across canonical pending/accepted status transition.
-- Existing 20211 self registrations keep their original conservative contract.
DO $b$ BEGIN
 IF to_regprocedure('kx_event_license_private.candidate_self_20211(uuid,uuid,uuid)') IS NULL THEN
  IF to_regprocedure('kx_event_license_private.candidate(uuid,uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_20211_REQUIRED';END IF;
  ALTER FUNCTION kx_event_license_private.candidate(uuid,uuid,uuid) RENAME TO candidate_self_20211;
 END IF;
END $b$;
CREATE OR REPLACE FUNCTION kx_event_license_private.candidate(p_event uuid,p_registration uuid,p_license uuid)
RETURNS TABLE(holder_id uuid,club_id uuid,federation_id uuid,scope_version text)
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT v.holder_id,v.club_id,v.federation_id,v.scope_version FROM kx_event_license_private.candidate_self_20211(p_event,p_registration,p_license) v
 WHERE NOT EXISTS(SELECT 1 FROM kx_event_club_reg_private.proposals q WHERE q.registration_id=p_registration)
 UNION ALL
 SELECT q.holder_id,q.club_id,q.federation_id,
 encode(sha256(convert_to(jsonb_build_array(q.id,v.scope_version,p.id,p.competidor_social_profile_id,p.presentado_por_social_profile_id,p.club_social_profile_id,p.disciplina,p.categoria,p.peso)::text,'UTF8')),'hex')
 FROM kx_event_club_reg_private.proposals q
 JOIN public.kombax_evento_participantes_publicos p ON p.id=q.registration_id AND p.evento_id=q.event_id
 JOIN LATERAL kx_event_club_reg_private.source(q.event_id,q.club_id,q.license_id,q.declared_weight) v ON v.holder_id=q.holder_id AND v.holder_profile_id=q.holder_profile_id AND v.scope_version=q.scope_version
 WHERE q.event_id=p_event AND q.registration_id=p_registration AND q.license_id=p_license AND q.status='registered'
 AND p.estado_inscripcion IN('pendiente','aceptada') AND p.origen='kombax' AND p.creado_por=q.holder_id AND p.competidor_social_profile_id=q.competitor_social_id AND p.presentado_por_social_profile_id=q.competitor_social_id AND p.club_social_profile_id=q.club_social_id
 AND p.disciplina=q.discipline AND p.categoria=q.category AND p.peso=q.declared_weight
$s$;
REVOKE ALL ON FUNCTION kx_event_license_private.candidate(uuid,uuid,uuid), kx_event_license_private.candidate_self_20211(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION kx_event_club_reg_private.lock_source(p_event uuid,p_club uuid,p_license uuid) RETURNS void LANGUAGE plpgsql SET search_path='' AS $s$
BEGIN
 PERFORM 1 FROM kx_event_model_private.settings m WHERE m.event_id=p_event FOR SHARE;
 PERFORM 1 FROM kx_event_fed_coord_private.invitations x WHERE x.event_id=p_event AND (x.kind='aval' OR x.target_id=p_club) FOR SHARE;
 PERFORM 1 FROM public.kombax_federation_licenses_v200 l JOIN public.socios s ON s.id=l.holder_club_member_id JOIN public.perfiles_kombax_directos d ON d.id=l.holder_direct_profile_id JOIN public.kombax_account_private_r117 a ON a.perfil_id=d.perfil_id JOIN auth.users u ON u.id=d.perfil_id JOIN public.clubes c ON c.id=s.club_id
 WHERE l.id=p_license AND l.club_id=p_club FOR SHARE OF l,s,d,a,u,c;
 PERFORM 1 FROM public.kombax_federation_licenses_v200 l JOIN public.kombax_federation_club_relationships_v200 r ON r.club_id=l.club_id AND r.federation_profile_id=l.federation_profile_id JOIN kx_fed_aff_private.terms t ON t.relationship_id=r.id JOIN kx_fed_coord_private.links k ON k.relationship_id=r.id
 WHERE l.id=p_license AND l.club_id=p_club FOR SHARE OF r,t,k;
 PERFORM 1 FROM public.kombax_federation_licenses_v200 l JOIN public.kombax_social_perfiles sp ON sp.perfil_directo_id=l.holder_direct_profile_id OR sp.club_id=l.club_id WHERE l.id=p_license AND l.club_id=p_club FOR SHARE OF sp;
 PERFORM 1 FROM public.kombax_event_visibility_v236 v WHERE v.event_id=p_event FOR SHARE;
 PERFORM 1 FROM public.kombax_event_visibility_clubs_v236 vc WHERE vc.event_id=p_event AND vc.club_id=p_club FOR SHARE;
 PERFORM kx_event_publication_private.lock_registration_policy(p_event);
END $s$;

-- A former member's proposal remains an opaque audit item in the club.
-- Registered details require an active consent for precisely this registration.
CREATE OR REPLACE FUNCTION kx_event_club_reg_private.club_view_current(q kx_event_club_reg_private.proposals) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT q.status IN('pending','registered') AND kx_event_fed_coord_private.club_staff(q.club_id,q.created_by)
 AND EXISTS(SELECT 1 FROM kx_event_club_reg_private.source(q.event_id,q.club_id,q.license_id,q.declared_weight) s WHERE s.scope_version=q.scope_version)
 AND (q.status='pending' OR EXISTS(
  SELECT 1 FROM kx_event_license_private.consents c JOIN LATERAL kx_event_license_private.candidate(c.event_id,c.registration_id,c.license_id) v ON v.holder_id=c.holder_id AND v.club_id=c.club_id AND v.federation_id=c.federation_id AND v.scope_version=c.scope_version
  WHERE c.event_id=q.event_id AND c.registration_id=q.registration_id AND c.holder_id=q.holder_id AND c.license_id=q.license_id AND c.withdrawn_at IS NULL
 ))
$s$;
-- One RPC, strict actor scope. No federation-facing roster query: organizer uses
-- canonical participant APIs after holder confirmation only.
CREATE OR REPLACE FUNCTION public.app_kx_event_club_registration_v1(p_event_id uuid,p_subject_type text,p_subject_id uuid,p_action text DEFAULT 'state',p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE u uuid:=kx_event_sport_control_private.auth_live();e public.kombax_eventos_publicos%ROWTYPE;q kx_event_club_reg_private.proposals%ROWTYPE;k kx_event_club_reg_private.requests%ROWTYPE;
 v record;pre record;v_enabled boolean;v_new boolean;v_key uuid;v_license uuid;v_proposal uuid;v_rev int;v_weight numeric;v_digest text;v_reg uuid;v_cv text;v_preview jsonb;v_ack jsonb;v_result jsonb;items jsonb:='[]';candidates jsonb:='[]';
BEGIN
 IF p_subject_type NOT IN('club','competidor') OR p_subject_type IS NULL OR p_subject_id IS NULL OR p_action IS NULL OR p_action NOT IN('index','state','propose','confirm','reject','withdraw','cancel') OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR length(p_payload::text)>4000 THEN RAISE EXCEPTION 'KX_EVENT_REG_INVALID' USING ERRCODE='22023';END IF;
 IF NOT (CASE WHEN p_subject_type='club' THEN kx_event_fed_coord_private.club_staff(p_subject_id,u) ELSE kx_event_club_reg_private.holder(p_subject_id,u) END) THEN RAISE EXCEPTION 'KX_EVENT_REG_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM kx_event_club_reg_private.config FOR SHARE;PERFORM 1 FROM kx_event_fed_coord_private.config FOR SHARE;
 v_enabled:=kx_event_club_reg_private.enabled() AND NOT coalesce((p_payload->>'withdrawals_only')::boolean,false);
 IF p_action='index' THEN
  IF p_event_id IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) j WHERE j<>'withdrawals_only') THEN RAISE EXCEPTION 'KX_EVENT_REG_INVALID';END IF;
  SELECT coalesce(jsonb_agg(z.row ORDER BY z.id),'[]'::jsonb) INTO items FROM (
   SELECT ee.id,jsonb_build_object('event_id',ee.id,'event_name',CASE WHEN v_enabled THEN coalesce((SELECT pr.event_name FROM kx_event_club_reg_private.proposals pr WHERE pr.event_id=ee.id AND ((p_subject_type='club' AND pr.club_id=p_subject_id) OR (p_subject_type='competidor' AND pr.holder_profile_id=p_subject_id AND pr.holder_id=u)) ORDER BY pr.created_at DESC LIMIT 1),ee.nombre) ELSE '' END) row FROM public.kombax_eventos_publicos ee
   WHERE (p_subject_type='club' AND v_enabled AND EXISTS(SELECT 1 FROM kx_event_fed_coord_private.invitations x JOIN kx_event_model_private.settings m ON m.event_id=x.event_id AND m.event_class='federated' WHERE x.event_id=ee.id AND x.target_id=p_subject_id AND x.kind='club_participation' AND x.status='accepted' AND kx_event_fed_coord_private.invitation_current(x) AND ee.estado='inscripciones_abiertas'))
      OR EXISTS(SELECT 1 FROM kx_event_club_reg_private.proposals x WHERE x.event_id=ee.id AND ((p_subject_type='club' AND x.club_id=p_subject_id) OR (p_subject_type='competidor' AND x.holder_profile_id=p_subject_id AND x.holder_id=u)))
   ORDER BY ee.id LIMIT 50
  ) z;
  RETURN jsonb_build_object('subject_type',p_subject_type,'subject_id',p_subject_id,'enabled',v_enabled,'items',items);
 END IF;
 IF p_event_id IS NULL THEN RAISE EXCEPTION 'KX_EVENT_REG_INVALID';END IF;
 PERFORM 1 FROM auth.users WHERE id=u FOR SHARE;
 IF p_subject_type='club' THEN PERFORM 1 FROM public.miembros_club mc WHERE mc.club_id=p_subject_id AND mc.perfil_id=u AND mc.activo AND (mc.rol::text IN('direccion','secretaria') OR mc.coordinacion) FOR SHARE;
 ELSE PERFORM 1 FROM public.perfiles_kombax_directos d WHERE d.id=p_subject_id AND d.perfil_id=u FOR SHARE;END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_EVENT_REG_FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT * INTO e FROM public.kombax_eventos_publicos ee WHERE ee.id=p_event_id FOR UPDATE;
 IF e.id IS NULL OR NOT (
  (p_subject_type='club' AND v_enabled AND EXISTS(SELECT 1 FROM kx_event_fed_coord_private.invitations x WHERE x.event_id=e.id AND x.target_id=p_subject_id AND x.kind='club_participation' AND x.status='accepted' AND kx_event_fed_coord_private.invitation_current(x)))
  OR EXISTS(SELECT 1 FROM kx_event_club_reg_private.proposals x WHERE x.event_id=e.id AND ((p_subject_type='club' AND x.club_id=p_subject_id) OR (p_subject_type='competidor' AND x.holder_profile_id=p_subject_id AND x.holder_id=u)))
 ) THEN RAISE EXCEPTION 'KX_EVENT_REG_FORBIDDEN' USING ERRCODE='42501';END IF;
 v_new:=v_enabled AND e.estado='inscripciones_abiertas';
 IF p_action='state' THEN
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) j WHERE j<>'withdrawals_only') THEN RAISE EXCEPTION 'KX_EVENT_REG_INVALID';END IF;
 ELSE
  v_key:=nullif(p_payload->>'request_id','')::uuid;IF v_key IS NULL THEN RAISE EXCEPTION 'KX_EVENT_REG_INVALID';END IF;
  v_digest:=encode(sha256(convert_to((p_payload-'request_id')::text,'UTF8')),'hex');
  INSERT INTO kx_event_club_reg_private.requests(id,actor,subject_type,subject_id,event_id,operation,digest) VALUES(v_key,u,p_subject_type,p_subject_id,e.id,p_action,v_digest) ON CONFLICT(id) DO NOTHING;
  SELECT * INTO k FROM kx_event_club_reg_private.requests z WHERE z.id=v_key FOR UPDATE;
  IF k.actor IS DISTINCT FROM u OR k.subject_type IS DISTINCT FROM p_subject_type OR k.subject_id IS DISTINCT FROM p_subject_id OR k.event_id IS DISTINCT FROM e.id OR k.operation IS DISTINCT FROM p_action OR k.digest IS DISTINCT FROM v_digest THEN RAISE EXCEPTION 'KX_EVENT_REG_REPLAY' USING ERRCODE='42501';END IF;
  IF k.revision IS NULL THEN
   IF p_action='propose' THEN
    IF p_subject_type<>'club' OR NOT v_new OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) j WHERE j NOT IN('request_id','license_id','source_version','declared_weight')) THEN RAISE EXCEPTION 'KX_EVENT_REG_FORBIDDEN' USING ERRCODE='42501';END IF;
    v_license:=nullif(p_payload->>'license_id','')::uuid;v_weight:=(p_payload->>'declared_weight')::numeric;
    IF v_weight IS NULL OR v_weight<=0 OR v_weight>=500 OR v_weight<>round(v_weight,2) THEN RAISE EXCEPTION 'KX_EVENT_REG_WEIGHT';END IF;
    PERFORM kx_event_club_reg_private.lock_source(e.id,p_subject_id,v_license);
    SELECT * INTO pre FROM kx_event_club_reg_private.source(e.id,p_subject_id,v_license,NULL);
    IF NOT FOUND OR pre.scope_version IS DISTINCT FROM p_payload->>'source_version' THEN RAISE EXCEPTION 'KX_EVENT_REG_SOURCE_CHANGED';END IF;
    SELECT * INTO v FROM kx_event_club_reg_private.source(e.id,p_subject_id,v_license,v_weight);
    IF NOT FOUND OR NOT kx_event_fed_coord_private.club_staff(p_subject_id,u) THEN RAISE EXCEPTION 'KX_EVENT_REG_NOT_ELIGIBLE';END IF;
    IF NOT kx_event_club_reg_private.capacity_ok(e.id,p_subject_id,v.capacity) THEN RAISE EXCEPTION 'KX_EVENT_REG_CAPACITY';END IF;
    INSERT INTO kx_event_club_reg_private.proposals(event_id,club_id,holder_id,holder_profile_id,license_id,member_id,federation_id,competitor_social_id,club_social_id,scope_version,event_name,club_name,federation_name,discipline,category,declared_weight,created_by)
    VALUES(e.id,p_subject_id,v.holder_id,v.holder_profile_id,v_license,v.member_id,v.federation_id,v.competitor_social_id,v.club_social_id,v.scope_version,e.nombre,(SELECT c.nombre FROM public.clubes c WHERE c.id=p_subject_id),(SELECT d.nombre_publico FROM public.perfiles_kombax_directos d WHERE d.id=v.federation_id),v.discipline,v.category,v_weight,u) RETURNING * INTO q;
   ELSE
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) j WHERE j NOT IN('request_id','proposal_id','expected_revision','scope_version','withdrawals_only')) THEN RAISE EXCEPTION 'KX_EVENT_REG_INVALID';END IF;
    v_proposal:=nullif(p_payload->>'proposal_id','')::uuid;v_rev:=(p_payload->>'expected_revision')::int;
    SELECT * INTO q FROM kx_event_club_reg_private.proposals x WHERE x.id=v_proposal AND x.event_id=e.id FOR UPDATE;
    IF q.id IS NULL OR q.revision IS DISTINCT FROM v_rev OR (p_subject_type='club' AND (q.club_id<>p_subject_id OR p_action<>'cancel')) OR (p_subject_type='competidor' AND (q.holder_id<>u OR q.holder_profile_id<>p_subject_id OR p_action='cancel')) THEN RAISE EXCEPTION 'KX_EVENT_REG_FORBIDDEN' USING ERRCODE='42501';END IF;
    IF p_action='confirm' THEN
     IF NOT v_new OR q.status<>'pending' OR p_payload->>'scope_version' IS DISTINCT FROM q.scope_version THEN RAISE EXCEPTION 'KX_EVENT_REG_STALE';END IF;
     PERFORM 1 FROM public.miembros_club mc WHERE mc.club_id=q.club_id AND mc.perfil_id=q.created_by AND mc.activo AND (mc.rol::text IN('direccion','secretaria') OR mc.coordinacion) FOR SHARE;
     PERFORM 1 FROM auth.users WHERE id=q.created_by FOR SHARE;
     PERFORM kx_event_club_reg_private.lock_source(e.id,q.club_id,q.license_id);
     SELECT * INTO v FROM kx_event_club_reg_private.source(e.id,q.club_id,q.license_id,q.declared_weight);
     IF NOT FOUND OR v.scope_version<>q.scope_version OR NOT kx_event_club_reg_private.holder(p_subject_id,u) OR NOT kx_event_fed_coord_private.club_staff(q.club_id,q.created_by) THEN RAISE EXCEPTION 'KX_EVENT_REG_SOURCE_CHANGED';END IF;
     IF NOT kx_event_club_reg_private.capacity_ok(e.id,q.club_id,v.capacity,q.id) THEN RAISE EXCEPTION 'KX_EVENT_REG_CAPACITY';END IF;
     IF EXISTS(SELECT 1 FROM public.kombax_evento_participantes_publicos p JOIN public.kombax_social_perfiles sp ON sp.id=p.competidor_social_profile_id JOIN public.perfiles_kombax_directos d ON d.id=sp.perfil_directo_id WHERE p.evento_id=e.id AND p.estado_inscripcion<>'retirada' AND d.perfil_id=u) THEN RAISE EXCEPTION 'KX_EVENT_REG_NOT_ELIGIBLE';END IF;
     UPDATE kx_event_club_reg_private.proposals SET status='confirming' WHERE id=q.id;
     INSERT INTO public.kombax_evento_participantes_publicos(evento_id,origen,competidor_social_profile_id,presentado_por_social_profile_id,club_social_profile_id,nombre_publico,club_nombre,disciplina,categoria,peso,estado_inscripcion,visible_publico,creado_por)
     VALUES(e.id,'kombax',q.competitor_social_id,q.competitor_social_id,q.club_social_id,v.holder_name,'',q.discipline,q.category,q.declared_weight,'pendiente',false,u) RETURNING id INTO v_reg;
     UPDATE kx_event_club_reg_private.proposals SET status='registered',registration_id=v_reg,revision=revision+1,decided_by=u,decided_at=now() WHERE id=q.id RETURNING * INTO q;
     -- Existing explicit license consent, using the same authenticated holder and
     -- only after canonical row exists. A failure rolls back the entire operation.
     v_preview:=public.app_kx_event_license_consent_v1(e.id,v_reg,q.license_id,'preview',NULL);
     v_ack:=public.app_kx_event_license_consent_v1(e.id,v_reg,q.license_id,'consent',v_preview->>'scope_version');
     IF v_ack->>'status' IS DISTINCT FROM 'consented' THEN RAISE EXCEPTION 'KX_EVENT_REG_CONSENT';END IF;
    ELSE
     IF (p_action IN('reject','cancel') AND q.status<>'pending') OR (p_action='withdraw' AND q.status NOT IN('pending','registered','consent_withdrawn')) THEN RAISE EXCEPTION 'KX_EVENT_REG_STALE';END IF;
     IF p_action='withdraw' AND q.status IN('registered','consent_withdrawn') THEN
      -- A generated private draft is not an official bout or a reason to block
      -- the holder. Cancel only exact linked private proposals; retain audit.
      UPDATE public.kombax_evento_combates_publicos f SET estado='cancelado',visible_publico=false,actualizado_en=now()
      WHERE f.evento_id=e.id AND f.estado='propuesto' AND NOT f.visible_publico AND q.registration_id IN(f.participante_a_id,f.participante_b_id)
      AND EXISTS(SELECT 1 FROM kx_event_match_private.proposals mp WHERE mp.event_id=e.id AND mp.fight_id=f.id AND mp.anchor_id=f.participante_a_id AND mp.candidate_id=f.participante_b_id);
      -- Withdraw license permission even if a real active fight needs organizer
      -- resolution. Never delete or alter an approved match/result.
      PERFORM public.app_kx_event_license_consent_v1(e.id,q.registration_id,q.license_id,'withdraw',NULL);
      IF EXISTS(SELECT 1 FROM public.kombax_evento_combates_publicos f WHERE f.evento_id=e.id AND f.estado NOT IN('cancelado','finalizado') AND q.registration_id IN(f.participante_a_id,f.participante_b_id)) THEN
       UPDATE kx_event_club_reg_private.proposals SET status='consent_withdrawn',revision=revision+1,decided_by=u,decided_at=now() WHERE id=q.id RETURNING * INTO q;
      ELSE
       UPDATE public.kombax_evento_participantes_publicos p SET estado_inscripcion='retirada',visible_publico=false,actualizado_en=now() WHERE p.id=q.registration_id AND p.evento_id=e.id AND p.creado_por=u;
       IF NOT FOUND THEN RAISE EXCEPTION 'KX_EVENT_REG_STALE';END IF;
       UPDATE kx_event_club_reg_private.proposals SET status='withdrawn',revision=revision+1,decided_by=u,decided_at=now() WHERE id=q.id RETURNING * INTO q;
      END IF;
     ELSE
      UPDATE kx_event_club_reg_private.proposals SET status=CASE p_action WHEN 'cancel' THEN 'cancelled' WHEN 'reject' THEN 'rejected' ELSE 'withdrawn' END,revision=revision+1,decided_by=u,decided_at=now() WHERE id=q.id RETURNING * INTO q;
     END IF;
    END IF;
   END IF;
   UPDATE kx_event_club_reg_private.requests z SET proposal_id=q.id,revision=q.revision WHERE z.id=v_key RETURNING * INTO k;
  END IF;
  v_result:=jsonb_build_object('request_id',k.id,'proposal_id',k.proposal_id,'operation',k.operation,'revision',k.revision);
 END IF;
 IF v_new AND p_subject_type='club' THEN
  SELECT coalesce(jsonb_agg(z.row ORDER BY z.id),'[]'::jsonb) INTO candidates FROM (
   SELECT l.id,jsonb_build_object('license_id',l.id,'name',src.holder_name,'discipline',src.discipline,'category',src.category,'weight_min',src.weight_min,'weight_max',src.weight_max,'source_version',src.scope_version) row
   FROM public.kombax_federation_licenses_v200 l JOIN LATERAL kx_event_club_reg_private.source(e.id,p_subject_id,l.id,NULL) src ON true
   WHERE l.club_id=p_subject_id AND NOT EXISTS(SELECT 1 FROM kx_event_club_reg_private.proposals pr WHERE pr.event_id=e.id AND pr.club_id=p_subject_id AND pr.holder_id=src.holder_id AND pr.status IN('pending','confirming','registered','consent_withdrawn'))
   ORDER BY l.id LIMIT 100
  ) z;
 END IF;
 SELECT coalesce(jsonb_agg(z.row ORDER BY z.id),'[]'::jsonb) INTO items FROM (
 SELECT x.id,jsonb_build_object('id',x.id,'revision',x.revision,'status',x.status,'registration_id',CASE WHEN view_scope.allowed THEN x.registration_id ELSE NULL END,'scope_version',CASE WHEN v_new AND p_subject_type='competidor' AND x.status='pending' THEN x.scope_version ELSE NULL END,
 'event_name',CASE WHEN view_scope.allowed THEN x.event_name ELSE '' END,'club_name',CASE WHEN view_scope.allowed THEN x.club_name ELSE '' END,'federation_name',CASE WHEN view_scope.allowed THEN x.federation_name ELSE '' END,'name',CASE WHEN view_scope.allowed THEN sp.nombre_publico ELSE '' END,'discipline',CASE WHEN view_scope.allowed THEN x.discipline ELSE '' END,'category',CASE WHEN view_scope.allowed THEN x.category ELSE '' END,'declared_weight',CASE WHEN view_scope.allowed THEN x.declared_weight ELSE NULL END,
 'can_confirm',v_new AND p_subject_type='competidor' AND x.status='pending' AND EXISTS(SELECT 1 FROM kx_event_club_reg_private.source(e.id,x.club_id,x.license_id,x.declared_weight) src WHERE src.scope_version=x.scope_version),
 'can_reject',p_subject_type='competidor' AND x.status='pending','can_withdraw',p_subject_type='competidor' AND x.status IN('pending','registered','consent_withdrawn'),'can_cancel',p_subject_type='club' AND x.status='pending') row
 FROM kx_event_club_reg_private.proposals x LEFT JOIN public.kombax_social_perfiles sp ON sp.id=x.competitor_social_id AND sp.visible AND sp.estado='activo'
 CROSS JOIN LATERAL (SELECT v_enabled AND (p_subject_type='competidor' OR kx_event_club_reg_private.club_view_current(x)) allowed) view_scope
 WHERE x.event_id=e.id AND ((p_subject_type='club' AND x.club_id=p_subject_id) OR (p_subject_type='competidor' AND x.holder_profile_id=p_subject_id AND x.holder_id=u)) ORDER BY x.id LIMIT 100
 ) z;
 RETURN jsonb_build_object('event_id',e.id,'subject_type',p_subject_type,'subject_id',p_subject_id,'enabled',v_enabled,'event_name',CASE WHEN v_enabled THEN coalesce((SELECT pr.event_name FROM kx_event_club_reg_private.proposals pr WHERE pr.event_id=e.id AND ((p_subject_type='club' AND pr.club_id=p_subject_id) OR (p_subject_type='competidor' AND pr.holder_profile_id=p_subject_id AND pr.holder_id=u)) ORDER BY pr.created_at DESC LIMIT 1),e.nombre) ELSE '' END,'candidates',candidates,'items',items)||CASE WHEN v_result IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('receipt',v_result) END;
END $s$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_event_club_reg_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.app_kx_event_club_registration_v1(uuid,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_club_registration_v1(uuid,text,uuid,text,jsonb) TO authenticated;
COMMIT;
