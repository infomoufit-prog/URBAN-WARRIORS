-- Separate DBA authorization; bounded tick once/hour, no activated event.
begin;
do $$declare cmd constant text:='select kx_club_event_media_next.tick();'; jid bigint;begin
 if not exists(select 1 from pg_extension where extname='pg_cron') then raise exception 'MEDIA_CRON_UNAVAILABLE';end if;
 if exists(select 1 from cron.job where jobname='kx-club-event-media-cleanup-next' and (username<>current_user or command<>cmd or database<>current_database())) then raise exception 'MEDIA_JOB_COLLISION';end if;
 jid:=cron.schedule('kx-club-event-media-cleanup-next','17 * * * *',cmd);if jid is null or jid<=0 then raise exception 'MEDIA_CRON_FAILED';end if;
 update kx_club_event_media_next.maintenance set enabled=true,last_success=null where singleton;perform kx_club_event_media_next.tick();if not kx_club_event_media_next.healthy() then raise exception 'MEDIA_CLEANUP_UNHEALTHY';end if;
end$$;
commit;
