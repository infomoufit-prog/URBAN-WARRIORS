-- ADDITIVE F7 local-only hardening: apply after base + local portrait.
-- No data from production. The separate DELETE trigger needs TRIGGER privilege;
-- does not require ALTER/DROP rights or ownership of auth.users.
BEGIN;
-- Bound scans by exact actor/scope for high-traffic source triggers, including Auth.
CREATE INDEX club_card_guardian_actor_open_idx ON kx_club_card_private.guardian_requests(guardian_user,club_id,socio_id) WHERE state IN ('pending','verified');
CREATE INDEX club_card_consent_actor_open_idx ON kx_club_card_private.consents(actor,club_id,socio_id) WHERE state='approved';
CREATE INDEX club_card_active_enrollment_idx ON kx_club_card_private.cards(enrollment_id,club_id,socio_id) WHERE state='active';
CREATE INDEX club_card_audit_scope_idx ON kx_club_card_private.audit(club_id,socio_id);
CREATE OR REPLACE FUNCTION kx_club_card_private.require_live_write(p_require_enabled boolean DEFAULT true) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); sid uuid;
BEGIN
 PERFORM kx_club_card_private.require_live(p_require_enabled);
 sid:=(auth.jwt()->>'session_id')::uuid;
 PERFORM 1 FROM auth.users WHERE id=u AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM auth.sessions WHERE id=sid AND user_id=u AND (not_after IS NULL OR not_after>now()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_require_enabled THEN
  -- Emergency disable serializes against privileged writes. Administrative
  -- config changes must be isolated (never hold source or subject locks).
  PERFORM 1 FROM kx_club_card_private.config WHERE singleton AND enabled FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_DISABLED' USING ERRCODE='42501';END IF;
 END IF;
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
 PERFORM kx_club_card_private.invalidate_cards(p_club,p_socio,auth.uid(),'credential_revoked');
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'state','revoked','revision',c.revision);
END$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_verify_v1(p_club uuid,p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards; fail jsonb:='{"valid":false,"state":"unavailable"}'::jsonb;
BEGIN
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RETURN fail;END IF;
 IF NOT kx_club_card_private.rate_allow(p_club,auth.uid()) OR p_token IS NULL OR octet_length(p_token)<>64 THEN RETURN fail;END IF;
 IF p_token!~'^[0-9a-f]{64}$' THEN RETURN fail;END IF;
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RETURN fail;END IF;
 SELECT * INTO c FROM kx_club_card_private.cards WHERE club_id=p_club AND token_digest=sha256(convert_to(p_token,'UTF8'));
 IF NOT FOUND OR NOT kx_club_card_private.card_current(c) THEN RETURN fail;END IF;
 RETURN jsonb_build_object('valid',true,'state','active','club_id',p_club,'revision',c.revision,'expires_on',c.expires_on);
END$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_guardian_review_v1(p_request_id uuid,p_expected_revision integer,p_decision text,p_evidence_ref uuid,p_expires_on date,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_club_card_private.guardian_requests; u uuid:=auth.uid();
BEGIN
 PERFORM kx_club_card_private.require_live_write(p_decision='approve');
 PERFORM 1 FROM public.kombax_account_private_r117 WHERE perfil_id=u FOR SHARE;
 IF NOT FOUND OR NOT kx_club_card_private.owner_actor() THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.kombax_platform_admins WHERE perfil_id=u AND activo AND nivel::text='owner' FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('approve','reject','revoke') OR p_confirm IS DISTINCT FROM true OR p_expected_revision IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 SELECT * INTO r FROM kx_club_card_private.guardian_requests WHERE id=p_request_id;
 IF NOT FOUND OR r.guardian_user=u THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_decision='approve' THEN
  PERFORM kx_club_card_private.lock_active_club(r.club_id);
  PERFORM 1 FROM auth.users WHERE id=r.guardian_user AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_GUARDIAN_EVIDENCE_REQUIRED';END IF;
  PERFORM kx_club_card_private.lock_participant(r.club_id,r.socio_id,r.guardian_user,true);
 END IF;
 PERFORM kx_club_card_private.lock_subject(r.club_id,r.socio_id);
 IF NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.owner_actor() OR (p_decision='approve' AND NOT kx_club_card_private.enabled()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM kx_club_card_private.guardian_requests WHERE id=p_request_id FOR UPDATE;
 IF r.revision IS DISTINCT FROM p_expected_revision OR (p_decision IN ('approve','reject') AND r.state<>'pending') OR (p_decision='revoke' AND r.state<>'verified') THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 IF p_decision='approve' THEN
  IF p_evidence_ref IS NULL OR p_expires_on IS NULL OR NOT isfinite(p_expires_on) OR p_expires_on<kx_club_card_private.today() OR p_expires_on>(kx_club_card_private.today()+interval '1 year')::date
  OR kx_club_card_private.guardian_link(r.club_id,r.socio_id,r.guardian_user) IS DISTINCT FROM r.tutor_link_id THEN RAISE EXCEPTION 'CLUB_CARD_GUARDIAN_EVIDENCE_REQUIRED';END IF;
  UPDATE kx_club_card_private.guardian_requests SET state='verified',revision=revision+1,reviewed_by=u,reviewed_at=now(),evidence_ref=p_evidence_ref,expires_on=p_expires_on WHERE id=r.id RETURNING * INTO r;
 ELSE
  UPDATE kx_club_card_private.guardian_requests SET state=CASE WHEN p_decision='reject' THEN 'rejected' ELSE 'revoked' END,revision=revision+1,reviewed_by=u,reviewed_at=now() WHERE id=r.id RETURNING * INTO r;
  IF p_decision='revoke' THEN PERFORM kx_club_card_private.invalidate_consent(r.club_id,r.socio_id,u,'guardian_revoked',r.guardian_user);END IF;
 END IF;
 PERFORM kx_club_card_private.record_event(r.club_id,r.socio_id,u,'guardian_'||p_decision,r.revision);
 RETURN jsonb_build_object('request_id',r.id,'state',r.state,'revision',r.revision);
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.on_auth_eligibility_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record;
BEGIN
 IF TG_OP='DELETE' OR (NEW.deleted_at IS NOT NULL OR NEW.email_confirmed_at IS NULL OR coalesce(NEW.is_anonymous,false) OR NEW.banned_until>now()) THEN
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.guardian_requests WHERE guardian_user=OLD.id AND state IN ('pending','verified') ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_guardian(s.club_id,s.socio_id,OLD.id,'guardian_account_invalid');
  END LOOP;
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.consents WHERE actor=OLD.id AND state='approved' ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_consent(s.club_id,s.socio_id,NULL,'account_invalid',OLD.id);
  END LOOP;
 END IF;
 IF TG_OP='DELETE' THEN
  DELETE FROM kx_club_card_private.rate_limits WHERE actor=OLD.id;
  RETURN OLD;
 END IF;
 RETURN NEW;
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.on_club_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; g record;
BEGIN
 IF TG_OP='DELETE' THEN
  DELETE FROM kx_club_card_private.audit WHERE club_id=OLD.id;
  DELETE FROM kx_club_card_private.rate_limits WHERE club_id=OLD.id;
  RETURN OLD;
 END IF;
 IF OLD.activo IS TRUE AND NEW.activo IS NOT TRUE THEN
  FOR s IN SELECT DISTINCT socio_id FROM kx_club_card_private.consents WHERE club_id=OLD.id AND state='approved' ORDER BY socio_id LOOP
   PERFORM kx_club_card_private.invalidate_consent(OLD.id,s.socio_id,NULL,'club_inactive');
  END LOOP;
  FOR g IN SELECT DISTINCT socio_id,guardian_user FROM kx_club_card_private.guardian_requests WHERE club_id=OLD.id AND state IN ('pending','verified') ORDER BY socio_id,guardian_user LOOP
   PERFORM kx_club_card_private.invalidate_guardian(OLD.id,g.socio_id,g.guardian_user,'club_inactive');
  END LOOP;
 ELSIF ROW(OLD.nombre,OLD.color_primario,OLD.color_secundario,OLD.logo_url,OLD.branding_version) IS DISTINCT FROM ROW(NEW.nombre,NEW.color_primario,NEW.color_secundario,NEW.logo_url,NEW.branding_version) THEN
  FOR s IN SELECT DISTINCT socio_id FROM kx_club_card_private.cards WHERE club_id=OLD.id AND state='active' ORDER BY socio_id LOOP
   PERFORM kx_club_card_private.lock_subject(OLD.id,s.socio_id);
   PERFORM kx_club_card_private.invalidate_cards(OLD.id,s.socio_id,NULL,'club_card_data_changed');
  END LOOP;
 END IF;
 RETURN NEW;
END$$;
CREATE OR REPLACE FUNCTION kx_club_card_private.guardian_id(p_club uuid,p_socio uuid,p_actor uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT r.id FROM kx_club_card_private.guardian_requests r WHERE r.club_id=p_club AND r.socio_id=p_socio AND r.guardian_user=p_actor AND r.state='verified' AND kx_club_card_private.guardian_current(r.id,p_club,p_socio,p_actor) ORDER BY r.reviewed_at DESC LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.kx_club_card_print_check_v1(p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards; con kx_club_card_private.consents;
BEGIN
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RETURN '{"valid":false,"portrait_local_allowed":false}'::jsonb;END IF;
 IF NOT kx_club_card_private.rate_allow(p_club,auth.uid()) OR p_token IS NULL OR octet_length(p_token)<>64 THEN RETURN '{"valid":false,"portrait_local_allowed":false}'::jsonb;END IF;
 IF p_token!~'^[0-9a-f]{64}$' THEN RETURN '{"valid":false,"portrait_local_allowed":false}'::jsonb;END IF;
 -- Linearize print authorization against consent revision/rotation/revocation.
 -- The lock ends at RPC transaction end, not at physical print completion.
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RETURN '{"valid":false,"portrait_local_allowed":false}'::jsonb;END IF;
 SELECT * INTO c FROM kx_club_card_private.cards WHERE club_id=p_club AND socio_id=p_socio AND id=p_card AND revision=p_revision AND token_digest=sha256(convert_to(p_token,'UTF8'));
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.id IS NULL OR NOT kx_club_card_private.card_current(c) OR con.print_copy IS DISTINCT FROM true THEN RETURN '{"valid":false,"portrait_local_allowed":false}'::jsonb;END IF;
 RETURN jsonb_build_object('valid',true,'club_id',p_club,'socio_id',p_socio,'revision',p_revision,'portrait_local_allowed',kx_club_card_private.portrait_current(con));
END$$;
CREATE TRIGGER kx_club_card_auth_deleted AFTER DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_auth_eligibility_change();
COMMIT;
