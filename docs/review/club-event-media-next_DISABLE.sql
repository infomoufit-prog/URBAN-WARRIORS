-- Explicit rollback, remove only temporary media bytes; retain authority history.
begin;
update kx_club_event_media_next.activation set enabled=false where enabled;
with off as(update kx_club_event_media_next.club_policy set enabled=false,epoch=gen_random_uuid() where enabled returning club_id,owner_actor,enabled,epoch,expires_at) insert into kx_club_event_media_next.policy_audit(club_id,owner_actor,enabled,epoch,expires_at,reason) select club_id,owner_actor,enabled,epoch,expires_at,'rollback' from off;
revoke execute on function public.kx_club_event_media_policy_status_next(uuid),public.kx_club_event_media_policy_next(uuid,uuid,boolean,timestamptz,boolean),public.kx_club_event_media_activate_next(uuid,uuid,boolean,text) from authenticated;
revoke execute on function public.kx_club_event_media_cover_card_next(uuid,uuid,uuid),public.kx_club_event_media_list_next(uuid,uuid),public.kx_club_event_media_read_next(uuid,uuid,integer,uuid) from authenticated;
revoke execute on function public.kx_club_event_media_upload_next(uuid,uuid,uuid,uuid,integer,uuid,uuid,uuid,text,boolean,text) from service_role;
update kx_club_event_media_next.maintenance set enabled=false,last_success=null where singleton;
-- Operator separately unschedules exact job; do not DROP or change legacy/public sources.
commit;
