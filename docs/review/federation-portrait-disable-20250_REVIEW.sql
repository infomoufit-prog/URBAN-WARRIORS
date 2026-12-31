-- OPERATOR REVIEW ONLY. Disable all gates, retain evidence/bytes; actual revoke/cleanup separate.
-- Default dry-run rollback. Do not execute live without explicit incident/release authorization.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $guard$ BEGIN
 IF current_setting('kx.fed_portrait.review_approval',true) IS DISTINCT FROM 'approved-private-disable-retain-evidence' THEN RAISE EXCEPTION 'FED_PORTRAIT_NOT_APPROVED';END IF;
 LOCK TABLE kx_fed_portrait_private.config IN EXCLUSIVE MODE;
 IF (SELECT count(*) FROM kx_fed_portrait_private.config WHERE singleton)<>1 THEN RAISE EXCEPTION 'FED_PORTRAIT_CONFIG_DRIFT';END IF;
 UPDATE kx_fed_portrait_private.config SET attestation_enabled=false,transport_enabled=false,public_enabled=false WHERE singleton;
END $guard$;
SELECT attestation_enabled,transport_enabled,public_enabled FROM kx_fed_portrait_private.config WHERE singleton;
ROLLBACK;
