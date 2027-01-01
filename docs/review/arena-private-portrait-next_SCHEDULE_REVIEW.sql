-- Separate explicit DBA GO after install/ACL inspection; no photo/event activated.
begin;
do $$
declare cmd constant text:='select kx_arena_portrait_private.tick();'; jid bigint;
begin
 if not exists(select 1 from pg_catalog.pg_extension where extname='pg_cron') then raise exception 'ARENA_PORTRAIT_CRON_UNAVAILABLE';end if;
 if exists(select 1 from cron.job where jobname='kx-arena-event-portrait-cleanup-next' and (username<>current_user or command<>cmd or database<>current_database())) then raise exception 'ARENA_PORTRAIT_JOB_COLLISION';end if;
 jid:=cron.schedule('kx-arena-event-portrait-cleanup-next','*/5 * * * *',cmd);
 if jid is null or jid<=0 then raise exception 'ARENA_PORTRAIT_CRON_FAILED';end if;
 update kx_arena_portrait_private.maintenance set enabled=true,last_success=null where singleton;
 perform kx_arena_portrait_private.tick();
 if not kx_arena_portrait_private.healthy() then raise exception 'ARENA_PORTRAIT_CLEANUP_NOT_HEALTHY';end if;
end$$;
commit;
