-- OPERATOR REVIEW ONLY: emergency gate rollback, no deletions; retain receipts and audit.
-- Default ROLLBACK prevents accidental execution; commit only under authorized incident runbook.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
UPDATE kx_mesa_review.gate SET enabled=false WHERE id AND enabled;
DO $gate$
BEGIN
 IF to_regnamespace('kx_mesa_proposal_review') IS NOT NULL THEN
  UPDATE kx_mesa_proposal_review.config SET enabled=false WHERE singleton AND enabled;
 END IF;
END $gate$;
NOTIFY pgrst,'reload schema';
ROLLBACK;
