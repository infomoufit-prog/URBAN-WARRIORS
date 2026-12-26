-- KOMBAX private club card portrait: independent affirmative consent, private Storage.
-- REVIEW ONLY. Feature OFF; do not activate without Edge, cleanup, adversarial QA and approval.
BEGIN;
CREATE TABLE kx_club_card_private.portrait_config_v1 (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), enabled boolean NOT NULL DEFAULT false
);
INSERT INTO kx_club_card_private.portrait_config_v1(singleton) VALUES(true);
CREATE TABLE kx_club_card_private.portrait_epochs_v1 (
 club_id uuid NOT NULL,socio_id uuid NOT NULL,epoch uuid NOT NULL DEFAULT gen_random_uuid(),
 PRIMARY KEY(club_id,socio_id), FOREIGN KEY(club_id,socio_id) REFERENCES public.socios(club_id,id) ON DELETE CASCADE
);
CREATE TABLE kx_club_card_private.portraits_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL UNIQUE,
 club_id uuid NOT NULL, socio_id uuid NOT NULL, consent_version integer NOT NULL CHECK(consent_version>0),
 grantor uuid NOT NULL, card_id uuid NOT NULL, card_revision integer NOT NULL CHECK(card_revision>0),
 expected_id uuid, policy_version text NOT NULL CHECK(policy_version='club-card-persistent-portrait-v1'),
 object_key text GENERATED ALWAYS AS (club_id::text||'/'||socio_id::text||'/'||id::text||'.jpg') STORED,
 byte_size integer NOT NULL CHECK(byte_size BETWEEN 5 AND 524288), sha256_hex text NOT NULL CHECK(sha256_hex~'^[0-9a-f]{64}$'),
 state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','attached','purge')),
 granted_at timestamptz NOT NULL DEFAULT now(), changed_at timestamptz NOT NULL DEFAULT now()
);
-- Intentionally no cascading source FK: retain opaque tombstones until Storage deletion is confirmed.
CREATE UNIQUE INDEX kx_cc_portrait_one_attached_v1 ON kx_club_card_private.portraits_v1(club_id,socio_id) WHERE state='attached';
CREATE INDEX kx_cc_portrait_cleanup_v1 ON kx_club_card_private.portraits_v1(state,changed_at);
ALTER TABLE kx_club_card_private.portrait_config_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_club_card_private.portraits_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_club_card_private.portrait_epochs_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_card_private.portrait_config_v1,kx_club_card_private.portraits_v1,kx_club_card_private.portrait_epochs_v1 FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('kx-club-card-portrait-v1','kx-club-card-portrait-v1',false,524288,ARRAY['image/jpeg']);
CREATE POLICY kx_cc_portrait_no_client_v1 ON storage.objects AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(bucket_id<>'kx-club-card-portrait-v1') WITH CHECK(bucket_id<>'kx-club-card-portrait-v1');

CREATE FUNCTION kx_club_card_private.portrait_actor_v1(p_actor uuid,p_session uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_actor IS NULL OR p_session IS NULL OR NOT kx_club_card_private.account_valid(p_actor)
 OR NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id=p_session AND user_id=p_actor AND (not_after IS NULL OR not_after>now())) THEN
  RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';
 END IF;
END$$;
CREATE FUNCTION kx_club_card_private.portrait_grantor_v1(p_con kx_club_card_private.consents) RETURNS uuid
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN p_con.source_kind='club_document' THEN p_con.document_holder ELSE p_con.actor END
$$;
CREATE FUNCTION kx_club_card_private.portrait_guard_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_write boolean)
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
  PERFORM kx_club_card_private.lock_participant(p_club,p_socio,p_actor);
  PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 END IF;
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 c:=kx_club_card_private.latest_card(p_club,p_socio);
 IF c.id IS DISTINCT FROM p_card OR c.revision IS DISTINCT FROM p_revision OR NOT coalesce(kx_club_card_private.card_current(c),false)
 OR NOT kx_club_card_private.consent_current(con) OR NOT kx_club_card_private.viewer(p_club,p_socio,p_actor)
 OR (p_write AND kx_club_card_private.portrait_grantor_v1(con) IS DISTINCT FROM p_actor)
 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN con;
END$$;
CREATE FUNCTION kx_club_card_private.portrait_model_v1(p kx_club_card_private.portraits_v1) RETURNS jsonb
 LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE WHEN p.id IS NULL THEN NULL ELSE jsonb_build_object('id',p.id,'key',p.object_key,'size',p.byte_size,'sha256',p.sha256_hex,'state',p.state) END
$$;
CREATE FUNCTION public.kx_cc_portrait_read_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1;
BEGIN
 con:=kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,false);
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 p WHERE p.club_id=p_club AND p.socio_id=p_socio AND p.state='attached' AND p.consent_version=con.version AND p.grantor=kx_club_card_private.portrait_grantor_v1(con);
 RETURN jsonb_build_object('can_write',kx_club_card_private.portrait_grantor_v1(con)=p_actor,'portrait',kx_club_card_private.portrait_model_v1(rec));
END$$;
CREATE FUNCTION public.kx_cc_portrait_epoch_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer) RETURNS uuid
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid;
BEGIN
 PERFORM kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,true);
 SELECT epoch INTO result FROM kx_club_card_private.portrait_epochs_v1 WHERE club_id=p_club AND socio_id=p_socio;
 RETURN result;
END$$;
CREATE FUNCTION public.kx_cc_portrait_reserve_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_request uuid,p_expected uuid,p_policy text,p_sha256 text,p_size integer,p_epoch uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1; current_id uuid; current_epoch uuid;
BEGIN
 IF p_request IS NULL OR p_policy IS DISTINCT FROM 'club-card-persistent-portrait-v1' OR p_sha256 IS NULL OR p_sha256!~'^[0-9a-f]{64}$' OR p_size IS NULL OR p_size NOT BETWEEN 5 AND 524288 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_INPUT';END IF;
 con:=kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,true);
 SELECT epoch INTO current_epoch FROM kx_club_card_private.portrait_epochs_v1 WHERE club_id=p_club AND socio_id=p_socio;
 IF current_epoch IS DISTINCT FROM p_epoch THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 WHERE request_id=p_request;
 IF FOUND THEN
  IF rec.club_id IS DISTINCT FROM p_club OR rec.socio_id IS DISTINCT FROM p_socio OR rec.grantor IS DISTINCT FROM p_actor OR rec.consent_version IS DISTINCT FROM con.version OR rec.card_id IS DISTINCT FROM p_card OR rec.card_revision IS DISTINCT FROM p_revision OR rec.expected_id IS DISTINCT FROM p_expected OR rec.sha256_hex IS DISTINCT FROM p_sha256 OR rec.byte_size IS DISTINCT FROM p_size OR rec.state NOT IN ('reserved','attached') THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
  RETURN kx_club_card_private.portrait_model_v1(rec);
 END IF;
 -- Clear a stale grant before accepting a new explicit consent; retain cleanup metadata.
 UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=p_club AND socio_id=p_socio AND state IN ('attached','reserved') AND consent_version<>con.version;
 SELECT id INTO current_id FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='attached';
 IF current_id IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'CLUB_PORTRAIT_STALE';END IF;
 IF (SELECT count(*) FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='reserved')>=3 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_BUSY';END IF;
 INSERT INTO kx_club_card_private.portraits_v1(request_id,club_id,socio_id,consent_version,grantor,card_id,card_revision,expected_id,policy_version,sha256_hex,byte_size)
 VALUES(p_request,p_club,p_socio,con.version,p_actor,p_card,p_revision,p_expected,p_policy,p_sha256,p_size) RETURNING * INTO rec;
 RETURN kx_club_card_private.portrait_model_v1(rec);
END$$;
CREATE FUNCTION public.kx_cc_portrait_attach_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_id uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1; current_id uuid;
BEGIN
 con:=kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,true);
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 WHERE id=p_id AND club_id=p_club AND socio_id=p_socio AND grantor=p_actor AND consent_version=con.version AND card_id=p_card AND card_revision=p_revision FOR UPDATE;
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
CREATE FUNCTION public.kx_cc_portrait_remove_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_expected uuid) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1;
BEGIN
 -- Withdrawal deliberately works with feature disabled or lost membership, for the original grantor only.
 PERFORM kx_club_card_private.portrait_actor_v1(p_actor,p_session);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 WHERE club_id=p_club AND socio_id=p_socio AND state='attached';
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF rec.id IS DISTINCT FROM p_expected OR (rec.id IS NOT NULL AND rec.grantor IS DISTINCT FROM p_actor) OR NOT (coalesce(rec.grantor=p_actor,false) OR coalesce(kx_club_card_private.portrait_grantor_v1(con)=p_actor AND kx_club_card_private.consent_current(con),false)) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 -- Advance epoch even if there is only an in-flight save before reservation.
 INSERT INTO kx_club_card_private.portrait_epochs_v1(club_id,socio_id) SELECT p_club,p_socio WHERE EXISTS(SELECT 1 FROM public.socios WHERE club_id=p_club AND id=p_socio)
 ON CONFLICT(club_id,socio_id) DO UPDATE SET epoch=gen_random_uuid();
 UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=p_club AND socio_id=p_socio AND grantor=p_actor AND state IN ('reserved','attached');
 PERFORM kx_club_card_private.record_event(p_club,p_socio,p_actor,'portrait_persistent_withdrawn',rec.card_revision);
 RETURN true;
END$$;
CREATE FUNCTION kx_club_card_private.portrait_consent_changed_v1() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=OLD.club_id AND socio_id=OLD.socio_id AND consent_version=OLD.version AND state IN ('reserved','attached');
  RETURN OLD;
 END IF;
 IF OLD.state='approved' AND NEW.state IS DISTINCT FROM 'approved' THEN
  UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=OLD.club_id AND socio_id=OLD.socio_id AND consent_version=OLD.version AND state IN ('reserved','attached');
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_cc_portrait_consent_change_v1 AFTER UPDATE OF state OR DELETE ON kx_club_card_private.consents FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.portrait_consent_changed_v1();
CREATE FUNCTION kx_club_card_private.portrait_explicit_revoke_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.action='credential_revoked' THEN
  INSERT INTO kx_club_card_private.portrait_epochs_v1(club_id,socio_id) SELECT NEW.club_id,NEW.socio_id WHERE EXISTS(SELECT 1 FROM public.socios WHERE club_id=NEW.club_id AND id=NEW.socio_id)
  ON CONFLICT(club_id,socio_id) DO UPDATE SET epoch=gen_random_uuid();
  UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=NEW.club_id AND socio_id=NEW.socio_id AND state IN ('reserved','attached');
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_cc_portrait_explicit_revoke_v1 AFTER INSERT ON kx_club_card_private.audit FOR EACH ROW WHEN(NEW.action='credential_revoked') EXECUTE FUNCTION kx_club_card_private.portrait_explicit_revoke_v1();
CREATE FUNCTION public.kx_cc_portrait_cleanup_candidates_v1(p_limit integer) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE kx_club_card_private.portraits_v1 p SET state='purge',changed_at=now()
 WHERE p.state IN ('reserved','attached') AND ((p.state='reserved' AND p.granted_at<now()-interval '15 minutes') OR NOT EXISTS(SELECT 1 FROM kx_club_card_private.consents c WHERE c.club_id=p.club_id AND c.socio_id=p.socio_id AND c.version=p.consent_version AND kx_club_card_private.consent_current(c) AND kx_club_card_private.portrait_grantor_v1(c)=p.grantor));
 -- Grace interval exceeds the Edge upload deadline; purge rows are never attachable again.
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'key',q.object_key)) FROM (SELECT id,object_key FROM kx_club_card_private.portraits_v1 WHERE state='purge' AND changed_at<now()-interval '15 minutes' ORDER BY changed_at LIMIT greatest(1,least(coalesce(p_limit,25),100))) q),'[]'::jsonb);
END$$;
CREATE FUNCTION public.kx_cc_portrait_cleanup_confirm_v1(p_id uuid) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec kx_club_card_private.portraits_v1;
BEGIN
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 WHERE id=p_id AND state='purge' FOR UPDATE;
 IF rec.id IS NULL THEN RETURN false;END IF;
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-club-card-portrait-v1' AND name=rec.object_key) THEN RETURN false;END IF;
 DELETE FROM kx_club_card_private.portraits_v1 WHERE id=rec.id;RETURN true;
END$$;
REVOKE ALL ON FUNCTION kx_club_card_private.portrait_actor_v1(uuid,uuid),kx_club_card_private.portrait_grantor_v1(kx_club_card_private.consents),kx_club_card_private.portrait_guard_v1(uuid,uuid,uuid,uuid,uuid,integer,boolean),kx_club_card_private.portrait_model_v1(kx_club_card_private.portraits_v1),kx_club_card_private.portrait_consent_changed_v1(),kx_club_card_private.portrait_explicit_revoke_v1() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.kx_cc_portrait_read_v1(uuid,uuid,uuid,uuid,uuid,integer),public.kx_cc_portrait_epoch_v1(uuid,uuid,uuid,uuid,uuid,integer),public.kx_cc_portrait_reserve_v1(uuid,uuid,uuid,uuid,uuid,integer,uuid,uuid,text,text,integer,uuid),public.kx_cc_portrait_attach_v1(uuid,uuid,uuid,uuid,uuid,integer,uuid),public.kx_cc_portrait_remove_v1(uuid,uuid,uuid,uuid,uuid),public.kx_cc_portrait_cleanup_candidates_v1(integer),public.kx_cc_portrait_cleanup_confirm_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_cc_portrait_read_v1(uuid,uuid,uuid,uuid,uuid,integer),public.kx_cc_portrait_epoch_v1(uuid,uuid,uuid,uuid,uuid,integer),public.kx_cc_portrait_reserve_v1(uuid,uuid,uuid,uuid,uuid,integer,uuid,uuid,text,text,integer,uuid),public.kx_cc_portrait_attach_v1(uuid,uuid,uuid,uuid,uuid,integer,uuid),public.kx_cc_portrait_remove_v1(uuid,uuid,uuid,uuid,uuid),public.kx_cc_portrait_cleanup_candidates_v1(integer),public.kx_cc_portrait_cleanup_confirm_v1(uuid) TO service_role;
COMMIT;
-- Activation requires independently tested cleanup scheduler and client/Edge, then explicit change to portrait_config_v1.
