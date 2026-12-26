-- REVIEW: club staff records prior signed documentary authorization; NEVER impersonates holder.
-- No data backfill, uploads, changes to public Sport ID or automatic enablement.
BEGIN;
DO $$BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.consent_current(kx_club_card_private.consents)'::regprocedure) IS DISTINCT FROM '91f1a1ffab82f6cb4f3eb644f08b49f1'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.consent_model(uuid,uuid,uuid)'::regprocedure) IS DISTINCT FROM 'b09fa237108113cc71589c5e01390473'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.invalidate_consent(uuid,uuid,uuid,text,uuid)'::regprocedure) IS DISTINCT FROM '2d73727ab4aa706e4b4974d74994b108'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.on_account_birth_change()'::regprocedure) IS DISTINCT FROM '3a5ca0632e5ba0a6d3f39ca5751e5d03'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.on_auth_eligibility_change()'::regprocedure) IS DISTINCT FROM '3a0adf747758c78f235a1819ecad9b8a'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.on_role_change()'::regprocedure) IS DISTINCT FROM '375cb6441c0c8d02bd147f190ecc1046'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_card_consent_decide_v2(uuid,uuid,integer,text,boolean,boolean,boolean,text)'::regprocedure) IS DISTINCT FROM '413d00729aed1355063e66bc9cfafce5'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_card_consent_withdraw_v1(uuid,uuid,integer)'::regprocedure) IS DISTINCT FROM '327223f8d638a9ac76f4de7e2e7de2e9'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_card_my_withdrawals_v1(integer,integer)'::regprocedure) IS DISTINCT FROM '4c7214699c4ae3d62d013b080e592bc5' THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_SOURCE_DRIFT'; END IF;
END$$;
ALTER TABLE kx_club_card_private.config ADD COLUMN documentary_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE kx_club_card_private.consents
 ADD COLUMN source_kind text NOT NULL DEFAULT 'holder_online' CHECK(source_kind IN ('holder_online','club_document')),
 ADD COLUMN document_ref uuid, ADD COLUMN document_signed_on date, ADD COLUMN document_holder uuid, ADD COLUMN document_guardian_id uuid,
 ADD CONSTRAINT club_card_document_guardian FOREIGN KEY(document_guardian_id,club_id,socio_id,document_holder) REFERENCES kx_club_card_private.guardian_requests(id,club_id,socio_id,guardian_user) DEFERRABLE INITIALLY DEFERRED,
 ADD CONSTRAINT club_card_document_scope CHECK(
  (source_kind='holder_online' AND document_ref IS NULL AND document_signed_on IS NULL AND document_holder IS NULL AND document_guardian_id IS NULL)
  OR (source_kind='club_document' AND guardian_request_id IS NULL AND document_ref IS NOT NULL AND document_signed_on IS NOT NULL AND isfinite(document_signed_on) AND document_holder IS NOT NULL AND actor<>document_holder AND version=1 AND state<>'denied')
 );
CREATE UNIQUE INDEX club_card_one_document_ref ON kx_club_card_private.consents(document_ref) WHERE source_kind='club_document';
CREATE INDEX club_card_document_holder_idx ON kx_club_card_private.consents(document_holder) WHERE source_kind='club_document';
CREATE FUNCTION kx_club_card_private.documentary_enabled() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT documentary_enabled FROM kx_club_card_private.config WHERE singleton),false)
$$;
CREATE FUNCTION kx_club_card_private.documentary_policy() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$SELECT 'club-card-documentary-attestation-20220-v1'::text$$;
CREATE FUNCTION kx_club_card_private.documentary_policy_text() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT 'El gestor declara haber comprobado una autorización previa firmada y vigente del titular adulto o tutor legal verificado de este socio específico que incluye la credencial privada del club; no basta autorización genérica de datos. Solo marcar impresión y foto local si constan específicamente. Se conserva referencia opaca y fecha, no el documento ni la firma. El titular o tutor puede retirar el permiso; no se publica ni se conserva foto.'::text
$$;
-- Exactly one presently eligible holder; a verified guardian is required for every minor.
CREATE FUNCTION kx_club_card_private.documentary_holder(p_club uuid,p_socio uuid) RETURNS TABLE(holder uuid,guardian uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT s.perfil_id,NULL::uuid FROM public.socios s WHERE s.club_id=p_club AND s.id=p_socio AND kx_club_card_private.adult_holder(p_club,p_socio,s.perfil_id)
 UNION ALL
 SELECT r.guardian_user,r.id FROM kx_club_card_private.guardian_requests r WHERE r.club_id=p_club AND r.socio_id=p_socio AND kx_club_card_private.guardian_current(r.id,p_club,p_socio,r.guardian_user)
$$;
CREATE FUNCTION kx_club_card_private.documentary_available(p_club uuid,p_socio uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.documentary_enabled() AND kx_club_card_private.manager(p_club,p_actor)
 AND (SELECT count(*)=1 AND bool_and(holder IS DISTINCT FROM p_actor) FROM kx_club_card_private.documentary_holder(p_club,p_socio))
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.consents c WHERE c.club_id=p_club AND c.socio_id=p_socio)
 -- An unchecked/declined online choice, pending or withdrawn intent is not permission to override.
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_onboarding_private.notices n WHERE n.club_id=p_club AND n.socio_id=p_socio)
$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.consent_current(p_c kx_club_card_private.consents) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(p_c.state='approved' AND p_c.expires_on>=kx_club_card_private.today() AND
 CASE WHEN p_c.source_kind='club_document' THEN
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
 'authorization_source',coalesce(c.source_kind,'holder_online'),'can_record_document',kx_club_card_private.documentary_available(p_club,p_socio,p_actor),'documentary_policy',kx_club_card_private.documentary_policy(),'documentary_policy_text',kx_club_card_private.documentary_policy_text(),'enrollments',kx_club_card_private.enrollments(p_club,p_socio));
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.invalidate_consent(p_club uuid,p_socio uuid,p_actor uuid,p_reason text,p_grantor uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE c record;
BEGIN
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 FOR c IN UPDATE kx_club_card_private.consents SET state='revoked',revoked_at=now() WHERE club_id=p_club AND socio_id=p_socio AND state='approved' AND (p_grantor IS NULL OR actor=p_grantor OR document_holder=p_grantor) RETURNING version LOOP
  PERFORM kx_club_card_private.record_event(p_club,p_socio,p_actor,p_reason,c.version);
  PERFORM kx_club_card_private.invalidate_cards(p_club,p_socio,p_actor,p_reason);
 END LOOP;
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.on_role_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g record; lost boolean:=false;
BEGIN
 IF OLD.activo AND OLD.rol::text IN ('familia','alumno') THEN
  IF TG_OP='DELETE' THEN lost:=true;ELSE lost:=ROW(OLD.activo,OLD.rol,OLD.club_id,OLD.perfil_id) IS DISTINCT FROM ROW(NEW.activo,NEW.rol,NEW.club_id,NEW.perfil_id);END IF;
 END IF;
 IF lost AND NOT EXISTS(SELECT 1 FROM public.miembros_club WHERE club_id=OLD.club_id AND perfil_id=OLD.perfil_id AND rol=OLD.rol AND activo) THEN
  IF OLD.rol::text='familia' THEN
   FOR g IN SELECT DISTINCT socio_id FROM kx_club_card_private.guardian_requests WHERE club_id=OLD.club_id AND guardian_user=OLD.perfil_id AND state IN ('pending','verified') ORDER BY socio_id LOOP
    PERFORM kx_club_card_private.invalidate_guardian(OLD.club_id,g.socio_id,OLD.perfil_id,'guardian_role_removed');
   END LOOP;
  ELSE
   FOR g IN SELECT DISTINCT socio_id FROM kx_club_card_private.consents WHERE club_id=OLD.club_id AND (actor=OLD.perfil_id OR document_holder=OLD.perfil_id) AND guardian_request_id IS NULL AND state='approved' ORDER BY socio_id LOOP
    PERFORM kx_club_card_private.invalidate_consent(OLD.club_id,g.socio_id,NULL,'holder_role_removed',OLD.perfil_id);
   END LOOP;
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;ELSE RETURN NEW;END IF;
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.on_account_birth_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; changed boolean:=false;
BEGIN
 IF TG_OP='DELETE' THEN changed:=true;
 ELSE changed:=ROW(OLD.perfil_id,OLD.fecha_nacimiento) IS DISTINCT FROM ROW(NEW.perfil_id,NEW.fecha_nacimiento);END IF;
 IF changed THEN
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.guardian_requests WHERE guardian_user=OLD.perfil_id AND state IN ('pending','verified') ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_guardian(s.club_id,s.socio_id,OLD.perfil_id,'guardian_age_changed');
  END LOOP;
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.consents WHERE (actor=OLD.perfil_id OR document_holder=OLD.perfil_id) AND state='approved' ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_consent(s.club_id,s.socio_id,NULL,'account_age_changed',OLD.perfil_id);
  END LOOP;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW;END IF;
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.on_auth_eligibility_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record;
BEGIN
 IF TG_OP='DELETE' OR (NEW.deleted_at IS NOT NULL OR NEW.email_confirmed_at IS NULL OR coalesce(NEW.is_anonymous,false) OR NEW.banned_until>now()) THEN
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.guardian_requests WHERE guardian_user=OLD.id AND state IN ('pending','verified') ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_guardian(s.club_id,s.socio_id,OLD.id,'guardian_account_invalid');
  END LOOP;
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.consents WHERE (actor=OLD.id OR document_holder=OLD.id) AND state='approved' ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_consent(s.club_id,s.socio_id,NULL,'account_invalid',OLD.id);
  END LOOP;
 END IF;
 IF TG_OP='DELETE' THEN
  DELETE FROM kx_club_card_private.rate_limits WHERE actor=OLD.id;
  RETURN OLD;
 END IF;
 RETURN NEW;
END$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_consent_decide_v2(p_club uuid,p_socio uuid,p_expected_version integer,p_policy_version text,p_approved boolean,p_print_copy boolean,p_portrait_local boolean,p_portrait_policy_version text) RETURNS jsonb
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
 IF p_approved AND g IS NOT NULL AND coalesce(c.guardian_request_id,c.document_guardian_id) IS NOT NULL AND coalesce(c.document_holder,c.actor) IS DISTINCT FROM u AND (c.state IN ('denied','revoked') OR (p_portrait_local AND NOT c.portrait_local))
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.guardian_requests r WHERE r.id=g AND r.reviewed_at>coalesce(c.revoked_at,c.decided_at))
 THEN RAISE EXCEPTION 'CLUB_CARD_GUARDIAN_REVIEW_REQUIRED';END IF;
 -- Historical objection matters too: consenting to print without portrait cannot
 -- be used by a second guardian to erase a previous guardian's photo objection.
 IF p_portrait_local AND g IS NOT NULL AND EXISTS(
  SELECT 1 FROM kx_club_card_private.consents h
  JOIN kx_club_card_private.guardian_requests r ON r.id=g
  WHERE h.club_id=p_club AND h.socio_id=p_socio AND coalesce(h.guardian_request_id,h.document_guardian_id) IS NOT NULL
    AND coalesce(h.document_holder,h.actor) IS DISTINCT FROM u AND (NOT h.portrait_local OR h.state IN ('denied','revoked'))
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
CREATE OR REPLACE FUNCTION public.kx_club_card_consent_withdraw_v1(p_club uuid,p_socio uuid,p_expected_version integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.consents;
BEGIN
 -- Retraction allowed even after loss of membership or product feature suspension; no data read to former actor.
 PERFORM kx_club_card_private.require_live_write(false);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.version IS NULL OR coalesce(c.document_holder,c.actor) IS DISTINCT FROM auth.uid() OR p_expected_version IS DISTINCT FROM c.version THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF c.state NOT IN ('approved','revoked') THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.invalidate_consent(p_club,p_socio,auth.uid(),'consent_withdrawn',auth.uid());
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'state','revoked','version',c.version);
END$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_my_withdrawals_v1(p_limit integer DEFAULT 50,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live(false);
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 RETURN (WITH own AS (
 SELECT c.club_id,c.socio_id,c.version,c.state,c.expires_on FROM kx_club_card_private.consents c WHERE coalesce(c.document_holder,c.actor)=auth.uid() AND c.state IN ('approved','revoked')
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.consents n WHERE n.club_id=c.club_id AND n.socio_id=c.socio_id AND n.version>c.version)
 ), page AS (SELECT * FROM own ORDER BY club_id,socio_id LIMIT p_limit OFFSET p_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM own),'items',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY club_id,socio_id) FROM page x),'[]'::jsonb)));
END$$;

CREATE FUNCTION public.kx_club_card_documentary_record_v1(p_club uuid,p_socio uuid,p_document_ref uuid,p_signed_on date,p_policy text,p_private boolean,p_print boolean,p_portrait boolean,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); h uuid; g uuid; age_date date; expiry date:=(kx_club_card_private.today()+interval '1 year')::date;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF p_club IS NULL OR p_socio IS NULL OR p_document_ref IS NULL OR p_document_ref='00000000-0000-0000-0000-000000000000'::uuid
 OR p_signed_on IS NULL OR NOT isfinite(p_signed_on) OR p_signed_on>kx_club_card_private.today() OR p_signed_on<(kx_club_card_private.today()-interval '120 years')::date
 OR p_policy IS DISTINCT FROM kx_club_card_private.documentary_policy() OR p_private IS DISTINCT FROM true OR p_confirm IS DISTINCT FROM true
 OR p_print IS NULL OR p_portrait IS NULL OR (p_portrait AND NOT p_print) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);
 PERFORM kx_club_card_private.lock_manager(p_club,u);
 -- Lock scope and source rows before advisory lock to serialize with source invalidation.
 SELECT fecha_nacimiento INTO age_date FROM public.socios WHERE club_id=p_club AND id=p_socio FOR SHARE;
 IF NOT FOUND OR NOT kx_club_card_private.documentary_available(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT holder,guardian INTO h,g FROM kx_club_card_private.documentary_holder(p_club,p_socio);
 IF h IS NULL OR p_signed_on<age_date THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM 1 FROM auth.users WHERE id=h AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.lock_participant(p_club,p_socio,h,g IS NOT NULL);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.documentary_available(p_club,p_socio,u) OR NOT EXISTS(SELECT 1 FROM kx_club_card_private.documentary_holder(p_club,p_socio) x WHERE x.holder=h AND x.guardian IS NOT DISTINCT FROM g) THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF g IS NOT NULL THEN
  SELECT least(expiry,r.expires_on,(age_date+interval '18 years')::date-1) INTO expiry FROM kx_club_card_private.guardian_requests r WHERE r.id=g FOR SHARE;
 ELSE
  -- A contract signed while holder was a minor cannot substitute for adult consent.
  IF p_signed_on<(age_date+interval '18 years')::date THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 END IF;
 INSERT INTO kx_club_card_private.consents(club_id,socio_id,version,actor,policy_version,policy_digest,state,print_copy,expires_on,portrait_local,portrait_policy_version,portrait_policy_digest,source_kind,document_ref,document_signed_on,document_holder,document_guardian_id)
 VALUES(p_club,p_socio,1,u,p_policy,sha256(convert_to(kx_club_card_private.documentary_policy_text(),'UTF8')),'approved',p_print,expiry,p_portrait,
 CASE WHEN p_portrait THEN kx_club_card_private.portrait_policy_version() END,CASE WHEN p_portrait THEN sha256(convert_to(kx_club_card_private.portrait_policy_text(),'UTF8')) END,
 'club_document',p_document_ref,p_signed_on,h,g);
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'documentary_authority_recorded',1);
 RETURN kx_club_card_private.consent_model(p_club,p_socio,u);
END$$;
REVOKE ALL ON FUNCTION kx_club_card_private.documentary_enabled(),kx_club_card_private.documentary_policy(),kx_club_card_private.documentary_policy_text(),kx_club_card_private.documentary_holder(uuid,uuid),kx_club_card_private.documentary_available(uuid,uuid,uuid),public.kx_club_card_documentary_record_v1(uuid,uuid,uuid,date,text,boolean,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_documentary_record_v1(uuid,uuid,uuid,date,text,boolean,boolean,boolean,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
