-- STAGED ONLY. Do not copy this patch to the automatic migration path.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('kx-private-group-images-v1','kx-private-group-images-v1',false,2097152,array['image/webp'])
on conflict (id) do nothing;
do $$
begin
 if not exists(select 1 from storage.buckets b where b.id='kx-private-group-images-v1' and b.public is false and b.file_size_limit=2097152 and b.allowed_mime_types=array['image/webp']) then
  raise exception 'GROUP_IMAGES_BUCKET_CONFIGURATION_MISMATCH';
 end if;
end $$;

-- Existing permissive Storage policies cannot grant authenticated or anonymous object access here.
-- Only a controlled service endpoint (not part of this patch) may operate after per-request DB authorization.
create policy kx_group_images_no_client on storage.objects as restrictive for all to anon,authenticated
  using (bucket_id <> 'kx-private-group-images-v1') with check (bucket_id <> 'kx-private-group-images-v1');

create table kx_groups_r299.image_uploads (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references kx_groups_r299.rooms(id),
  author_id uuid not null references auth.users(id),
  request_id uuid not null,
  sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes integer not null check(size_bytes between 1 and 2097152),
  width integer not null check(width between 1 and 4096),
  height integer not null check(height between 1 and 4096),
  object_name text generated always as (room_id::text || '/' || id::text || '.webp') stored unique,
  state text not null default 'reserved' check(state in ('reserved','ready','deleting','deleted')),
  expires_at timestamptz not null default (now()+interval '15 minutes'),
  message_id uuid unique,
  created_at timestamptz not null default now(),
  unique (room_id,author_id,request_id),
  foreign key (room_id,message_id) references kx_groups_r299.messages(room_id,id),
  check (width*height<=8000000),
  check ((state='ready' and message_id is not null) or (state='reserved' and message_id is null) or state in ('deleting','deleted'))
);
alter table kx_groups_r299.image_uploads enable row level security;
revoke all on kx_groups_r299.image_uploads from public,anon,authenticated,service_role;
commit;
