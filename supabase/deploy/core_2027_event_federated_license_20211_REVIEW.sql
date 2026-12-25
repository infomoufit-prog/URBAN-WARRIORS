-- REVIEW after event model and coordination. Explicit event-specific adult consent,
-- never a name match nor a club roster shared with organizers. No new registrations.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_event_license_private;
REVOKE ALL ON SCHEMA kx_event_license_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS kx_event_license_private.consents(
 event_id uuid NOT NULL,registration_id uuid NOT NULL,license_id uuid NOT NULL,holder_id uuid NOT NULL,
 club_id uuid NOT NULL,federation_id uuid NOT NULL,scope_version text NOT NULL,
 consented_at timestamptz NOT NULL DEFAULT now(),withdrawn_at timestamptz,revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(event_id,registration_id,holder_id)
);
ALTER TABLE kx_event_license_private.consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_event_license_private.consents FROM PUBLIC,anon,authenticated;
-- The canonical self-registration helper already proves adult account, exact club,
-- original actor, active linked membership, DOB agreement, and no duplicates.
CREATE OR REPLACE FUNCTION kx_event_license_private.candidate(p_event uuid,p_registration uuid,p_license uuid)
RETURNS TABLE(holder_id uuid,club_id uuid,federation_id uuid,scope_version text)
LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT s.perfil_id,l.club_id,l.federation_profile_id,
 encode(sha256(convert_to(jsonb_build_array(m.revision,av.authority_id,av.authority_version,x.id,x.revision,t.id,k.epoch,l.updated_at,sr.source_version,e.fecha_inicio,e.fecha_fin)::text,'UTF8')),'hex')
 FROM public.kombax_federation_licenses_v200 l
 JOIN public.socios s ON s.id=l.holder_club_member_id AND s.club_id=l.club_id AND s.perfil_id=l.holder_profile_id
 JOIN public.kombax_eventos_publicos e ON e.id=p_event
 JOIN kx_event_model_private.settings m ON m.event_id=e.id AND m.event_class='federated'
 JOIN LATERAL (
   SELECT d.id authority_id,0 authority_version FROM public.perfiles_kombax_directos d
   WHERE d.id=l.federation_profile_id AND e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=d.id
   AND m.organizer_type=e.creador_tipo AND m.organizer_id=d.id AND kx_fed_event_transfer_private.organizer_eligible(d.id)
   UNION ALL
   SELECT i.id,i.revision FROM kx_event_fed_coord_private.invitations i
   WHERE i.event_id=e.id AND i.kind='aval' AND i.status='accepted' AND i.target_id=l.federation_profile_id AND kx_event_fed_coord_private.invitation_current(i)
   AND NOT (e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=l.federation_profile_id)
 ) av ON true
 JOIN kx_event_fed_coord_private.invitations x ON x.event_id=e.id AND x.kind='club_participation' AND x.status='accepted' AND x.target_id=l.club_id
 JOIN public.kombax_federation_club_relationships_v200 r ON r.club_id=l.club_id AND r.federation_profile_id=l.federation_profile_id AND r.status='active'
 JOIN kx_fed_aff_private.terms t ON t.relationship_id=r.id AND t.club_id=l.club_id AND t.federation_profile_id=l.federation_profile_id AND t.ended_at IS NULL AND current_date BETWEEN t.valid_from AND t.valid_until
 JOIN kx_fed_coord_private.links k ON k.relationship_id=r.id AND k.relationship_version=r.updated_at AND k.club_enabled AND k.federation_enabled
 JOIN LATERAL kx_fed_event_transfer_private.self_registrations(l.club_id,e.id) sr ON sr.source_id=p_registration AND sr.member_key=s.id
 JOIN public.kombax_evento_participantes_publicos p ON p.id=sr.source_id AND p.evento_id=e.id
 JOIN public.kombax_social_perfiles sp ON sp.id=p.competidor_social_profile_id AND sp.perfil_directo_id=l.holder_direct_profile_id
 WHERE l.id=p_license AND l.status='active' AND l.verification_status='verified'
 AND l.valid_from<=current_date AND l.expires_at>=greatest(current_date,coalesce(e.fecha_fin,e.fecha_inicio)::date)
 AND l.valid_from<=e.fecha_inicio::date AND lower(btrim(l.discipline))=lower(btrim(p.disciplina)) AND lower(btrim(l.category))=lower(btrim(p.categoria))
 AND e.estado NOT IN('cancelado','finalizado') AND e.fecha_inicio IS NOT NULL AND kx_event_fed_coord_private.invitation_current(x)
 AND EXISTS(SELECT 1 FROM kx_event_fed_coord_private.config c WHERE c.enabled)
$s$;
CREATE OR REPLACE FUNCTION public.app_kx_event_federated_license_valid_v1(p_event_id uuid,p_registration_id uuid,p_subject_type text,p_subject_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $s$
 SELECT coalesce(kx_event_fed_coord_private.organizer(p_event_id,p_subject_type,p_subject_id),false) AND EXISTS(
 SELECT 1 FROM kx_event_license_private.consents c
 JOIN LATERAL kx_event_license_private.candidate(c.event_id,c.registration_id,c.license_id) v ON v.holder_id=c.holder_id AND v.club_id=c.club_id AND v.federation_id=c.federation_id AND v.scope_version=c.scope_version
 WHERE c.event_id=p_event_id AND c.registration_id=p_registration_id AND c.withdrawn_at IS NULL)
$s$;
CREATE OR REPLACE FUNCTION public.app_kx_event_federated_license_valid_v1(p_event_id uuid,p_registration_id uuid,p_subject_type text,p_subject_id uuid,p_federation_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $s$
 SELECT coalesce(kx_event_fed_coord_private.organizer(p_event_id,p_subject_type,p_subject_id),false) AND EXISTS(
 SELECT 1 FROM kx_event_license_private.consents c
 JOIN LATERAL kx_event_license_private.candidate(c.event_id,c.registration_id,c.license_id) v ON v.holder_id=c.holder_id AND v.club_id=c.club_id AND v.federation_id=c.federation_id AND v.scope_version=c.scope_version
 WHERE c.event_id=p_event_id AND c.registration_id=p_registration_id AND c.federation_id=p_federation_id AND c.withdrawn_at IS NULL)
$s$;
-- Holder may give consent for an existing exact self-registration or withdraw.
-- This does not certify weigh-in, category eligibility or an official participant.
CREATE OR REPLACE FUNCTION public.app_kx_event_license_consent_v1(p_event_id uuid,p_registration_id uuid,p_license_id uuid,p_action text,p_scope_version text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE v record;u uuid:=auth.uid();c kx_event_license_private.consents%ROWTYPE;v_token text;
BEGIN
 IF NOT kx_fed_event_transfer_private.active_account(u) OR p_action IS NULL OR p_action NOT IN('preview','consent','withdraw') THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(concat_ws(':',p_event_id,p_registration_id,u),20211));
 SELECT * INTO c FROM kx_event_license_private.consents x WHERE x.event_id=p_event_id AND x.registration_id=p_registration_id AND x.holder_id=u FOR UPDATE;
 IF p_action='withdraw' THEN
  UPDATE kx_event_license_private.consents x SET withdrawn_at=coalesce(x.withdrawn_at,now()),revision=CASE WHEN x.withdrawn_at IS NULL THEN x.revision+1 ELSE x.revision END WHERE x.event_id=p_event_id AND x.registration_id=p_registration_id AND x.holder_id=u AND x.license_id=p_license_id RETURNING * INTO c;
  IF NOT FOUND THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_FORBIDDEN' USING ERRCODE='42501';END IF;
  RETURN jsonb_build_object('event_id',p_event_id,'registration_id',p_registration_id,'status','withdrawn');
 END IF;
 SELECT * INTO v FROM kx_event_license_private.candidate(p_event_id,p_registration_id,p_license_id) x WHERE x.holder_id=u;
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_FORBIDDEN' USING ERRCODE='42501';END IF;
 v_token:=encode(sha256(convert_to(jsonb_build_array(v.scope_version,coalesce(c.revision,0),p_license_id)::text,'UTF8')),'hex');
 IF p_action='preview' THEN RETURN jsonb_build_object('event_id',p_event_id,'registration_id',p_registration_id,'scope_version',v_token,'status','review');END IF;
 IF p_scope_version IS DISTINCT FROM v_token THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_STALE' USING ERRCODE='42501';END IF;
 INSERT INTO kx_event_license_private.consents(event_id,registration_id,license_id,holder_id,club_id,federation_id,scope_version)
 VALUES(p_event_id,p_registration_id,p_license_id,u,v.club_id,v.federation_id,v.scope_version)
 ON CONFLICT(event_id,registration_id,holder_id) DO UPDATE SET license_id=excluded.license_id,club_id=excluded.club_id,federation_id=excluded.federation_id,scope_version=excluded.scope_version,withdrawn_at=NULL,consented_at=now(),revision=kx_event_license_private.consents.revision+1;
 -- Re-evaluate the exact projection; any concurrent revocation invalidates it.
 IF NOT EXISTS(SELECT 1 FROM kx_event_license_private.candidate(p_event_id,p_registration_id,p_license_id) x WHERE x.holder_id=u AND x.scope_version=v.scope_version) THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_STALE';END IF;
 RETURN jsonb_build_object('event_id',p_event_id,'registration_id',p_registration_id,'status','consented');
END $s$;
-- Scope-bound index for the holder's own Competidor identity. No organizer
-- sees candidate history. Withdrawn/stale entries remain actionable privately.
CREATE OR REPLACE FUNCTION public.app_kx_event_license_holder_index_v1(p_direct_profile_id uuid,p_license_id uuid,p_withdrawals_only boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE u uuid:=auth.uid();items jsonb;v_withdrawals boolean;
BEGIN
 IF NOT kx_fed_event_transfer_private.active_account(u) OR NOT EXISTS(
  SELECT 1 FROM public.perfiles_kombax_directos d JOIN public.kombax_federation_licenses_v200 l ON l.holder_direct_profile_id=d.id AND l.holder_profile_id=u
  WHERE d.id=p_direct_profile_id AND d.perfil_id=u AND d.tipo='competidor' AND d.estado='activo' AND d.moderacion_estado='normal' AND l.id=p_license_id
 ) THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT coalesce(p_withdrawals_only,true) OR NOT EXISTS(SELECT 1 FROM kx_event_fed_coord_private.config c WHERE c.enabled) INTO v_withdrawals;
 SELECT coalesce(jsonb_agg(z.row ORDER BY z.event_id,z.registration_id),'[]'::jsonb) INTO items FROM (
  SELECT p.evento_id event_id,p.id registration_id,jsonb_build_object('event_id',p.evento_id,'registration_id',p.id,'event_name',CASE WHEN v_withdrawals OR v.scope_version IS NULL THEN '' ELSE e.nombre END,'federation_name',CASE WHEN v_withdrawals OR v.scope_version IS NULL THEN '' ELSE f.nombre_publico END,'status',
    CASE WHEN c.withdrawn_at IS NOT NULL THEN 'withdrawn' WHEN v_withdrawals THEN 'stale' WHEN c.scope_version=v.scope_version THEN 'consented' WHEN v.scope_version IS NULL THEN 'stale' ELSE 'review' END,
    'can_consent',NOT v_withdrawals AND v.scope_version IS NOT NULL AND (c.scope_version IS DISTINCT FROM v.scope_version OR c.withdrawn_at IS NOT NULL),
    'can_withdraw',c.holder_id IS NOT NULL AND c.withdrawn_at IS NULL) row
  FROM public.kombax_evento_participantes_publicos p JOIN public.kombax_social_perfiles sp ON sp.id=p.competidor_social_profile_id AND sp.perfil_directo_id=p_direct_profile_id
  JOIN public.kombax_eventos_publicos e ON e.id=p.evento_id
  JOIN public.kombax_federation_licenses_v200 l ON l.id=p_license_id
  JOIN public.perfiles_kombax_directos f ON f.id=l.federation_profile_id
  LEFT JOIN kx_event_license_private.consents c ON c.event_id=p.evento_id AND c.registration_id=p.id AND c.holder_id=u AND c.license_id=p_license_id
  LEFT JOIN LATERAL kx_event_license_private.candidate(p.evento_id,p.id,p_license_id) v ON NOT v_withdrawals AND v.holder_id=u
  WHERE p.creado_por=u AND ((NOT v_withdrawals AND v.scope_version IS NOT NULL) OR c.holder_id IS NOT NULL)
  ORDER BY p.evento_id,p.id LIMIT 50
 ) z;
 RETURN jsonb_build_object('profile_id',p_direct_profile_id,'license_id',p_license_id,'withdrawals_only',v_withdrawals,'items',items);
END $s$;
REVOKE ALL ON FUNCTION public.app_kx_event_license_holder_index_v1(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_event_license_holder_index_v1(uuid,uuid,boolean) TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_event_license_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid),public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid,uuid),public.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid),public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid,uuid),public.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text) TO authenticated;
COMMIT;
