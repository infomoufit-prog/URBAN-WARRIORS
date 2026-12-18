begin;
-- Local proposal only. Requires existing R299 club opt-in resolver; never changes it.
create schema kx_private_club_rooms_r329;
revoke all on schema kx_private_club_rooms_r329 from public,anon,authenticated,service_role;
create table kx_private_club_rooms_r329.pilot(club_id uuid primary key, enabled boolean not null default false);
alter table kx_private_club_rooms_r329.pilot enable row level security;
create table kx_private_club_rooms_r329.rooms(
 id uuid primary key default gen_random_uuid(), club_id uuid not null,
 owner_id uuid not null, title text not null check(length(btrim(title)) between 1 and 90),
 create_request uuid not null, archived_at timestamptz, created_at timestamptz not null default now(),
 unique(club_id,owner_id,create_request));
create table kx_private_club_rooms_r329.roster(
 room_id uuid not null references kx_private_club_rooms_r329.rooms(id),
 member_id uuid not null, active boolean not null default true, accepted boolean not null default false,
 primary key(room_id,member_id));
create table kx_private_club_rooms_r329.posts(
 id uuid primary key default gen_random_uuid(),room_id uuid not null references kx_private_club_rooms_r329.rooms(id),
 author_id uuid not null, request_id uuid not null,
 body text not null check(length(btrim(body)) between 1 and 4000),created_at timestamptz not null default clock_timestamp(),
 unique(room_id,author_id,request_id));
create index kx_r329_posts_history on kx_private_club_rooms_r329.posts(room_id,created_at desc,id desc);
create table kx_private_club_rooms_r329.likes(
 post_id uuid not null references kx_private_club_rooms_r329.posts(id), member_id uuid not null,
 primary key(post_id,member_id));
alter table kx_private_club_rooms_r329.rooms enable row level security;
alter table kx_private_club_rooms_r329.roster enable row level security;
alter table kx_private_club_rooms_r329.posts enable row level security;
alter table kx_private_club_rooms_r329.likes enable row level security;
revoke all on all tables in schema kx_private_club_rooms_r329 from public,anon,authenticated,service_role;

create function kx_private_club_rooms_r329.eligible(c uuid,a uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=a and u.deleted_at is null) and kx_groups_r299.club_eligible(c,a);
$$;
revoke all on function kx_private_club_rooms_r329.eligible(uuid,uuid) from public,anon,authenticated,service_role;

create function public.app_kx_club_private_rooms_r329(p_club uuid,p_action text,p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a uuid:=auth.uid(); rid uuid; req uuid; mid uuid; pid uuid;
 members uuid[]; nm text; body_text text; r kx_private_club_rooms_r329.rooms; msg kx_private_club_rooms_r329.posts;
 staff boolean; owner boolean; results jsonb; page_at timestamptz; page_id uuid;
begin
 if a is null or jsonb_typeof(p) is distinct from 'object' or not exists(
   select 1 from kx_groups_r299.scopes s where s.kind='club' and s.id=p_club and s.enabled
 ) or not exists(select 1 from kx_private_club_rooms_r329.pilot z where z.club_id=p_club and z.enabled)
 or not kx_private_club_rooms_r329.eligible(p_club,a) then
   raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';
 end if;
 staff:=exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=a and m.activo and m.rol in ('direccion','secretaria'));
 if p_action='list' then
   select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into results from (
    select g.id,g.title,g.archived_at,(g.owner_id=a and staff) as can_manage
    from kx_private_club_rooms_r329.rooms g where g.club_id=p_club and
      ((g.owner_id=a and staff) or exists(select 1 from kx_private_club_rooms_r329.roster r0
        where r0.room_id=g.id and r0.member_id=a and r0.active and r0.accepted))
    order by g.id limit 100) x;
   return jsonb_build_object('rooms',results,'can_create',staff,'invitations',(
   select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from (
    select g.id,g.title from kx_private_club_rooms_r329.rooms g
    join kx_private_club_rooms_r329.roster z on z.room_id=g.id
    where g.club_id=p_club and g.archived_at is null and z.member_id=a and z.active and not z.accepted
    order by g.id limit 100) x));
 end if;
 if p_action in ('accept','decline') then
   rid:=(p->>'roomId')::uuid;
   perform 1 from kx_private_club_rooms_r329.rooms where id=rid and club_id=p_club and archived_at is null for update;
   if not found then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   update kx_private_club_rooms_r329.roster z set accepted=(p_action='accept'),active=(p_action='accept')
    where z.room_id=rid and z.member_id=a and z.active and (p_action='accept' or not z.accepted);
   if not found then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   return jsonb_build_object('ok',true);
 end if;
 if p_action='create' then
   if not staff then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   nm:=btrim(p->>'title');req:=(p->>'requestId')::uuid;
   if jsonb_typeof(p->'memberIds') is distinct from 'array' or req is null or coalesce(length(nm),0) not between 1 and 90 then raise exception 'PRIVATE_ROOM_INVALID';end if;
   if jsonb_array_length(p->'memberIds') not between 1 and 50 then raise exception 'PRIVATE_ROOM_INVALID';end if;
   select array_agg(distinct v::uuid order by v::uuid) into members from jsonb_array_elements_text(p->'memberIds') v;
   if cardinality(members)<>jsonb_array_length(p->'memberIds') or exists(
      select 1 from unnest(members) u where u is null or u=a or not kx_private_club_rooms_r329.eligible(p_club,u)
   ) then raise exception 'PRIVATE_ROOM_INVALID';end if;
   insert into kx_private_club_rooms_r329.rooms(club_id,owner_id,title,create_request)
     values(p_club,a,nm,req) on conflict (club_id,owner_id,create_request) do nothing returning id into rid;
   if rid is null then
     select q.id into rid from kx_private_club_rooms_r329.rooms q where q.club_id=p_club and q.owner_id=a and q.create_request=req
       and q.title=nm and members=(select array_agg(z.member_id order by z.member_id) from kx_private_club_rooms_r329.roster z where z.room_id=q.id and z.active);
     if rid is null then raise exception 'PRIVATE_ROOM_REQUEST_CONFLICT';end if;
   else
     insert into kx_private_club_rooms_r329.roster(room_id,member_id) select rid,unnest(members);
   end if;
   return jsonb_build_object('id',rid);
 end if;
 rid:=(p->>'roomId')::uuid;
 select g.* into r from kx_private_club_rooms_r329.rooms g where g.id=rid and g.club_id=p_club
 and ((g.owner_id=a and staff) or exists(select 1 from kx_private_club_rooms_r329.roster z where z.room_id=g.id and z.member_id=a and z.active and z.accepted))
 for update;
 if not found then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
 owner:=r.owner_id=a and staff;
 if p_action='roster' then
   if not owner then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   return (select coalesce(jsonb_agg(jsonb_build_object('id',z.member_id,'active',z.active and kx_private_club_rooms_r329.eligible(p_club,z.member_id),'accepted',z.active and z.accepted and kx_private_club_rooms_r329.eligible(p_club,z.member_id))), '[]') from kx_private_club_rooms_r329.roster z where z.room_id=rid);
 elsif p_action='history' then
   page_at:=(p->>'beforeAt')::timestamptz;page_id:=(p->>'beforeId')::uuid;
   if (page_at is null)<>(page_id is null) then raise exception 'PRIVATE_ROOM_INVALID';end if;
   return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc),'[]') from (
     select m.id,m.body,m.author_id,m.created_at,
      (select count(*) from kx_private_club_rooms_r329.likes l where l.post_id=m.id and kx_private_club_rooms_r329.eligible(p_club,l.member_id) and kx_groups_r299.visible_author('club',p_club,a,l.member_id) and (l.member_id=r.owner_id or exists(select 1 from kx_private_club_rooms_r329.roster lr where lr.room_id=rid and lr.member_id=l.member_id and lr.active and lr.accepted))) as likes,
      exists(select 1 from kx_private_club_rooms_r329.likes l where l.post_id=m.id and l.member_id=a) as liked
     from kx_private_club_rooms_r329.posts m where m.room_id=rid and kx_private_club_rooms_r329.eligible(p_club,m.author_id) and kx_groups_r299.visible_author('club',p_club,a,m.author_id) and (m.author_id=r.owner_id or exists(select 1 from kx_private_club_rooms_r329.roster a0 where a0.room_id=rid and a0.member_id=m.author_id and a0.active and a0.accepted)) and (page_at is null or (m.created_at,m.id)<(page_at,page_id))
     order by m.created_at desc,m.id desc limit 60) x);
 end if;
 if r.archived_at is not null then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
 if p_action in ('add','revoke','archive') then
   if not owner then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   if p_action='archive' then
     update kx_private_club_rooms_r329.rooms set archived_at=clock_timestamp() where id=rid;
   else
     mid:=(p->>'memberId')::uuid;
     if p_action='add' then
       if mid is null or mid=a or not kx_private_club_rooms_r329.eligible(p_club,mid) then raise exception 'PRIVATE_ROOM_INVALID'; end if;
       if (select count(*) from kx_private_club_rooms_r329.roster z where z.room_id=rid and z.active)>=50
         and not exists(select 1 from kx_private_club_rooms_r329.roster z where z.room_id=rid and z.member_id=mid and z.active) then raise exception 'PRIVATE_ROOM_INVALID';end if;
       insert into kx_private_club_rooms_r329.roster(room_id,member_id) values(rid,mid)
       on conflict (room_id,member_id) do update set active=true,accepted=false where not kx_private_club_rooms_r329.roster.active;
     else
       update kx_private_club_rooms_r329.roster z set active=false,accepted=false where z.room_id=rid and z.member_id=mid;
     end if;
   end if;
 elsif p_action='send' then
   req:=(p->>'requestId')::uuid;body_text:=btrim(p->>'body');
   if req is null or coalesce(length(body_text),0) not between 1 and 4000 then raise exception 'PRIVATE_ROOM_INVALID';end if;
   insert into kx_private_club_rooms_r329.posts(room_id,author_id,request_id,body) values(rid,a,req,body_text)
     on conflict (room_id,author_id,request_id) do nothing returning id into pid;
   if pid is null then
     select m.id into pid from kx_private_club_rooms_r329.posts m where m.room_id=rid and m.author_id=a and m.request_id=req and m.body=body_text;
     if pid is null then raise exception 'PRIVATE_ROOM_REQUEST_CONFLICT';end if;
   end if;
   return jsonb_build_object('id',pid);
 elsif p_action in ('like','unlike') then
   pid:=(p->>'postId')::uuid;
   select * into msg from kx_private_club_rooms_r329.posts m where m.room_id=rid and m.id=pid and kx_private_club_rooms_r329.eligible(p_club,m.author_id) and kx_groups_r299.visible_author('club',p_club,a,m.author_id) and (m.author_id=r.owner_id or exists(select 1 from kx_private_club_rooms_r329.roster p0 where p0.room_id=rid and p0.member_id=m.author_id and p0.active and p0.accepted));
   if not found then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   if p_action='like' then
     insert into kx_private_club_rooms_r329.likes(post_id,member_id) values(pid,a) on conflict do nothing;
   else
     delete from kx_private_club_rooms_r329.likes l where l.post_id=pid and l.member_id=a;
   end if;
 else
   raise exception 'PRIVATE_ROOM_INVALID';
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.app_kx_club_private_rooms_r329(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_club_private_rooms_r329(uuid,text,jsonb) to authenticated;
commit;

