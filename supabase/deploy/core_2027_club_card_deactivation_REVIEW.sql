-- REVIEW ONLY: emergency rollback of issuance/verification, never destructive.
-- Preserve the withdrawal frontend flag and existing consent/revoke routines.
-- This does not remove a record or change the policy/version of an existing card.
BEGIN;
UPDATE kx_club_card_private.config SET enabled=false WHERE singleton;
COMMIT;
