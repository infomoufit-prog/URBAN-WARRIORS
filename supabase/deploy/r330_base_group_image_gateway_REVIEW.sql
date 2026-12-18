-- R330 prototype: service-only gateway for existing adult club groups.
-- Review before apply, after private bucket preflight. No club or upload enabled.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $$begin
  if not exists(select 1 from storage.buckets where id='kx-group-images-r313'
    and public=false and file_size_limit=2097152 and allowed_mime_types=array['image/webp'])
   or not exists(select 1 from pg_catalog.pg_policy where polrelid='storage.objects'::regclass
    and not polpermissive and polname='kx_group_images_r313_no_client')
  then raise exception 'PRIVATE_GROUP_IMAGE_BUCKET_REQUIRED'; end if;
end$$;
create schema kx_group_images_r330;
revoke all on schema kx_group_images_r330 from public,anon,authenticated,service_role;
create table kx_group_images_r330.pilot(club_id uuid primary key, enabled boolean not null default false);
create table kx_group_images_r330.uploads(
 id uuid primary key default gen_random_uuid(), club_id uuid not null,
 room_id uuid not null, actor uuid not null, request_id uuid not null,
 digest text not null check(digest~'^[a-f0-9]{64}$'),
 size_bytes integer not null check(size_bytes between 1 and 2097152),
 width integer not null check(width between 1 and 4096),
 height integer not null check(height between 1 and 4096),
 state text not null default 'reserved' check(state in ('reserved','ready')),
 message_id uuid unique, created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '15 minutes',
 unique(club_id,room_id,actor,request_id), check(width*height<=8000000),
 check((state='reserved' and message_id is null) or (state='ready' and message_id is not null)));
create index kx_group_images_r330_rate on kx_group_images_r330.uploads(club_id,room_id,actor,created_at desc);
alter table kx_group_images_r330.pilot enable row level security;
alter table kx_group_images_r330.uploads enable row level security;
revoke all on all tables in schema kx_group_images_r330 from public,anon,authenticated,service_role;
-- Existing API signature: actor may only be supplied by the backend after fresh Auth verification.
create function public.app_kx_group_image_r313(a uuid,c uuid,k text,r uuid,op text,p jsonb default '{}'::jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $rpc$
declare
  staff boolean; allowed boolean; writable boolean; u kx_group_images_r330.uploads;
  row_id uuid; req uuid; dg text; sz integer; w integer; h integer; result jsonb;
begin
  if k is distinct from 'base' or a is null
   or not exists(select 1 from auth.users x where x.id=a and x.deleted_at is null)
   or not exists(select 1 from public.clubes x where x.id=c and x.activo)
   or not exists(select 1 from kx_group_images_r330.pilot x where x.club_id=c and x.enabled)
   or not exists(select 1 from kx_groups_r299.scopes x where x.kind='club' and x.id=c and x.enabled)
   or kx_groups_r299.club_eligible(c,a) is distinct from true
  then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
  staff:=exists(select 1 from public.miembros_club x where x.club_id=c and x.perfil_id=a and x.activo and x.rol in ('direccion','secretaria'));
  select (g.audience='scope' or staff or exists(select 1 from kx_groups_r299.members n where n.room_id=r and n.user_id=a)),
   (g.archived_at is null and (staff or g.kind='group')) into allowed,writable
  from kx_groups_r299.rooms g where g.id=r and g.scope_kind='club' and g.scope_id=c for update;
  if allowed is distinct from true then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
  if op='mayPost' then return to_jsonb(writable);end if;
  if op in ('reserve','finalize') and writable is distinct from true then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
  if op='reserve' then
    req:=(p->>'requestId')::uuid; dg:=p->>'digest';sz:=(p->>'sizeBytes')::integer;w:=(p->>'width')::integer;h:=(p->>'height')::integer;
    if not exists(select 1 from kx_group_images_r330.uploads x where x.club_id=c and x.room_id=r and x.actor=a and x.request_id=req)
     and (select count(*) from kx_group_images_r330.uploads x where x.club_id=c and x.room_id=r and x.actor=a and x.created_at>now()-interval '1 hour')>=20 then raise exception 'IMAGE_RATE_LIMIT';end if;
    insert into kx_group_images_r330.uploads(club_id,room_id,actor,request_id,digest,size_bytes,width,height)
      values(c,r,a,req,dg,sz,w,h) on conflict(club_id,room_id,actor,request_id) do nothing;
    select * into u from kx_group_images_r330.uploads x where x.club_id=c and x.room_id=r and x.actor=a and x.request_id=req for update;
    if u.digest is distinct from dg or u.size_bytes is distinct from sz or u.width is distinct from w or u.height is distinct from h or (u.state='reserved' and u.expires_at<=now()) then raise exception 'IMAGE_REQUEST_CONFLICT';end if;
  elsif op='finalize' then
    select * into u from kx_group_images_r330.uploads x where x.id=(p->>'id')::uuid and x.club_id=c and x.room_id=r and x.actor=a for update;
    if not found or u.digest is distinct from p->>'digest' or u.size_bytes is distinct from (p->>'sizeBytes')::integer then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
    if u.state='reserved' then
      if u.expires_at<=now() then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
      insert into kx_groups_r299.messages(room_id,author_id,request_id,body) values(r,a,u.request_id,'Imagen privada') returning id into row_id;
      update kx_group_images_r330.uploads set state='ready',message_id=row_id where id=u.id returning * into u;
    end if;
  elsif op in ('visible','list') then
    if op='list' and (jsonb_typeof(p->'messageIds') is distinct from 'array' or jsonb_array_length(p->'messageIds')>60) then raise exception 'IMAGE_OPERATION_INVALID';end if;
    select coalesce(jsonb_agg(case when op='list' then jsonb_build_object('id',x.id,'messageId',x.message_id)
      else jsonb_build_object('id',x.id,'roomId',x.room_id,'state',x.state,'digest',x.digest,'sizeBytes',x.size_bytes,'messageId',x.message_id) end),'[]'::jsonb)
      into result from kx_group_images_r330.uploads x join kx_groups_r299.messages m
       on m.id=x.message_id and m.room_id=r and m.author_id=x.actor and m.removed_at is null
      where x.club_id=c and x.room_id=r and x.state='ready'
       and exists(select 1 from auth.users z where z.id=x.actor and z.deleted_at is null)
       and kx_groups_r299.visible_author('club',c,a,x.actor)
       and (case when op='visible' then x.id=(p->>'id')::uuid
                 else x.message_id::text in (select jsonb_array_elements_text(p->'messageIds')) end);
    if op='visible' then return result->0;end if;
    return result;
  else raise exception 'IMAGE_OPERATION_INVALID';end if;
  return jsonb_build_object('id',u.id,'roomId',u.room_id,'state',u.state,'digest',u.digest,'sizeBytes',u.size_bytes,'messageId',u.message_id);
end
$rpc$;
revoke all on function public.app_kx_group_image_r313(uuid,uuid,text,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_group_image_r313(uuid,uuid,text,uuid,text,jsonb) to service_role;
commit;

