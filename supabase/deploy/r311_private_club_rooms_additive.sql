begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
-- Local proposal only. Requires existing R299 club opt-in resolver; never changes it.
create schema kx_private_club_rooms_r311;
revoke all on schema kx_private_club_rooms_r311 from public,anon,authenticated,service_role;
create table kx_private_club_rooms_r311.rooms(
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubes(id),
 owner_id uuid not null references auth.users(id), title text not null check(length(btrim(title)) between 1 and 90),
 create_request uuid not null, archived_at timestamptz, created_at timestamptz not null default now(),
 unique(club_id,owner_id,create_request));
create table kx_private_club_rooms_r311.roster(
 room_id uuid not null references kx_private_club_rooms_r311.rooms(id),
 member_id uuid not null references auth.users(id), active boolean not null default true,
 primary key(room_id,member_id));
create table kx_private_club_rooms_r311.posts(
 id uuid primary key default gen_random_uuid(),room_id uuid not null references kx_private_club_rooms_r311.rooms(id),
 author_id uuid not null references auth.users(id), request_id uuid not null,
 body text not null check(length(btrim(body)) between 1 and 4000),created_at timestamptz not null default clock_timestamp(),
 unique(room_id,author_id,request_id));
create index kx_r311_posts_history on kx_private_club_rooms_r311.posts(room_id,created_at desc,id desc);
create table kx_private_club_rooms_r311.likes(
 post_id uuid not null references kx_private_club_rooms_r311.posts(id), member_id uuid not null references auth.users(id),
 primary key(post_id,member_id));
alter table kx_private_club_rooms_r311.rooms enable row level security;
alter table kx_private_club_rooms_r311.roster enable row level security;
alter table kx_private_club_rooms_r311.posts enable row level security;
alter table kx_private_club_rooms_r311.likes enable row level security;
revoke all on all tables in schema kx_private_club_rooms_r311 from public,anon,authenticated,service_role;

create function public.app_kx_club_private_rooms_r311(p_club uuid,p_action text,p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a uuid:=auth.uid(); rid uuid; req uuid; mid uuid; pid uuid;
 members uuid[]; nm text; body_text text; r kx_private_club_rooms_r311.rooms; msg kx_private_club_rooms_r311.posts;
 staff boolean; owner boolean; results jsonb; page_at timestamptz; page_id uuid;
begin
 if a is null or jsonb_typeof(p) is distinct from 'object' or not exists(
   select 1 from kx_groups_r299.scopes s where s.kind='club' and s.id=p_club and s.enabled
 ) or not kx_groups_r299.club_eligible(p_club,a) then
   raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';
 end if;
 staff:=exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=a and m.activo and m.rol in ('direccion','secretaria'));
 if p_action='list' then
   select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into results from (
    select g.id,g.title,g.archived_at,(g.owner_id=a and staff) as can_manage
    from kx_private_club_rooms_r311.rooms g where g.club_id=p_club and
      ((g.owner_id=a and staff) or exists(select 1 from kx_private_club_rooms_r311.roster r0
        where r0.room_id=g.id and r0.member_id=a and r0.active))
    order by g.id limit 100) x;
   return jsonb_build_object('rooms',results,'can_create',staff);
 end if;
 if p_action='create' then
   if not staff then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   nm:=btrim(p->>'title');req:=(p->>'requestId')::uuid;
   if jsonb_typeof(p->'memberIds') is distinct from 'array' or req is null or coalesce(length(nm),0) not between 1 and 90 then raise exception 'PRIVATE_ROOM_INVALID';end if;
   if jsonb_array_length(p->'memberIds') not between 1 and 50 then raise exception 'PRIVATE_ROOM_INVALID';end if;
   select array_agg(distinct v::uuid order by v::uuid) into members from jsonb_array_elements_text(p->'memberIds') v;
   if cardinality(members)<>jsonb_array_length(p->'memberIds') or exists(
      select 1 from unnest(members) u where u is null or u=a or not kx_groups_r299.club_eligible(p_club,u)
   ) then raise exception 'PRIVATE_ROOM_INVALID';end if;
   insert into kx_private_club_rooms_r311.rooms(club_id,owner_id,title,create_request)
     values(p_club,a,nm,req) on conflict (club_id,owner_id,create_request) do nothing returning id into rid;
   if rid is null then
     select q.id into rid from kx_private_club_rooms_r311.rooms q where q.club_id=p_club and q.owner_id=a and q.create_request=req
       and q.title=nm and members=(select array_agg(z.member_id order by z.member_id) from kx_private_club_rooms_r311.roster z where z.room_id=q.id and z.active);
     if rid is null then raise exception 'PRIVATE_ROOM_REQUEST_CONFLICT';end if;
   else
     insert into kx_private_club_rooms_r311.roster(room_id,member_id) select rid,unnest(members);
   end if;
   return jsonb_build_object('id',rid);
 end if;
 rid:=(p->>'roomId')::uuid;
 select g.* into r from kx_private_club_rooms_r311.rooms g where g.id=rid and g.club_id=p_club
 and ((g.owner_id=a and staff) or exists(select 1 from kx_private_club_rooms_r311.roster z where z.room_id=g.id and z.member_id=a and z.active))
 for update;
 if not found then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
 owner:=r.owner_id=a and staff;
 if p_action='roster' then
   if not owner then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   return (select coalesce(jsonb_agg(jsonb_build_object('id',z.member_id,'active',z.active and kx_groups_r299.club_eligible(p_club,z.member_id))), '[]') from kx_private_club_rooms_r311.roster z where z.room_id=rid);
 elsif p_action='history' then
   page_at:=(p->>'beforeAt')::timestamptz;page_id:=(p->>'beforeId')::uuid;
   if (page_at is null)<>(page_id is null) then raise exception 'PRIVATE_ROOM_INVALID';end if;
   return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc),'[]') from (
     select m.id,m.body,m.author_id,m.created_at,
      (select count(*) from kx_private_club_rooms_r311.likes l where l.post_id=m.id) as likes,
      exists(select 1 from kx_private_club_rooms_r311.likes l where l.post_id=m.id and l.member_id=a) as liked
     from kx_private_club_rooms_r311.posts m where m.room_id=rid and (page_at is null or (m.created_at,m.id)<(page_at,page_id))
     order by m.created_at desc,m.id desc limit 60) x);
 end if;
 if r.archived_at is not null then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
 if p_action in ('add','revoke','archive') then
   if not owner then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   if p_action='archive' then
     update kx_private_club_rooms_r311.rooms set archived_at=clock_timestamp() where id=rid;
   else
     mid:=(p->>'memberId')::uuid;
     if p_action='add' then
       if mid is null or mid=a or not kx_groups_r299.club_eligible(p_club,mid) then raise exception 'PRIVATE_ROOM_INVALID'; end if;
       if (select count(*) from kx_private_club_rooms_r311.roster z where z.room_id=rid and z.active)>=50
         and not exists(select 1 from kx_private_club_rooms_r311.roster z where z.room_id=rid and z.member_id=mid and z.active) then raise exception 'PRIVATE_ROOM_INVALID';end if;
       insert into kx_private_club_rooms_r311.roster(room_id,member_id) values(rid,mid)
       on conflict (room_id,member_id) do update set active=true;
     else
       update kx_private_club_rooms_r311.roster z set active=false where z.room_id=rid and z.member_id=mid;
     end if;
   end if;
 elsif p_action='send' then
   req:=(p->>'requestId')::uuid;body_text:=btrim(p->>'body');
   if req is null or coalesce(length(body_text),0) not between 1 and 4000 then raise exception 'PRIVATE_ROOM_INVALID';end if;
   insert into kx_private_club_rooms_r311.posts(room_id,author_id,request_id,body) values(rid,a,req,body_text)
     on conflict (room_id,author_id,request_id) do nothing returning id into pid;
   if pid is null then
     select m.id into pid from kx_private_club_rooms_r311.posts m where m.room_id=rid and m.author_id=a and m.request_id=req and m.body=body_text;
     if pid is null then raise exception 'PRIVATE_ROOM_REQUEST_CONFLICT';end if;
   end if;
   return jsonb_build_object('id',pid);
 elsif p_action in ('like','unlike') then
   pid:=(p->>'postId')::uuid;
   select * into msg from kx_private_club_rooms_r311.posts m where m.room_id=rid and m.id=pid;
   if not found then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
   if p_action='like' then
     insert into kx_private_club_rooms_r311.likes(post_id,member_id) values(pid,a) on conflict do nothing;
   else
     delete from kx_private_club_rooms_r311.likes l where l.post_id=pid and l.member_id=a;
   end if;
 else
   raise exception 'PRIVATE_ROOM_INVALID';
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.app_kx_club_private_rooms_r311(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_club_private_rooms_r311(uuid,text,jsonb) to authenticated;
create function public.app_kx_club_private_candidates_r311(p_club uuid,p_query text default '')
returns table(id uuid,name text,role text) language plpgsql stable security definer set search_path='' as $$
declare a uuid:=auth.uid(); search text:=lower(btrim(coalesce(p_query,'')));
begin
 if length(search)>80 or a is null or not exists(select 1 from kx_groups_r299.scopes s where s.kind='club' and s.id=p_club and s.enabled)
 or not kx_groups_r299.club_eligible(p_club,a)
 or not exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=a and m.activo and m.rol in ('direccion','secretaria'))
 then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
 return query select p.id, left(k.display_name,100), k.primary_role
 from public.perfiles p
 cross join lateral (
  select coalesce(nullif(btrim(concat_ws(' ',p.nombre,p.apellidos)),''),'Miembro') as display_name,
  (select m.rol::text from public.miembros_club m where m.club_id=p_club and m.perfil_id=p.id and m.activo 
  order by case m.rol::text when 'direccion' then 0 when 'secretaria' then 1 when 'alumno' then 2 else 3 end,m.rol::text limit 1) as primary_role
 ) k where p.id<>a and k.primary_role is not null and strpos(lower(k.display_name),search)>0
 and kx_groups_r299.club_eligible(p_club,p.id)
 order by lower(k.display_name),p.id limit 50;
end $$;
revoke all on function public.app_kx_club_private_candidates_r311(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_club_private_candidates_r311(uuid,text) to authenticated;
commit;
