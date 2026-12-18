-- STAGED: isolate from production and all existing chats. No rooms or events enabled here.
begin;
set local lock_timeout='3s';
create schema kx_event_work_r321;
revoke all on schema kx_event_work_r321 from public,anon,authenticated,service_role;

create table kx_event_work_r321.enabled_events(
 event_id uuid primary key references public.kombax_eventos_publicos(id),enabled boolean not null default false);
create table kx_event_work_r321.rooms(
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.kombax_eventos_publicos(id),
 kind text not null check(kind in ('organization','competitors','team','collections')),
 title text not null check(char_length(btrim(title)) between 2 and 72), created_at timestamptz not null default now(), archived boolean not null default false);
create index on kx_event_work_r321.rooms(event_id,created_at,id);
create table kx_event_work_r321.members(
 room_id uuid not null references kx_event_work_r321.rooms(id), actor uuid not null,
 active boolean not null default true, accepted boolean not null default false,
 registration_id uuid, registration_version text,
 primary key(room_id,actor), check((registration_id is null)=(registration_version is null)));
create index on kx_event_work_r321.members(actor,room_id) where active;
create table kx_event_work_r321.posts(
 id uuid primary key default gen_random_uuid(), room_id uuid not null references kx_event_work_r321.rooms(id),
 actor uuid not null, request_id uuid not null, body text not null check(char_length(body)<=2000),
 media_id uuid unique, mime text, size_bytes integer, created_at timestamptz not null default clock_timestamp(),
 unique(room_id,actor,request_id),
 check((media_id is null and mime is null and size_bytes is null and char_length(btrim(body))>0)
 or (media_id is not null and mime is not null and size_bytes is not null and
 ((mime in ('image/jpeg','image/png','image/webp') and size_bytes between 1 and 2097152)
 or (mime in ('video/mp4','video/webm') and size_bytes between 1 and 6291456)))));
create index on kx_event_work_r321.posts(room_id,created_at desc,id desc);

alter table kx_event_work_r321.enabled_events enable row level security;
alter table kx_event_work_r321.rooms enable row level security;
alter table kx_event_work_r321.members enable row level security;
alter table kx_event_work_r321.posts enable row level security;
revoke all on all tables in schema kx_event_work_r321 from public,anon,authenticated,service_role;

create function kx_event_work_r321.adult(a uuid) returns boolean language sql stable set search_path='' as $$
 select a is not null and exists(select 1 from public.kombax_account_private_r117 g
 where g.perfil_id=a and g.fecha_nacimiento<=(current_date-interval '18 years')::date);
$$;
create function kx_event_work_r321.event_open(e uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.kombax_eventos_publicos v join kx_event_work_r321.enabled_events f on f.event_id=v.id and f.enabled
 where v.id=e and v.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso'));
$$;
create function kx_event_work_r321.event_owner(e uuid,a uuid) returns boolean language sql stable set search_path='' as $$
 select kx_event_work_r321.adult(a) and kx_event_work_r321.event_open(e)
 and exists(select 1 from public.kombax_eventos_publicos v where v.id=e and v.creado_por=a);
$$;
create function kx_event_work_r321.invited(r uuid,a uuid) returns boolean language sql stable set search_path='' as $$
 select kx_event_work_r321.adult(a) and exists(
 select 1 from kx_event_work_r321.rooms v join kx_event_work_r321.members m on m.room_id=v.id
 where v.id=r and m.actor=a and m.active and not v.archived and kx_event_work_r321.event_open(v.event_id)
 and (v.kind<>'competitors' or exists(select 1 from kx_event_chat_r315.registration(v.event_id,a) q
 where q.registration_id=m.registration_id and q.registration_version=m.registration_version)));
$$;
create function kx_event_work_r321.can_read(r uuid,a uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from kx_event_work_r321.rooms v where v.id=r and not v.archived
 and (kx_event_work_r321.event_owner(v.event_id,a) or
 (kx_event_work_r321.invited(r,a) and exists(select 1 from kx_event_work_r321.members m where m.room_id=r and m.actor=a and m.accepted))));
$$;
-- Helper lives in a non-exposed schema; only the narrow public RPC invokes it.
create function kx_event_work_r321.dispatch(e uuid,r uuid,op text,p jsonb,a uuid) returns jsonb language plpgsql set search_path='' as $$
declare v kx_event_work_r321.rooms; target uuid; req uuid; rid uuid; ver text; txt text; result jsonb;
begin
 if not kx_event_work_r321.adult(a) or not kx_event_work_r321.event_open(e) or jsonb_typeof(p) is distinct from 'object' then
 raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';end if;
 if op='rooms' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]'::jsonb) into result from
  (select w.id,w.kind,w.title,w.created_at,kx_event_work_r321.can_read(w.id,a) as accepted
   from kx_event_work_r321.rooms w where w.event_id=e and not w.archived
   and (kx_event_work_r321.event_owner(e,a) or kx_event_work_r321.invited(w.id,a)) order by w.created_at,w.id limit 50) x;
  return jsonb_build_object('manager',kx_event_work_r321.event_owner(e,a),'rooms',result);
 end if;
 if op='create' then
  if not kx_event_work_r321.event_owner(e,a) then raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';end if;
  perform pg_advisory_xact_lock(hashtextextended(e::text,321));
  if (select count(*) from kx_event_work_r321.rooms where event_id=e)>=50 then raise exception 'ROOM_LIMIT';end if;
  insert into kx_event_work_r321.rooms(event_id,kind,title) values(e,p->>'kind',btrim(p->>'title')) returning * into v;
  return jsonb_build_object('id',v.id);
 end if;
 select * into v from kx_event_work_r321.rooms w where w.event_id=e and w.id=r and not w.archived for update;
 if not found then raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';end if;
 if op in ('invite','revoke','archive') then
  if not kx_event_work_r321.event_owner(e,a) then raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';end if;
  if op='archive' then update kx_event_work_r321.rooms set archived=true where id=r;
  else
   target:=(p->>'actor')::uuid;
   if op='revoke' then update kx_event_work_r321.members set active=false,accepted=false where room_id=r and actor=target;
   else
    if not kx_event_work_r321.adult(target) or target=a then raise exception 'MEMBER_UNAVAILABLE';end if;
    if v.kind='competitors' then
     select registration_id,registration_version into rid,ver from kx_event_chat_r315.registration(e,target);
     if rid is null then raise exception 'MEMBER_UNAVAILABLE';end if;
    end if;
    insert into kx_event_work_r321.members(room_id,actor,registration_id,registration_version) values(r,target,rid,ver)
    on conflict(room_id,actor) do update set active=true,accepted=false,registration_id=excluded.registration_id,registration_version=excluded.registration_version
    where not kx_event_work_r321.members.active or kx_event_work_r321.members.registration_version is distinct from excluded.registration_version;
   end if;
  end if;
  return jsonb_build_object('ok',true);
 end if;
 if op='accept' then
  if not kx_event_work_r321.invited(r,a) or p->>'notice' is distinct from 'event-work-v1' then raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';end if;
  update kx_event_work_r321.members set accepted=true where room_id=r and actor=a and active;
  return jsonb_build_object('ok',true);
 end if;
 if not kx_event_work_r321.can_read(r,a) then raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';end if;
 if op='history' then
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]'::jsonb) from
  (select z.id,z.body,z.media_id,z.mime,z.size_bytes,z.created_at,z.actor=a as mine from kx_event_work_r321.posts z
   where z.room_id=r and kx_event_work_r321.can_read(r,z.actor) order by z.created_at desc,z.id desc limit 60) x);
 end if;
 if op='send' then
  req:=(p->>'requestId')::uuid;txt:=btrim(p->>'body');
  if req is null or coalesce(char_length(txt),0) not between 1 and 2000 then raise exception 'MESSAGE_INVALID';end if;
  insert into kx_event_work_r321.posts(room_id,actor,request_id,body) values(r,a,req,txt) on conflict(room_id,actor,request_id) do nothing;
  select jsonb_build_object('id',id) into result from kx_event_work_r321.posts where room_id=r and actor=a and request_id=req and body=txt and media_id is null;
  if result is null then raise exception 'MESSAGE_CONFLICT';end if;return result;
 end if;
 raise exception 'EVENT_WORK_OPERATION_INVALID';
end $$;
revoke all on all functions in schema kx_event_work_r321 from public,anon,authenticated,service_role;

create function public.app_kx_event_work_r321(p_event uuid,p_room uuid,p_action text,p jsonb default '{}'::jsonb) returns jsonb
language sql security definer set search_path='' as $$
 select kx_event_work_r321.dispatch(p_event,p_room,p_action,p,auth.uid());
$$;
revoke all on function public.app_kx_event_work_r321(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_work_r321(uuid,uuid,text,jsonb) to authenticated;

-- Only trusted upload/download transport may call this entry point after verifying the actor's session.
-- This migration does not create/open a Storage bucket or publish a media endpoint.
create function public.app_kx_event_media_r321(e uuid,r uuid,a uuid,op text,i uuid,q uuid,m text,n integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare k text;
begin
 select kind into k from kx_event_work_r321.rooms where event_id=e and id=r and not archived for update;
 if not found or not kx_event_work_r321.can_read(r,a) then return false;end if;
 if op='read' then return exists(select 1 from kx_event_work_r321.posts z where z.room_id=r and z.media_id=i and kx_event_work_r321.can_read(r,z.actor));end if;
 if k='collections' then return false;end if;
 if op='mayUpload' then return true;end if;
 if op='commit' and i is not null and q is not null then
  if (select count(*) from kx_event_work_r321.posts where room_id=r and actor=a and media_id is not null and created_at>now()-interval '1 hour')>=12 then return false;end if;
  insert into kx_event_work_r321.posts(room_id,actor,request_id,body,media_id,mime,size_bytes) values(r,a,q,'',i,m,n) on conflict(room_id,actor,request_id) do nothing;
  return exists(select 1 from kx_event_work_r321.posts where room_id=r and actor=a and request_id=q and media_id=i and mime=m and size_bytes=n);
 end if;
 return false;
end $$;
revoke all on function public.app_kx_event_media_r321(uuid,uuid,uuid,text,uuid,uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_media_r321(uuid,uuid,uuid,text,uuid,uuid,text,integer) to service_role;
commit;
