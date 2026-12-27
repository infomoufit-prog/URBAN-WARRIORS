-- REVIEW ONLY. Install after club_card_portrait_manager and club_fighter_delegation.
-- Add scope-specific, versioned choices to the exact authenticated invitation.
-- Do not activate photo Storage here; do not make private images public.
BEGIN;
DO $$ BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_onboarding_info_v1(text)')) IS DISTINCT FROM 'e9f5b6e718fe400e2734de49b115302e'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_accept_invitation_v1(text,text,text,boolean,boolean,boolean,uuid,text)')) IS DISTINCT FROM '3a68c9902e6f748983669d0b0ee3223f'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_fighter_accept_invitation_v1(text,text,text,boolean,boolean,boolean,uuid,text,boolean,text)')) IS DISTINCT FROM 'b1f01d225dbc9c98893862b7115f4a3e'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_onboarding_private.convert_guardian(uuid,uuid)')) IS DISTINCT FROM 'c8dbfec0f171c120c303692952a115e5'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_portrait_permission_record_v2(uuid,uuid,integer,text,uuid,date,boolean)')) IS DISTINCT FROM 'dc4fe48e70bf22eed12ba25f8ed8da38'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_can_record_v2(kx_club_card_private.consents,uuid)')) IS DISTINCT FROM '6b666b8db1792f808bb12e8f80ad84ea'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_portrait_permission_revoke_v2(uuid,uuid,integer)')) IS DISTINCT FROM '450a74da31b70ee58cba46750ba2abd9'
 THEN RAISE EXCEPTION 'CLUB_CARD_ONBOARDING_PHOTO_SOURCE_DRIFT'; END IF;
END $$;
CREATE TABLE kx_club_card_onboarding_private.photo_choices_v2 (
 invitation_id uuid PRIMARY KEY REFERENCES kx_club_card_onboarding_private.notices(invitation_id) ON DELETE CASCADE,
 club_id uuid NOT NULL,socio_id uuid NOT NULL,actor uuid NOT NULL,
 version text NOT NULL CHECK(version='club-link-photo-20226-v2'),digest bytea NOT NULL CHECK(octet_length(digest)=32),
 chosen_at timestamptz NOT NULL DEFAULT now(),private_offered boolean NOT NULL,private_allowed boolean NOT NULL,print_photo boolean NOT NULL,public_image_intent boolean NOT NULL,
 private_state text NOT NULL CHECK(private_state IN ('not_requested','pending_guardian','authorized','needs_review','withdrawn')),
 consent_version integer,private_withdrawn_at timestamptz,public_withdrawn_at timestamptz,
 FOREIGN KEY(club_id,socio_id) REFERENCES public.socios(club_id,id) ON DELETE CASCADE,
 CHECK(NOT private_allowed OR private_offered),
 CHECK(NOT print_photo OR private_allowed),
 CHECK((private_state='authorized')=(consent_version IS NOT NULL)),
 CHECK((private_state='withdrawn')=(private_withdrawn_at IS NOT NULL))
);
CREATE INDEX kx_cc_onboarding_photo_scope ON kx_club_card_onboarding_private.photo_choices_v2(club_id,socio_id,chosen_at DESC);
CREATE INDEX kx_cc_onboarding_photo_actor ON kx_club_card_onboarding_private.photo_choices_v2(actor,chosen_at DESC);
ALTER TABLE kx_club_card_onboarding_private.photo_choices_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_card_onboarding_private.photo_choices_v2 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_club_card_onboarding_private.photo_notice_v2() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT 'Opcional: autoriza por separado guardar una fotografía identificativa para el carnet privado del club y que sus gestores puedan subirla, sustituirla y consultarla. El permiso de impresión con foto es independiente. Ninguno permite publicar imágenes. Las personas adultas pueden indicar su voluntad de publicar imágenes deportivas en Descubrir; esto no publica ni concede a gestores acceso a la foto privada. El retrato público requiere una publicación propia y una selección específica del titular. Puedes retirar las autorizaciones en Privacidad y soporte, sin desvincularte del club. Los menores requieren tutor legal verificado y no pueden optar a publicación de imagen.'::text
$$;
-- Existing exact invite, adult/tutor guard and displayed club legal digest remain authoritative.
CREATE FUNCTION public.kx_club_card_onboarding_info_v2(p_codigo text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 RETURN public.kx_club_card_onboarding_info_v1(p_codigo)||jsonb_build_object('photo_version','club-link-photo-20226-v2','photo_notice',kx_club_card_onboarding_private.photo_notice_v2(),'photo_digest',encode(sha256(convert_to(kx_club_card_onboarding_private.photo_notice_v2(),'UTF8')),'hex'));
END $$;
CREATE FUNCTION public.kx_club_card_accept_invitation_v2(p_codigo text,p_notice_version text,p_policy_version text,p_notice_read boolean,p_authorize boolean,p_print_copy boolean,p_club_privacy_id uuid,p_club_privacy_digest text,p_directory_authorize boolean,p_directory_version text,p_photo_version text,p_photo_digest text,p_private_photo boolean,p_print_photo boolean,p_public_image_intent boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i public.invitaciones_club; info jsonb; linked jsonb; con kx_club_card_private.consents; u uuid:=auth.uid(); photo_state text:='not_requested'; v integer;
BEGIN
 IF p_private_photo IS NULL OR p_print_photo IS NULL OR p_public_image_intent IS NULL OR p_directory_authorize IS NULL
 OR p_photo_version IS DISTINCT FROM 'club-link-photo-20226-v2' OR p_photo_digest IS DISTINCT FROM encode(sha256(convert_to(kx_club_card_onboarding_private.photo_notice_v2(),'UTF8')),'hex')
 OR (p_private_photo AND p_authorize IS DISTINCT FROM true) OR (p_print_photo AND (p_private_photo IS DISTINCT FROM true OR p_print_copy IS DISTINCT FROM true))
 OR (p_public_image_intent AND NOT p_directory_authorize) THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_INVALID'; END IF;
 i:=kx_club_card_onboarding_private.invite(p_codigo);
 info:=public.kx_club_card_onboarding_info_v2(p_codigo);
 IF p_private_photo AND info->>'mode' NOT IN ('adult','guardian') OR (p_directory_authorize OR p_public_image_intent) AND info->>'mode' IS DISTINCT FROM 'adult' THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_UNAVAILABLE'; END IF;
 -- A stale policy cannot write new choices, or bypass the base wrapper's validation.
 IF p_directory_authorize AND p_directory_version IS DISTINCT FROM 'club-directory-delegation-v1-20261226' THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_INVALID'; END IF;
 IF p_directory_version IS NULL THEN
  IF p_directory_authorize THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_INVALID'; END IF;
  linked:=public.kx_club_card_accept_invitation_v1(p_codigo,p_notice_version,p_policy_version,p_notice_read,p_authorize,p_print_copy,p_club_privacy_id,p_club_privacy_digest);
 ELSE
  IF p_directory_version IS DISTINCT FROM 'club-directory-delegation-v1-20261226' THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_INVALID'; END IF;
  linked:=public.kx_club_fighter_accept_invitation_v1(p_codigo,p_notice_version,p_policy_version,p_notice_read,p_authorize,p_print_copy,p_club_privacy_id,p_club_privacy_digest,p_directory_authorize,p_directory_version);
 END IF;
 IF linked->>'ok' IS DISTINCT FROM 'true' OR linked->>'club_id' IS DISTINCT FROM i.club_id::text OR linked->>'socio_id' IS DISTINCT FROM i.socio_id::text THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_SCOPE'; END IF;
 IF p_private_photo THEN
  IF linked->>'card_authorization'='pending_guardian' THEN photo_state:='pending_guardian';
  ELSIF linked->>'card_authorization' IN ('authorized','already_authorized') THEN
   BEGIN
    con:=kx_club_card_private.current_consent(i.club_id,i.socio_id);
    IF kx_club_card_private.portrait_grantor_v1(con) IS DISTINCT FROM u OR NOT kx_club_card_private.consent_current(con) THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_UNAVAILABLE'; END IF;
    IF p_print_photo AND NOT kx_club_card_private.portrait_current(con) THEN
     -- Newly created consent only: do not invalidate existing cards or revise their authorizations implicitly.
     IF linked->>'card_authorization'<>'authorized' THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_REVIEW';END IF;
     PERFORM public.kx_club_card_consent_decide_v2(i.club_id,i.socio_id,con.version,p_policy_version,true,true,true,kx_club_card_private.portrait_policy_version());
     con:=kx_club_card_private.current_consent(i.club_id,i.socio_id);
    END IF;
    IF NOT kx_club_card_private.portrait_permission_current_v2(con) THEN
     PERFORM public.kx_club_card_portrait_permission_record_v2(i.club_id,i.socio_id,con.version,'club-card-persistent-manager-v2',NULL,NULL,true);
    END IF;
    IF NOT kx_club_card_private.portrait_permission_current_v2(con) THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_REVIEW'; END IF;
    v:=con.version;photo_state:='authorized';
   EXCEPTION WHEN OTHERS THEN v:=NULL;photo_state:='needs_review'; END;
  ELSE photo_state:='needs_review';END IF;
 END IF;
 INSERT INTO kx_club_card_onboarding_private.photo_choices_v2(invitation_id,club_id,socio_id,actor,version,digest,private_offered,private_allowed,print_photo,public_image_intent,private_state,consent_version)
 VALUES(i.id,i.club_id,i.socio_id,u,p_photo_version,decode(p_photo_digest,'hex'),p_authorize AND info->>'mode' IN ('adult','guardian'),p_private_photo,p_print_photo,p_public_image_intent,photo_state,v);
 PERFORM kx_club_card_private.record_event(i.club_id,i.socio_id,u,'onboarding_photo_choice',v);
 RETURN linked||jsonb_build_object('photo_authorization',photo_state,'public_image_intent',p_public_image_intent);
END $$;
-- Existing convert_guardian locks the exact verified subject, creates version 1
-- and only then transitions pending -> authorized. Consume the recorded choice, not Owner's identity.
CREATE FUNCTION kx_club_card_onboarding_private.activate_guardian_photo_v2() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p kx_club_card_onboarding_private.photo_choices_v2; c kx_club_card_private.consents;
BEGIN
 IF OLD.card_state<>'pending_guardian' OR NEW.card_state=OLD.card_state THEN RETURN NEW; END IF;
 SELECT * INTO p FROM kx_club_card_onboarding_private.photo_choices_v2 WHERE invitation_id=NEW.invitation_id AND club_id=NEW.club_id AND socio_id=NEW.socio_id AND actor=NEW.actor AND private_state='pending_guardian' FOR UPDATE;
 IF NOT FOUND THEN RETURN NEW;END IF;
 IF NEW.card_state='withdrawn' THEN
  UPDATE kx_club_card_onboarding_private.photo_choices_v2 SET private_state='withdrawn',private_withdrawn_at=now() WHERE invitation_id=p.invitation_id;
 ELSIF NEW.card_state='authorized' THEN
  BEGIN
   c:=kx_club_card_private.current_consent(p.club_id,p.socio_id);
   IF NOT p.private_allowed OR p.digest IS DISTINCT FROM sha256(convert_to(kx_club_card_onboarding_private.photo_notice_v2(),'UTF8'))
   OR c.version IS DISTINCT FROM 1 OR c.guardian_request_id IS DISTINCT FROM NEW.guardian_request_id OR c.actor IS DISTINCT FROM p.actor OR NOT kx_club_card_private.consent_current(c) THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_REVIEW'; END IF;
   IF p.print_photo THEN
    IF NOT c.print_copy THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_REVIEW';END IF;
    -- Initial creation transaction only; this version has never been issued.
    UPDATE kx_club_card_private.consents SET portrait_local=true,portrait_policy_version=kx_club_card_private.portrait_policy_version(),portrait_policy_digest=sha256(convert_to(kx_club_card_private.portrait_policy_text(),'UTF8')) WHERE club_id=c.club_id AND socio_id=c.socio_id AND version=c.version;
    PERFORM kx_club_card_private.record_event(c.club_id,c.socio_id,p.actor,'portrait_local_approved',c.version);
   END IF;
   INSERT INTO kx_club_card_private.portrait_manager_permissions_v2(club_id,socio_id,consent_version,holder,actor,source_kind,policy_version,policy_digest,state,created_at)
   VALUES(c.club_id,c.socio_id,c.version,p.actor,p.actor,'holder_online','club-card-persistent-manager-v2',sha256(convert_to(kx_club_card_private.portrait_permission_policy_v2(),'UTF8')),'approved',p.chosen_at);
   UPDATE kx_club_card_onboarding_private.photo_choices_v2 SET private_state='authorized',consent_version=c.version WHERE invitation_id=p.invitation_id;
   PERFORM kx_club_card_private.record_event(c.club_id,c.socio_id,p.actor,'portrait_persistent_authorized',c.version);
  EXCEPTION WHEN OTHERS THEN UPDATE kx_club_card_onboarding_private.photo_choices_v2 SET private_state='needs_review' WHERE invitation_id=p.invitation_id;END;
 ELSE UPDATE kx_club_card_onboarding_private.photo_choices_v2 SET private_state='needs_review' WHERE invitation_id=p.invitation_id;END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER kx_cc_onboarding_guardian_photo AFTER UPDATE OF card_state ON kx_club_card_onboarding_private.notices FOR EACH ROW EXECUTE FUNCTION kx_club_card_onboarding_private.activate_guardian_photo_v2();
-- A documentary manager must not override a recorded unselected or withdrawn photo choice.
-- Preserve the manager policy implementation verbatim and append a narrowly scoped check.
DO $$ DECLARE definition text; needle text:='(kx_club_card_private.documentary_enabled() AND kx_club_card_private.manager(c.club_id,u)';BEGIN
 SELECT pg_get_functiondef('kx_club_card_private.portrait_can_record_v2(kx_club_card_private.consents,uuid)'::regprocedure) INTO definition;
 IF length(definition)-length(replace(definition,needle,''))<>length(needle) THEN RAISE EXCEPTION 'CLUB_CARD_PHOTO_ONBOARDING_SOURCE_DRIFT';END IF;
 EXECUTE replace(definition,needle,needle||' AND NOT EXISTS(SELECT 1 FROM kx_club_card_onboarding_private.photo_choices_v2 choice WHERE choice.club_id=c.club_id AND choice.socio_id=c.socio_id AND ((choice.private_offered AND NOT choice.private_allowed) OR choice.private_state=''withdrawn''))');
END $$;
-- Own list and withdrawal, available independently of member role and issuance/storage flags.
CREATE FUNCTION public.kx_club_card_photo_choices_mine_v2() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live(false);
 RETURN (SELECT coalesce(jsonb_agg(row_to_json(x) ORDER BY chosen_at DESC),'[]'::jsonb) FROM (
  SELECT p.invitation_id,p.club_id,p.socio_id,p.chosen_at,p.public_image_intent AND p.public_withdrawn_at IS NULL AS public_image_intent,
  CASE WHEN p.private_state='authorized' AND NOT coalesce(m.state='approved' AND kx_club_card_private.portrait_permission_current_v2(c),false) THEN 'needs_review' ELSE p.private_state END AS private_state,
  p.private_withdrawn_at,p.public_withdrawn_at,p.print_photo
  FROM kx_club_card_onboarding_private.photo_choices_v2 p LEFT JOIN kx_club_card_private.consents c ON c.club_id=p.club_id AND c.socio_id=p.socio_id AND c.version=p.consent_version
  LEFT JOIN kx_club_card_private.portrait_manager_permissions_v2 m ON m.club_id=p.club_id AND m.socio_id=p.socio_id AND m.consent_version=p.consent_version
  WHERE p.actor=auth.uid() ORDER BY p.chosen_at DESC LIMIT 100) x);
END $$;
CREATE FUNCTION public.kx_club_card_photo_choice_withdraw_v2(p_invitation_id uuid,p_scope text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p kx_club_card_onboarding_private.photo_choices_v2;
BEGIN
 PERFORM kx_club_card_private.require_live_write(false);
 SELECT * INTO p FROM kx_club_card_onboarding_private.photo_choices_v2 WHERE invitation_id=p_invitation_id AND actor=auth.uid();
 IF NOT FOUND OR p_scope IS NULL OR p_scope NOT IN ('private','public_intent') THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.lock_subject(p.club_id,p.socio_id);
 SELECT * INTO p FROM kx_club_card_onboarding_private.photo_choices_v2 WHERE invitation_id=p_invitation_id AND actor=auth.uid() FOR UPDATE;
 IF p_scope='private' THEN
  IF p.private_state='withdrawn' THEN RETURN true;END IF;
  IF p.private_state='authorized' AND EXISTS(SELECT 1 FROM kx_club_card_private.portrait_manager_permissions_v2 m WHERE m.club_id=p.club_id AND m.socio_id=p.socio_id AND m.consent_version=p.consent_version AND m.holder=p.actor AND m.state='approved') THEN
   PERFORM public.kx_club_card_portrait_permission_revoke_v2(p.club_id,p.socio_id,p.consent_version);
  END IF;
  IF p.print_photo AND p.consent_version IS NOT NULL THEN
   UPDATE kx_club_card_private.consents SET portrait_local=false,portrait_policy_version=NULL,portrait_policy_digest=NULL WHERE club_id=p.club_id AND socio_id=p.socio_id AND version=p.consent_version AND portrait_local;
   IF FOUND THEN PERFORM kx_club_card_private.record_event(p.club_id,p.socio_id,p.actor,'portrait_local_withdrawn',p.consent_version);END IF;
  END IF;
  UPDATE kx_club_card_onboarding_private.photo_choices_v2 SET private_state='withdrawn',consent_version=NULL,private_withdrawn_at=now() WHERE invitation_id=p.invitation_id;
 ELSE
  UPDATE kx_club_card_onboarding_private.photo_choices_v2 SET public_withdrawn_at=coalesce(public_withdrawn_at,now()) WHERE invitation_id=p.invitation_id;
 END IF;
 PERFORM kx_club_card_private.record_event(p.club_id,p.socio_id,p.actor,CASE WHEN p_scope='private' THEN 'onboarding_photo_withdrawn' ELSE 'onboarding_public_image_intent_withdrawn' END,NULL);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION kx_club_card_onboarding_private.photo_notice_v2(),kx_club_card_onboarding_private.activate_guardian_photo_v2() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.kx_club_card_onboarding_info_v2(text),public.kx_club_card_accept_invitation_v2(text,text,text,boolean,boolean,boolean,uuid,text,boolean,text,text,text,boolean,boolean,boolean),public.kx_club_card_photo_choices_mine_v2(),public.kx_club_card_photo_choice_withdraw_v2(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_onboarding_info_v2(text),public.kx_club_card_accept_invitation_v2(text,text,text,boolean,boolean,boolean,uuid,text,boolean,text,text,text,boolean,boolean,boolean),public.kx_club_card_photo_choices_mine_v2(),public.kx_club_card_photo_choice_withdraw_v2(uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
