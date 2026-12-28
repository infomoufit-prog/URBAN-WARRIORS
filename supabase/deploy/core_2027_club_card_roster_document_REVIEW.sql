-- REVIEW ONLY: private internal roster credentials when a club already holds signed evidence.
-- No public exposure, QR, uploaded photo, invented account, or account linking.
-- Apply after simple_print and all existing documentary/portrait migrations.
BEGIN;
DO $$BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.viewer(uuid,uuid,uuid)')) IS DISTINCT FROM '5692b41324d2cb573b11c116ef7c1122'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.consent_current(kx_club_card_private.consents)')) IS DISTINCT FROM '33549f42ff3dfa1d2acc2bf0754dbadc'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.consent_model(uuid,uuid,uuid)')) IS DISTINCT FROM 'f6b5a1db91407426868cf9889e838d66'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.snapshot_data(uuid,uuid,uuid,integer)')) IS DISTINCT FROM '8699ace70d8ea0682e27e2f2adfc28b6'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.issue_internal(uuid,uuid,uuid,integer,integer,uuid,boolean,text)')) IS DISTINCT FROM 'dfea28c444e64ec2a25f3bdb777a0a63'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_cards_list_v1(uuid,integer,integer)')) IS DISTINCT FROM 'b479d1f3732d8b7aa389469052981d22'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_grantor_v1(kx_club_card_private.consents)')) IS DISTINCT FROM '0a7ad51b6fbe4b10277098c1b2850137'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_can_record_v2(kx_club_card_private.consents,uuid)')) IS DISTINCT FROM '55ad6234b2bda928054acfc4aacef7e6'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_my_withdrawals_v1(integer,integer)')) IS DISTINCT FROM '120a8526d83aae83ffd9eb562af1e58c'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_consent_withdraw_v1(uuid,uuid,integer)')) IS DISTINCT FROM 'c407bd547f3a95084b1ff3cca54d5055'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_revoke_v1(uuid,uuid,integer,boolean)')) IS DISTINCT FROM 'f4b008646d32eac8fc4f12c2fea1be56'
 THEN RAISE EXCEPTION 'CLUB_CARD_ROSTER_SOURCE_DRIFT';END IF;END$$;

ALTER TABLE kx_club_card_private.consents DROP CONSTRAINT consents_source_kind_check;
ALTER TABLE kx_club_card_private.consents ADD CONSTRAINT consents_source_kind_check CHECK(source_kind IN ('holder_online','club_document','club_document_roster'));
ALTER TABLE kx_club_card_private.consents DROP CONSTRAINT club_card_document_scope;
ALTER TABLE kx_club_card_private.consents ADD COLUMN document_roster_guardian boolean NOT NULL DEFAULT false;
ALTER TABLE kx_club_card_private.consents ADD CONSTRAINT club_card_document_scope CHECK(
 (source_kind='holder_online' AND document_ref IS NULL AND document_signed_on IS NULL AND document_holder IS NULL AND document_guardian_id IS NULL AND NOT document_roster_guardian)
 OR (source_kind='club_document' AND guardian_request_id IS NULL AND document_ref IS NOT NULL AND document_signed_on IS NOT NULL AND isfinite(document_signed_on) AND document_holder IS NOT NULL AND actor<>document_holder AND version IN (1,2) AND state<>'denied' AND NOT document_roster_guardian)
 OR (source_kind='club_document_roster' AND guardian_request_id IS NULL AND document_ref IS NOT NULL AND document_signed_on IS NOT NULL AND isfinite(document_signed_on) AND document_holder IS NULL AND document_guardian_id IS NULL AND version=1 AND state<>'denied' AND NOT portrait_local)
);
CREATE UNIQUE INDEX club_card_unique_document_reference_all ON kx_club_card_private.consents(document_ref) WHERE document_ref IS NOT NULL;
-- Explicitly distinguish an existing roster record from an authenticated participant.
CREATE FUNCTION kx_club_card_private.roster_document_member(p_club uuid,p_socio uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.socios s JOIN public.clubes c ON c.id=s.club_id WHERE s.club_id=p_club AND s.id=p_socio AND c.activo AND s.estado='activo' AND s.perfil_id IS NULL AND s.fecha_alta<=kx_club_card_private.today() AND (s.fecha_baja IS NULL OR s.fecha_baja>kx_club_card_private.today()) AND s.fecha_nacimiento BETWEEN (kx_club_card_private.today()-interval '120 years')::date AND kx_club_card_private.today())
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.documentary_holder(p_club,p_socio))
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.guardian_requests r WHERE r.club_id=p_club AND r.socio_id=p_socio)
$$;
CREATE FUNCTION kx_club_card_private.roster_document_available(p_club uuid,p_socio uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.documentary_enabled() AND kx_club_card_private.manager(p_club,p_actor) AND kx_club_card_private.roster_document_member(p_club,p_socio)
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.consents c WHERE c.club_id=p_club AND c.socio_id=p_socio)
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_onboarding_private.notices n WHERE n.club_id=p_club AND n.socio_id=p_socio)
$$;
CREATE FUNCTION kx_club_card_private.roster_document_transfer_available(p_club uuid,p_socio uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.documentary_enabled() AND kx_club_card_private.manager(p_club,p_actor)
 AND (SELECT count(*)=1 AND bool_and(holder IS DISTINCT FROM p_actor) FROM kx_club_card_private.documentary_holder(p_club,p_socio))
 AND EXISTS(SELECT 1 FROM kx_club_card_private.consents c WHERE c.club_id=p_club AND c.socio_id=p_socio AND c.version=1 AND c.source_kind='club_document_roster' AND c.state='revoked' AND c.expires_on>=kx_club_card_private.today())
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.consents c WHERE c.club_id=p_club AND c.socio_id=p_socio AND c.version<>1)
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_onboarding_private.notices n WHERE n.club_id=p_club AND n.socio_id=p_socio)
 AND EXISTS(SELECT 1 FROM kx_club_card_private.audit a WHERE a.club_id=p_club AND a.socio_id=p_socio AND a.action='member_scope_changed' AND a.revision=1)
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.audit a WHERE a.club_id=p_club AND a.socio_id=p_socio AND a.action IN ('roster_document_withdrawn','consent_withdrawn','consent_denied','credential_revoked'))
$$;
CREATE FUNCTION kx_club_card_private.roster_document_policy() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$SELECT 'club-card-roster-document-20234-v1'::text$$;
CREATE FUNCTION kx_club_card_private.roster_document_policy_text() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT 'El gestor declara que conserva y ha comprobado el documento previo firmado y vigente del adulto titular o, si es menor, de su tutor legal, para la credencial privada de este socio específico. La impresión es opcional y debe constar. No implica publicación, foto digital, cuenta KOMBAX ni QR. Se conserva referencia opaca y fecha; ante retirada de permiso, se revoca. Al vincular una cuenta se conserva el historial y se debe revalidar la credencial.'::text
$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.viewer(p_club uuid,p_socio uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT (kx_club_card_private.roster_document_member(p_club,p_socio) AND kx_club_card_private.manager(p_club,p_actor)) OR kx_club_card_private.member_valid(p_club,p_socio) AND (kx_club_card_private.manager(p_club,p_actor) OR kx_club_card_private.adult_holder(p_club,p_socio,p_actor) OR kx_club_card_private.guardian_id(p_club,p_socio,p_actor) IS NOT NULL)
$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.consent_current(p_c kx_club_card_private.consents) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(p_c.state='approved' AND p_c.expires_on>=kx_club_card_private.today() AND
 CASE WHEN p_c.source_kind='club_document_roster' THEN
  p_c.policy_version=kx_club_card_private.roster_document_policy() AND p_c.policy_digest=sha256(convert_to(kx_club_card_private.roster_document_policy_text(),'UTF8')) AND kx_club_card_private.roster_document_member(p_c.club_id,p_c.socio_id) AND NOT p_c.portrait_local
 WHEN p_c.source_kind='club_document' THEN
  p_c.policy_version=kx_club_card_private.documentary_policy() AND p_c.policy_digest=sha256(convert_to(kx_club_card_private.documentary_policy_text(),'UTF8'))
  AND CASE WHEN p_c.document_guardian_id IS NULL THEN kx_club_card_private.adult_holder(p_c.club_id,p_c.socio_id,p_c.document_holder)
   ELSE kx_club_card_private.guardian_current(p_c.document_guardian_id,p_c.club_id,p_c.socio_id,p_c.document_holder) END
 ELSE p_c.policy_version=kx_club_card_private.policy_version() AND p_c.policy_digest=sha256(convert_to(kx_club_card_private.policy_text(),'UTF8'))
  AND CASE WHEN p_c.guardian_request_id IS NULL THEN kx_club_card_private.adult_holder(p_c.club_id,p_c.socio_id,p_c.actor)
   ELSE kx_club_card_private.guardian_current(p_c.guardian_request_id,p_c.club_id,p_c.socio_id,p_c.actor) END
 END,false)
$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.consent_model(p_club uuid,p_socio uuid,p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.consents:=kx_club_card_private.current_consent(p_club,p_socio); permitted boolean:=kx_club_card_private.viewer(p_club,p_socio,p_actor); can_consent boolean; valid boolean:=kx_club_card_private.consent_current(c);
BEGIN
 IF NOT permitted THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 can_consent:=kx_club_card_private.adult_holder(p_club,p_socio,p_actor) OR kx_club_card_private.guardian_id(p_club,p_socio,p_actor) IS NOT NULL;
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'can_consent',can_consent,'can_manage',kx_club_card_private.manager(p_club,p_actor),
 'state',CASE WHEN c.version IS NULL THEN 'missing' WHEN c.state='approved' AND c.expires_on<kx_club_card_private.today() THEN 'expired' WHEN c.state='approved' AND NOT valid THEN 'unavailable' ELSE c.state END,
 'version',coalesce(c.version,0),'expires_on',c.expires_on,'print_copy',coalesce(valid AND c.print_copy,false),'policy_version',kx_club_card_private.policy_version(),'policy_text',kx_club_card_private.policy_text(),'portrait_persistent',false,'portrait_local_allowed',kx_club_card_private.portrait_current(c),'portrait_policy_version',kx_club_card_private.portrait_policy_version(),'portrait_policy_text',kx_club_card_private.portrait_policy_text(),
 'authorization_source',coalesce(c.source_kind,'holder_online'),'roster_document_available',kx_club_card_private.roster_document_available(p_club,p_socio,p_actor),'roster_document_transfer_available',kx_club_card_private.roster_document_transfer_available(p_club,p_socio,p_actor),'roster_document_minor',kx_club_card_private.roster_document_member(p_club,p_socio) AND kx_club_card_private.is_minor(p_club,p_socio),'roster_document_only',coalesce(c.source_kind='club_document_roster',false) OR (c.version IS NULL AND kx_club_card_private.roster_document_member(p_club,p_socio)),'roster_document_policy',kx_club_card_private.roster_document_policy(),'can_record_document',kx_club_card_private.documentary_available(p_club,p_socio,p_actor),'documentary_policy',kx_club_card_private.documentary_policy(),'documentary_policy_text',kx_club_card_private.documentary_policy_text(),'enrollments',kx_club_card_private.enrollments(p_club,p_socio));
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.snapshot_data(p_club uuid, p_socio uuid, p_enrollment uuid, p_template_revision integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE enr jsonb; tpl jsonb; name_text text; club_name text; branding integer; logo text;
BEGIN
 IF NOT kx_club_card_private.member_valid(p_club,p_socio) AND NOT (p_enrollment IS NULL AND kx_club_card_private.roster_document_member(p_club,p_socio) AND EXISTS(SELECT 1 FROM kx_club_card_private.consents c WHERE c.club_id=p_club AND c.socio_id=p_socio AND c.source_kind='club_document_roster' AND c.state='approved')) THEN RETURN NULL;END IF;
 SELECT x INTO enr FROM jsonb_array_elements(kx_club_card_private.enrollments(p_club,p_socio)) x WHERE x->>'id'=p_enrollment::text;
 tpl:=kx_club_card_private.template_model(p_club,p_template_revision);
 IF (p_enrollment IS NOT NULL AND enr IS NULL) OR tpl IS NULL THEN RETURN NULL;END IF;
 SELECT left(btrim(concat_ws(' ',s.nombre,s.apellidos)),150),left(btrim(c.nombre),150),c.branding_version,
 CASE WHEN c.logo_url~'^/assets/([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$'
 OR c.logo_url~('^https://poggsobhtutbuagjiydc[.]supabase[.]co/storage/v1/object/public/club-public-media/'||p_club::text||'/public-club-logo/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$')
 THEN c.logo_url END
 INTO name_text,club_name,branding,logo FROM public.socios s JOIN public.clubes c ON c.id=s.club_id WHERE s.club_id=p_club AND s.id=p_socio;
 IF name_text IS NULL OR name_text='' OR club_name IS NULL OR club_name='' THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('name',name_text,'club_name',club_name,'branding_version',branding,'logo_url',logo,'discipline',enr->>'discipline','group',enr->>'group','grade',enr->>'grade','template',tpl);
END$function$
;
CREATE OR REPLACE FUNCTION kx_club_card_private.issue_internal(p_club uuid, p_socio uuid, p_enrollment uuid, p_template_revision integer, p_expected_revision integer, p_request_id uuid, p_confirm_rotation boolean, p_operation text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid:=auth.uid(); c kx_club_card_private.cards; old kx_club_card_private.cards; con kx_club_card_private.consents;
 prior kx_club_card_private.operations; payload_hash bytea; d jsonb; e jsonb; token text; expiry date;
BEGIN
 IF p_club IS NULL OR p_socio IS NULL OR p_request_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 1000000000 OR p_confirm_rotation IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);
 IF p_operation='issue' OR (p_operation='print_rotate' AND kx_club_card_private.manager(p_club,u)) THEN
  PERFORM kx_club_card_private.lock_manager(p_club,u);
 ELSIF p_operation='print_rotate' THEN
  PERFORM kx_club_card_private.lock_participant(p_club,p_socio,u);
 END IF;
 IF p_operation='issue' THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('club-card-template:'||p_club::text,0));
  IF p_enrollment IS NOT NULL THEN PERFORM kx_club_card_private.lock_enrollment(p_club,p_socio,p_enrollment);END IF;
 ELSIF p_operation='print_rotate' THEN
  old:=kx_club_card_private.latest_card(p_club,p_socio);
  IF old.id IS NOT NULL AND old.enrollment_id IS NOT NULL THEN PERFORM kx_club_card_private.lock_enrollment(p_club,p_socio,old.enrollment_id);END IF;
 END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF p_operation='issue' THEN
  IF NOT kx_club_card_private.manager(p_club,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 ELSIF p_operation='print_rotate' THEN
  IF NOT kx_club_card_private.viewer(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 ELSE RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF NOT kx_club_card_private.consent_current(con) THEN RAISE EXCEPTION 'CLUB_CARD_CONSENT_REQUIRED';END IF;
 IF con.source_kind='club_document_roster' AND (p_operation<>'issue' OR p_enrollment IS NOT NULL) THEN RAISE EXCEPTION 'CLUB_CARD_PRINT_UNAVAILABLE';END IF;
 old:=kx_club_card_private.latest_card(p_club,p_socio);
 payload_hash:=sha256(convert_to(jsonb_build_array(p_operation,p_club,p_socio,p_enrollment,p_template_revision,p_expected_revision,p_confirm_rotation)::text,'UTF8'));
 -- Never return plaintext again on retry. If client lost it, explicitly rotate.
 SELECT * INTO prior FROM kx_club_card_private.operations WHERE request_id=p_request_id;
 IF FOUND THEN
  IF ROW(prior.club_id,prior.socio_id,prior.actor,prior.operation,prior.payload_digest) IS DISTINCT FROM ROW(p_club,p_socio,u,p_operation,payload_hash)
  OR prior.result_revision IS DISTINCT FROM old.revision OR NOT kx_club_card_private.card_current(old) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
  RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'card',kx_club_card_private.card_model(old),'token',NULL,'replayed',true);
 END IF;
 IF p_expected_revision<>coalesce(old.revision,0) OR (old.id IS NOT NULL AND p_confirm_rotation IS DISTINCT FROM true) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 IF p_operation='print_rotate' THEN
  IF old.id IS NULL OR NOT con.print_copy OR NOT kx_club_card_private.card_current(old) OR p_confirm_rotation IS DISTINCT FROM true THEN RAISE EXCEPTION 'CLUB_CARD_PRINT_UNAVAILABLE';END IF;
  p_enrollment:=old.enrollment_id;p_template_revision:=old.template_revision;
 ELSE
  IF p_template_revision IS NULL OR p_template_revision<>coalesce((SELECT max(t.revision) FROM kx_club_card_private.templates t WHERE t.club_id=p_club),0) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 END IF;
 d:=kx_club_card_private.snapshot_data(p_club,p_socio,p_enrollment,p_template_revision);
 IF d IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_ENROLLMENT_INVALID';END IF;
 SELECT x INTO e FROM jsonb_array_elements(kx_club_card_private.enrollments(p_club,p_socio)) x WHERE x->>'id'=p_enrollment::text;
 expiry:=least((kx_club_card_private.today()+interval '1 year')::date,con.expires_on,(e->>'expires_on')::date,(SELECT fecha_baja-1 FROM public.socios WHERE club_id=p_club AND id=p_socio));
 IF p_operation='print_rotate' THEN expiry:=least(expiry,old.expires_on);END IF;
 IF expiry<kx_club_card_private.today() THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE';END IF;
 IF con.print_copy AND con.source_kind<>'club_document_roster' THEN token:=kx_club_card_private.new_token();END IF;
 PERFORM kx_club_card_private.invalidate_cards(p_club,p_socio,u,'credential_rotated');
 INSERT INTO kx_club_card_private.cards(club_id,socio_id,revision,enrollment_id,template_revision,consent_version,state,issued_by,expires_on,token_digest,fingerprint)
 VALUES(p_club,p_socio,p_expected_revision+1,p_enrollment,p_template_revision,con.version,'active',u,expiry,CASE WHEN token IS NOT NULL THEN sha256(convert_to(token,'UTF8')) END,sha256(convert_to(d::text,'UTF8'))) RETURNING * INTO c;
 INSERT INTO kx_club_card_private.operations(request_id,club_id,socio_id,actor,operation,payload_digest,result_revision) VALUES(p_request_id,p_club,p_socio,u,p_operation,payload_hash,c.revision) ON CONFLICT(request_id) DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,p_operation,c.revision);
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'card',kx_club_card_private.card_model(c),'token',token,'replayed',false);
END$function$
;
CREATE OR REPLACE FUNCTION public.kx_club_cards_list_v1(p_club uuid, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 RETURN (WITH page AS (
 SELECT s.id,s.nombre,s.apellidos,s.fecha_nacimiento,s.fecha_alta,s.fecha_baja,s.kombax_acceso_estado FROM public.socios s WHERE s.club_id=p_club AND s.estado='activo' ORDER BY s.nombre,s.apellidos,s.id LIMIT p_limit OFFSET p_offset
 ), items AS (
 SELECT s.id AS socio_id,left(btrim(concat_ws(' ',s.nombre,s.apellidos)),150) AS name,
 CASE WHEN c.id IS NULL THEN 'missing' WHEN c.state='revoked' THEN 'revoked' WHEN kx_club_card_private.card_current(c) THEN 'active' ELSE 'unavailable' END AS state,
 coalesce(c.revision,0) AS revision,
 CASE WHEN kx_club_card_private.member_valid(p_club,s.id) OR kx_club_card_private.roster_document_member(p_club,s.id) THEN 'ready'
      WHEN s.fecha_nacimiento IS NULL OR s.fecha_nacimiento NOT BETWEEN (kx_club_card_private.today()-interval '120 years')::date AND kx_club_card_private.today() THEN 'birth_required'
      WHEN s.fecha_alta IS NULL OR s.fecha_alta>kx_club_card_private.today() OR (s.fecha_baja IS NOT NULL AND s.fecha_baja<=kx_club_card_private.today()) THEN 'membership_required'
      WHEN s.kombax_acceso_estado IS DISTINCT FROM 'activo' THEN 'access_required'
      ELSE 'unavailable' END AS eligibility,
 CASE WHEN con.version IS NULL THEN 'missing' WHEN con.state='approved' AND con.expires_on<kx_club_card_private.today() THEN 'expired' WHEN con.state='approved' AND NOT kx_club_card_private.consent_current(con) THEN 'unavailable' ELSE con.state END AS consent_state,
 kx_club_card_private.consent_current(con) AND (kx_club_card_private.member_valid(p_club,s.id) OR kx_club_card_private.roster_document_member(p_club,s.id)) AS can_issue
 FROM page s CROSS JOIN LATERAL kx_club_card_private.latest_card(p_club,s.id)c CROSS JOIN LATERAL kx_club_card_private.current_consent(p_club,s.id)con
 )
 SELECT jsonb_build_object('club_id',p_club,'total',(SELECT count(*) FROM public.socios s WHERE s.club_id=p_club AND s.estado='activo'),'items',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY name,socio_id) FROM items x),'[]'::jsonb)));
END$function$
;
CREATE OR REPLACE FUNCTION kx_club_card_private.portrait_grantor_v1(p_con kx_club_card_private.consents) RETURNS uuid
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN p_con.source_kind='club_document_roster' THEN NULL::uuid WHEN p_con.source_kind='club_document' THEN p_con.document_holder ELSE p_con.actor END
$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.portrait_can_record_v2(c kx_club_card_private.consents,u uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(c.source_kind<>'club_document_roster' AND kx_club_card_private.consent_current(c) AND
 NOT kx_club_card_private.portrait_permission_current_v2(c) AND
 (kx_club_card_private.portrait_grantor_v1(c)=u OR
  (kx_club_card_private.documentary_enabled() AND kx_club_card_private.manager(c.club_id,u) AND NOT EXISTS(SELECT 1 FROM kx_club_card_onboarding_private.photo_choices_v2 choice WHERE choice.club_id=c.club_id AND choice.socio_id=c.socio_id AND ((choice.private_offered AND NOT choice.private_allowed) OR choice.private_state='withdrawn'))
   AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_manager_permissions_v2 p WHERE p.club_id=c.club_id AND p.socio_id=c.socio_id AND p.state='revoked')
   AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.audit a WHERE a.club_id=c.club_id AND a.socio_id=c.socio_id
     AND a.action IN ('portrait_persistent_withdrawn','portrait_persistent_permission_revoked')
     AND a.id>coalesce((SELECT max(b.id) FROM kx_club_card_private.audit b WHERE b.club_id=c.club_id AND b.socio_id=c.socio_id AND b.actor=kx_club_card_private.portrait_grantor_v1(c) AND b.action='portrait_persistent_authorized'),0))
   AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_manager_permissions_v2 p WHERE p.club_id=c.club_id AND p.socio_id=c.socio_id AND p.consent_version=c.version))),false)
$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_my_withdrawals_v1(p_limit integer DEFAULT 50,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live(false);
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 RETURN (WITH own AS (
 SELECT c.club_id,c.socio_id,c.version,c.state,c.expires_on FROM kx_club_card_private.consents c WHERE c.source_kind<>'club_document_roster' AND coalesce(c.document_holder,c.actor)=auth.uid() AND c.state IN ('approved','revoked')
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.consents n WHERE n.club_id=c.club_id AND n.socio_id=c.socio_id AND n.version>c.version)
 ), page AS (SELECT * FROM own ORDER BY club_id,socio_id LIMIT p_limit OFFSET p_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM own),'items',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY club_id,socio_id) FROM page x),'[]'::jsonb)));
END$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_consent_withdraw_v1(p_club uuid,p_socio uuid,p_expected_version integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.consents;
BEGIN
 -- Retraction allowed even after loss of membership or product feature suspension; no data read to former actor.
 PERFORM kx_club_card_private.require_live_write(false);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.source_kind='club_document_roster' OR c.version IS NULL OR coalesce(c.document_holder,c.actor) IS DISTINCT FROM auth.uid() OR p_expected_version IS DISTINCT FROM c.version THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF c.state NOT IN ('approved','revoked') THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.invalidate_consent(p_club,p_socio,auth.uid(),'consent_withdrawn',auth.uid());
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'state','revoked','version',c.version);
END$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_revoke_v1(p_club uuid,p_socio uuid,p_expected_revision integer,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards;
BEGIN
 PERFORM kx_club_card_private.require_live_write(false);
 IF p_confirm IS DISTINCT FROM true OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 c:=kx_club_card_private.latest_card(p_club,p_socio);
 IF c.id IS NULL OR p_expected_revision IS DISTINCT FROM c.revision THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 IF EXISTS(SELECT 1 FROM kx_club_card_private.consents x WHERE x.club_id=p_club AND x.socio_id=p_socio AND x.version=c.consent_version AND x.source_kind='club_document_roster') THEN
  PERFORM kx_club_card_private.invalidate_consent(p_club,p_socio,auth.uid(),'roster_document_withdrawn');
 ELSE
  PERFORM kx_club_card_private.invalidate_cards(p_club,p_socio,auth.uid(),'credential_revoked');
 END IF;
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'state','revoked','revision',c.revision);
END$$;
CREATE FUNCTION public.kx_club_card_roster_document_record_v1(p_club uuid,p_socio uuid,p_document_ref uuid,p_signed_on date,p_policy text,p_private boolean,p_print boolean,p_guardian_document boolean,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); birth date; expiry date:=(kx_club_card_private.today()+interval '1 year')::date; minor boolean;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF p_club IS NULL OR p_socio IS NULL OR p_document_ref IS NULL OR p_document_ref='00000000-0000-0000-0000-000000000000'::uuid
 OR p_signed_on IS NULL OR NOT isfinite(p_signed_on) OR p_signed_on>kx_club_card_private.today()
 OR p_policy IS DISTINCT FROM kx_club_card_private.roster_document_policy() OR p_private IS DISTINCT FROM true OR p_confirm IS DISTINCT FROM true OR p_guardian_document IS NULL OR p_print IS NULL
 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);
 PERFORM kx_club_card_private.lock_manager(p_club,u);
 SELECT fecha_nacimiento INTO birth FROM public.socios WHERE club_id=p_club AND id=p_socio FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.roster_document_available(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 minor:=kx_club_card_private.is_minor(p_club,p_socio);
 IF p_guardian_document IS DISTINCT FROM minor OR p_signed_on<birth OR (NOT minor AND p_signed_on<(birth+interval '18 years')::date) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 IF minor THEN expiry:=least(expiry,(birth+interval '18 years')::date-1);END IF;
 IF EXISTS(SELECT 1 FROM kx_club_card_private.consents WHERE document_ref=p_document_ref) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 INSERT INTO kx_club_card_private.consents(club_id,socio_id,version,actor,policy_version,policy_digest,state,print_copy,expires_on,source_kind,document_ref,document_signed_on,document_roster_guardian)
 VALUES(p_club,p_socio,1,u,p_policy,sha256(convert_to(kx_club_card_private.roster_document_policy_text(),'UTF8')),'approved',p_print,expiry,'club_document_roster',p_document_ref,p_signed_on,p_guardian_document);
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'roster_document_authority_recorded',1);
 RETURN kx_club_card_private.consent_model(p_club,p_socio,u);
END$$;
CREATE FUNCTION public.kx_club_card_roster_document_transfer_v1(p_club uuid,p_socio uuid,p_expected_version integer,p_document_ref uuid,p_signed_on date,p_policy text,p_private boolean,p_print boolean,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); h uuid; g uuid; birth date; c kx_club_card_private.consents; expiry date;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF p_club IS NULL OR p_socio IS NULL OR p_expected_version IS DISTINCT FROM 1 OR p_document_ref IS NULL OR p_document_ref='00000000-0000-0000-0000-000000000000'::uuid
 OR p_signed_on IS NULL OR NOT isfinite(p_signed_on) OR p_signed_on>kx_club_card_private.today() OR p_policy IS DISTINCT FROM kx_club_card_private.documentary_policy() OR p_private IS DISTINCT FROM true OR p_confirm IS DISTINCT FROM true OR p_print IS NULL
 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);
 PERFORM kx_club_card_private.lock_manager(p_club,u);
 SELECT fecha_nacimiento INTO birth FROM public.socios WHERE club_id=p_club AND id=p_socio FOR SHARE;
 IF NOT FOUND OR NOT kx_club_card_private.roster_document_transfer_available(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT holder,guardian INTO h,g FROM kx_club_card_private.documentary_holder(p_club,p_socio);
 IF h IS NULL OR p_signed_on<birth OR (g IS NULL AND p_signed_on<(birth+interval '18 years')::date) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM 1 FROM auth.users WHERE id=h AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.lock_participant(p_club,p_socio,h,g IS NOT NULL);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.roster_document_transfer_available(p_club,p_socio,u) OR NOT EXISTS(SELECT 1 FROM kx_club_card_private.documentary_holder(p_club,p_socio) x WHERE x.holder=h AND x.guardian IS NOT DISTINCT FROM g) THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 -- Do not silently enlarge signed print scope or extend the previous document validity.
 IF p_print AND NOT c.print_copy THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 expiry:=c.expires_on;
 IF g IS NOT NULL THEN SELECT least(expiry,r.expires_on,(birth+interval '18 years')::date-1) INTO expiry FROM kx_club_card_private.guardian_requests r WHERE r.id=g FOR SHARE;END IF;
 INSERT INTO kx_club_card_private.consents(club_id,socio_id,version,actor,policy_version,policy_digest,state,print_copy,expires_on,source_kind,document_ref,document_signed_on,document_holder,document_guardian_id)
 VALUES(p_club,p_socio,2,u,p_policy,sha256(convert_to(kx_club_card_private.documentary_policy_text(),'UTF8')),'approved',p_print,expiry,'club_document',p_document_ref,p_signed_on,h,g);
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'roster_document_revalidated',2);
 RETURN kx_club_card_private.consent_model(p_club,p_socio,u);
END$$;
REVOKE ALL ON FUNCTION kx_club_card_private.roster_document_transfer_available(uuid,uuid,uuid),public.kx_club_card_roster_document_transfer_v1(uuid,uuid,integer,uuid,date,text,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_roster_document_transfer_v1(uuid,uuid,integer,uuid,date,text,boolean,boolean,boolean) TO authenticated;
REVOKE ALL ON FUNCTION kx_club_card_private.roster_document_member(uuid,uuid),kx_club_card_private.roster_document_available(uuid,uuid,uuid),kx_club_card_private.roster_document_policy(),kx_club_card_private.roster_document_policy_text(),public.kx_club_card_roster_document_record_v1(uuid,uuid,uuid,date,text,boolean,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_roster_document_record_v1(uuid,uuid,uuid,date,text,boolean,boolean,boolean,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
