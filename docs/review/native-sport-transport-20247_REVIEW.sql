-- REVIEW ONLY: holder-authenticated consent transport; no publication grant or rollout.
BEGIN;
CREATE OR REPLACE FUNCTION public.app_kx_enrollment_sheet_guest_20235(p_token text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_enrollment_sheet_private.records;
BEGIN
 IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_UNAVAILABLE' USING ERRCODE='42501';END IF;
 r:=kx_enrollment_sheet_private.guest_record(p_token);
 IF r.snapshot->>'version'='ES-20235.3' THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN kx_enrollment_sheet_private.projection(r,true);
END$$;
CREATE FUNCTION public.app_kx_enrollment_sheet_sport_capability_20247(p_club uuid,p_member uuid,p_client_version text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid;
BEGIN
 IF p_client_version IS DISTINCT FROM 'ES-20235.3' OR auth.uid() IS NULL OR kx_event_publication_private.session_live() IS NOT TRUE OR kx_enrollment_sheet_private.manager(p_club,auth.uid()) IS NOT TRUE OR NOT EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.sport_scope_gate_20247 WHERE singleton AND enabled) THEN RETURN false;END IF;
 SELECT perfil_id INTO a FROM public.socios WHERE club_id=p_club AND id=p_member;
 RETURN a IS NOT NULL AND a<>auth.uid() AND kx_enrollment_sheet_private.sport_holder_20247(p_club,p_member,a);
END$$;
CREATE FUNCTION public.app_kx_enrollment_sheet_sport_draft_20247(p_club uuid,p_member uuid,p_id uuid,p_settings jsonb,p_replace uuid,p_confirm boolean,p_client_version text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF public.app_kx_enrollment_sheet_sport_capability_20247(p_club,p_member,p_client_version) IS NOT TRUE THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN kx_enrollment_sheet_private.sport_draft_20247(p_club,p_member,p_id,p_settings,p_replace,p_confirm);
END$$;
CREATE FUNCTION public.app_kx_enrollment_sheet_sport_guest_20247(p_token text,p_client_version text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_enrollment_sheet_private.records;
BEGIN
 IF p_client_version IS DISTINCT FROM 'ES-20235.3' OR auth.uid() IS NULL OR kx_event_publication_private.session_live() IS NOT TRUE THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_UNAVAILABLE' USING ERRCODE='42501';END IF;
 r:=kx_enrollment_sheet_private.guest_record(p_token);
 IF kx_enrollment_sheet_private.sport_binding_current_20247(r) IS NOT TRUE OR NOT EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.sport_bindings_20247 b WHERE b.record_id=r.id AND b.account_id=auth.uid()) THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN kx_enrollment_sheet_private.projection(r,true);
END$$;
CREATE FUNCTION public.app_kx_enrollment_sheet_sport_sign_20247(p_token text,p_snapshot_hash text,p_signer_name text,p_relationship text,p_terms_accepted boolean,p_privacy_read boolean,p_internal_image boolean,p_public_image boolean,p_signature jsonb,p_personal_signature boolean,p_sport_public boolean,p_sport_private_portrait boolean,p_sport_portrait boolean,p_client_version text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.app_kx_enrollment_sheet_sport_guest_20247(p_token,p_client_version);
 RETURN kx_enrollment_sheet_private.sport_sign_20247(p_token,p_snapshot_hash,p_signer_name,p_relationship,p_terms_accepted,p_privacy_read,p_internal_image,p_public_image,p_signature,p_personal_signature,p_sport_public,p_sport_private_portrait,p_sport_portrait);
END$$;
REVOKE ALL ON FUNCTION public.app_kx_enrollment_sheet_sport_capability_20247(uuid,uuid,text),public.app_kx_enrollment_sheet_sport_draft_20247(uuid,uuid,uuid,jsonb,uuid,boolean,text),public.app_kx_enrollment_sheet_sport_guest_20247(text,text),public.app_kx_enrollment_sheet_sport_sign_20247(text,text,text,text,boolean,boolean,boolean,boolean,jsonb,boolean,boolean,boolean,boolean,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_enrollment_sheet_sport_capability_20247(uuid,uuid,text),public.app_kx_enrollment_sheet_sport_draft_20247(uuid,uuid,uuid,jsonb,uuid,boolean,text),public.app_kx_enrollment_sheet_sport_guest_20247(text,text),public.app_kx_enrollment_sheet_sport_sign_20247(text,text,text,text,boolean,boolean,boolean,boolean,jsonb,boolean,boolean,boolean,boolean,text) TO authenticated;
COMMIT;