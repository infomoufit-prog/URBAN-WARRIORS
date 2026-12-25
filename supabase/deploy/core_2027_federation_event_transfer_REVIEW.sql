-- REVIEW only. Institutional coordination references, not registration writes.
-- Requires the staged bilateral affiliation + coordination overlays, R261 internal
-- event connections, the canonical Events schema and lifecycle guard.
-- Neither tickets, license records, private member fields nor photos are copied.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_fed_event_transfer_private;
REVOKE ALL ON SCHEMA kx_fed_event_transfer_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS kx_fed_event_transfer_private.config(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false
);
INSERT INTO kx_fed_event_transfer_private.config(singleton,enabled) VALUES(true,false) ON CONFLICT(singleton) DO NOTHING;
ALTER TABLE kx_fed_event_transfer_private.config ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS kx_fed_event_transfer_private.proposals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),relationship_id uuid NOT NULL,event_id uuid NOT NULL,
 term_id uuid NOT NULL,epoch uuid NOT NULL,club_id uuid NOT NULL,federation_id uuid NOT NULL,
 created_by uuid NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','approved','rejected','withdrawn','cancelled')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),updated_by uuid NOT NULL,
 FOREIGN KEY(event_id) REFERENCES public.kombax_eventos_publicos(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS kx_fed_event_transfer_scope ON kx_fed_event_transfer_private.proposals(relationship_id,event_id,term_id,epoch,created_at DESC,id);
CREATE TABLE IF NOT EXISTS kx_fed_event_transfer_private.items(
 proposal_id uuid NOT NULL REFERENCES kx_fed_event_transfer_private.proposals(id) ON DELETE RESTRICT,
 source text NOT NULL CHECK(source IN('club_registration','event_registration')),source_id uuid NOT NULL,
 -- Member ID is a private deduplication reference only; never returned to federation.
 member_key uuid NOT NULL,source_version text NOT NULL,
 relationship_id uuid NOT NULL,event_id uuid NOT NULL,term_id uuid NOT NULL,epoch uuid NOT NULL,
 active boolean NOT NULL DEFAULT true, PRIMARY KEY(proposal_id,source,source_id),UNIQUE(proposal_id,member_key)
);
CREATE UNIQUE INDEX IF NOT EXISTS kx_fed_event_transfer_one_active_member ON kx_fed_event_transfer_private.items(relationship_id,event_id,term_id,epoch,member_key) WHERE active;
CREATE TABLE IF NOT EXISTS kx_fed_event_transfer_private.requests(
 request_key uuid PRIMARY KEY, actor uuid NOT NULL,side text NOT NULL CHECK(side IN('club','federation')),
 relationship_id uuid NOT NULL,event_id uuid NOT NULL,term_id uuid NOT NULL,epoch uuid NOT NULL,
 operation text NOT NULL CHECK(operation IN('submit','approve','reject','withdraw','cancel')),
 payload_digest text NOT NULL,proposal_id uuid REFERENCES kx_fed_event_transfer_private.proposals(id),
 result_revision integer,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((proposal_id IS NULL)=(result_revision IS NULL))
);
ALTER TABLE kx_fed_event_transfer_private.proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_event_transfer_private.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_event_transfer_private.requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_fed_event_transfer_private FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private.active_account(p_actor uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=p_actor AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND NOT coalesce(a.is_anonymous,false))
$s$;

-- Independently check the canonical R64.2 institutional entitlement even when the
-- calling actor is a club rather than the federation's owner. No impersonation.
CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private.organizer_eligible(p_federation uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d
 WHERE d.id=p_federation AND d.tipo='federacion' AND d.estado='activo'
 AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal' AND d.workflow_estado IN('verified','limited')
 AND kx_fed_event_transfer_private.active_account(d.perfil_id)
 AND (EXISTS(SELECT 1 FROM public.kombax_entitlements e WHERE e.sujeto_tipo='perfil_directo' AND e.sujeto_id=d.id AND e.capacidad_clave='events.public.organize' AND e.activa AND e.inicia_en<=now() AND (e.termina_en IS NULL OR e.termina_en>now()))
 OR kombax_commercial.active_plan_r64('direct_profile',d.id) IN('federation','federation_partner','federacion_institucional')
))
$s$;
CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private.event_available(p_event uuid,p_federation uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT EXISTS(SELECT 1 FROM public.kombax_eventos_publicos e
 WHERE e.id=p_event AND e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=p_federation
 AND e.tipo IN('open','interclub','velada','campeonato','torneo','federativo','exhibicion')
 AND e.estado IN('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo')
 AND e.visibilidad='publico' AND e.publicado_en<=now() AND public.app_kombax_event_visibility_mode_v236(e.id)='public'
 AND (e.fecha_fin IS NULL OR e.fecha_fin>=now())
 AND NOT EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions a WHERE a.event_id=e.id))
$s$;
CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private.actor_cleanup_allowed(p_side text,p_subject uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT kx_fed_event_transfer_private.active_account(auth.uid()) AND CASE p_side
 WHEN 'club' THEN EXISTS(SELECT 1 FROM public.clubes c WHERE c.id=p_subject AND c.activo)
 AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=p_subject AND m.perfil_id=auth.uid() AND m.activo AND (m.rol::text IN('direccion','secretaria') OR coalesce(m.coordinacion,false)))
 AND coalesce(public.app_kombax_club_federation_staff_v200(p_subject),false)
 AND coalesce(public.app_puede_gestionar_eventos_v033(p_subject),false)
 WHEN 'federation' THEN EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=p_subject AND d.perfil_id=auth.uid() AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal' AND d.workflow_estado IN('verified','limited'))
 ELSE false END
$s$;
CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private.actor_allowed(p_side text,p_subject uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT kx_fed_event_transfer_private.actor_cleanup_allowed(p_side,p_subject) AND CASE WHEN p_side='federation' THEN
 kx_fed_event_transfer_private.organizer_eligible(p_subject)
 AND coalesce(public.app_kombax_eventos_sujeto_puede_organizar_v160('perfil_directo',p_subject),false)
 ELSE true END
$s$;
-- Exact individual self-registration in the federation's canonical public event.
-- The participant's own actor submitted this specific event, not a club/organizer
-- acting for somebody else. Adult account DOB must agree with the exact current
-- club member account; an unverified/missing/ambiguous record is excluded. No
-- R261 participant share, ticket buyer, age, mass roster or other private fields.
CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private.self_registrations(p_club uuid,p_event uuid)
RETURNS TABLE(source_id uuid,member_key uuid,source_version text,name text,discipline text,category text,status text,club_visible boolean)
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT p.id,s.id,encode(sha256(convert_to(jsonb_build_array(p.actualizado_en,s.actualizado_en,p.competidor_social_profile_id,sp.perfil_directo_id,p.club_social_profile_id,p.estado_inscripcion,p.visible_publico,p.nombre_publico,p.disciplina,p.categoria)::text,'UTF8')),'hex'),
 p.nombre_publico,p.disciplina,p.categoria,p.estado_inscripcion,(p.estado_inscripcion='aceptada' AND p.visible_publico)
 FROM public.kombax_evento_participantes_publicos p
 JOIN public.kombax_social_perfiles cp ON cp.id=p.club_social_profile_id AND cp.sujeto_tipo='club' AND cp.club_id=p_club AND cp.estado='activo' AND cp.visible
 JOIN public.kombax_social_perfiles sp ON sp.id=p.competidor_social_profile_id AND sp.id=p.presentado_por_social_profile_id AND sp.sujeto_tipo='perfil_directo' AND sp.estado='activo' AND sp.visible
 JOIN public.perfiles_kombax_directos d ON d.id=sp.perfil_directo_id AND d.perfil_id=p.creado_por AND d.tipo='competidor' AND d.estado='activo' AND d.moderacion_estado='normal' AND d.workflow_estado NOT IN('archived','suspended','closed','archivado','suspendido','cerrado')
 JOIN public.socios s ON s.club_id=p_club AND s.perfil_id=d.perfil_id AND s.estado='activo' AND s.kombax_acceso_estado='activo' AND s.kombax_acceso_modo='alumno'
 JOIN public.kombax_account_private_r117 a ON a.perfil_id=d.perfil_id AND a.fecha_nacimiento=s.fecha_nacimiento
 WHERE p.evento_id=p_event AND p.origen='kombax' AND p.estado_inscripcion IN('pendiente','aceptada')
 AND kx_fed_event_transfer_private.active_account(d.perfil_id)
 AND a.fecha_nacimiento BETWEEN (current_date-interval '120 years')::date AND (current_date-interval '18 years')::date
 AND NOT EXISTS(SELECT 1 FROM public.socios sx WHERE sx.club_id=p_club AND sx.perfil_id=d.perfil_id AND sx.estado='activo' AND sx.id<>s.id)

$s$;

-- Only references to actual confirmed internal registrations in an explicitly
-- connected approved club event. Prefer the already-existing self-registration
-- if a person has both records. Never match names, tickets or an entire roster.
CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private.candidates(p_club uuid,p_event uuid)
RETURNS TABLE(source text,source_id uuid,member_key uuid,source_version text,name text,status text)
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT 'event_registration',p.source_id,p.member_key,p.source_version,p.name,p.status
 FROM (SELECT DISTINCT ON (pr.member_key) pr.* FROM kx_fed_event_transfer_private.self_registrations(p_club,p_event) pr WHERE pr.club_visible ORDER BY pr.member_key,pr.source_id) p
 UNION ALL
 SELECT 'club_registration',ep.id,s.id,encode(sha256(convert_to(jsonb_build_array(c.id,c.updated_at,ep.actualizado_en,s.actualizado_en,ep.estado,ep.nombre,ep.apellidos,c.status,c.authorization_status,s.estado)::text,'UTF8')),'hex'),
 trim(concat_ws(' ',ep.nombre,ep.apellidos)),ep.estado
 FROM public.kombax_event_connections_v220 c
 JOIN public.eventos_competicion ce ON ce.id=c.internal_event_id AND ce.club_id=p_club AND ce.ciclo_estado='activo' AND ce.estado IN('abierto','cerrado')
 JOIN public.evento_participantes ep ON ep.evento_id=ce.id AND ep.club_id=p_club AND ep.estado='confirmado' AND NOT ep.externo
 JOIN public.socios s ON s.id=ep.socio_id AND s.club_id=p_club AND s.estado='activo'
 WHERE c.owner_club_id=p_club AND c.public_event_id=p_event AND c.status='connected' AND c.authorization_status='approved'
 AND c.authorized_by IS NOT NULL AND c.authorized_at IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM kx_fed_event_transfer_private.self_registrations(p_club,p_event) pr WHERE pr.member_key=s.id AND pr.club_visible)
$s$;
CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private.lock_sources(p_club uuid,p_event uuid,p_selection jsonb) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $s$
BEGIN
 PERFORM 1 FROM public.evento_participantes ep JOIN public.socios s ON s.id=ep.socio_id AND s.club_id=p_club
 JOIN public.eventos_competicion ce ON ce.id=ep.evento_id AND ce.club_id=p_club AND ce.ciclo_estado='activo'
 JOIN public.kombax_event_connections_v220 c ON c.internal_event_id=ce.id AND c.owner_club_id=p_club AND c.public_event_id=p_event
 WHERE ep.club_id=p_club AND ep.id IN(SELECT (j->>'id')::uuid FROM jsonb_array_elements(p_selection) j WHERE j->>'source'='club_registration')
 FOR SHARE OF ep,s,ce,c;
 PERFORM 1 FROM public.kombax_evento_participantes_publicos p
 JOIN public.kombax_social_perfiles cp ON cp.id=p.club_social_profile_id AND cp.club_id=p_club
 JOIN public.kombax_social_perfiles sp ON sp.id=p.competidor_social_profile_id
 JOIN public.perfiles_kombax_directos d ON d.id=sp.perfil_directo_id
 JOIN public.socios s ON s.club_id=p_club AND s.perfil_id=d.perfil_id
 JOIN public.kombax_account_private_r117 a ON a.perfil_id=d.perfil_id
 JOIN auth.users u ON u.id=d.perfil_id
 WHERE p.evento_id=p_event AND p.id IN(SELECT (j->>'id')::uuid FROM jsonb_array_elements(p_selection) j WHERE j->>'source'='event_registration')
 FOR SHARE OF p,cp,sp,d,s,a,u;
END $s$;

CREATE OR REPLACE FUNCTION public.app_kx_fed_event_transfer_v1(p_relationship_id uuid,p_event_id uuid,p_side text,p_action text DEFAULT 'state',p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE
 u uuid:=auth.uid();r public.kombax_federation_club_relationships_v200%ROWTYPE;e public.kombax_eventos_publicos%ROWTYPE;
 t kx_fed_aff_private.terms%ROWTYPE;l kx_fed_coord_private.links%ROWTYPE;
 q kx_fed_event_transfer_private.proposals%ROWTYPE;k kx_fed_event_transfer_private.requests%ROWTYPE;
 subject uuid;filter_event uuid;lim integer;off integer;ct integer;enabled boolean:=false;open_for_submission boolean:=false;feature_enabled boolean:=false;cleanup_only boolean:=false;event_matches boolean:=false;op_term uuid;op_epoch uuid;
 v_proposal_id uuid;v_request_key uuid;rev integer;normalized jsonb;digest text;selection jsonb;
 rows jsonb:='[]';choices jsonb:='[]';registered jsonb:='[]';receipt jsonb;available integer;selected integer;response jsonb;
BEGIN
 IF NOT kx_fed_event_transfer_private.active_account(u) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_AUTH' USING ERRCODE='42501';END IF;
 IF p_side IS NULL OR p_side NOT IN('club','federation') OR p_action IS NULL OR p_action NOT IN('index','state','submit','approve','reject','withdraw','cancel')
 OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR length(p_payload::text)>24000 THEN RAISE EXCEPTION 'KX_FED_TRANSFER_INVALID' USING ERRCODE='22023';END IF;
 SELECT c.enabled INTO feature_enabled FROM kx_fed_event_transfer_private.config c WHERE c.singleton FOR SHARE;feature_enabled:=coalesce(feature_enabled,false);
 IF p_action='index' THEN
   IF p_relationship_id IS NOT NULL OR p_event_id IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x NOT IN('subject_id','event_id','limit','offset','withdrawals_only')) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_INVALID' USING ERRCODE='22023';END IF;
   subject:=nullif(p_payload->>'subject_id','')::uuid;filter_event:=nullif(p_payload->>'event_id','')::uuid;
   lim:=coalesce((p_payload->>'limit')::integer,30);off:=coalesce((p_payload->>'offset')::integer,0);
   IF p_payload ? 'withdrawals_only' AND jsonb_typeof(p_payload->'withdrawals_only')<>'boolean' THEN RAISE EXCEPTION 'KX_FED_TRANSFER_INVALID' USING ERRCODE='22023';END IF;
   cleanup_only:=NOT feature_enabled OR NOT kx_fed_event_transfer_private.actor_allowed(p_side,subject) OR coalesce((p_payload->>'withdrawals_only')::boolean,false);
   IF lim NOT BETWEEN 1 AND 50 OR off NOT BETWEEN 0 AND 10000 OR NOT kx_fed_event_transfer_private.actor_cleanup_allowed(p_side,subject) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_FORBIDDEN' USING ERRCODE='42501';END IF;
   IF cleanup_only THEN
     SELECT coalesce(jsonb_agg(x.row ORDER BY x.event_id,x.relationship_id),'[]'::jsonb),count(*)::integer INTO rows,ct FROM (
      SELECT rr.id relationship_id,ee.id event_id,jsonb_build_object('relationship_id',rr.id,'event_id',ee.id,'club_id',rr.club_id,'federation_id',rr.federation_profile_id,
       'event_name',CASE WHEN kx_fed_event_transfer_private.event_available(ee.id,rr.federation_profile_id) THEN ee.nombre ELSE '' END,
       'club_name',cc.nombre,'federation_name',ff.nombre_publico,'enabled',false,'withdrawals_only',true) row
      FROM public.kombax_federation_club_relationships_v200 rr JOIN public.clubes cc ON cc.id=rr.club_id
      JOIN public.perfiles_kombax_directos ff ON ff.id=rr.federation_profile_id
      JOIN public.kombax_eventos_publicos ee ON EXISTS(SELECT 1 FROM kx_fed_event_transfer_private.proposals pr WHERE pr.relationship_id=rr.id AND pr.event_id=ee.id AND pr.club_id=rr.club_id AND pr.federation_id=rr.federation_profile_id AND pr.status IN('pending','approved'))
      WHERE (CASE WHEN p_side='club' THEN rr.club_id=subject ELSE rr.federation_profile_id=subject END) AND (filter_event IS NULL OR ee.id=filter_event)
      ORDER BY ee.id,rr.id LIMIT lim+1 OFFSET off
     ) x;
     IF ct>lim THEN rows:=rows-lim;END IF;
     RETURN jsonb_build_object('subject_id',subject,'side',p_side,'items',rows,'has_more',ct>lim,'withdrawals_only',true);
   END IF;
   SELECT coalesce(jsonb_agg(x.row ORDER BY x.event_date NULLS LAST,x.event_id,x.relationship_id),'[]'::jsonb),count(*)::integer INTO rows,ct FROM (
    SELECT rr.id relationship_id,ee.id event_id,ee.fecha_inicio event_date,jsonb_build_object('relationship_id',rr.id,'event_id',ee.id,'club_id',rr.club_id,'federation_id',rr.federation_profile_id,
     'event_name',ee.nombre,'club_name',cc.nombre,'federation_name',ff.nombre_publico,
     'enabled',EXISTS(SELECT 1 FROM kx_fed_aff_private.terms tt JOIN kx_fed_coord_private.links ll ON ll.relationship_id=tt.relationship_id AND ll.relationship_version=rr.updated_at AND ll.club_enabled AND ll.federation_enabled
      WHERE tt.relationship_id=rr.id AND tt.club_id=rr.club_id AND tt.federation_profile_id=rr.federation_profile_id AND tt.ended_at IS NULL AND current_date BETWEEN tt.valid_from AND tt.valid_until)) row
    FROM public.kombax_federation_club_relationships_v200 rr JOIN public.clubes cc ON cc.id=rr.club_id AND cc.activo
    JOIN public.perfiles_kombax_directos ff ON ff.id=rr.federation_profile_id
    JOIN public.kombax_eventos_publicos ee ON ee.creador_perfil_directo_id=ff.id
    WHERE rr.status='active' AND (CASE WHEN p_side='club' THEN rr.club_id=subject ELSE rr.federation_profile_id=subject END)
    AND (filter_event IS NULL OR ee.id=filter_event) AND kx_fed_event_transfer_private.organizer_eligible(ff.id)
    AND kx_fed_event_transfer_private.event_available(ee.id,ff.id)
    AND (p_side='club' OR coalesce(public.app_kombax_evento_puede_gestionar_v160(ee.id),false))
    ORDER BY ee.fecha_inicio NULLS LAST,ee.id,rr.id LIMIT lim+1 OFFSET off
   ) x;
   IF ct>lim THEN rows:=rows-lim;END IF;
   RETURN jsonb_build_object('subject_id',subject,'side',p_side,'items',rows,'has_more',ct>lim,'withdrawals_only',false);
 END IF;
 IF p_relationship_id IS NULL OR p_event_id IS NULL THEN RAISE EXCEPTION 'KX_FED_TRANSFER_INVALID' USING ERRCODE='22023';END IF;
 -- Serialize writes per relationship; lock exact authorization-bearing objects
 -- against simultaneous affiliation, consent and event lifecycle changes.
 PERFORM 1 FROM auth.users a WHERE a.id=u FOR SHARE;
 IF p_action='state' THEN
   SELECT * INTO r FROM public.kombax_federation_club_relationships_v200 rr WHERE rr.id=p_relationship_id FOR SHARE;
 ELSE SELECT * INTO r FROM public.kombax_federation_club_relationships_v200 rr WHERE rr.id=p_relationship_id FOR UPDATE;END IF;
 IF p_side='club' AND r.id IS NOT NULL THEN
   PERFORM 1 FROM public.miembros_club m WHERE m.club_id=r.club_id AND m.perfil_id=u AND m.activo AND (m.rol::text IN('direccion','secretaria') OR coalesce(m.coordinacion,false)) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'KX_FED_TRANSFER_FORBIDDEN' USING ERRCODE='42501';END IF;
 END IF;
 IF r.id IS NULL OR NOT kx_fed_event_transfer_private.actor_cleanup_allowed(p_side,CASE WHEN p_side='club' THEN r.club_id ELSE r.federation_profile_id END) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.clubes WHERE id=r.club_id AND activo FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'KX_FED_TRANSFER_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.perfiles_kombax_directos d WHERE d.id=r.federation_profile_id AND d.tipo='federacion' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_FED_TRANSFER_FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT * INTO e FROM public.kombax_eventos_publicos a WHERE a.id=p_event_id FOR SHARE;
 IF e.id IS NULL THEN RAISE EXCEPTION 'KX_FED_TRANSFER_FORBIDDEN' USING ERRCODE='42501';END IF;
 event_matches:=coalesce(e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=r.federation_profile_id AND (p_side='club' OR coalesce(public.app_kombax_evento_puede_gestionar_v160(e.id),false)),false);
 IF NOT event_matches AND NOT EXISTS(SELECT 1 FROM kx_fed_event_transfer_private.proposals pr WHERE pr.relationship_id=r.id AND pr.event_id=e.id AND pr.club_id=r.club_id AND pr.federation_id=r.federation_profile_id) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.kombax_event_visibility_v236 v WHERE v.event_id=e.id FOR SHARE;
 SELECT * INTO t FROM kx_fed_aff_private.terms tt WHERE tt.relationship_id=r.id AND tt.club_id=r.club_id AND tt.federation_profile_id=r.federation_profile_id AND tt.ended_at IS NULL AND current_date BETWEEN tt.valid_from AND tt.valid_until FOR SHARE;
 SELECT * INTO l FROM kx_fed_coord_private.links ll WHERE ll.relationship_id=r.id AND ll.relationship_version=r.updated_at AND ll.club_enabled AND ll.federation_enabled FOR SHARE;
 enabled:=feature_enabled AND kx_fed_event_transfer_private.actor_allowed(p_side,CASE WHEN p_side='club' THEN r.club_id ELSE r.federation_profile_id END) AND event_matches AND r.status='active' AND t.id IS NOT NULL AND l.epoch IS NOT NULL AND kx_fed_event_transfer_private.organizer_eligible(r.federation_profile_id)
 AND kx_fed_event_transfer_private.event_available(e.id,r.federation_profile_id);
 enabled:=coalesce(enabled,false);op_term:=t.id;op_epoch:=l.epoch;
 open_for_submission:=enabled AND e.estado IN('publicado','inscripciones_abiertas','proximo');
 IF p_action='state' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x<>'withdrawals_only') OR (p_payload ? 'withdrawals_only' AND jsonb_typeof(p_payload->'withdrawals_only')<>'boolean') THEN RAISE EXCEPTION 'KX_FED_TRANSFER_INVALID' USING ERRCODE='22023';END IF;
   cleanup_only:=NOT enabled OR coalesce((p_payload->>'withdrawals_only')::boolean,false);
   IF cleanup_only THEN enabled:=false;open_for_submission:=false;END IF;
 ELSE
   IF (p_action IN('submit','approve') AND NOT enabled) OR NOT kx_fed_event_transfer_private.actor_cleanup_allowed(p_side,CASE WHEN p_side='club' THEN r.club_id ELSE r.federation_profile_id END) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_DISABLED' USING ERRCODE='42501';END IF;
   v_request_key:=nullif(p_payload->>'request_key','')::uuid;
   IF v_request_key IS NULL OR (p_action IN('submit','withdraw') AND p_side<>'club') OR (p_action IN('approve','reject','cancel') AND p_side<>'federation') THEN RAISE EXCEPTION 'KX_FED_TRANSFER_FORBIDDEN' USING ERRCODE='42501';END IF;
   IF p_action='submit' THEN
     IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x NOT IN('request_key','selection')) OR jsonb_typeof(p_payload->'selection') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'KX_FED_TRANSFER_SELECTION' USING ERRCODE='22023';END IF;
     selection:=p_payload->'selection';IF jsonb_array_length(selection) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'KX_FED_TRANSFER_SELECTION' USING ERRCODE='22023';END IF;
     IF EXISTS(SELECT 1 FROM jsonb_array_elements(selection) j WHERE jsonb_typeof(j)<>'object' OR coalesce(j->>'source','') NOT IN('club_registration','event_registration') OR coalesce(j->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR coalesce(j->>'source_version','') !~ '^[0-9a-f]{64}$') THEN RAISE EXCEPTION 'KX_FED_TRANSFER_SELECTION' USING ERRCODE='22023';END IF;
     IF EXISTS(SELECT 1 FROM jsonb_array_elements(selection) j CROSS JOIN LATERAL jsonb_object_keys(j) x WHERE x NOT IN('source','id','source_version')) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_SELECTION' USING ERRCODE='22023';END IF;
     SELECT jsonb_agg(jsonb_build_object('source',j->>'source','id',(j->>'id')::uuid,'source_version',j->>'source_version') ORDER BY j->>'source',(j->>'id')::uuid),count(DISTINCT (j->>'source',(j->>'id')::uuid))::integer INTO normalized,ct FROM jsonb_array_elements(selection) j;
     IF ct<>jsonb_array_length(selection) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_DUPLICATE' USING ERRCODE='22023';END IF;
     selection:=normalized;
   ELSE
     IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x NOT IN('request_key','proposal_id','expected_revision','withdrawals_only')) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_INVALID' USING ERRCODE='22023';END IF;
     v_proposal_id:=nullif(p_payload->>'proposal_id','')::uuid;rev:=(p_payload->>'expected_revision')::integer;
     IF v_proposal_id IS NULL OR rev IS NULL OR rev<1 THEN RAISE EXCEPTION 'KX_FED_TRANSFER_REVISION' USING ERRCODE='22023';END IF;
     IF p_payload ? 'withdrawals_only' AND (jsonb_typeof(p_payload->'withdrawals_only')<>'boolean' OR p_action='approve') THEN RAISE EXCEPTION 'KX_FED_TRANSFER_INVALID' USING ERRCODE='22023';END IF;
     normalized:=jsonb_build_object('proposal_id',v_proposal_id,'expected_revision',rev,'withdrawals_only',coalesce((p_payload->>'withdrawals_only')::boolean,false));
     IF p_action IN('withdraw','reject','cancel') THEN
       SELECT * INTO q FROM kx_fed_event_transfer_private.proposals pr WHERE pr.id=v_proposal_id AND pr.relationship_id=r.id AND pr.event_id=e.id AND pr.club_id=r.club_id AND pr.federation_id=r.federation_profile_id FOR UPDATE;
       IF q.id IS NULL THEN RAISE EXCEPTION 'KX_FED_TRANSFER_FORBIDDEN' USING ERRCODE='42501';END IF;
       op_term:=q.term_id;op_epoch:=q.epoch;cleanup_only:=NOT enabled OR op_term IS DISTINCT FROM t.id OR op_epoch IS DISTINCT FROM l.epoch OR coalesce((p_payload->>'withdrawals_only')::boolean,false);
       IF cleanup_only THEN enabled:=false;open_for_submission:=false;END IF;
     END IF;
   END IF;
   digest:=encode(sha256(convert_to(normalized::text,'UTF8')),'hex');
   INSERT INTO kx_fed_event_transfer_private.requests(request_key,actor,side,relationship_id,event_id,term_id,epoch,operation,payload_digest) VALUES(v_request_key,u,p_side,r.id,e.id,op_term,op_epoch,p_action,digest) ON CONFLICT(request_key) DO NOTHING;
   SELECT * INTO k FROM kx_fed_event_transfer_private.requests a WHERE a.request_key=v_request_key FOR UPDATE;
   IF k.actor IS DISTINCT FROM u OR k.side IS DISTINCT FROM p_side OR k.relationship_id IS DISTINCT FROM r.id OR k.event_id IS DISTINCT FROM e.id OR k.term_id IS DISTINCT FROM op_term OR k.epoch IS DISTINCT FROM op_epoch OR k.operation IS DISTINCT FROM p_action OR k.payload_digest IS DISTINCT FROM digest THEN RAISE EXCEPTION 'KX_FED_TRANSFER_REQUEST_REUSED' USING ERRCODE='42501';END IF;
   IF k.result_revision IS NULL THEN
     IF p_action='submit' THEN
       IF NOT open_for_submission THEN RAISE EXCEPTION 'KX_FED_TRANSFER_CLOSED';END IF;
       PERFORM kx_fed_event_transfer_private.lock_sources(r.club_id,e.id,selection);
       IF NOT kx_fed_event_transfer_private.actor_allowed(p_side,r.club_id) OR NOT kx_fed_event_transfer_private.organizer_eligible(r.federation_profile_id) OR NOT kx_fed_event_transfer_private.event_available(e.id,r.federation_profile_id) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_DISABLED' USING ERRCODE='42501';END IF;
       SELECT count(*)::integer,count(DISTINCT c.member_key)::integer,count(*) FILTER(WHERE encode(sha256(convert_to(jsonb_build_array(c.source_version,t.id,l.epoch)::text,'UTF8')),'hex')=j->>'source_version')::integer INTO selected,available,ct FROM kx_fed_event_transfer_private.candidates(r.club_id,e.id) c JOIN jsonb_array_elements(selection) j ON c.source=j->>'source' AND c.source_id=(j->>'id')::uuid;
       IF selected<>jsonb_array_length(selection) OR available<>selected THEN RAISE EXCEPTION 'KX_FED_TRANSFER_NOT_ELIGIBLE' USING ERRCODE='42501';END IF;
       IF ct<>selected THEN RAISE EXCEPTION 'KX_FED_TRANSFER_SOURCE_CHANGED' USING ERRCODE='40001';END IF;
       INSERT INTO kx_fed_event_transfer_private.proposals(relationship_id,event_id,term_id,epoch,club_id,federation_id,created_by,updated_by) VALUES(r.id,e.id,t.id,l.epoch,r.club_id,r.federation_profile_id,u,u) RETURNING * INTO q;
       INSERT INTO kx_fed_event_transfer_private.items(proposal_id,source,source_id,member_key,source_version,relationship_id,event_id,term_id,epoch)
       SELECT q.id,c.source,c.source_id,c.member_key,c.source_version,r.id,e.id,t.id,l.epoch FROM kx_fed_event_transfer_private.candidates(r.club_id,e.id) c JOIN jsonb_array_elements(selection) j ON c.source=j->>'source' AND c.source_id=(j->>'id')::uuid AND encode(sha256(convert_to(jsonb_build_array(c.source_version,t.id,l.epoch)::text,'UTF8')),'hex')=j->>'source_version';
       GET DIAGNOSTICS ct=ROW_COUNT;IF ct<>selected THEN RAISE EXCEPTION 'KX_FED_TRANSFER_CHANGED';END IF;
     ELSE
       SELECT * INTO q FROM kx_fed_event_transfer_private.proposals pr WHERE pr.id=v_proposal_id AND pr.relationship_id=r.id AND pr.event_id=e.id AND pr.term_id=op_term AND pr.epoch=op_epoch AND pr.club_id=r.club_id AND pr.federation_id=r.federation_profile_id FOR UPDATE;
       IF q.id IS NULL OR q.revision<>rev THEN RAISE EXCEPTION 'KX_FED_TRANSFER_REVISION';END IF;
       IF p_action='approve' THEN
         IF NOT open_for_submission OR q.status<>'pending' THEN RAISE EXCEPTION 'KX_FED_TRANSFER_CLOSED';END IF;
         SELECT jsonb_agg(jsonb_build_object('source',i.source,'id',i.source_id)) INTO selection FROM kx_fed_event_transfer_private.items i WHERE i.proposal_id=q.id;
         PERFORM kx_fed_event_transfer_private.lock_sources(r.club_id,e.id,selection);
         IF NOT kx_fed_event_transfer_private.actor_allowed(p_side,r.federation_profile_id) OR NOT coalesce(public.app_kombax_evento_puede_gestionar_v160(e.id),false) OR NOT kx_fed_event_transfer_private.event_available(e.id,r.federation_profile_id) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_DISABLED' USING ERRCODE='42501';END IF;
         IF EXISTS(SELECT 1 FROM kx_fed_event_transfer_private.items i WHERE i.proposal_id=q.id AND NOT EXISTS(SELECT 1 FROM kx_fed_event_transfer_private.candidates(r.club_id,e.id) c WHERE c.source=i.source AND c.source_id=i.source_id AND c.member_key=i.member_key AND c.source_version=i.source_version)) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_STALE' USING ERRCODE='42501';END IF;
       ELSIF (p_action='reject' AND q.status<>'pending') OR (p_action='withdraw' AND q.status NOT IN('pending','approved')) OR (p_action='cancel' AND q.status NOT IN('pending','approved')) THEN RAISE EXCEPTION 'KX_FED_TRANSFER_TRANSITION';END IF;
       UPDATE kx_fed_event_transfer_private.proposals pr SET status=CASE p_action WHEN 'approve' THEN 'approved' WHEN 'reject' THEN 'rejected' WHEN 'withdraw' THEN 'withdrawn' ELSE 'cancelled' END,revision=q.revision+1,updated_at=now(),updated_by=u WHERE pr.id=q.id RETURNING * INTO q;
       IF q.status IN('rejected','withdrawn','cancelled') THEN UPDATE kx_fed_event_transfer_private.items i SET active=false WHERE i.proposal_id=q.id;END IF;
     END IF;
     UPDATE kx_fed_event_transfer_private.requests a SET proposal_id=q.id,result_revision=q.revision WHERE a.request_key=k.request_key RETURNING * INTO k;
   END IF;
   receipt:=jsonb_build_object('request_key',k.request_key,'proposal_id',k.proposal_id,'operation',k.operation,'revision',k.result_revision);
 END IF;
 IF enabled THEN
   IF p_side='club' THEN
     SELECT coalesce(jsonb_agg(z.row ORDER BY z.name,z.source,z.source_id),'[]'::jsonb) INTO choices FROM (
      SELECT c.name,c.source,c.source_id,jsonb_build_object('source',c.source,'id',c.source_id,'name',c.name,'status',c.status,'source_version',encode(sha256(convert_to(jsonb_build_array(c.source_version,t.id,l.epoch)::text,'UTF8')),'hex')) row
      FROM kx_fed_event_transfer_private.candidates(r.club_id,e.id) c
      WHERE NOT EXISTS(SELECT 1 FROM kx_fed_event_transfer_private.items i WHERE i.relationship_id=r.id AND i.event_id=e.id AND i.term_id=t.id AND i.epoch=l.epoch AND i.member_key=c.member_key AND i.active)
      ORDER BY c.name,c.source,c.source_id LIMIT 500
     ) z;
   ELSE
     -- Existing self-registrations are read, never transferred, through the
     -- exact principal's existing event management permission.
     IF coalesce(public.app_kombax_evento_puede_gestionar_v160(e.id),false) THEN
       SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.source_id,'name',p.name,'discipline',p.discipline,'category',p.category,'status',p.status) ORDER BY p.name,p.source_id),'[]'::jsonb) INTO registered FROM (SELECT * FROM kx_fed_event_transfer_private.self_registrations(r.club_id,e.id) ORDER BY name,source_id LIMIT 500)p;
     END IF;
   END IF;
   SELECT coalesce(jsonb_agg(z.row ORDER BY z.created_at DESC,z.id),'[]'::jsonb) INTO rows FROM(
    SELECT pr.id,pr.created_at,jsonb_build_object('id',pr.id,'status',CASE WHEN pr.status IN('pending','approved') AND counts.available_count<>counts.selected_count THEN 'stale' ELSE pr.status END,
     'revision',pr.revision,'selected_count',counts.selected_count,'available_count',counts.available_count,
     'source_counts',jsonb_build_object('club_registration',counts.club_count,'event_registration',counts.event_count),
     'created_at',pr.created_at,'updated_at',pr.updated_at,
     'can_approve',p_side='federation' AND open_for_submission AND pr.status='pending' AND counts.selected_count=counts.available_count,
     'can_reject',p_side='federation' AND pr.status='pending',
     'can_cancel',p_side='federation' AND pr.status IN('pending','approved'),
     'can_withdraw',p_side='club' AND pr.status IN('pending','approved')) row
    FROM kx_fed_event_transfer_private.proposals pr CROSS JOIN LATERAL(
     SELECT count(*)::integer selected_count,count(*) FILTER(WHERE i.source='club_registration')::integer club_count,count(*) FILTER(WHERE i.source='event_registration')::integer event_count,
      count(*) FILTER(WHERE EXISTS(SELECT 1 FROM kx_fed_event_transfer_private.candidates(r.club_id,e.id) c WHERE c.source=i.source AND c.source_id=i.source_id AND c.member_key=i.member_key AND c.source_version=i.source_version))::integer available_count
      FROM kx_fed_event_transfer_private.items i WHERE i.proposal_id=pr.id
    ) counts
    WHERE pr.relationship_id=r.id AND pr.event_id=e.id AND pr.term_id=t.id AND pr.epoch=l.epoch AND pr.club_id=r.club_id AND pr.federation_id=r.federation_profile_id
    ORDER BY pr.created_at DESC,pr.id LIMIT 100
   ) z;
   -- Prior affiliation term/consent epoch never becomes live again; retain only
   -- redacted metadata and negative lifecycle actions for the exact institutions.
   SELECT rows||coalesce(jsonb_agg(z.row ORDER BY z.created_at DESC,z.id),'[]'::jsonb) INTO rows FROM (
    SELECT pr.id,pr.created_at,jsonb_build_object('id',pr.id,'status',pr.status,'revision',pr.revision,
     'selected_count',0,'available_count',0,'source_counts',jsonb_build_object('club_registration',0,'event_registration',0),'withheld',true,
     'created_at',pr.created_at,'updated_at',pr.updated_at,
     'can_approve',false,'can_reject',p_side='federation' AND pr.status='pending','can_cancel',p_side='federation' AND pr.status IN('pending','approved'),'can_withdraw',p_side='club' AND pr.status IN('pending','approved')) row
    FROM kx_fed_event_transfer_private.proposals pr WHERE pr.relationship_id=r.id AND pr.event_id=e.id AND pr.club_id=r.club_id AND pr.federation_id=r.federation_profile_id
    AND (pr.term_id IS DISTINCT FROM t.id OR pr.epoch IS DISTINCT FROM l.epoch) ORDER BY pr.created_at DESC,pr.id LIMIT 100
   ) z;
 ELSE
   cleanup_only:=true;
   SELECT coalesce(jsonb_agg(z.row ORDER BY z.created_at DESC,z.id),'[]'::jsonb) INTO rows FROM(
    SELECT pr.id,pr.created_at,jsonb_build_object('id',pr.id,'status',pr.status,'revision',pr.revision,
     'selected_count',0,'available_count',0,'source_counts',jsonb_build_object('club_registration',0,'event_registration',0),'withheld',true,
     'created_at',pr.created_at,'updated_at',pr.updated_at,
     'can_approve',false,'can_reject',p_side='federation' AND pr.status='pending','can_cancel',p_side='federation','can_withdraw',p_side='club') row
    FROM kx_fed_event_transfer_private.proposals pr WHERE pr.relationship_id=r.id AND pr.event_id=e.id AND pr.club_id=r.club_id AND pr.federation_id=r.federation_profile_id
    AND pr.status IN('pending','approved') ORDER BY pr.created_at DESC,pr.id LIMIT 100
   ) z;
 END IF;
 response:=jsonb_build_object('relationship_id',r.id,'event_id',e.id,'club_id',r.club_id,'federation_id',r.federation_profile_id,'side',p_side,'enabled',enabled,'withdrawals_only',cleanup_only,
 'can_submit',p_side='club' AND open_for_submission,'can_review',p_side='federation' AND enabled,'candidates',choices,'proposals',rows,'registered_participants',registered);
 IF receipt IS NOT NULL THEN response:=response||jsonb_build_object('receipt',receipt);END IF;
 RETURN response;
END $s$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_fed_event_transfer_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.app_kx_fed_event_transfer_v1(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_fed_event_transfer_v1(uuid,uuid,text,text,jsonb) TO authenticated;
COMMENT ON FUNCTION public.app_kx_fed_event_transfer_v1(uuid,uuid,text,text,jsonb) IS 'Institutional proposal; no registration, publication, payment or private roster transfer. Names only existing exact adult self-registration already authorized to organizer.';
COMMIT;
