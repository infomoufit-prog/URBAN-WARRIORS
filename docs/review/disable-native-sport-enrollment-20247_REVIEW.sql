-- REVIEW only; keep own read, withdrawal, negative proof guards and signed documents.
begin;
update kx_enrollment_sheet_private.sport_scope_gate_20247 set enabled=false where singleton;
notify pgrst,'reload schema';
commit;
