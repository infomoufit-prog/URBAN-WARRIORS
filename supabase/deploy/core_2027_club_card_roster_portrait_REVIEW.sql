-- REVIEW ONLY. Separately gated private storage for a roster card without online account.
-- A manager attests a specifically signed portrait permission, never impersonates a holder.
-- Existing bucket, service transport, maintenance heartbeat and linked account rights stay intact.
BEGIN;
DO $$BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_current(kx_club_card_private.consents)')) IS DISTINCT FROM 'eecdd9a834b066cda7d1fd8559881fcd'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.consent_model(uuid,uuid,uuid)')) IS DISTINCT FROM 'b6f2e6e010218b42ba3cf51549397330'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_permission_current_v2(kx_club_card_private.consents)')) IS DISTINCT FROM '85bb1045d00bec17698115e6f36b75bb'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_write_allowed_v2(kx_club_card_private.consents,uuid)')) IS DISTINCT FROM '92fbf20ef09dc642185ed0ed97f19f15'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_can_record_v2(kx_club_card_private.consents,uuid)')) IS DISTINCT FROM '3484c161c1c974e55ddbbd8f9599a13e'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_portrait_permission_status_v2(uuid,uuid)')) IS DISTINCT FROM '9d45f06aa0f3f4476866aa98ec0d2bd5'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_guard_v1(uuid,uuid,uuid,uuid,uuid,integer,boolean)')) IS DISTINCT FROM '24a25e7b04bc893b4db8824a5121d2b7'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_read_v1(uuid,uuid,uuid,uuid,uuid,integer)')) IS DISTINCT FROM '8ec666db6576475cf013e135cc87ec77'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_reserve_v1(uuid,uuid,uuid,uuid,uuid,integer,uuid,uuid,text,text,integer,uuid)')) IS DISTINCT FROM '01619e80b8a6353d9f5a97fa00f39229'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_attach_v1(uuid,uuid,uuid,uuid,uuid,integer,uuid)')) IS DISTINCT FROM '71cb5f06363ba31af89354ccc3eb8abd'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_remove_v1(uuid,uuid,uuid,uuid,uuid)')) IS DISTINCT FROM 'ffde21f9ac56fb4adaf2c25b5d56bcce'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_cleanup_candidates_v1(integer)')) IS DISTINCT FROM '06147ef4828b4bb29209474b3faacde5'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_portrait_availability_v2(uuid,uuid)')) IS DISTINCT FROM 'c22e462682b48720b5d8c195d2c64a54'
 THEN RAISE EXCEPTION 'CLUB_CARD_ROSTER_PORTRAIT_SOURCE_DRIFT';END IF;END$$;

ALTER TABLE kx_club_card_private.config ADD COLUMN roster_portrait_enabled boolean NOT NULL DEFAULT false;
CREATE TABLE kx_club_card_private.roster_portrait_permissions_v1(
 club_id uuid NOT NULL,socio_id uuid NOT NULL,consent_version integer NOT NULL,
 document_ref uuid NOT NULL UNIQUE, signed_on date NOT NULL CHECK(isfinite(signed_on)),
 actor uuid NOT NULL, print_photo boolean NOT NULL, policy_version text NOT NULL CHECK(policy_version='club-card-roster-portrait-20234-v1'), policy_digest bytea NOT NULL CHECK(octet_length(policy_digest)=32),
 state text NOT NULL CHECK(state IN ('approved','revoked')), created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
 PRIMARY KEY(club_id,socio_id,consent_version),
 FOREIGN KEY(club_id,socio_id,consent_version) REFERENCES kx_club_card_private.consents(club_id,socio_id,version) ON DELETE CASCADE,
 CHECK((state='revoked')=(revoked_at IS NOT NULL))
);
ALTER TABLE kx_club_card_private.roster_portrait_permissions_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_card_private.roster_portrait_permissions_v1 FROM PUBLIC,anon,authenticated,service_role;
-- A null grantor is valid only for a separately identified offline document authority.
-- Tombstones retain their opaque document reference after source deletion, for Storage purge.
ALTER TABLE kx_club_card_private.portraits_v1 ALTER COLUMN grantor DROP NOT NULL, ADD COLUMN roster_document_ref uuid,
 ADD CONSTRAINT kx_cc_portrait_authority_kind CHECK((grantor IS NULL)=(roster_document_ref IS NOT NULL));
CREATE FUNCTION kx_club_card_private.roster_portrait_enabled_v1() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT roster_portrait_enabled FROM kx_club_card_private.config WHERE singleton),false)
$$;
CREATE FUNCTION kx_club_card_private.roster_portrait_policy_text_v1() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT 'El gestor declara haber comprobado documentación vigente firmada por titular adulto o tutor legal, que autoriza específicamente guardar, consultar, subir y sustituir la fotografía del socio por gestores autorizados del club exclusivamente para su carnet privado. La copia impresa con fotografía se autoriza de forma separada. No implica difusión pública ni autorización para otros perfiles. Se conserva referencia opaca y fecha, no el documento ni la firma. La retirada, fin de vigencia o cambio de vinculación bloquean la fotografía y programan su eliminación.'::text
$$;
CREATE FUNCTION kx_club_card_private.roster_portrait_ref_v1(c kx_club_card_private.consents) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT q.document_ref FROM kx_club_card_private.roster_portrait_permissions_v1 q
 WHERE c.source_kind='club_document_roster' AND c.club_id=q.club_id AND c.socio_id=q.socio_id AND c.version=q.consent_version AND q.state='approved' AND q.policy_digest=sha256(convert_to(kx_club_card_private.roster_portrait_policy_text_v1(),'UTF8')) AND kx_club_card_private.consent_current(c)
$$;
CREATE FUNCTION kx_club_card_private.roster_portrait_can_record_v1(c kx_club_card_private.consents,u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(c.source_kind='club_document_roster' AND kx_club_card_private.roster_portrait_enabled_v1() AND kx_club_card_private.consent_current(c) AND kx_club_card_private.manager(c.club_id,u)
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.roster_portrait_permissions_v1 q WHERE q.club_id=c.club_id AND q.socio_id=c.socio_id),false)
$$;
CREATE FUNCTION kx_club_card_private.roster_or_holder_portrait_match_v1(p kx_club_card_private.portraits_v1,c kx_club_card_private.consents) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(CASE WHEN c.source_kind='club_document_roster' THEN p.grantor IS NULL AND p.roster_document_ref=kx_club_card_private.roster_portrait_ref_v1(c)
 ELSE p.roster_document_ref IS NULL AND p.grantor=kx_club_card_private.portrait_grantor_v1(c) END,false)
$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.portrait_current(p_c kx_club_card_private.consents) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((p_c.source_kind='club_document_roster' AND kx_club_card_private.roster_portrait_enabled_v1() AND p_c.print_copy AND EXISTS(SELECT 1 FROM kx_club_card_private.roster_portrait_permissions_v1 q WHERE q.club_id=p_c.club_id AND q.socio_id=p_c.socio_id AND q.consent_version=p_c.version AND q.print_photo AND kx_club_card_private.roster_portrait_ref_v1(p_c)=q.document_ref)) OR kx_club_card_private.consent_current(p_c) AND p_c.print_copy AND p_c.portrait_local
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
 'authorization_source',coalesce(c.source_kind,'holder_online'),'roster_portrait_enabled',kx_club_card_private.roster_portrait_enabled_v1(),'roster_portrait_registered',kx_club_card_private.roster_portrait_ref_v1(c) IS NOT NULL,'roster_document_available',kx_club_card_private.roster_document_available(p_club,p_socio,p_actor),'roster_document_transfer_available',kx_club_card_private.roster_document_transfer_available(p_club,p_socio,p_actor),'roster_document_minor',kx_club_card_private.roster_document_member(p_club,p_socio) AND kx_club_card_private.is_minor(p_club,p_socio),'roster_document_only',coalesce(c.source_kind='club_document_roster',false) OR (c.version IS NULL AND kx_club_card_private.roster_document_member(p_club,p_socio)),'roster_document_policy',kx_club_card_private.roster_document_policy(),'can_record_document',kx_club_card_private.documentary_available(p_club,p_socio,p_actor),'documentary_policy',kx_club_card_private.documentary_policy(),'documentary_policy_text',kx_club_card_private.documentary_policy_text(),'enrollments',kx_club_card_private.enrollments(p_club,p_socio));
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.portrait_permission_current_v2(c kx_club_card_private.consents) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((c.source_kind='club_document_roster' AND kx_club_card_private.roster_portrait_enabled_v1() AND kx_club_card_private.roster_portrait_ref_v1(c) IS NOT NULL) OR kx_club_card_private.consent_current(c) AND EXISTS(
 SELECT 1 FROM kx_club_card_private.portrait_manager_permissions_v2 p
 WHERE p.club_id=c.club_id AND p.socio_id=c.socio_id AND p.consent_version=c.version
 AND p.holder=kx_club_card_private.portrait_grantor_v1(c) AND p.state='approved'
 AND p.policy_version='club-card-persistent-manager-v2' AND p.policy_digest=sha256(convert_to(kx_club_card_private.portrait_permission_policy_v2(),'UTF8'))),false)
$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.portrait_write_allowed_v2(c kx_club_card_private.consents,u uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((c.source_kind='club_document_roster' AND kx_club_card_private.roster_portrait_enabled_v1() AND kx_club_card_private.roster_portrait_ref_v1(c) IS NOT NULL AND kx_club_card_private.manager(c.club_id,u)) OR kx_club_card_private.consent_current(c) AND
 (kx_club_card_private.portrait_grantor_v1(c)=u OR
 (kx_club_card_private.manager(c.club_id,u) AND kx_club_card_private.portrait_permission_current_v2(c))),false)
$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.portrait_can_record_v2(c kx_club_card_private.consents,u uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(kx_club_card_private.roster_portrait_can_record_v1(c,u) OR (c.source_kind<>'club_document_roster' AND kx_club_card_private.consent_current(c) AND
 NOT kx_club_card_private.portrait_permission_current_v2(c) AND
 (kx_club_card_private.portrait_grantor_v1(c)=u OR
  (kx_club_card_private.documentary_enabled() AND kx_club_card_private.manager(c.club_id,u) AND NOT EXISTS(SELECT 1 FROM kx_club_card_onboarding_private.photo_choices_v2 choice WHERE choice.club_id=c.club_id AND choice.socio_id=c.socio_id AND ((choice.private_offered AND NOT choice.private_allowed) OR choice.private_state='withdrawn'))
   AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_manager_permissions_v2 p WHERE p.club_id=c.club_id AND p.socio_id=c.socio_id AND p.state='revoked')
   AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.audit a WHERE a.club_id=c.club_id AND a.socio_id=c.socio_id
     AND a.action IN ('portrait_persistent_withdrawn','portrait_persistent_permission_revoked','roster_portrait_authority_withdrawn')
     AND a.id>coalesce((SELECT max(b.id) FROM kx_club_card_private.audit b WHERE b.club_id=c.club_id AND b.socio_id=c.socio_id AND b.actor=kx_club_card_private.portrait_grantor_v1(c) AND b.action='portrait_persistent_authorized'),0))
   AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_manager_permissions_v2 p WHERE p.club_id=c.club_id AND p.socio_id=c.socio_id AND p.consent_version=c.version)))),false)
$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_portrait_permission_status_v2(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); c kx_club_card_private.consents; approved boolean;
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.viewer(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 approved:=kx_club_card_private.portrait_permission_current_v2(c) OR (c.source_kind='club_document_roster' AND kx_club_card_private.roster_portrait_ref_v1(c) IS NOT NULL);
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'consent_version',coalesce(c.version,0),
 'approved',approved,'can_record',kx_club_card_private.portrait_can_record_v2(c,u),
 'can_revoke',coalesce(approved AND (kx_club_card_private.portrait_grantor_v1(c)=u OR (c.source_kind='club_document_roster' AND kx_club_card_private.manager(c.club_id,u))),false));
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.portrait_guard_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_write boolean)
 RETURNS kx_club_card_private.consents LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; c kx_club_card_private.cards;
BEGIN
 PERFORM kx_club_card_private.portrait_actor_v1(p_actor,p_session);
 IF NOT kx_club_card_private.enabled() OR (p_write AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled))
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
  PERFORM 1 FROM kx_club_card_private.portrait_maintenance_config_v2 WHERE singleton AND enabled FOR SHARE;
  IF NOT FOUND OR NOT kx_club_card_private.portrait_maintenance_ready_v2() THEN RAISE EXCEPTION 'CLUB_PORTRAIT_MAINTENANCE_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  PERFORM kx_club_card_private.lock_active_club(p_club);
  con:=kx_club_card_private.current_consent(p_club,p_socio);
  IF NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  IF con.source_kind='club_document_roster' THEN
   PERFORM kx_club_card_private.lock_manager(p_club,p_actor);
   PERFORM 1 FROM public.socios WHERE club_id=p_club AND id=p_socio AND perfil_id IS NULL FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE';END IF;
  ELSE
  IF kx_club_card_private.portrait_grantor_v1(con) IS DISTINCT FROM p_actor THEN
   PERFORM kx_club_card_private.lock_manager(p_club,p_actor);
   PERFORM 1 FROM auth.users WHERE id=kx_club_card_private.portrait_grantor_v1(con) AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  END IF;
  PERFORM kx_club_card_private.lock_participant(p_club,p_socio,kx_club_card_private.portrait_grantor_v1(con));
  END IF;
  PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 END IF;
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 c:=kx_club_card_private.latest_card(p_club,p_socio);
 IF c.id IS DISTINCT FROM p_card OR c.revision IS DISTINCT FROM p_revision OR NOT coalesce(kx_club_card_private.card_current(c),false)
 OR NOT kx_club_card_private.consent_current(con) OR NOT kx_club_card_private.viewer(p_club,p_socio,p_actor)
 OR (con.source_kind='club_document_roster' AND NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor))
 OR (p_write AND NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor))
 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN con;
END$$;
CREATE OR REPLACE FUNCTION public.kx_cc_portrait_read_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1;
BEGIN
 con:=kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,false);
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 p WHERE p.club_id=p_club AND p.socio_id=p_socio AND p.state='attached' AND p.consent_version=con.version AND kx_club_card_private.roster_or_holder_portrait_match_v1(p,con);
 RETURN jsonb_build_object('can_write',kx_club_card_private.portrait_write_allowed_v2(con,p_actor) AND EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled) AND kx_club_card_private.portrait_maintenance_ready_v2(),'portrait',kx_club_card_private.portrait_model_v1(rec));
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
  IF rec.club_id IS DISTINCT FROM p_club OR rec.socio_id IS DISTINCT FROM p_socio OR NOT kx_club_card_private.roster_or_holder_portrait_match_v1(rec,con) OR rec.uploader IS DISTINCT FROM p_actor OR rec.consent_version IS DISTINCT FROM con.version OR rec.card_id IS DISTINCT FROM p_card OR rec.card_revision IS DISTINCT FROM p_revision OR rec.expected_id IS DISTINCT FROM p_expected OR rec.sha256_hex IS DISTINCT FROM p_sha256 OR rec.byte_size IS DISTINCT FROM p_size OR rec.state NOT IN ('reserved','attached') THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
  RETURN kx_club_card_private.portrait_model_v1(rec);
 END IF;
 -- Clear a stale grant before accepting a new explicit consent; retain cleanup metadata.
 UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=p_club AND socio_id=p_socio AND state IN ('attached','reserved') AND consent_version<>con.version;
 SELECT id INTO current_id FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='attached';
 IF current_id IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
 IF (SELECT count(*) FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='reserved')>=3 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_BUSY';END IF;
 INSERT INTO kx_club_card_private.portraits_v1(request_id,club_id,socio_id,consent_version,grantor,uploader,roster_document_ref,card_id,card_revision,expected_id,policy_version,sha256_hex,byte_size)
 VALUES(p_request,p_club,p_socio,con.version,kx_club_card_private.portrait_grantor_v1(con),p_actor,kx_club_card_private.roster_portrait_ref_v1(con),p_card,p_revision,p_expected,p_policy,p_sha256,p_size) RETURNING * INTO rec;
 RETURN kx_club_card_private.portrait_model_v1(rec);
END$$;
CREATE OR REPLACE FUNCTION public.kx_cc_portrait_attach_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_id uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1; current_id uuid;
BEGIN
 con:=kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,true);
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 WHERE id=p_id AND club_id=p_club AND socio_id=p_socio AND kx_club_card_private.roster_or_holder_portrait_match_v1(portraits_v1,con) AND uploader=p_actor AND consent_version=con.version AND card_id=p_card AND card_revision=p_revision FOR UPDATE;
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
 IF con.source_kind='club_document_roster' THEN
  IF NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM kx_club_card_private.lock_active_club(p_club);
  PERFORM kx_club_card_private.lock_manager(p_club,p_actor);
  PERFORM 1 FROM public.socios WHERE club_id=p_club AND id=p_socio AND perfil_id IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE';END IF;
  PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
  con:=kx_club_card_private.current_consent(p_club,p_socio);
  SELECT * INTO rec FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='attached';
  IF rec.id IS DISTINCT FROM p_expected OR (rec.id IS NOT NULL AND NOT kx_club_card_private.roster_or_holder_portrait_match_v1(rec,con)) OR NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE';END IF;
  INSERT INTO kx_club_card_private.portrait_epochs_v1(club_id,socio_id) VALUES(p_club,p_socio) ON CONFLICT(club_id,socio_id) DO UPDATE SET epoch=gen_random_uuid();
  UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=p_club AND socio_id=p_socio AND roster_document_ref=kx_club_card_private.roster_portrait_ref_v1(con) AND state IN ('reserved','attached');
  PERFORM kx_club_card_private.record_event(p_club,p_socio,p_actor,'roster_portrait_removed',rec.card_revision);RETURN true;
 END IF;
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
CREATE OR REPLACE FUNCTION public.kx_cc_portrait_cleanup_candidates_v1(p_limit integer) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE kx_club_card_private.portraits_v1 p SET state='purge',changed_at=now()
 WHERE p.state IN ('reserved','attached') AND ((p.state='reserved' AND p.granted_at<now()-interval '15 minutes') OR NOT EXISTS(SELECT 1 FROM kx_club_card_private.consents c WHERE c.club_id=p.club_id AND c.socio_id=p.socio_id AND c.version=p.consent_version AND kx_club_card_private.consent_current(c) AND kx_club_card_private.roster_or_holder_portrait_match_v1(p,c)));
 -- Grace interval exceeds the Edge upload deadline; purge rows are never attachable again.
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'key',q.object_key)) FROM (SELECT id,object_key FROM kx_club_card_private.portraits_v1 WHERE state='purge' AND changed_at<now()-interval '15 minutes' ORDER BY changed_at LIMIT greatest(1,least(coalesce(p_limit,25),100))) q),'[]'::jsonb);
END$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_portrait_availability_v2(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid();c kx_club_card_private.consents;active boolean;
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.viewer(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 active:=EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled) AND (c.source_kind IS DISTINCT FROM 'club_document_roster' OR kx_club_card_private.roster_portrait_enabled_v1());
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'storage_enabled',active,
 'uploads_ready',active AND kx_club_card_private.portrait_maintenance_ready_v2(),
 'can_remove',kx_club_card_private.portrait_write_allowed_v2(c,u));
END$$;
CREATE FUNCTION public.kx_club_card_roster_portrait_record_v1(p_club uuid,p_socio uuid,p_expected_version integer,p_policy text,p_document_ref uuid,p_signed_on date,p_print_photo boolean,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid();c kx_club_card_private.consents;birth date;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF p_confirm IS DISTINCT FROM true OR p_policy IS DISTINCT FROM 'club-card-roster-portrait-20234-v1' OR p_print_photo IS NULL OR p_document_ref IS NULL OR p_document_ref='00000000-0000-0000-0000-000000000000'::uuid OR p_signed_on IS NULL OR NOT isfinite(p_signed_on) OR p_signed_on>kx_club_card_private.today() THEN RAISE EXCEPTION 'CLUB_PORTRAIT_INPUT';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);PERFORM kx_club_card_private.lock_manager(p_club,u);
 SELECT fecha_nacimiento INTO birth FROM public.socios WHERE club_id=p_club AND id=p_socio AND perfil_id IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE';END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.version IS DISTINCT FROM p_expected_version OR NOT kx_club_card_private.roster_portrait_can_record_v1(c,u) OR (p_print_photo AND NOT c.print_copy)
 OR p_signed_on<birth OR (NOT c.document_roster_guardian AND p_signed_on<(birth+interval '18 years')::date) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 INSERT INTO kx_club_card_private.roster_portrait_permissions_v1(club_id,socio_id,consent_version,document_ref,signed_on,actor,print_photo,state,policy_version,policy_digest)
 VALUES(p_club,p_socio,c.version,p_document_ref,p_signed_on,u,p_print_photo,'approved',p_policy,sha256(convert_to(kx_club_card_private.roster_portrait_policy_text_v1(),'UTF8')));
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'roster_portrait_documentary_authority',c.version);
 RETURN public.kx_club_card_portrait_permission_status_v2(p_club,p_socio);
END$$;
CREATE FUNCTION public.kx_club_card_roster_portrait_revoke_v1(p_club uuid,p_socio uuid,p_expected_version integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid();ref uuid;
BEGIN
 PERFORM kx_club_card_private.require_live_write(false);
 PERFORM kx_club_card_private.lock_active_club(p_club);PERFORM kx_club_card_private.lock_manager(p_club,u);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 UPDATE kx_club_card_private.roster_portrait_permissions_v1 SET state='revoked',revoked_at=now() WHERE club_id=p_club AND socio_id=p_socio AND consent_version=p_expected_version AND state='approved' RETURNING document_ref INTO ref;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 INSERT INTO kx_club_card_private.portrait_epochs_v1(club_id,socio_id) SELECT p_club,p_socio WHERE EXISTS(SELECT 1 FROM public.socios WHERE club_id=p_club AND id=p_socio) ON CONFLICT(club_id,socio_id) DO UPDATE SET epoch=gen_random_uuid();
 UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=p_club AND socio_id=p_socio AND roster_document_ref=ref AND state IN ('reserved','attached');
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'roster_portrait_authority_withdrawn',p_expected_version);
 RETURN true;
END$$;
CREATE FUNCTION kx_club_card_private.roster_portrait_consent_invalidate_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF OLD.state='approved' AND NEW.state IS DISTINCT FROM 'approved' THEN
  UPDATE kx_club_card_private.roster_portrait_permissions_v1 SET state='revoked',revoked_at=now() WHERE club_id=OLD.club_id AND socio_id=OLD.socio_id AND consent_version=OLD.version AND state='approved';
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_cc_roster_portrait_consent_invalidate_v1 AFTER UPDATE OF state ON kx_club_card_private.consents FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.roster_portrait_consent_invalidate_v1();
REVOKE ALL ON FUNCTION kx_club_card_private.roster_portrait_consent_invalidate_v1(),kx_club_card_private.roster_portrait_policy_text_v1(),kx_club_card_private.roster_portrait_enabled_v1(),kx_club_card_private.roster_portrait_ref_v1(kx_club_card_private.consents),kx_club_card_private.roster_portrait_can_record_v1(kx_club_card_private.consents,uuid),kx_club_card_private.roster_or_holder_portrait_match_v1(kx_club_card_private.portraits_v1,kx_club_card_private.consents),public.kx_club_card_roster_portrait_record_v1(uuid,uuid,integer,text,uuid,date,boolean,boolean),public.kx_club_card_roster_portrait_revoke_v1(uuid,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_roster_portrait_record_v1(uuid,uuid,integer,text,uuid,date,boolean,boolean),public.kx_club_card_roster_portrait_revoke_v1(uuid,uuid,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
