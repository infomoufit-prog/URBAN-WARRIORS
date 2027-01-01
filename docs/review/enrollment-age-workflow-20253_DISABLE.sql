-- Non-destructive disable; never remove existing evidence or audit.
BEGIN;
UPDATE kx_club_fighter_private.enrollment_age_publication_gate_20253 SET enabled=false WHERE singleton;
UPDATE kx_club_fighter_private.enrollment_age_reference_gate_20253 SET enabled=false WHERE singleton;
-- Keep gated status + holder/owner withdrawal RPCs and private records. New publication source fails closed.
COMMIT;
