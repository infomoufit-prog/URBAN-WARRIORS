-- Explicit rollback, remove only temporary media bytes; retain authority history.
begin;
update kx_club_event_media_next.activation set enabled=false where enabled;
revoke execute on function public.kx_club_event_media_list_next(uuid,uuid),public.kx_club_event_media_read_next(uuid,uuid,integer,uuid) from authenticated;
revoke execute on function public.kx_club_event_media_upload_next(uuid,uuid,uuid,uuid,integer,uuid,uuid,uuid,text,boolean,text) from service_role;
update kx_club_event_media_next.maintenance set enabled=false,last_success=null where singleton;
-- Operator separately unschedules exact job; do not DROP or change legacy/public sources.
commit;
