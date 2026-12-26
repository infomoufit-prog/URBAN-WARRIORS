-- REVIEW: rollback creation only; existing grant, cards and holder withdrawal preserved.
BEGIN;
DO $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM kx_club_card_private.config WHERE singleton)
 OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='kx_club_card_private' AND table_name='config' AND column_name='documentary_enabled' AND data_type='boolean')
 THEN RAISE EXCEPTION 'CLUB_CARD_DOCUMENTARY_ROLLBACK_DRIFT'; END IF;
 UPDATE kx_club_card_private.config SET documentary_enabled=false WHERE singleton;
END$$;
COMMIT;
