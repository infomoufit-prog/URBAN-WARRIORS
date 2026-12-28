-- Stop new attestations and publication; existing scoped public records remain
-- governed by current grants and the holder's withdrawal RPC remains available.
begin;
update kx_fed_directory_private.config set enabled=false where singleton;
commit;
