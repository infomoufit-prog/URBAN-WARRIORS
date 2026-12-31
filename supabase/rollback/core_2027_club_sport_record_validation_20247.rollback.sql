-- REVIEW rollback. Explicit disable preserves audit; remove functions only if rollback requires restoring prior contract.
begin;
update kx_club_record_validation_20247.config set enabled=false;
notify pgrst,'reload schema';
commit;
