-- REVIEW ONLY. Execute immediately before the diagnostic + R630 hardening review migrations.
-- Catalog metadata only; no application rows, mutations or credentials.
BEGIN TRANSACTION READ ONLY;
DO $preflight$
DECLARE f oid := to_regprocedure('public.app_kombax_event_compliance_mutate_r630(uuid,jsonb,uuid)'); v record;
BEGIN
 IF f IS NULL THEN RAISE EXCEPTION 'R630_COMPLIANCE_PREDECESSOR_MISSING'; END IF;
 SELECT md5(p.prosrc) AS digest, p.prosecdef, pg_get_userbyid(p.proowner) AS owner_name INTO STRICT v FROM pg_proc p WHERE p.oid=f;
 IF v.digest IS DISTINCT FROM '2fb9efeb624562a5064231282dcd69e1' OR v.prosecdef IS DISTINCT FROM true OR v.owner_name IS DISTINCT FROM 'postgres'
   OR NOT has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('anon',f,'EXECUTE') THEN
   RAISE EXCEPTION 'R630_COMPLIANCE_PREDECESSOR_MISMATCH';
 END IF;
END $preflight$;
SELECT 'R630_COMPLIANCE_PREDECESSOR_MATCH' AS result;
COMMIT;
