-- Separate, explicit production authorization after grant and negative tests; no account provision automatically.
begin;
update kx_hq_media_private.config set enabled=true where singleton and not enabled;
commit;
