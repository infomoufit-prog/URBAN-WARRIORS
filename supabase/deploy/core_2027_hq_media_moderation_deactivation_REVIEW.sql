begin;
update kx_hq_media_private.config set enabled=false where singleton;
commit;
