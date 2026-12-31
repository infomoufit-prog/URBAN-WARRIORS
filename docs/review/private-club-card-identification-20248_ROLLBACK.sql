-- REVIEW: disable only supplemental metadata. Existing cards, QR, photos, audit remain.
BEGIN;
UPDATE kx_club_card_private.identification_config_20248 SET enabled=false WHERE singleton;
COMMIT;
