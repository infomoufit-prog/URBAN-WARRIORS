-- OPERATOR REVIEW ONLY. No production authorization. No automatic public activation.
-- The default is a dry-run ROLLBACK and requires an explicit separately approved marker.
-- Stages: attestation only, then transport. Public stage deliberately refused until
-- actual physical PWA canary, dedicated cleanup scheduler/health and public review.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $guard$
DECLARE x record;stage text:=current_setting('kx.fed_portrait.review_stage',true);expected text:=current_setting('kx.fed_portrait.directory_profile_source_md5',true);
BEGIN
 IF current_setting('kx.fed_portrait.review_approval',true) IS DISTINCT FROM 'approved-private-exact-scope-and-native-proof' THEN RAISE EXCEPTION 'FED_PORTRAIT_NOT_APPROVED';END IF;
 IF stage IS NULL OR stage NOT IN ('attestation','transport') THEN RAISE EXCEPTION 'FED_PORTRAIT_PUBLIC_HELD';END IF;
 -- The composed current public profile RPC must be read back and independently reviewed on exact release.
 IF expected IS NULL OR expected !~ '^[a-f0-9]{32}$' OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_directory_profile_v2(text)')) IS DISTINCT FROM expected THEN RAISE EXCEPTION 'FED_PORTRAIT_DIRECTORY_SOURCE_DRIFT';END IF;
 FOR x IN SELECT * FROM (VALUES
 ('kx_fed_portrait_private.current_scope(uuid)','48c44f80609ec0c4940e2a3be3a11e07'),
 ('kx_fed_portrait_private.attest(uuid,uuid,uuid,date,date,text,boolean)','19e9bdd509042b80006314ab7abb3afc'),
 ('kx_fed_portrait_private.revoke(uuid)','a50c800677fe72195dd788c067c20597'),
 ('kx_fed_portrait_private.directory_changed()','26a3b8c3cf2a2b24469439b6f88d69f4'),
 ('kx_fed_portrait_private.gate(text)','ffd57b11a3d4993bc6ae1fe181f483d2'),
 ('kx_fed_portrait_private.manager_scope(uuid,uuid,uuid)','9a62836d39e61c607caaac800bb40bbf'),
 ('public.kx_federation_portrait_status_20250(uuid,uuid)','c4f8421c41eaf1718c9ef48d19e8be22'),
 ('public.kx_federation_portrait_attest_20250(uuid,uuid,uuid,date,date,text,boolean)','e28c630448d23b458757c546d8292588'),
 ('public.kx_federation_portrait_save_20250(uuid,uuid,uuid,uuid,uuid,uuid,text)','c13ab4929f186555cfec4a37cca3e810'),
 ('kx_fed_portrait_private.publication(uuid)','fcc29feb8217982e9fec979f642a676d'),
 ('public.kx_federation_portrait_public_20250(text)','0fa5ceeae9d1180cf8beb26e44b5e343'),
 ('public.kx_federation_portrait_publish_20250(uuid,uuid,uuid,uuid,boolean)','e0410872403df24fc7c0daa69acd9153'),
 ('public.kx_federation_portrait_revoke_20250(uuid)','1a0f3335896e0223a342f4b237e87797'),
 ('public.kx_federation_portrait_mine_20250()','feab0c37e51003c3ed72d61c64c1a358'),
 ('kx_fed_portrait_private.erase_on_revoke()','db807676a214e0aaed958cea3089e66c'),
 ('public.kx_federation_portrait_cleanup_20250(integer)','b37f640cbdde2c5d7671a4aa28c0b741'),
 ('kx_fed_directory_private.active_account(uuid)','fb71a1d800ad65dbe602836bb58eba67'),
 ('kx_fed_directory_private.authority(uuid,uuid)','e882992053ed16f82497836c4da24550'),
 ('kx_fed_directory_private.eligible(uuid,uuid,uuid,uuid,uuid)','7575d26feffafca2ebd902056685da35'),
 ('kx_fed_directory_private.lock_scope(uuid,uuid,uuid,uuid,uuid,uuid)','c05490d2800eea4ee6e1b1a260ddd86c'),
 ('kx_fed_directory_private.current_grant(uuid)','bb1a7ee54163edd3708927f85e8a2cad'),
 ('kx_fed_directory_private.revoke(uuid,uuid,text)','75ca70969a4f35e1fca7d7406f8c414c'),
 ('kx_fed_directory_private.source_changed()','67b5ff9eef276b00b721c495edc6cf81'),
 ('kx_directory.web_portrait_session_v1(uuid,uuid)','76b936f14a8ab722b71d3a00084d5b5b'),
 ('kx_event_publication_private.session_live()','20e7abb175b469b4b7fd999435b86cc4'),
 ('kx_fed_event_transfer_private.active_account(uuid)','732a695181dfcaadc5b007986890eae3')
 ) AS t(signature,digest) LOOP
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(x.signature)) IS DISTINCT FROM x.digest THEN RAISE EXCEPTION 'FED_PORTRAIT_SOURCE_DRIFT: %',x.signature;END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='kx_fed_portrait_private' AND c.relname IN('config','grants','audit','images') AND c.relkind='r' AND c.relrowsecurity)<>4 THEN RAISE EXCEPTION 'FED_PORTRAIT_RLS_DRIFT';END IF;
 IF EXISTS(SELECT 1 FROM unnest(array['anon','authenticated','service_role']) r WHERE has_schema_privilege(r,'kx_fed_portrait_private','USAGE') OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='kx_fed_portrait_private' AND c.relkind='r' AND has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')) OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='kx_fed_portrait_private' AND has_function_privilege(r,p.oid,'EXECUTE'))) THEN RAISE EXCEPTION 'FED_PORTRAIT_PRIVATE_ACL_DRIFT';END IF;
 FOR x IN SELECT * FROM (VALUES
 ('public.kx_federation_portrait_status_20250(uuid,uuid)',false,true,false),('public.kx_federation_portrait_attest_20250(uuid,uuid,uuid,date,date,text,boolean)',false,true,false),('public.kx_federation_portrait_publish_20250(uuid,uuid,uuid,uuid,boolean)',false,true,false),('public.kx_federation_portrait_revoke_20250(uuid)',false,true,false),('public.kx_federation_portrait_mine_20250()',false,true,false),('public.kx_federation_portrait_save_20250(uuid,uuid,uuid,uuid,uuid,uuid,text)',false,false,true),('public.kx_federation_portrait_cleanup_20250(integer)',false,false,true),('public.kx_federation_portrait_public_20250(text)',true,true,false)
 ) AS t(signature,a,u,s) LOOP
 IF NOT coalesce((SELECT prosecdef AND proconfig @> ARRAY['search_path=""'] FROM pg_proc WHERE oid=to_regprocedure(x.signature)),false) OR has_function_privilege('anon',x.signature,'EXECUTE') IS DISTINCT FROM x.a OR has_function_privilege('authenticated',x.signature,'EXECUTE') IS DISTINCT FROM x.u OR has_function_privilege('service_role',x.signature,'EXECUTE') IS DISTINCT FROM x.s THEN RAISE EXCEPTION 'FED_PORTRAIT_RPC_ACL_DRIFT: %',x.signature;END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled='O' AND ((tgname='kx_fed_portrait_erase_on_revoke' AND tgrelid='kx_fed_portrait_private.grants'::regclass AND tgfoid='kx_fed_portrait_private.erase_on_revoke()'::regprocedure) OR (tgname='kx_fed_portrait_directory_changed' AND tgrelid='kx_fed_directory_private.grants'::regclass AND tgfoid='kx_fed_portrait_private.directory_changed()'::regprocedure) OR (tgname IN ('kx_fed_directory_licence_changed','kx_fed_directory_athlete_changed','kx_fed_directory_identity_changed','kx_fed_directory_age_changed','kx_fed_directory_account_changed','kx_fed_directory_team_changed','kx_fed_directory_capability_changed') AND tgfoid='kx_fed_directory_private.source_changed()'::regprocedure)))<>9 THEN RAISE EXCEPTION 'FED_PORTRAIT_TRIGGER_DRIFT';END IF;
 LOCK TABLE kx_fed_portrait_private.config IN EXCLUSIVE MODE;
 IF (SELECT count(*) FROM kx_fed_portrait_private.config WHERE singleton AND NOT public_enabled AND NOT transport_enabled AND attestation_enabled=(stage='transport'))<>1 THEN RAISE EXCEPTION 'FED_PORTRAIT_GATE_INVALID';END IF;
 IF EXISTS(SELECT 1 FROM kx_fed_portrait_private.images WHERE jpeg IS NOT NULL OR publication_revision IS NOT NULL) THEN RAISE EXCEPTION 'FED_PORTRAIT_EXISTING_BYTES_REVIEW_REQUIRED';END IF;
 IF stage='attestation' AND EXISTS(SELECT 1 FROM kx_fed_portrait_private.grants) THEN RAISE EXCEPTION 'FED_PORTRAIT_EXISTING_GRANTS_REVIEW_REQUIRED';END IF;
 IF stage='transport' AND EXISTS(SELECT 1 FROM kx_fed_portrait_private.grants WHERE revoked_at IS NULL AND NOT kx_fed_portrait_private.current_scope(id)) THEN RAISE EXCEPTION 'FED_PORTRAIT_INVALID_ACTIVE_SCOPE';END IF;
 UPDATE kx_fed_portrait_private.config SET attestation_enabled=true,transport_enabled=(stage='transport'),public_enabled=false WHERE singleton;
END $guard$;
SELECT attestation_enabled,transport_enabled,public_enabled FROM kx_fed_portrait_private.config WHERE singleton;
ROLLBACK;
