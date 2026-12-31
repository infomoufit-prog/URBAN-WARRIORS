-- OPERATOR REVIEW ONLY — manual/private only, no public API for phase3, no remote token or hardware claim. Do not execute in production without explicit CEO GO and verified manual/private contract and native race evidence (physical PWA remains separately unverified).
-- This is intentionally read-only/rolled back by default. Change the final ROLLBACK to COMMIT only in an authorized reviewed copy.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $guard$
DECLARE x record;
BEGIN
 IF current_setting('kx.mesa.review_approval',true) IS DISTINCT FROM 'approved-manual-with-concurrent-proof' THEN RAISE EXCEPTION 'MESA_ACTIVATION_NOT_APPROVED'; END IF;
 FOR x IN SELECT * FROM (VALUES
 ('kx_event_publication_private.session_live()','20e7abb175b469b4b7fd999435b86cc4'),
 ('kx_event_staff_20235.account_ok(uuid)','397016cf3eb910f203a4ac7bbce97d72'),
 ('kx_event_staff_20235.roles(uuid,uuid)','c0015029e7802746d96f9907909445ea'),
 ('kx_event_ops_20235.organizer(uuid,uuid)','c731c087598df4689cf009329ad5436e'),
 ('kx_event_ops_20235.registrations(uuid)','640b94aa23f9d8aef0929239a433ab73'),
 ('kombax_commercial.active_plan_r64(text,uuid)','54a28f95d26df4924b93de653a88f712'),
 ('public.app_puede_gestionar_eventos_v033(uuid)','8af2656804dcffc68181308a9258b730')
 ) AS t(signature,digest)
 LOOP
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(x.signature)) IS DISTINCT FROM x.digest THEN RAISE EXCEPTION 'MESA_SOURCE_DRIFT'; END IF;
 END LOOP;
 IF to_regprocedure('public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb)') IS NULL OR
 has_function_privilege('anon','public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb)','execute') OR
 has_function_privilege('service_role','public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb)','execute') OR
 NOT has_function_privilege('authenticated','public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb)','execute')
 THEN RAISE EXCEPTION 'MESA_RPC_ACL_DRIFT'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='kx_mesa_review' AND c.relname IN('gate','marks','receipts') AND c.relkind='r' AND c.relrowsecurity)=3 IS DISTINCT FROM true THEN RAISE EXCEPTION 'MESA_RLS_DRIFT'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='kx_mesa_review' AND c.relkind='r' AND EXISTS(SELECT 1 FROM unnest(array['anon','authenticated','service_role']) r WHERE has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE'))) THEN RAISE EXCEPTION 'MESA_TABLE_ACL_DRIFT'; END IF;
 IF to_regnamespace('kx_mesa_proposal_review') IS NOT NULL THEN
  -- phase 3 is isolated and must remain off; its validation consumers are not released.
  IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='kx_mesa_proposal_review' AND has_function_privilege('authenticated',p.oid,'EXECUTE')) THEN RAISE EXCEPTION 'MESA_PROPOSAL_ACL_DRIFT'; END IF;
  IF (SELECT enabled FROM kx_mesa_proposal_review.config WHERE singleton) IS DISTINCT FROM false THEN RAISE EXCEPTION 'MESA_PROPOSAL_MUST_STAY_OFF'; END IF;
 END IF;
 IF (SELECT count(*) FROM kx_mesa_review.gate WHERE id AND NOT enabled)<>1 THEN RAISE EXCEPTION 'MESA_GATE_INVALID'; END IF;
END $guard$;
UPDATE kx_mesa_review.gate SET enabled=true WHERE id AND NOT enabled;
NOTIFY pgrst,'reload schema';
ROLLBACK;
