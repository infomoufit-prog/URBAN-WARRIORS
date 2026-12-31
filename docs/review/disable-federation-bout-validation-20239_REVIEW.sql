-- REVIEW only; stop public/private result validation, preserve all official decisions and audit.
begin;
update kx_fed_bout_private.config set enabled=false where singleton;
notify pgrst,'reload schema';
commit;
