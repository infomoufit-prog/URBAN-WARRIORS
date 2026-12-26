BEGIN;
-- Appearance is independent of the existing credential fingerprint and token.
-- No photos or personal data are copied into new columns.
ALTER TABLE kx_club_card_private.cards ADD COLUMN appearance_primary text CHECK(appearance_primary~'^#[0-9A-Fa-f]{6}$'), ADD COLUMN appearance_secondary text CHECK(appearance_secondary~'^#[0-9A-Fa-f]{6}$'), ADD COLUMN appearance_revision integer NOT NULL DEFAULT 0 CHECK(appearance_revision BETWEEN 0 AND 1000000000), ADD CONSTRAINT card_appearance_pair CHECK((appearance_primary IS NULL)=(appearance_secondary IS NULL));
ALTER TABLE kx_club_card_private.operations ADD COLUMN appearance_primary text CHECK(appearance_primary~'^#[0-9A-Fa-f]{6}$'), ADD COLUMN appearance_secondary text CHECK(appearance_secondary~'^#[0-9A-Fa-f]{6}$'), ADD CONSTRAINT operation_appearance_pair CHECK((appearance_primary IS NULL)=(appearance_secondary IS NULL));
CREATE OR REPLACE FUNCTION kx_club_card_private.card_model(p_c kx_club_card_private.cards) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; d jsonb;
BEGIN
 IF NOT kx_club_card_private.card_current(p_c) THEN RETURN NULL;END IF;
 con:=kx_club_card_private.current_consent(p_c.club_id,p_c.socio_id);
 d:=kx_club_card_private.snapshot_data(p_c.club_id,p_c.socio_id,p_c.enrollment_id,p_c.template_revision);
 IF p_c.appearance_primary IS NOT NULL THEN d:=jsonb_set(d,'{template}',(d->'template')||jsonb_build_object('primary_color',p_c.appearance_primary,'secondary_color',p_c.appearance_secondary));END IF;
 RETURN d||jsonb_build_object('card_id',p_c.id,'revision',p_c.revision,'state','active','expires_on',p_c.expires_on,'print_copy',con.print_copy,'portrait_persistent',false,'portrait_local_allowed',kx_club_card_private.portrait_current(con),'appearance_revision',p_c.appearance_revision);
END$$;
CREATE FUNCTION public.kx_club_card_issue_v2(p_club uuid,p_socio uuid,p_enrollment uuid,p_template_revision integer,p_expected_revision integer,p_request_id uuid,p_confirm_rotation boolean,p_primary_color text,p_secondary_color text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb; c kx_club_card_private.cards; o kx_club_card_private.operations;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF p_primary_color IS NULL OR p_secondary_color IS NULL OR p_primary_color!~'^#[0-9A-Fa-f]{6}$' OR p_secondary_color!~'^#[0-9A-Fa-f]{6}$' THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 r:=kx_club_card_private.issue_internal(p_club,p_socio,p_enrollment,p_template_revision,p_expected_revision,p_request_id,p_confirm_rotation,'issue');
 IF (r->>'replayed')::boolean THEN
  SELECT * INTO o FROM kx_club_card_private.operations WHERE request_id=p_request_id;
  IF ROW(o.appearance_primary,o.appearance_secondary) IS DISTINCT FROM ROW(lower(p_primary_color),lower(p_secondary_color)) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
  RETURN r;
 END IF;
 UPDATE kx_club_card_private.operations SET appearance_primary=lower(p_primary_color),appearance_secondary=lower(p_secondary_color) WHERE request_id=p_request_id;
 UPDATE kx_club_card_private.cards SET appearance_primary=lower(p_primary_color),appearance_secondary=lower(p_secondary_color),appearance_revision=1 WHERE id=(r->'card'->>'card_id')::uuid AND club_id=p_club AND socio_id=p_socio RETURNING * INTO STRICT c;
 PERFORM kx_club_card_private.record_event(p_club,p_socio,auth.uid(),'appearance_issued',c.revision);
 RETURN jsonb_set(r,'{card}',kx_club_card_private.card_model(c));
END$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_print_rotate_v1(p_club uuid,p_socio uuid,p_expected_revision integer,p_request_id uuid,p_confirm_rotation boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb; c kx_club_card_private.cards; prior kx_club_card_private.cards;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 r:=kx_club_card_private.issue_internal(p_club,p_socio,NULL,NULL,p_expected_revision,p_request_id,p_confirm_rotation,'print_rotate');
 IF (r->>'replayed')::boolean THEN RETURN r;END IF;
 SELECT * INTO STRICT prior FROM kx_club_card_private.cards WHERE club_id=p_club AND socio_id=p_socio AND revision=p_expected_revision;
 IF prior.appearance_primary IS NOT NULL THEN
  UPDATE kx_club_card_private.cards SET appearance_primary=prior.appearance_primary,appearance_secondary=prior.appearance_secondary,appearance_revision=1 WHERE id=(r->'card'->>'card_id')::uuid AND club_id=p_club AND socio_id=p_socio RETURNING * INTO STRICT c;
  r:=jsonb_set(r,'{card}',kx_club_card_private.card_model(c));
 END IF;
 RETURN r;
END$$;
CREATE FUNCTION public.kx_club_card_design_save_v1(p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_expected_appearance_revision integer,p_primary_color text,p_secondary_color text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 PERFORM kx_club_card_private.lock_active_club(p_club);
 PERFORM kx_club_card_private.lock_manager(p_club,auth.uid());
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_primary_color IS NULL OR p_secondary_color IS NULL OR p_primary_color!~'^#[0-9A-Fa-f]{6}$' OR p_secondary_color!~'^#[0-9A-Fa-f]{6}$' OR p_expected_appearance_revision IS NULL OR p_expected_appearance_revision NOT BETWEEN 0 AND 999999999 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 c:=kx_club_card_private.latest_card(p_club,p_socio);
 IF c.id IS NULL OR c.id IS DISTINCT FROM p_card OR c.revision IS DISTINCT FROM p_revision OR c.appearance_revision IS DISTINCT FROM p_expected_appearance_revision OR NOT kx_club_card_private.card_current(c) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 UPDATE kx_club_card_private.cards SET appearance_primary=lower(p_primary_color),appearance_secondary=lower(p_secondary_color),appearance_revision=appearance_revision+1 WHERE id=c.id RETURNING * INTO STRICT c;
 PERFORM kx_club_card_private.record_event(p_club,p_socio,auth.uid(),'appearance_edited',c.revision);
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'revision',c.revision,'state','active','card',kx_club_card_private.card_model(c));
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_issue_v2(uuid,uuid,uuid,integer,integer,uuid,boolean,text,text),public.kx_club_card_design_save_v1(uuid,uuid,uuid,integer,integer,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_issue_v2(uuid,uuid,uuid,integer,integer,uuid,boolean,text,text),public.kx_club_card_design_save_v1(uuid,uuid,uuid,integer,integer,text,text) TO authenticated;
COMMIT;
