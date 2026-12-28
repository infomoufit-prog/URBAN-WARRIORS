-- Separate production activation only after reviewed SQL, frontend and Edge regression.
BEGIN;
DO $$BEGIN
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.documentary_enabled()
 OR NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled)
 OR NOT kx_club_card_private.portrait_maintenance_ready_v2()
 THEN RAISE EXCEPTION 'CLUB_CARD_ROSTER_PORTRAIT_ACTIVATION_BLOCKED';END IF;
 UPDATE kx_club_card_private.config SET roster_portrait_enabled=true WHERE singleton;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_ROSTER_PORTRAIT_ACTIVATION_BLOCKED';END IF;
END$$;
COMMIT;
