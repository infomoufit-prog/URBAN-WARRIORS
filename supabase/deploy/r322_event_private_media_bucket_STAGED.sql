begin;
-- STAGED, all enabling remains server-side and sandbox-only.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('kx-private-event-media-r322','kx-private-event-media-r322',false,6291456,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']) on conflict (id) do nothing;
do $$ begin
 if not exists(select 1 from storage.buckets where id='kx-private-event-media-r322' and not public and file_size_limit=6291456 and allowed_mime_types=array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
 then raise exception 'EVENT_MEDIA_BUCKET_CONFIGURATION_MISMATCH'; end if;
end $$;
create policy kx_private_event_media_r322_no_client on storage.objects as restrictive for all to anon,authenticated
using(bucket_id<>'kx-private-event-media-r322') with check(bucket_id<>'kx-private-event-media-r322');
commit;
