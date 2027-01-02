-- Disable all new access; retain exact guarded legacy wrappers and historical legal records.
begin;
update kx_owner_privacy_private.gate set execution_enabled=false where singleton;
revoke all on function public.kx_owner_privacy_read_review(integer,uuid,text) from public,anon,authenticated,service_role;
commit;
