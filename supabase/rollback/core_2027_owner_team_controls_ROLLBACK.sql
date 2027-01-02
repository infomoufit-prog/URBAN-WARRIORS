-- Review rollback: disable new task writes and remove new client entry points, preserve audit/history.
-- Do not restore legacy R306 role-only access; genuine Owner can still revoke via its hardened RPC.
begin;
update kx_owner_team_private.gate set enabled=false where singleton;
revoke all on function public.kx_owner_team_read_review(integer,uuid),public.kx_owner_team_mutate_review(text,uuid,jsonb,boolean) from public,anon,authenticated,service_role;
commit;