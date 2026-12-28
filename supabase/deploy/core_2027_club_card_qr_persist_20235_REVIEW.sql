-- Additive, private per-card QR copy. No public verification, no roster-policy expansion.
BEGIN;
DO $$BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.card_current(kx_club_card_private.cards)')) IS DISTINCT FROM 'd33cb1d0fbbde124967c6ef0dd137bcd'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_verify_v1(uuid,text)')) IS DISTINCT FROM '90cced43f01373dc73cca0e2bbfceafe'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_print_rotate_v1(uuid,uuid,integer,uuid,boolean)')) IS DISTINCT FROM 'edece73a4b17836427699971ef1484dd'
 THEN RAISE EXCEPTION 'CLUB_QR_PERSIST_SOURCE_DRIFT'; END IF;
END$$;
CREATE TABLE kx_club_card_private.qr_copy_seed_20235 (
 card_id uuid PRIMARY KEY REFERENCES kx_club_card_private.cards(id) ON DELETE CASCADE,
 seed text NOT NULL CHECK(seed~'^[0-9a-f]{64}$')
);
ALTER TABLE kx_club_card_private.qr_copy_seed_20235 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_card_private.qr_copy_seed_20235 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_club_card_private.qr_copy_token_20235(p_card uuid,p_seed text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
 SELECT encode(sha256(convert_to('kx-private-qr-copy-20235:'||p_card::text||':'||p_seed,'UTF8')),'hex')
$$;
CREATE FUNCTION kx_club_card_private.qr_copy_cleanup_20235() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.state IS DISTINCT FROM 'active' OR NEW.token_digest IS DISTINCT FROM OLD.token_digest OR NEW.consent_version IS DISTINCT FROM OLD.consent_version THEN
  DELETE FROM kx_club_card_private.qr_copy_seed_20235 WHERE card_id=NEW.id;
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_qr_copy_cleanup_20235 AFTER UPDATE ON kx_club_card_private.cards
FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.qr_copy_cleanup_20235();
REVOKE ALL ON FUNCTION kx_club_card_private.qr_copy_token_20235(uuid,text),kx_club_card_private.qr_copy_cleanup_20235() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.kx_club_card_qr_copy_v1(p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_generate boolean,p_replace_legacy boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards; con kx_club_card_private.consents; u uuid:=auth.uid(); secret text; token text; result_state text;
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF p_generate IS NULL OR p_replace_legacy IS NULL OR NOT kx_club_card_private.viewer(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF NOT kx_club_card_private.rate_allow(p_club,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_generate THEN
  PERFORM kx_club_card_private.require_live_write();
  PERFORM kx_club_card_private.lock_active_club(p_club);
  PERFORM kx_club_card_private.lock_manager(p_club,u);
 END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.viewer(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT * INTO c FROM kx_club_card_private.cards WHERE club_id=p_club AND socio_id=p_socio AND id=p_card AND revision=p_revision FOR UPDATE;
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.id IS NULL OR NOT kx_club_card_private.card_current(c) OR con.print_copy IS DISTINCT FROM true OR con.source_kind='club_document_roster' THEN RAISE EXCEPTION 'CLUB_CARD_PRINT_UNAVAILABLE';END IF;
 IF p_generate AND NOT kx_club_card_private.manager(p_club,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT seed INTO secret FROM kx_club_card_private.qr_copy_seed_20235 WHERE card_id=c.id;
 IF secret IS NOT NULL THEN
  token:=kx_club_card_private.qr_copy_token_20235(c.id,secret);
  IF c.token_digest IS DISTINCT FROM sha256(convert_to(token,'UTF8')) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
  result_state:='ready';
 ELSIF p_generate THEN
  IF c.token_digest IS NOT NULL AND NOT p_replace_legacy THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
  secret:=kx_club_card_private.new_token();
  token:=kx_club_card_private.qr_copy_token_20235(c.id,secret);
  UPDATE kx_club_card_private.cards SET token_digest=sha256(convert_to(token,'UTF8')) WHERE id=c.id;
  INSERT INTO kx_club_card_private.qr_copy_seed_20235(card_id,seed) VALUES(c.id,secret);
  PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'qr_copy_created',c.revision);
  result_state:='ready';
 ELSE result_state:=CASE WHEN c.token_digest IS NULL THEN 'missing' ELSE 'legacy' END;
 END IF;
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'card_id',c.id,'revision',c.revision,'state',result_state,'token',token);
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_qr_copy_v1(uuid,uuid,uuid,integer,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_qr_copy_v1(uuid,uuid,uuid,integer,boolean,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.kx_club_card_print_rotate_v1(p_club uuid,p_socio uuid,p_expected_revision integer,p_request_id uuid,p_confirm_rotation boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb; c kx_club_card_private.cards; prior kx_club_card_private.cards;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 r:=kx_club_card_private.issue_internal(p_club,p_socio,NULL,NULL,p_expected_revision,p_request_id,p_confirm_rotation,'print_rotate');
 -- issue_internal has acquired canonical locks; failure here rolls back every mutation.
 IF NOT kx_club_card_private.manager(p_club,auth.uid()) AND (
  (kx_club_card_private.current_consent(p_club,p_socio)).source_kind='club_document'
  OR EXISTS(SELECT 1 FROM kx_club_card_private.audit WHERE club_id=p_club AND socio_id=p_socio AND revision=p_expected_revision AND action='qr_copy_created')
 ) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF (r->>'replayed')::boolean THEN RETURN r;END IF;
 SELECT * INTO STRICT prior FROM kx_club_card_private.cards WHERE club_id=p_club AND socio_id=p_socio AND revision=p_expected_revision;
 IF prior.appearance_primary IS NOT NULL THEN
  UPDATE kx_club_card_private.cards SET appearance_primary=prior.appearance_primary,appearance_secondary=prior.appearance_secondary,appearance_revision=1 WHERE id=(r->'card'->>'card_id')::uuid AND club_id=p_club AND socio_id=p_socio RETURNING * INTO STRICT c;
  r:=jsonb_set(r,'{card}',kx_club_card_private.card_model(c));
 END IF;
 RETURN r;
END$$;
NOTIFY pgrst,'reload schema';
COMMIT;
