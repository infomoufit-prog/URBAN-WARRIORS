-- REVIEW only: optional private club-card authorization within the exact invitation.
-- Membership remains independent of the card. No photo/publication or consent from user metadata.
BEGIN;
DO $$BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.app_kombax_alumno_aceptar_r59(text)'::regprocedure) IS DISTINCT FROM 'ae6d9dd8ae07241b70f50e23160727ad'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_card_guardian_review_v1(uuid,integer,text,uuid,date,boolean)'::regprocedure) IS DISTINCT FROM 'bb024f61343f5c35b54542c8592f7733'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_card_consent_decide_v2(uuid,uuid,integer,text,boolean,boolean,boolean,text)'::regprocedure) IS DISTINCT FROM '413d00729aed1355063e66bc9cfafce5'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_card_guardian_request_v1(uuid,uuid,uuid)'::regprocedure) IS DISTINCT FROM 'cc514cc805d661e4806128ed450b9275'
 THEN RAISE EXCEPTION 'CLUB_CARD_ONBOARDING_SOURCE_DRIFT'; END IF;
END$$;
CREATE SCHEMA kx_club_card_onboarding_private;
REVOKE ALL ON SCHEMA kx_club_card_onboarding_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_club_card_onboarding_private.notices (
 invitation_id uuid PRIMARY KEY, club_id uuid NOT NULL, socio_id uuid NOT NULL, actor uuid NOT NULL,
 notice_version text NOT NULL, notice_digest bytea NOT NULL, club_privacy_id uuid NOT NULL, club_privacy_version text NOT NULL, club_privacy_digest bytea NOT NULL, read_at timestamptz NOT NULL DEFAULT now(),
 requested boolean NOT NULL, print_copy boolean NOT NULL,
 policy_version text NOT NULL, policy_digest bytea NOT NULL,
 card_state text NOT NULL CHECK(card_state IN ('not_requested','authorized','already_authorized','pending_guardian','needs_review','unavailable','withdrawn','expired')),
 guardian_request_id uuid, intent_expires_on date, converted_at timestamptz, withdrawn_at timestamptz,
 FOREIGN KEY(club_id,socio_id) REFERENCES public.socios(club_id,id) ON DELETE CASCADE,
 FOREIGN KEY(guardian_request_id,club_id,socio_id,actor) REFERENCES kx_club_card_private.guardian_requests(id,club_id,socio_id,guardian_user) ON DELETE CASCADE,
 CHECK(requested OR NOT print_copy),
 CHECK(card_state<>'pending_guardian' OR (requested AND guardian_request_id IS NOT NULL AND intent_expires_on IS NOT NULL))
);
CREATE INDEX club_card_onboarding_pending_actor ON kx_club_card_onboarding_private.notices(actor,read_at) WHERE card_state='pending_guardian';
CREATE UNIQUE INDEX club_card_onboarding_one_pending_guardian ON kx_club_card_onboarding_private.notices(guardian_request_id) WHERE card_state='pending_guardian';
ALTER TABLE kx_club_card_onboarding_private.notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_card_onboarding_private.notices FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_club_card_onboarding_private.notice_version() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$SELECT 'club-link-privacy-card-20217-v1'::text$$;
CREATE FUNCTION kx_club_card_onboarding_private.notice_text() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT 'La ficha y la vinculación permiten al club gestionar tu relación deportiva. El club debe identificar la base jurídica y facilitar su información de privacidad. El carnet privado es opcional, solo para identificación dentro del club: nombre, matrícula deportiva y vigencia; no se publica ni usa fotografías. La copia imprimible con QR privado es opcional. Puedes ejercer tus derechos o retirar esta autorización en Privacidad y soporte, o contactar con el club. La negativa al carnet no impide la vinculación. La autorización del tutor requiere verificar la representación legal antes de emitir.'::text
$$;
-- Exact invite is checked server-side using the confirmed authenticated address.
-- No raw invitation code, email, birth date, contact details or photo is returned.
CREATE FUNCTION kx_club_card_onboarding_private.invite(p_codigo text) RETURNS public.invitaciones_club
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE i public.invitaciones_club; u uuid:=auth.uid();
BEGIN
 PERFORM kx_club_card_private.require_live(false);
 IF p_codigo IS NULL OR length(p_codigo)>64 OR p_codigo!~*'^ALU-[A-Z0-9]{10}$' THEN RAISE EXCEPTION 'CLUB_CARD_INVITATION_INVALID' USING ERRCODE='42501';END IF;
 SELECT v.* INTO i FROM public.invitaciones_club v JOIN auth.users a ON a.id=u JOIN public.clubes c ON c.id=v.club_id AND c.activo
 WHERE upper(v.codigo)=upper(btrim(p_codigo)) AND v.tipo_invitacion='alumno' AND v.estado='pendiente' AND v.expira_en>now()
 AND v.socio_id IS NOT NULL AND lower(v.email)=lower(a.email) AND a.email_confirmed_at IS NOT NULL;
 IF i.id IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_INVITATION_INVALID' USING ERRCODE='42501';END IF;
 RETURN i;
END$$;
CREATE FUNCTION public.kx_club_card_onboarding_info_v1(p_codigo text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE i public.invitaciones_club:=kx_club_card_onboarding_private.invite(p_codigo); d date; mode text:='unavailable'; legal public.textos_legales;
BEGIN
 SELECT fecha_nacimiento INTO d FROM public.socios WHERE id=i.socio_id AND club_id=i.club_id;
 IF d BETWEEN (kx_club_card_private.today()-interval '120 years')::date AND (kx_club_card_private.today()-interval '18 years')::date AND kx_club_card_private.adult_account(auth.uid()) THEN mode:='adult';
 ELSIF d>(kx_club_card_private.today()-interval '16 years')::date AND d<=kx_club_card_private.today() AND kx_club_card_private.adult_account(auth.uid()) THEN mode:='guardian';
 ELSIF d>(kx_club_card_private.today()-interval '18 years')::date AND d<=kx_club_card_private.today() THEN mode:='minor_requires_guardian';END IF;
 SELECT * INTO legal FROM public.textos_legales WHERE club_id=i.club_id AND tipo='privacidad' AND vigente ORDER BY creado_en DESC,id DESC LIMIT 1;
 IF legal.id IS NULL OR legal.cuerpo IS NULL OR length(btrim(legal.cuerpo))=0 OR length(legal.cuerpo)>200000 THEN RAISE EXCEPTION 'CLUB_CARD_CLUB_PRIVACY_REQUIRED';END IF;
 RETURN jsonb_build_object('club_id',i.club_id,'socio_id',i.socio_id,'club_privacy',jsonb_build_object('id',legal.id,'tipo',legal.tipo,'version',legal.version,'cuerpo',legal.cuerpo,'digest',encode(sha256(convert_to(legal.cuerpo,'UTF8')),'hex')),'mode',mode,'card_enabled',kx_club_card_private.enabled(),
 'notice_version',kx_club_card_onboarding_private.notice_version(),'notice_text',kx_club_card_onboarding_private.notice_text(),
 'policy_version',kx_club_card_private.policy_version(),'policy_text',kx_club_card_private.policy_text());
END$$;
CREATE FUNCTION public.kx_club_card_accept_invitation_v1(p_codigo text,p_notice_version text,p_policy_version text,p_notice_read boolean,p_authorize boolean,p_print_copy boolean,p_club_privacy_id uuid,p_club_privacy_digest text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i public.invitaciones_club; linked jsonb; info jsonb; con kx_club_card_private.consents; g kx_club_card_private.guardian_requests; gresult jsonb;
 u uuid:=auth.uid(); outcome text:='not_requested'; g_id uuid; intent_expiry date;
BEGIN
 PERFORM kx_club_card_private.require_live_write(false);
 IF p_notice_read IS DISTINCT FROM true OR p_notice_version IS DISTINCT FROM kx_club_card_onboarding_private.notice_version()
 OR p_policy_version IS DISTINCT FROM kx_club_card_private.policy_version() OR p_authorize IS NULL OR p_print_copy IS NULL OR (NOT p_authorize AND p_print_copy)
 THEN RAISE EXCEPTION 'CLUB_CARD_ONBOARDING_INVALID';END IF;
 i:=kx_club_card_onboarding_private.invite(p_codigo);
 info:=public.kx_club_card_onboarding_info_v1(p_codigo);
 IF p_club_privacy_id::text IS DISTINCT FROM info->'club_privacy'->>'id' OR p_club_privacy_digest IS DISTINCT FROM info->'club_privacy'->>'digest' THEN RAISE EXCEPTION 'CLUB_CARD_CLUB_PRIVACY_CHANGED';END IF;
 -- Lock the exact version shown until the linkage and acknowledgement are committed.
 PERFORM 1 FROM public.textos_legales l WHERE l.id=p_club_privacy_id AND l.club_id=i.club_id AND l.tipo='privacidad' AND l.vigente AND encode(sha256(convert_to(l.cuerpo,'UTF8')),'hex')=p_club_privacy_digest FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_CLUB_PRIVACY_CHANGED';END IF;
 IF p_authorize AND (info->>'mode' NOT IN ('adult','guardian') OR NOT coalesce((info->>'card_enabled')::boolean,false)) THEN RAISE EXCEPTION 'CLUB_CARD_ONBOARDING_UNAVAILABLE';END IF;
 -- Use the established activation RPC; this transaction serializes with revocation.
 linked:=public.app_kombax_alumno_aceptar_r59(p_codigo);
 IF linked->>'ok'<>'true' OR linked->>'club_id' IS DISTINCT FROM i.club_id::text OR linked->>'socio_id' IS DISTINCT FROM i.socio_id::text THEN RAISE EXCEPTION 'CLUB_CARD_ONBOARDING_SCOPE';END IF;
 IF p_authorize THEN
  -- Subtransaction: a failed optional card operation must not roll back linkage.
  BEGIN
   con:=kx_club_card_private.current_consent(i.club_id,i.socio_id);
   IF kx_club_card_private.consent_current(con) THEN outcome:='already_authorized';
   ELSIF kx_club_card_private.adult_holder(i.club_id,i.socio_id,u) OR kx_club_card_private.guardian_id(i.club_id,i.socio_id,u) IS NOT NULL THEN
    PERFORM public.kx_club_card_consent_decide_v2(i.club_id,i.socio_id,coalesce(con.version,0),p_policy_version,true,p_print_copy,false,NULL);
    outcome:='authorized';
   ELSIF linked->>'modo'='tutor' AND kx_club_card_private.guardian_link(i.club_id,i.socio_id,u) IS NOT NULL THEN
    -- A pending intent is not consent, not representation and never enables issue.
    -- Preserve prior denials/withdrawals: do not automatically override them.
    IF con.version IS NOT NULL THEN outcome:='needs_review';
    ELSE
     SELECT * INTO g FROM kx_club_card_private.guardian_requests WHERE club_id=i.club_id AND socio_id=i.socio_id AND guardian_user=u AND state='pending' ORDER BY requested_at DESC LIMIT 1;
     IF g.id IS NULL THEN gresult:=public.kx_club_card_guardian_request_v1(i.club_id,i.socio_id,gen_random_uuid());g_id:=(gresult->>'request_id')::uuid;ELSE g_id:=g.id;END IF;
     IF EXISTS(SELECT 1 FROM kx_club_card_onboarding_private.notices WHERE guardian_request_id=g_id AND card_state='pending_guardian') THEN outcome:='needs_review';
     ELSE outcome:='pending_guardian';intent_expiry:=kx_club_card_private.today()+30;END IF;
    END IF;
   ELSE outcome:='needs_review';END IF;
  EXCEPTION WHEN OTHERS THEN outcome:='needs_review';g_id:=NULL;intent_expiry:=NULL;
  END;
 END IF;
 INSERT INTO kx_club_card_onboarding_private.notices(invitation_id,club_id,socio_id,actor,notice_version,notice_digest,club_privacy_id,club_privacy_version,club_privacy_digest,requested,print_copy,policy_version,policy_digest,card_state,guardian_request_id,intent_expires_on)
 VALUES(i.id,i.club_id,i.socio_id,u,p_notice_version,sha256(convert_to(kx_club_card_onboarding_private.notice_text(),'UTF8')),p_club_privacy_id,info->'club_privacy'->>'version',decode(p_club_privacy_digest,'hex'),p_authorize,p_print_copy,p_policy_version,sha256(convert_to(kx_club_card_private.policy_text(),'UTF8')),outcome,g_id,intent_expiry);
 PERFORM kx_club_card_private.record_event(i.club_id,i.socio_id,u,'onboarding_privacy_read',NULL);
 RETURN linked||jsonb_build_object('card_authorization',outcome);
END$$;
-- Independent pending-intent listing and withdrawal, available even when issuance is closed.
CREATE FUNCTION public.kx_club_card_onboarding_pending_v1(p_limit integer DEFAULT 30,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live(false);
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 RETURN (WITH own AS (SELECT invitation_id,club_id,socio_id,guardian_request_id,intent_expires_on FROM kx_club_card_onboarding_private.notices WHERE actor=auth.uid() AND card_state='pending_guardian' AND intent_expires_on>=kx_club_card_private.today()),
 page AS (SELECT * FROM own ORDER BY invitation_id LIMIT p_limit OFFSET p_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM own),'items',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY invitation_id) FROM page x),'[]'::jsonb)));
END$$;
CREATE FUNCTION public.kx_club_card_onboarding_withdraw_v1(p_invitation_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n kx_club_card_onboarding_private.notices;
BEGIN
 PERFORM kx_club_card_private.require_live_write(false);
 SELECT * INTO n FROM kx_club_card_onboarding_private.notices WHERE invitation_id=p_invitation_id AND actor=auth.uid();
 IF n.invitation_id IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.lock_subject(n.club_id,n.socio_id);
 SELECT * INTO n FROM kx_club_card_onboarding_private.notices WHERE invitation_id=p_invitation_id AND actor=auth.uid() FOR UPDATE;
 IF n.invitation_id IS NULL OR n.card_state NOT IN ('pending_guardian','withdrawn') THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF n.card_state='pending_guardian' THEN
  UPDATE kx_club_card_onboarding_private.notices SET card_state='withdrawn',withdrawn_at=now() WHERE invitation_id=n.invitation_id;
  PERFORM kx_club_card_private.record_event(n.club_id,n.socio_id,auth.uid(),'onboarding_intent_withdrawn',NULL);
 END IF;
 RETURN jsonb_build_object('invitation_id',n.invitation_id,'state','withdrawn');
END$$;
-- Only called by successful Owner AAL2 review, while exact subject and owner locks
-- are held. No guardian is impersonated: the grant is the earlier authenticated
-- explicit opt-in, preserved verbatim (digest, decision time, actor, exact invite).
CREATE FUNCTION kx_club_card_onboarding_private.convert_guardian(p_request uuid,p_owner uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n kx_club_card_onboarding_private.notices; g kx_club_card_private.guardian_requests; c kx_club_card_private.consents; expiry date;
BEGIN
 IF p_owner IS DISTINCT FROM auth.uid() OR NOT kx_club_card_private.owner_actor() THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT * INTO g FROM kx_club_card_private.guardian_requests WHERE id=p_request AND state='verified';
 IF g.id IS NULL THEN RETURN;END IF;
 SELECT * INTO n FROM kx_club_card_onboarding_private.notices WHERE guardian_request_id=g.id AND club_id=g.club_id AND socio_id=g.socio_id AND actor=g.guardian_user AND card_state='pending_guardian' FOR UPDATE;
 IF n.invitation_id IS NULL THEN RETURN;END IF;
 IF n.intent_expires_on<kx_club_card_private.today() THEN UPDATE kx_club_card_onboarding_private.notices SET card_state='expired' WHERE invitation_id=n.invitation_id;RETURN;END IF;
 c:=kx_club_card_private.current_consent(g.club_id,g.socio_id);
 IF c.version IS NOT NULL OR NOT n.requested OR n.policy_version IS DISTINCT FROM kx_club_card_private.policy_version()
 OR n.policy_digest IS DISTINCT FROM sha256(convert_to(kx_club_card_private.policy_text(),'UTF8'))
 OR NOT kx_club_card_private.account_valid(n.actor) OR NOT kx_club_card_private.guardian_current(g.id,g.club_id,g.socio_id,g.guardian_user)
 THEN UPDATE kx_club_card_onboarding_private.notices SET card_state='needs_review' WHERE invitation_id=n.invitation_id;RETURN;END IF;
 SELECT least((n.read_at::date+interval '1 year')::date,g.expires_on,(s.fecha_nacimiento+interval '18 years')::date-1) INTO expiry FROM public.socios s WHERE s.club_id=g.club_id AND s.id=g.socio_id;
 IF expiry IS NULL OR expiry<kx_club_card_private.today() THEN UPDATE kx_club_card_onboarding_private.notices SET card_state='expired' WHERE invitation_id=n.invitation_id;RETURN;END IF;
 INSERT INTO kx_club_card_private.consents(club_id,socio_id,version,actor,guardian_request_id,policy_version,policy_digest,state,print_copy,decided_at,expires_on,portrait_local)
 VALUES(g.club_id,g.socio_id,1,n.actor,g.id,n.policy_version,n.policy_digest,'approved',n.print_copy,n.read_at,expiry,false);
 UPDATE kx_club_card_onboarding_private.notices SET card_state='authorized',converted_at=now() WHERE invitation_id=n.invitation_id;
 PERFORM kx_club_card_private.record_event(g.club_id,g.socio_id,n.actor,'onboarding_consent_activated',1);
 PERFORM kx_club_card_private.record_event(g.club_id,g.socio_id,p_owner,'onboarding_guardian_verified',1);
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
 IF p_decision='approve' THEN PERFORM kx_club_card_onboarding_private.convert_guardian(r.id,u);
 ELSE UPDATE kx_club_card_onboarding_private.notices SET card_state='needs_review' WHERE guardian_request_id=r.id AND card_state='pending_guardian';END IF;
 RETURN jsonb_build_object('request_id',r.id,'state',r.state,'revision',r.revision);
END$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_club_card_onboarding_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.kx_club_card_onboarding_info_v1(text),public.kx_club_card_accept_invitation_v1(text,text,text,boolean,boolean,boolean,uuid,text),public.kx_club_card_onboarding_pending_v1(integer,integer),public.kx_club_card_onboarding_withdraw_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_onboarding_info_v1(text),public.kx_club_card_accept_invitation_v1(text,text,text,boolean,boolean,boolean,uuid,text),public.kx_club_card_onboarding_pending_v1(integer,integer),public.kx_club_card_onboarding_withdraw_v1(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
