-- REVIEW ONLY: run manually AFTER the withdrawal UI is deployed and verified
-- and only with Bryan's release approval. Never run as part of automatic build.
-- This changes exactly one private config row, not permissions, data or credentials.
-- Frontend KX_ENABLE_PRIVATE_CLUB_CARDS_PRODUCTION and
-- KX_ENABLE_PRIVATE_CLUB_CARD_WITHDRAWALS_PRODUCTION are jointly required.
BEGIN;
DO $$
DECLARE
 expected text[]:=ARRAY[
 'kx_club_card_consent_decide_v1','kx_club_card_consent_decide_v2','kx_club_card_consent_v1',
 'kx_club_card_consent_withdraw_v1','kx_club_card_guardian_queue_v1','kx_club_card_guardian_request_v1',
 'kx_club_card_guardian_review_v1','kx_club_card_guardian_status_v1','kx_club_card_issue_v1',
 'kx_club_card_mine_v1','kx_club_card_my_withdrawals_v1','kx_club_card_print_check_v1',
 'kx_club_card_print_rotate_v1','kx_club_card_revoke_v1','kx_club_card_template_save_v1',
 'kx_club_card_template_v1','kx_club_card_verify_v1','kx_club_cards_list_v1'];
BEGIN
 IF to_regnamespace('kx_club_card_private') IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_SCHEMA_MISSING'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='kx_club_card_private' AND c.relkind='r')<>8
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='kx_club_card_private' AND c.relkind='r' AND (
 NOT c.relrowsecurity OR has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE')))
 OR has_schema_privilege('anon','kx_club_card_private','USAGE') OR has_schema_privilege('authenticated','kx_club_card_private','USAGE')
 THEN RAISE EXCEPTION 'CLUB_CARD_PRIVATE_PERIMETER_INVALID'; END IF;
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY(expected))<>cardinality(expected)
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY(expected) AND (
 NOT p.prosecdef OR NOT coalesce(p.proconfig @> ARRAY['search_path=""'],false)
 OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE') OR NOT has_function_privilege('authenticated',p.oid,'EXECUTE')))
 THEN RAISE EXCEPTION 'CLUB_CARD_RPC_PERIMETER_INVALID'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='kx_club_card_private' AND p.proname='owner_actor' AND position('aal2' in pg_get_functiondef(p.oid))>0)
 OR NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='kx_club_card_private' AND p.proname='session_valid' AND position('auth.sessions' in pg_get_functiondef(p.oid))>0)
 OR NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='kx_club_card_private' AND p.proname='require_live_write' AND position('config' in pg_get_functiondef(p.oid))>0)
 THEN RAISE EXCEPTION 'CLUB_CARD_HARDENING_REQUIRED'; END IF;
 UPDATE kx_club_card_private.config SET enabled=true WHERE singleton;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_CONFIG_MISSING'; END IF;
END $$;
COMMIT;
