-- Close new grants/publications, preserve withdrawal and prior audit.
begin;
update kx_club_fighter_private.publication_config set enabled=false where singleton;
commit;
