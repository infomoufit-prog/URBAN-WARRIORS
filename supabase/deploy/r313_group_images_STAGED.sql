-- STAGED: review after R299/R306 and R311. Never apply archived SQL to an existing project.
-- No clubs enabled by this script. No existing function, table or policy is replaced.
begin;
set local lock_timeout='3s'; set local statement_timeout='30s';
create schema kx_group_images_r313;
revoke all on schema kx_group_images_r313 from public,anon,authenticated,service_role;
create table kx_group_images_r313.pilot(club_id uuid primary key references public.clubes(id), enabled boolean not null default false);
create table kx_group_images_r313.uploads(
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubes(id),
 room_kind text not null check(room_kind in ('base','private')), room_id uuid not null,
 actor uuid not null references auth.users(id), request_id uuid not null,
 digest text not null check(digest~'^[a-f0-9]{64}$'), size_bytes integer not null check(size_bytes between 1 and 2097152),
 width integer not null check(width between 1 and 4096),height integer not null check(height between 1 and 4096),
 object_name text generated always as (room_id::text||'/'||id::text||'.webp') stored unique,
 state text not null default 'reserved' check(state in ('reserved','ready')),
 message_id uuid unique references kx_groups_r299.messages(id), post_id uuid unique references kx_private_club_rooms_r311.posts(id),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '15 minutes',
 unique(club_id,room_kind,room_id,actor,request_id), check(width*height<=8000000),
 check((state='reserved' and message_id is null and post_id is null) or
 (state='ready' and ((room_kind='base' and message_id is not null and post_id is null) or (room_kind='private' and post_id is not null and message_id is null)))));
create index kx_group_images_r313_actor_rate on kx_group_images_r313.uploads(club_id,room_kind,room_id,actor,created_at desc);
alter table kx_group_images_r313.pilot enable row level security;
alter table kx_group_images_r313.uploads enable row level security;
revoke all on all tables in schema kx_group_images_r313 from public,anon,authenticated,service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kx-group-images-r313','kx-group-images-r313',false,2097152,array['image/webp']) on conflict(id) do nothing;
do $$ begin if not exists(select 1 from storage.buckets where id='kx-group-images-r313' and not public and file_size_limit=2097152 and allowed_mime_types=array['image/webp']) then raise exception 'BUCKET_CONFIGURATION_MISMATCH'; end if; end $$;
create policy kx_group_images_r313_no_client on storage.objects as restrictive for all to anon,authenticated using(bucket_id<>'kx-group-images-r313') with check(bucket_id<>'kx-group-images-r313');
-- Service-only: actor comes from verified Auth user, never from browser JSON.
create function public.app_kx_group_image_r313(a uuid,c uuid,k text,r uuid,op text,p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare staff boolean; allowed boolean; writable boolean; u kx_group_images_r313.uploads; mid uuid; q uuid; iid uuid; dg text; sz integer; w integer; h integer;
begin
 if a is null or not exists(select 1 from kx_group_images_r313.pilot where club_id=c and enabled)
 or not exists(select 1 from kx_groups_r299.scopes where kind='club' and id=c and enabled) or not kx_groups_r299.club_eligible(c,a) then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
 staff:=exists(select 1 from public.miembros_club where club_id=c and perfil_id=a and activo and rol in ('direccion','secretaria'));
 if k='base' then
  select (g.audience='scope' or staff or exists(select 1 from kx_groups_r299.members n where n.room_id=r and n.user_id=a)),g.archived_at is null and (staff or g.kind='group') into allowed,writable from kx_groups_r299.rooms g where g.id=r and g.scope_kind='club' and g.scope_id=c for update;
 elsif k='private' then
  select ((g.owner_id=a and staff) or exists(select 1 from kx_private_club_rooms_r311.roster n where n.room_id=r and n.member_id=a and n.active)),g.archived_at is null into allowed,writable from kx_private_club_rooms_r311.rooms g where g.id=r and g.club_id=c for update;
 end if;
 if allowed is distinct from true then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
 if op='mayPost' then return to_jsonb(writable);end if;
 if op in ('reserve','finalize') and writable is distinct from true then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
 if op='reserve' then
  q:=(p->>'requestId')::uuid; dg:=p->>'digest';sz:=(p->>'sizeBytes')::integer;w:=(p->>'width')::integer;h:=(p->>'height')::integer;
  if not exists(select 1 from kx_group_images_r313.uploads x where x.club_id=c and x.room_kind=k and x.room_id=r and x.actor=a and x.request_id=q)
   and (select count(*) from kx_group_images_r313.uploads x where x.club_id=c and x.room_kind=k and x.room_id=r and x.actor=a and x.created_at>now()-interval '1 hour')>=20 then raise exception 'IMAGE_RATE_LIMIT';end if;
  insert into kx_group_images_r313.uploads(club_id,room_kind,room_id,actor,request_id,digest,size_bytes,width,height) values(c,k,r,a,q,dg,sz,w,h) on conflict(club_id,room_kind,room_id,actor,request_id) do nothing;
  select * into u from kx_group_images_r313.uploads where club_id=c and room_kind=k and room_id=r and actor=a and request_id=q for update;
  if u.digest<>dg or u.size_bytes<>sz or u.width<>w or u.height<>h or (u.state='reserved' and u.expires_at<=now()) then raise exception 'IMAGE_REQUEST_CONFLICT';end if;
 elsif op='finalize' then
  iid:=(p->>'id')::uuid;
  select * into u from kx_group_images_r313.uploads where id=iid and club_id=c and room_kind=k and room_id=r and actor=a for update;
  if not found or u.digest is distinct from p->>'digest' or u.size_bytes is distinct from (p->>'sizeBytes')::integer then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
  if u.state='reserved' then
   if u.expires_at<=now() then raise exception 'IMAGE_UNAVAILABLE' using errcode='42501';end if;
   -- Existing send contract is left unchanged. A collision with a text-only request fails atomically.
   if k='base' then
    insert into kx_groups_r299.messages(room_id,author_id,request_id,body) values(r,a,u.request_id,'Imagen privada') returning id into mid;
    update kx_group_images_r313.uploads set state='ready',message_id=mid where id=u.id returning * into u;
   else
    insert into kx_private_club_rooms_r311.posts(room_id,author_id,request_id,body) values(r,a,u.request_id,'Imagen privada') returning id into mid;
    update kx_group_images_r313.uploads set state='ready',post_id=mid where id=u.id returning * into u;
   end if;
  end if;
 elsif op='visible' then
  iid:=(p->>'id')::uuid;
  select * into u from kx_group_images_r313.uploads x where x.id=iid and x.club_id=c and x.room_kind=k and x.room_id=r and x.state='ready'
   and kx_groups_r299.visible_author('club',c,a,x.actor)
   and ((k='base' and exists(select 1 from kx_groups_r299.messages m where m.room_id=r and m.id=x.message_id and m.author_id=x.actor and m.removed_at is null)) or (k='private' and exists(select 1 from kx_private_club_rooms_r311.posts m where m.room_id=r and m.id=x.post_id and m.author_id=x.actor)));
  if not found then return null;end if;
 elsif op='list' then
  if jsonb_typeof(p->'messageIds') is distinct from 'array' or jsonb_array_length(p->'messageIds')>60 then raise exception 'IMAGE_OPERATION_INVALID';end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'messageId',coalesce(x.message_id,x.post_id))),'[]'::jsonb) from kx_group_images_r313.uploads x where x.club_id=c and x.room_kind=k and x.room_id=r and x.state='ready' and kx_groups_r299.visible_author('club',c,a,x.actor) and (coalesce(x.message_id,x.post_id)::text in (select jsonb_array_elements_text(p->'messageIds'))) and ((k='base' and exists(select 1 from kx_groups_r299.messages m where m.room_id=r and m.id=x.message_id and m.author_id=x.actor and m.removed_at is null)) or (k='private' and exists(select 1 from kx_private_club_rooms_r311.posts m where m.room_id=r and m.id=x.post_id and m.author_id=x.actor))));
 else raise exception 'IMAGE_OPERATION_INVALID';end if;
 return jsonb_build_object('id',u.id,'roomId',u.room_id,'state',u.state,'digest',u.digest,'sizeBytes',u.size_bytes,'messageId',coalesce(u.message_id,u.post_id));
end $$;
revoke all on function public.app_kx_group_image_r313(uuid,uuid,text,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_group_image_r313(uuid,uuid,text,uuid,text,jsonb) to service_role;
commit;


