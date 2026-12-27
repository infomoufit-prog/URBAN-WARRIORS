-- REVIEW ONLY: reusable, independently scoped permission to store a private portrait.
-- Existing card/print permissions are NOT upgraded. No bucket or activation changes.
BEGIN;
DO $$ BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_guard_v1(uuid,uuid,uuid,uuid,uuid,integer,boolean)')) IS DISTINCT FROM '93c60f2a6c755e2dadae3073878dddef'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_read_v1(uuid,uuid,uuid,uuid,uuid,integer)')) IS DISTINCT FROM 'edebf01b5b12f0f34e3f4544ca201380'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_reserve_v1(uuid,uuid,uuid,uuid,uuid,integer,uuid,uuid,text,text,integer,uuid)')) IS DISTINCT FROM '4a95c12f73786ecbeb871a44ed384f6a'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_attach_v1(uuid,uuid,uuid,uuid,uuid,integer,uuid)')) IS DISTINCT FROM 'b86a425772e1106100c5a9fb687caf28'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_remove_v1(uuid,uuid,uuid,uuid,uuid)')) IS DISTINCT FROM '16e1eaea10d12752264f65f884a6b8a8'
 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_SOURCE_CHANGED'; END IF;
 IF EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE enabled)
 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_DISABLE_BEFORE_MIGRATION'; END IF;
END $$;
CREATE TABLE kx_club_card_private.portrait_manager_permissions_v2 (
 club_id uuid NOT NULL,socio_id uuid NOT NULL,consent_version integer NOT NULL,
 holder uuid NOT NULL,actor uuid NOT NULL,
 source_kind text NOT NULL CHECK(source_kind IN ('holder_online','club_document')),
 document_ref uuid, signed_on date, policy_version text NOT NULL CHECK(policy_version='club-card-persistent-manager-v2'), policy_digest bytea NOT NULL CHECK(octet_length(policy_digest)=32),
 state text NOT NULL CHECK(state IN ('approved','revoked')),
 created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
 PRIMARY KEY(club_id,socio_id,consent_version),
 FOREIGN KEY(club_id,socio_id,consent_version) REFERENCES kx_club_card_private.consents(club_id,socio_id,version) ON DELETE CASCADE,
 CHECK((source_kind='holder_online' AND actor=holder AND document_ref IS NULL AND signed_on IS NULL) OR
       (source_kind='club_document' AND actor<>holder AND document_ref IS NOT NULL AND signed_on IS NOT NULL AND isfinite(signed_on))),
 CHECK((state='revoked')=(revoked_at IS NOT NULL))
);
CREATE UNIQUE INDEX kx_cc_portrait_doc_ref_v2 ON kx_club_card_private.portrait_manager_permissions_v2(document_ref) WHERE document_ref IS NOT NULL;
ALTER TABLE kx_club_card_private.portrait_manager_permissions_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_card_private.portrait_manager_permissions_v2 FROM PUBLIC,anon,authenticated,service_role;
-- The grantor is the verified titular/tutor. Record the actual uploader independently.
ALTER TABLE kx_club_card_private.portraits_v1 ADD COLUMN uploader uuid;
UPDATE kx_club_card_private.portraits_v1 SET uploader=grantor;
ALTER TABLE kx_club_card_private.portraits_v1 ALTER COLUMN uploader SET NOT NULL;

CREATE FUNCTION kx_club_card_private.portrait_permission_policy_v2() RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT 'Autorización específica, revocable y vigente del titular o tutor verificado para guardar y permitir a los gestores autorizados del club exacto consultar, subir y sustituir la fotografía identificativa exclusivamente para el carnet privado de este socio. No incluye publicación, perfil público ni impresión con retrato.'::text
$$;
CREATE FUNCTION kx_club_card_private.portrait_permission_current_v2(c kx_club_card_private.consents) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(kx_club_card_private.consent_current(c) AND EXISTS(
 SELECT 1 FROM kx_club_card_private.portrait_manager_permissions_v2 p
 WHERE p.club_id=c.club_id AND p.socio_id=c.socio_id AND p.consent_version=c.version
 AND p.holder=kx_club_card_private.portrait_grantor_v1(c) AND p.state='approved'
 AND p.policy_version='club-card-persistent-manager-v2' AND p.policy_digest=sha256(convert_to(kx_club_card_private.portrait_permission_policy_v2(),'UTF8'))),false)
$$;
CREATE FUNCTION kx_club_card_private.portrait_write_allowed_v2(c kx_club_card_private.consents,u uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(kx_club_card_private.consent_current(c) AND
 (kx_club_card_private.portrait_grantor_v1(c)=u OR
 (kx_club_card_private.manager(c.club_id,u) AND kx_club_card_private.portrait_permission_current_v2(c))),false)
$$;
CREATE FUNCTION kx_club_card_private.portrait_can_record_v2(c kx_club_card_private.consents,u uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(kx_club_card_private.consent_current(c) AND
 NOT kx_club_card_private.portrait_permission_current_v2(c) AND
 (kx_club_card_private.portrait_grantor_v1(c)=u OR
  (kx_club_card_private.documentary_enabled() AND kx_club_card_private.manager(c.club_id,u)
   AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_manager_permissions_v2 p WHERE p.club_id=c.club_id AND p.socio_id=c.socio_id AND p.state='revoked')
   AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.audit a WHERE a.club_id=c.club_id AND a.socio_id=c.socio_id
     AND a.action IN ('portrait_persistent_withdrawn','portrait_persistent_permission_revoked')
     AND a.id>coalesce((SELECT max(b.id) FROM kx_club_card_private.audit b WHERE b.club_id=c.club_id AND b.socio_id=c.socio_id AND b.actor=kx_club_card_private.portrait_grantor_v1(c) AND b.action='portrait_persistent_authorized'),0))
   AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_manager_permissions_v2 p WHERE p.club_id=c.club_id AND p.socio_id=c.socio_id AND p.consent_version=c.version))),false)
$$;
CREATE FUNCTION public.kx_club_card_portrait_permission_status_v2(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); c kx_club_card_private.consents; approved boolean;
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.viewer(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 approved:=kx_club_card_private.portrait_permission_current_v2(c);
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'consent_version',coalesce(c.version,0),
 'approved',approved,'can_record',kx_club_card_private.portrait_can_record_v2(c,u),
 'can_revoke',coalesce(approved AND kx_club_card_private.portrait_grantor_v1(c)=u,false));
END$$;

-- Record the exact permission ONCE, independent of printing or public/profile imagery.
-- A documentary record must refer to evidence covering storage AND upload/replacement
-- by authorized club staff; the signed date and opaque reference are mandatory.
CREATE FUNCTION public.kx_club_card_portrait_permission_record_v2(p_club uuid,p_socio uuid,p_expected_version integer,p_policy text,p_document_ref uuid,p_signed_on date,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); c kx_club_card_private.consents; h uuid; birth date; kind text;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF p_confirm IS DISTINCT FROM true OR p_policy IS DISTINCT FROM 'club-card-persistent-manager-v2' THEN RAISE EXCEPTION 'CLUB_PORTRAIT_INPUT'; END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 h:=kx_club_card_private.portrait_grantor_v1(c);
 IF h IS NULL OR c.version IS DISTINCT FROM p_expected_version OR NOT kx_club_card_private.portrait_can_record_v2(c,u) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 IF h=u THEN
  kind:='holder_online';
  IF p_document_ref IS NOT NULL OR p_signed_on IS NOT NULL THEN RAISE EXCEPTION 'CLUB_PORTRAIT_INPUT'; END IF;
 ELSE
  kind:='club_document';
  PERFORM kx_club_card_private.lock_manager(p_club,u);
  SELECT fecha_nacimiento INTO birth FROM public.socios WHERE club_id=p_club AND id=p_socio FOR SHARE;
  IF birth IS NULL OR p_document_ref IS NULL OR p_document_ref='00000000-0000-0000-0000-000000000000'::uuid OR p_signed_on IS NULL OR NOT isfinite(p_signed_on)
  OR p_signed_on<birth OR p_signed_on>kx_club_card_private.today()
  OR (coalesce(c.guardian_request_id,c.document_guardian_id) IS NULL AND p_signed_on<(birth+interval '18 years')::date)
  THEN RAISE EXCEPTION 'CLUB_PORTRAIT_INPUT'; END IF;
 END IF;
 PERFORM 1 FROM auth.users WHERE id=h AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 PERFORM kx_club_card_private.lock_participant(p_club,p_socio,h);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.version IS DISTINCT FROM p_expected_version OR kx_club_card_private.portrait_grantor_v1(c) IS DISTINCT FROM h
 OR NOT kx_club_card_private.portrait_can_record_v2(c,u) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 INSERT INTO kx_club_card_private.portrait_manager_permissions_v2(club_id,socio_id,consent_version,holder,actor,source_kind,document_ref,signed_on,policy_version,policy_digest,state)
 VALUES(p_club,p_socio,c.version,h,u,kind,p_document_ref,p_signed_on,p_policy,sha256(convert_to(kx_club_card_private.portrait_permission_policy_v2(),'UTF8')),'approved')
 ON CONFLICT(club_id,socio_id,consent_version) DO UPDATE SET holder=excluded.holder,actor=excluded.actor,
 source_kind=excluded.source_kind,document_ref=excluded.document_ref,signed_on=excluded.signed_on,policy_version=excluded.policy_version,policy_digest=excluded.policy_digest,
 state='approved',revoked_at=NULL,created_at=now()
 WHERE kind='holder_online';
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,CASE WHEN kind='club_document' THEN 'portrait_persistent_document_recorded' ELSE 'portrait_persistent_authorized' END,c.version);
 RETURN public.kx_club_card_portrait_permission_status_v2(p_club,p_socio);
END$$;

-- Retraction is available to the evidence holder, even after losing membership or
-- with the photo feature disabled. In-flight uploads cannot attach after the epoch change.
CREATE FUNCTION public.kx_club_card_portrait_permission_revoke_v2(p_club uuid,p_socio uuid,p_expected_version integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid();
BEGIN
 PERFORM kx_club_card_private.require_live_write(false);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 UPDATE kx_club_card_private.portrait_manager_permissions_v2 SET state='revoked',revoked_at=now()
 WHERE club_id=p_club AND socio_id=p_socio AND consent_version=p_expected_version AND holder=u AND state='approved';
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 INSERT INTO kx_club_card_private.portrait_epochs_v1(club_id,socio_id) SELECT p_club,p_socio WHERE EXISTS(SELECT 1 FROM public.socios WHERE club_id=p_club AND id=p_socio)
 ON CONFLICT(club_id,socio_id) DO UPDATE SET epoch=gen_random_uuid();
 UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=p_club AND socio_id=p_socio AND grantor=u AND consent_version=p_expected_version AND state IN ('reserved','attached');
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'portrait_persistent_permission_revoked',p_expected_version);
 RETURN true;
END$$;

CREATE OR REPLACE FUNCTION kx_club_card_private.portrait_guard_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_write boolean)
 RETURNS kx_club_card_private.consents LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; c kx_club_card_private.cards;
BEGIN
 PERFORM kx_club_card_private.portrait_actor_v1(p_actor,p_session);
 IF NOT kx_club_card_private.enabled() OR NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled)
 OR NOT kx_club_card_private.viewer(p_club,p_socio,p_actor) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_write THEN
  -- Same ordering as consent decisions; recheck all permissions after subject lock.
  PERFORM 1 FROM auth.users WHERE id=p_actor AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM auth.sessions WHERE id=p_session AND user_id=p_actor AND (not_after IS NULL OR not_after>now()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM kx_club_card_private.config WHERE singleton AND enabled FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE';END IF;
  PERFORM 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE';END IF;
  PERFORM kx_club_card_private.lock_active_club(p_club);
  con:=kx_club_card_private.current_consent(p_club,p_socio);
  IF NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  IF kx_club_card_private.portrait_grantor_v1(con) IS DISTINCT FROM p_actor THEN
   PERFORM kx_club_card_private.lock_manager(p_club,p_actor);
   PERFORM 1 FROM auth.users WHERE id=kx_club_card_private.portrait_grantor_v1(con) AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  END IF;
  PERFORM kx_club_card_private.lock_participant(p_club,p_socio,kx_club_card_private.portrait_grantor_v1(con));
  PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 END IF;
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 c:=kx_club_card_private.latest_card(p_club,p_socio);
 IF c.id IS DISTINCT FROM p_card OR c.revision IS DISTINCT FROM p_revision OR NOT coalesce(kx_club_card_private.card_current(c),false)
 OR NOT kx_club_card_private.consent_current(con) OR NOT kx_club_card_private.viewer(p_club,p_socio,p_actor)
 OR (p_write AND NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor))
 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN con;
END$$;
CREATE OR REPLACE FUNCTION public.kx_cc_portrait_read_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1;
BEGIN
 con:=kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,false);
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 p WHERE p.club_id=p_club AND p.socio_id=p_socio AND p.state='attached' AND p.consent_version=con.version AND p.grantor=kx_club_card_private.portrait_grantor_v1(con);
 RETURN jsonb_build_object('can_write',kx_club_card_private.portrait_write_allowed_v2(con,p_actor),'portrait',kx_club_card_private.portrait_model_v1(rec));
END$$;
CREATE OR REPLACE FUNCTION public.kx_cc_portrait_reserve_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_request uuid,p_expected uuid,p_policy text,p_sha256 text,p_size integer,p_epoch uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1; current_id uuid; current_epoch uuid;
BEGIN
 IF p_request IS NULL OR p_policy IS DISTINCT FROM 'club-card-persistent-portrait-v1' OR p_sha256 IS NULL OR p_sha256!~'^[0-9a-f]{64}$' OR p_size IS NULL OR p_size NOT BETWEEN 5 AND 524288 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_INPUT';END IF;
 con:=kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,true);
 SELECT epoch INTO current_epoch FROM kx_club_card_private.portrait_epochs_v1 WHERE club_id=p_club AND socio_id=p_socio;
 IF current_epoch IS DISTINCT FROM p_epoch THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 WHERE request_id=p_request;
 IF FOUND THEN
  IF rec.club_id IS DISTINCT FROM p_club OR rec.socio_id IS DISTINCT FROM p_socio OR rec.grantor IS DISTINCT FROM kx_club_card_private.portrait_grantor_v1(con) OR rec.uploader IS DISTINCT FROM p_actor OR rec.consent_version IS DISTINCT FROM con.version OR rec.card_id IS DISTINCT FROM p_card OR rec.card_revision IS DISTINCT FROM p_revision OR rec.expected_id IS DISTINCT FROM p_expected OR rec.sha256_hex IS DISTINCT FROM p_sha256 OR rec.byte_size IS DISTINCT FROM p_size OR rec.state NOT IN ('reserved','attached') THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
  RETURN kx_club_card_private.portrait_model_v1(rec);
 END IF;
 -- Clear a stale grant before accepting a new explicit consent; retain cleanup metadata.
 UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=p_club AND socio_id=p_socio AND state IN ('attached','reserved') AND consent_version<>con.version;
 SELECT id INTO current_id FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='attached';
 IF current_id IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
 IF (SELECT count(*) FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='reserved')>=3 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_BUSY';END IF;
 INSERT INTO kx_club_card_private.portraits_v1(request_id,club_id,socio_id,consent_version,grantor,uploader,card_id,card_revision,expected_id,policy_version,sha256_hex,byte_size)
 VALUES(p_request,p_club,p_socio,con.version,kx_club_card_private.portrait_grantor_v1(con),p_actor,p_card,p_revision,p_expected,p_policy,p_sha256,p_size) RETURNING * INTO rec;
 RETURN kx_club_card_private.portrait_model_v1(rec);
END$$;
CREATE OR REPLACE FUNCTION public.kx_cc_portrait_attach_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_id uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1; current_id uuid;
BEGIN
 con:=kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,true);
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 WHERE id=p_id AND club_id=p_club AND socio_id=p_socio AND grantor=kx_club_card_private.portrait_grantor_v1(con) AND uploader=p_actor AND consent_version=con.version AND card_id=p_card AND card_revision=p_revision FOR UPDATE;
 IF rec.id IS NULL OR rec.state NOT IN ('reserved','attached') THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
 IF rec.state='attached' THEN RETURN kx_club_card_private.portrait_model_v1(rec);END IF;
 IF rec.granted_at<now()-interval '15 minutes' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-club-card-portrait-v1' AND name=rec.object_key AND metadata->>'mimetype'='image/jpeg' AND metadata->>'size'=rec.byte_size::text) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STORAGE_REQUIRED';END IF;
 SELECT id INTO current_id FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='attached';
 IF current_id IS DISTINCT FROM rec.expected_id THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
 UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE id=current_id;
 UPDATE kx_club_card_private.portraits_v1 SET state='attached',changed_at=now() WHERE id=rec.id RETURNING * INTO rec;
 PERFORM kx_club_card_private.record_event(p_club,p_socio,p_actor,'portrait_persistent_saved',p_revision);
 RETURN kx_club_card_private.portrait_model_v1(rec);
END$$;
CREATE OR REPLACE FUNCTION public.kx_cc_portrait_remove_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_expected uuid) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1; manager_action boolean:=false;
BEGIN
 -- Holder withdrawal remains available with feature disabled or lost membership.
 -- Authorized staff may remove a photo (not withdraw the holder permission).
 PERFORM kx_club_card_private.portrait_actor_v1(p_actor,p_session);
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 manager_action:=kx_club_card_private.portrait_grantor_v1(con) IS DISTINCT FROM p_actor AND kx_club_card_private.portrait_write_allowed_v2(con,p_actor);
 IF manager_action THEN
  PERFORM kx_club_card_private.lock_active_club(p_club);
  PERFORM kx_club_card_private.lock_manager(p_club,p_actor);
  PERFORM 1 FROM auth.users WHERE id=kx_club_card_private.portrait_grantor_v1(con) AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  PERFORM kx_club_card_private.lock_participant(p_club,p_socio,kx_club_card_private.portrait_grantor_v1(con));
 END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='attached';
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF rec.id IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 IF manager_action THEN
  IF rec.id IS NULL OR rec.grantor IS DISTINCT FROM kx_club_card_private.portrait_grantor_v1(con) OR NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor) OR NOT kx_club_card_private.manager(p_club,p_actor)
  THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 ELSIF (rec.id IS NOT NULL AND rec.grantor IS DISTINCT FROM p_actor) OR NOT (coalesce(rec.grantor=p_actor,false) OR coalesce(kx_club_card_private.portrait_grantor_v1(con)=p_actor AND kx_club_card_private.consent_current(con),false)) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 -- Advance epoch even if there is only an in-flight save before reservation.
 INSERT INTO kx_club_card_private.portrait_epochs_v1(club_id,socio_id) SELECT p_club,p_socio WHERE EXISTS(SELECT 1 FROM public.socios WHERE club_id=p_club AND id=p_socio)
 ON CONFLICT(club_id,socio_id) DO UPDATE SET epoch=gen_random_uuid();
 UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=p_club AND socio_id=p_socio AND grantor=CASE WHEN manager_action THEN kx_club_card_private.portrait_grantor_v1(con) ELSE p_actor END AND state IN ('reserved','attached');
 IF NOT manager_action THEN
  UPDATE kx_club_card_private.portrait_manager_permissions_v2 SET state='revoked',revoked_at=now() WHERE club_id=p_club AND socio_id=p_socio AND holder=p_actor AND state='approved';
 END IF;
 PERFORM kx_club_card_private.record_event(p_club,p_socio,p_actor,CASE WHEN manager_action THEN 'portrait_persistent_removed_by_manager' ELSE 'portrait_persistent_withdrawn' END,rec.card_revision);
 RETURN true;
END$$;

-- Existing RLS/bucket and service-only grants are retained, new RPCs are authenticated only.
REVOKE ALL ON FUNCTION kx_club_card_private.portrait_permission_policy_v2(),kx_club_card_private.portrait_permission_current_v2(kx_club_card_private.consents),kx_club_card_private.portrait_write_allowed_v2(kx_club_card_private.consents,uuid),kx_club_card_private.portrait_can_record_v2(kx_club_card_private.consents,uuid),
 public.kx_club_card_portrait_permission_status_v2(uuid,uuid),public.kx_club_card_portrait_permission_record_v2(uuid,uuid,integer,text,uuid,date,boolean),public.kx_club_card_portrait_permission_revoke_v2(uuid,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_portrait_permission_status_v2(uuid,uuid),public.kx_club_card_portrait_permission_record_v2(uuid,uuid,integer,text,uuid,date,boolean),public.kx_club_card_portrait_permission_revoke_v2(uuid,uuid,integer) TO authenticated;
COMMIT;
-- Verify migration / permission and revocation tests before separately authorizing activation.
