-- ADDITIVE POC, run only after core_2027_club_card_private_REVIEW.sql, local fixture.
-- Portrait consent does not store or verify a photograph. No files, bytea, URLs,
-- paths, upload RPCs or buckets. Digest below is exclusively the policy text hash.
BEGIN;
ALTER TABLE kx_club_card_private.consents
 ADD COLUMN portrait_local boolean NOT NULL DEFAULT false,
 ADD COLUMN portrait_policy_version text,
 ADD COLUMN portrait_policy_digest bytea,
 ADD CONSTRAINT club_card_portrait_requires_print CHECK (
   (NOT portrait_local AND portrait_policy_version IS NULL AND portrait_policy_digest IS NULL)
   OR (portrait_local AND print_copy AND state<>'denied' AND portrait_policy_version IS NOT NULL AND portrait_policy_digest IS NOT NULL)
 );
CREATE FUNCTION kx_club_card_private.portrait_policy_version() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$SELECT 'club-card-portrait-local-20209-v1'::text$$;
CREATE FUNCTION kx_club_card_private.portrait_policy_text() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$SELECT 'Autorizo adicionalmente incorporar una fotografía del socio exclusivamente de forma temporal en este dispositivo para imprimir o descargar su carnet privado del club. No se envía ni guarda la fotografía en el servidor, Storage o QR. Quien prepare el carnet deberá comprobar que el retrato corresponde al socio. Puedo retirar este permiso; se invalidará el QR anterior. Una impresión o PDF ya guardados fuera de KOMBAX no se pueden recuperar a distancia.'::text$$;
CREATE FUNCTION kx_club_card_private.portrait_current(p_c kx_club_card_private.consents) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(kx_club_card_private.consent_current(p_c) AND p_c.print_copy AND p_c.portrait_local
 AND p_c.portrait_policy_version=kx_club_card_private.portrait_policy_version()
 AND p_c.portrait_policy_digest=sha256(convert_to(kx_club_card_private.portrait_policy_text(),'UTF8')),false)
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
 'enrollments',kx_club_card_private.enrollments(p_club,p_socio));
END$$;
CREATE FUNCTION public.kx_club_card_consent_decide_v2(p_club uuid,p_socio uuid,p_expected_version integer,p_policy_version text,p_approved boolean,p_print_copy boolean,p_portrait_local boolean,p_portrait_policy_version text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); g uuid; c kx_club_card_private.consents; expiry date:=(kx_club_card_private.today()+interval '1 year')::date;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF p_club IS NULL OR p_socio IS NULL OR p_expected_version IS NULL OR p_expected_version NOT BETWEEN 0 AND 1000000000
 OR p_policy_version IS DISTINCT FROM kx_club_card_private.policy_version() OR p_approved IS NULL OR p_print_copy IS NULL OR (NOT p_approved AND p_print_copy)
 OR p_portrait_local IS NULL OR (p_portrait_local AND (NOT p_approved OR NOT p_print_copy OR p_portrait_policy_version IS DISTINCT FROM kx_club_card_private.portrait_policy_version())) OR (NOT p_portrait_local AND p_portrait_policy_version IS NOT NULL) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);
 PERFORM kx_club_card_private.lock_participant(p_club,p_socio,u);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.adult_holder(p_club,p_socio,u) THEN
  g:=kx_club_card_private.guardian_id(p_club,p_socio,u);
  IF g IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
  SELECT least(expiry,r.expires_on,(s.fecha_nacimiento+interval '18 years')::date-1) INTO expiry FROM kx_club_card_private.guardian_requests r JOIN public.socios s ON s.club_id=r.club_id AND s.id=r.socio_id WHERE r.id=g;
 END IF;
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 IF coalesce(c.version,0)<>p_expected_version THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 -- A different guardian cannot override a previous objection/withdrawal using
 -- evidence reviewed before the objection. Require a fresh Owner verification.
 IF p_approved AND g IS NOT NULL AND c.guardian_request_id IS NOT NULL AND c.actor IS DISTINCT FROM u AND (c.state IN ('denied','revoked') OR (p_portrait_local AND NOT c.portrait_local))
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.guardian_requests r WHERE r.id=g AND r.reviewed_at>coalesce(c.revoked_at,c.decided_at))
 THEN RAISE EXCEPTION 'CLUB_CARD_GUARDIAN_REVIEW_REQUIRED';END IF;
 -- Historical objection matters too: consenting to print without portrait cannot
 -- be used by a second guardian to erase a previous guardian's photo objection.
 IF p_portrait_local AND g IS NOT NULL AND EXISTS(
  SELECT 1 FROM kx_club_card_private.consents h
  JOIN kx_club_card_private.guardian_requests r ON r.id=g
  WHERE h.club_id=p_club AND h.socio_id=p_socio AND h.guardian_request_id IS NOT NULL
    AND h.actor IS DISTINCT FROM u AND (NOT h.portrait_local OR h.state IN ('denied','revoked'))
    AND coalesce(h.revoked_at,h.decided_at)>=r.reviewed_at
 ) THEN RAISE EXCEPTION 'CLUB_CARD_GUARDIAN_REVIEW_REQUIRED';END IF;
 -- A grant is a new revision, never a resurrection of an earlier consent or QR.
 UPDATE kx_club_card_private.consents SET state='superseded' WHERE club_id=p_club AND socio_id=p_socio AND state='approved';
 PERFORM kx_club_card_private.invalidate_cards(p_club,p_socio,u,'consent_changed');
 INSERT INTO kx_club_card_private.consents(club_id,socio_id,version,actor,guardian_request_id,policy_version,policy_digest,state,print_copy,expires_on,portrait_local,portrait_policy_version,portrait_policy_digest)
 VALUES(p_club,p_socio,p_expected_version+1,u,g,kx_club_card_private.policy_version(),sha256(convert_to(kx_club_card_private.policy_text(),'UTF8')),CASE WHEN p_approved THEN 'approved' ELSE 'denied' END,p_print_copy,expiry,p_portrait_local,CASE WHEN p_portrait_local THEN kx_club_card_private.portrait_policy_version() END,CASE WHEN p_portrait_local THEN sha256(convert_to(kx_club_card_private.portrait_policy_text(),'UTF8')) END);
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,CASE WHEN p_approved THEN 'consent_approved' ELSE 'consent_denied' END,p_expected_version+1);
 IF p_portrait_local THEN PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'portrait_local_approved',p_expected_version+1);
 ELSIF c.portrait_local THEN PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'portrait_local_withdrawn',p_expected_version+1);END IF;
 RETURN kx_club_card_private.consent_model(p_club,p_socio,u);
END$$;
-- Keep old clients functional, never silently expand permissions to include portrait.
CREATE OR REPLACE FUNCTION public.kx_club_card_consent_decide_v1(p_club uuid,p_socio uuid,p_expected_version integer,p_policy_version text,p_approved boolean,p_print_copy boolean) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT public.kx_club_card_consent_decide_v2(p_club,p_socio,p_expected_version,p_policy_version,p_approved,p_print_copy,false,NULL)
$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.card_model(p_c kx_club_card_private.cards) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; d jsonb;
BEGIN
 IF NOT kx_club_card_private.card_current(p_c) THEN RETURN NULL;END IF;
 con:=kx_club_card_private.current_consent(p_c.club_id,p_c.socio_id);
 d:=kx_club_card_private.snapshot_data(p_c.club_id,p_c.socio_id,p_c.enrollment_id,p_c.template_revision);
 RETURN d||jsonb_build_object('card_id',p_c.id,'revision',p_c.revision,'state','active','expires_on',p_c.expires_on,'print_copy',con.print_copy,'portrait_persistent',false,'portrait_local_allowed',kx_club_card_private.portrait_current(con));
END$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_print_check_v1(p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards; con kx_club_card_private.consents;
BEGIN
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RETURN '{"valid":false,"portrait_local_allowed":false}'::jsonb;END IF;
 IF NOT kx_club_card_private.rate_allow(p_club,auth.uid()) OR p_token IS NULL OR p_token!~'^[0-9a-f]{64}$' THEN RETURN '{"valid":false,"portrait_local_allowed":false}'::jsonb;END IF;
 -- Linearize print authorization against consent revision/rotation/revocation.
 -- The lock ends at RPC transaction end, not at physical print completion.
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RETURN '{"valid":false,"portrait_local_allowed":false}'::jsonb;END IF;
 SELECT * INTO c FROM kx_club_card_private.cards WHERE club_id=p_club AND socio_id=p_socio AND id=p_card AND revision=p_revision AND token_digest=sha256(convert_to(p_token,'UTF8'));
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.id IS NULL OR NOT kx_club_card_private.card_current(c) OR con.print_copy IS DISTINCT FROM true THEN RETURN '{"valid":false,"portrait_local_allowed":false}'::jsonb;END IF;
 RETURN jsonb_build_object('valid',true,'club_id',p_club,'socio_id',p_socio,'revision',p_revision,'portrait_local_allowed',kx_club_card_private.portrait_current(con));
END$$;
REVOKE ALL ON FUNCTION kx_club_card_private.portrait_policy_version(),kx_club_card_private.portrait_policy_text(),kx_club_card_private.portrait_current(kx_club_card_private.consents) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.kx_club_card_consent_decide_v2(uuid,uuid,integer,text,boolean,boolean,boolean,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_consent_decide_v2(uuid,uuid,integer,text,boolean,boolean,boolean,text) TO authenticated;
COMMIT;
