-- Non-destructive to audit; deliberately purges all event-only photos. No original photo touched.
begin;
update kx_arena_portrait_private.activation set enabled=false where enabled;
revoke execute on function public.kx_arena_portraits_read_next(uuid,uuid,uuid[],jsonb) from authenticated;
revoke execute on function public.kx_arena_portrait_upload_next(uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,text) from service_role;
-- Exact previously authorized event-only bytes must not remain after rollback.
do $$ declare gid uuid;begin for gid in select grant_id from kx_arena_portrait_private.images loop perform kx_arena_portrait_private.retire(gid);end loop;end$$;
update kx_arena_portrait_private.maintenance set enabled=false,last_success=null where singleton;
-- Holder status and withdrawal remain callable. Operator separately unschedules only exact named cron.
commit;
