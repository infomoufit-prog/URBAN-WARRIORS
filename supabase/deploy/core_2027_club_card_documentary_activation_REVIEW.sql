-- REVIEW: explicit activation only after deployment and release approval.
-- No data backfill. Requires previously installed exact documentary migration.
BEGIN;
DO $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM kx_club_card_private.config WHERE singleton AND enabled AND NOT documentary_enabled)
 OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='kx_club_card_private.consents'::regclass)
 OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='kx_club_card_onboarding_private.notices'::regclass)
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.documentary_enabled()'::regprocedure) IS DISTINCT FROM 'e260bfda81d48f698c488fd65d1f2578'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.documentary_policy()'::regprocedure) IS DISTINCT FROM 'c086fd58238f59cec21988bab51f3bc8'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.documentary_policy_text()'::regprocedure) IS DISTINCT FROM '35d987976e889a266664e450871215cf'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.documentary_holder(uuid,uuid)'::regprocedure) IS DISTINCT FROM '3b604a24290124ba308ff214d51d5206'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.documentary_available(uuid,uuid,uuid)'::regprocedure) IS DISTINCT FROM '989337902bbdb219eb2314cfabfdc710'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.consent_current(kx_club_card_private.consents)'::regprocedure) IS DISTINCT FROM '33549f42ff3dfa1d2acc2bf0754dbadc'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.invalidate_consent(uuid,uuid,uuid,text,uuid)'::regprocedure) IS DISTINCT FROM 'b5370d375e405aa2f7074f7d9dacd51b'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.consent_model(uuid,uuid,uuid)'::regprocedure) IS DISTINCT FROM 'f6b5a1db91407426868cf9889e838d66'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_card_documentary_record_v1(uuid,uuid,uuid,date,text,boolean,boolean,boolean,boolean)'::regprocedure) IS DISTINCT FROM '010bc5b62b0490e547e09f2228f8124b'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_card_consent_withdraw_v1(uuid,uuid,integer)'::regprocedure) IS DISTINCT FROM 'c407bd547f3a95084b1ff3cca54d5055'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_card_my_withdrawals_v1(integer,integer)'::regprocedure) IS DISTINCT FROM '120a8526d83aae83ffd9eb562af1e58c'
 THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_ACTIVATION_DRIFT'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) r
 CROSS JOIN unnest(ARRAY['kx_club_card_private.consents','kx_club_card_private.config','kx_club_card_onboarding_private.notices']) t
 WHERE has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
 OR EXISTS(SELECT 1 FROM unnest(ARRAY['kx_club_card_private.documentary_enabled()','kx_club_card_private.documentary_policy()','kx_club_card_private.documentary_policy_text()','kx_club_card_private.documentary_holder(uuid,uuid)','kx_club_card_private.documentary_available(uuid,uuid,uuid)','kx_club_card_private.consent_current(kx_club_card_private.consents)','kx_club_card_private.invalidate_consent(uuid,uuid,uuid,text,uuid)','kx_club_card_private.consent_model(uuid,uuid,uuid)']) f
 CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) r WHERE has_function_privilege(r,f,'EXECUTE'))
 OR EXISTS(SELECT 1 FROM unnest(ARRAY['public.kx_club_card_documentary_record_v1(uuid,uuid,uuid,date,text,boolean,boolean,boolean,boolean)','public.kx_club_card_consent_withdraw_v1(uuid,uuid,integer)','public.kx_club_card_my_withdrawals_v1(integer,integer)']) f WHERE
  NOT has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE'))
 THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_PERMISSION_DRIFT'; END IF;
 UPDATE kx_club_card_private.config SET documentary_enabled=true WHERE singleton AND enabled AND NOT documentary_enabled;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_ACTIVATION_STALE'; END IF;
END$$;
COMMIT;
