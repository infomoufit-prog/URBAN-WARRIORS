-- REVIEW after 20211 license consent AND canonical sport-control auth_live.
-- Existing exact holder semantics/return fields preserved without copying the
-- historical RPC bodies. Move originals out of the public schema and expose
-- only session-bound wrappers. No enabling flag; withdrawal remains independent.
BEGIN;
DO $b$
BEGIN
 IF to_regprocedure('kx_event_sport_control_private.auth_live()') IS NULL THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_LIVE_SESSION_REQUIRED';END IF;
 IF to_regprocedure('kx_event_license_private.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text)') IS NULL THEN
  IF to_regprocedure('public.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text)') IS NULL THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_20211_REQUIRED';END IF;
  ALTER FUNCTION public.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text) SET SCHEMA kx_event_license_private;
 END IF;
 IF to_regprocedure('kx_event_license_private.app_kx_event_license_holder_index_v1(uuid,uuid,boolean)') IS NULL THEN
  IF to_regprocedure('public.app_kx_event_license_holder_index_v1(uuid,uuid,boolean)') IS NULL THEN RAISE EXCEPTION 'KX_EVENT_LICENSE_20211_REQUIRED';END IF;
  ALTER FUNCTION public.app_kx_event_license_holder_index_v1(uuid,uuid,boolean) SET SCHEMA kx_event_license_private;
 END IF;
END $b$;
REVOKE ALL ON FUNCTION kx_event_license_private.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text),kx_event_license_private.app_kx_event_license_holder_index_v1(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.app_kx_event_license_consent_v1(p_event_id uuid,p_registration_id uuid,p_license_id uuid,p_action text,p_scope_version text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
BEGIN
 PERFORM kx_event_sport_control_private.auth_live();
 RETURN kx_event_license_private.app_kx_event_license_consent_v1(p_event_id,p_registration_id,p_license_id,p_action,p_scope_version);
END $s$;
CREATE OR REPLACE FUNCTION public.app_kx_event_license_holder_index_v1(p_direct_profile_id uuid,p_license_id uuid,p_withdrawals_only boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
BEGIN
 PERFORM kx_event_sport_control_private.auth_live();
 RETURN kx_event_license_private.app_kx_event_license_holder_index_v1(p_direct_profile_id,p_license_id,p_withdrawals_only);
END $s$;
REVOKE ALL ON FUNCTION public.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text),public.app_kx_event_license_holder_index_v1(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text),public.app_kx_event_license_holder_index_v1(uuid,uuid,boolean) TO authenticated;
COMMIT;
