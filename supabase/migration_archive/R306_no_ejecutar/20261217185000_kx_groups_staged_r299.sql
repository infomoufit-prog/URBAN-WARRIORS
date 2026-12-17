begin;

-- R299 staging only. No clients or server roles can execute this command after migration.
-- Owner-only feature enrollment plus a separate narrow runtime grant are deliberate release decisions.
create schema kx_groups_r299;
revoke all on schema kx_groups_r299 from public, anon, authenticated, service_role;

create table kx_groups_r299.scopes (
  kind text not null check (kind in ('club','federation','event','brand')),
  id uuid not null,
  enabled boolean not null default false,
  primary key (kind,id)
);
create table kx_groups_r299.rooms (
  id uuid primary key default gen_random_uuid(),
  scope_kind text not null,
  scope_id uuid not null,
  kind text not null check (kind in ('notices','group')),
  audience text not null check (audience in ('scope','invited')),
  name text not null check (char_length(btrim(name)) between 1 and 90),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  foreign key (scope_kind,scope_id) references kx_groups_r299.scopes(kind,id) on delete cascade
);
create unique index kx_groups_one_notices_r299 on kx_groups_r299.rooms(scope_kind,scope_id) where kind='notices';
create table kx_groups_r299.members (
  room_id uuid not null references kx_groups_r299.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (room_id,user_id)
);
create table kx_groups_r299.messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references kx_groups_r299.rooms(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  request_id uuid not null,
  body text not null check (char_length(body) between 1 and 4000),
  reply_to uuid,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  pinned_at timestamptz,
  removed_at timestamptz,
  unique (room_id,id),
  unique (room_id,author_id,request_id),
  foreign key (room_id,reply_to) references kx_groups_r299.messages(room_id,id)
);
create index kx_groups_history_r299 on kx_groups_r299.messages(room_id, created_at desc, id desc);
create table kx_groups_r299.likes (
  message_id uuid not null references kx_groups_r299.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (message_id,user_id)
);
create table kx_groups_r299.reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references kx_groups_r299.messages(id) on delete cascade,
  reporter_id uuid references auth.users(id) on delete set null,
  reason text not null check (reason in ('acoso','amenaza','menores','privacidad','spam','otro')),
  detail text not null check (char_length(detail)<=1000),
  evidence text not null,
  created_at timestamptz not null default now(),
  unique (message_id,reporter_id)
);
create table kx_groups_r299.blocks (
  scope_kind text not null,
  scope_id uuid not null,
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  check (blocker_id<>blocked_id),
  primary key (scope_kind,scope_id,blocker_id,blocked_id),
  foreign key (scope_kind,scope_id) references kx_groups_r299.scopes(kind,id) on delete cascade
);
create table kx_groups_r299.mutes (
  room_id uuid not null references kx_groups_r299.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (room_id,user_id)
);

revoke all on all tables in schema kx_groups_r299 from public, anon, authenticated, service_role;
alter table kx_groups_r299.scopes enable row level security;
alter table kx_groups_r299.rooms enable row level security;
alter table kx_groups_r299.members enable row level security;
alter table kx_groups_r299.messages enable row level security;
alter table kx_groups_r299.likes enable row level security;
alter table kx_groups_r299.reports enable row level security;
alter table kx_groups_r299.blocks enable row level security;
alter table kx_groups_r299.mutes enable row level security;

-- Uses canonical active club membership on every call, not selected role/client claims.
-- Under 18 and unknown ages remain closed pending a dedicated verified guardian policy.
create function kx_groups_r299.club_eligible(p_club uuid,p_user uuid)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select 1 from public.miembros_club m
    join public.clubes c on c.id=m.club_id and c.activo
    join public.kombax_account_private_r117 a on a.perfil_id=m.perfil_id
    where m.club_id=p_club and m.perfil_id=p_user and m.activo
      and a.fecha_nacimiento <= (current_date-interval '18 years')::date
  )
$$;

create function kx_groups_r299.visible_author(p_kind text,p_scope uuid,p_viewer uuid,p_author uuid)
returns boolean language sql stable set search_path='' as $$
  select p_author is not null and not exists (
    select 1 from kx_groups_r299.blocks b
    where b.scope_kind=p_kind and b.scope_id=p_scope and
      ((b.blocker_id=p_viewer and b.blocked_id=p_author)
       or (b.blocker_id=p_author and b.blocked_id=p_viewer))
  )
$$;

revoke all on all functions in schema kx_groups_r299 from public, anon, authenticated, service_role;

create function public.app_kx_group_command_r299(p_action text,p_params jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  k text;
  sid uuid;
  rid uuid;
  mid uuid;
  other_user uuid;
  parent_id uuid;
  req uuid;
  room kx_groups_r299.rooms;
  msg kx_groups_r299.messages;
  manager boolean;
  can_post boolean;
  v text;
  response jsonb;
  page_anchor timestamptz;
  page_id uuid;
begin
  if actor is null or jsonb_typeof(p_params) is distinct from 'object' then
    raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501';
  end if;
  k:=p_params->>'scopeKind';
  sid:=(p_params->>'scopeId')::uuid;
  -- Future collections may use the same schema; never alias those to a club.
  if k is distinct from 'club' or not exists(
     select 1 from kx_groups_r299.scopes s where s.kind=k and s.id=sid and s.enabled
  ) or not kx_groups_r299.club_eligible(sid,actor) then
    raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501';
  end if;
  -- Do not use tiene_rol_club: the generic helper includes a temporary Owner support bypass.
  manager:=exists(select 1 from public.miembros_club m
    where m.club_id=sid and m.perfil_id=actor and m.activo and m.rol in ('direccion','secretaria'));


  if p_action='rooms' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.kind desc,r.name,r.id),'[]'::jsonb) into response
    from (
      select g.id,g.name,g.kind,g.audience,g.archived_at,
        (manager or g.kind='group') and g.archived_at is null as can_post,
        exists(select 1 from kx_groups_r299.mutes z where z.room_id=g.id and z.user_id=actor) as muted
      from kx_groups_r299.rooms g
      where g.scope_kind=k and g.scope_id=sid and
        (g.audience='scope' or manager or exists(
          select 1 from kx_groups_r299.members n where n.room_id=g.id and n.user_id=actor))
      order by g.kind desc,g.name,g.id limit 100
    ) r;
    return jsonb_build_object('rooms',response,'canManage',manager);
  end if;

  if p_action='create' then
    if not manager then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
    insert into kx_groups_r299.rooms(scope_kind,scope_id,kind,audience,name,created_by)
    values(k,sid,p_params->>'kind',case when p_params->>'kind'='notices' then 'scope' else coalesce(p_params->>'audience','invited') end,
      btrim(p_params->>'name'),actor)
    returning id into rid;
    return jsonb_build_object('id',rid);
  end if;

  rid:=(p_params->>'roomId')::uuid;
  select g.* into room from kx_groups_r299.rooms g
    where g.id=rid and g.scope_kind=k and g.scope_id=sid and
      (g.audience='scope' or manager or exists(
        select 1 from kx_groups_r299.members n where n.room_id=g.id and n.user_id=actor));
  if not found then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
  -- Serialize writes per room and re-read state to avoid posting after concurrent archival.
  if p_action<>'history' then
    select g.* into room from kx_groups_r299.rooms g where g.id=rid for update;
    if not found or not (room.audience='scope' or manager or exists (
      select 1 from kx_groups_r299.members n where n.room_id=rid and n.user_id=actor
    )) then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
  end if;
  can_post:=room.archived_at is null and (manager or room.kind='group');

  if p_action='history' then
    -- Cursor includes both timestamp and id; ties cannot skip a same-transaction message.
    page_anchor:=(p_params->>'beforeAt')::timestamptz;
    page_id:=(p_params->>'beforeId')::uuid;
    if (page_anchor is null)<>(page_id is null) then raise exception 'GROUPS_CURSOR_INVALID'; end if;
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc),'[]'::jsonb) into response
    from (
      select m.id,m.body,m.created_at,m.edited_at,m.pinned_at,m.author_id,m.author_id=actor as mine,
        left(coalesce(nullif(btrim(concat_ws(' ',p.nombre,p.apellidos)),''),'Miembro'),100) as author,
        case when q.id is not null and q.removed_at is null
          and kx_groups_r299.visible_author(k,sid,actor,q.author_id) then q.id end as reply_to,
        exists(select 1 from kx_groups_r299.likes l where l.message_id=m.id and l.user_id=actor) as liked,
        (select count(*) from kx_groups_r299.likes l where l.message_id=m.id
          and kx_groups_r299.visible_author(k,sid,actor,l.user_id)) as likes
      from kx_groups_r299.messages m
      left join public.perfiles p on p.id=m.author_id
      left join kx_groups_r299.messages q on q.room_id=rid and q.id=m.reply_to
      where m.room_id=rid and m.removed_at is null and kx_groups_r299.visible_author(k,sid,actor,m.author_id)
        and (page_anchor is null or (m.created_at,m.id)<(page_anchor,page_id))
      order by m.created_at desc,m.id desc limit 60
    ) x;
    return jsonb_build_object('messages',response,'canPost',can_post);
  end if;

  if p_action in ('mute','unmute') then
    if p_action='mute' then
      insert into kx_groups_r299.mutes(room_id,user_id) values(rid,actor) on conflict do nothing;
    else delete from kx_groups_r299.mutes z where z.room_id=rid and z.user_id=actor;
    end if;
  elsif p_action in ('archive','invite','remove_member') then
    if not manager then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
    if p_action='archive' then
      update kx_groups_r299.rooms g set archived_at=coalesce(archived_at,now()) where g.id=rid;
    else
      if room.audience<>'invited' or room.archived_at is not null then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
      other_user:=(p_params->>'memberId')::uuid;
      if p_action='invite' then
        if not kx_groups_r299.club_eligible(sid,other_user) then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
        insert into kx_groups_r299.members(room_id,user_id) values(rid,other_user) on conflict do nothing;
      else delete from kx_groups_r299.members n where n.room_id=rid and n.user_id=other_user;
      end if;
    end if;
  elsif p_action='send' then
    if not can_post then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
    parent_id:=(p_params->>'replyTo')::uuid;
    req:=(p_params->>'requestId')::uuid;
    v:=btrim(p_params->>'body');
    if req is null or coalesce(char_length(v),0) not between 1 and 4000 then raise exception 'GROUPS_MESSAGE_INVALID'; end if;
    if parent_id is not null and not exists(
      select 1 from kx_groups_r299.messages m where m.room_id=rid and m.id=parent_id and m.removed_at is null
        and kx_groups_r299.visible_author(k,sid,actor,m.author_id)
    ) then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
    insert into kx_groups_r299.messages(room_id,author_id,request_id,body,reply_to)
      values(rid,actor,req,v,parent_id) on conflict (room_id,author_id,request_id) do nothing returning id into mid;
    if mid is null then
      select m.id into mid from kx_groups_r299.messages m
      where m.room_id=rid and m.author_id=actor and m.request_id=req
        and m.body=v and m.reply_to is not distinct from parent_id and m.removed_at is null;
      if not found then raise exception 'GROUPS_REQUEST_CONFLICT'; end if;
    end if;
    return jsonb_build_object('id',mid);
  elsif p_action='unblock' then
    other_user:=(p_params->>'memberId')::uuid;
    delete from kx_groups_r299.blocks b where b.scope_kind=k and b.scope_id=sid and b.blocker_id=actor and b.blocked_id=other_user;
  elsif p_action in ('like','unlike','report','block','edit','remove','pin','unpin') then
    mid:=(p_params->>'messageId')::uuid;
    select m.* into msg from kx_groups_r299.messages m
      where m.room_id=rid and m.id=mid and m.removed_at is null
        and kx_groups_r299.visible_author(k,sid,actor,m.author_id) for update;
    if not found then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
    if p_action in ('pin','unpin') then
      if not manager or room.archived_at is not null then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
      update kx_groups_r299.messages m set pinned_at=case when p_action='pin' then now() else null end where m.id=mid;
    elsif p_action in ('edit','remove') then
      if (p_action='edit' and (not can_post or msg.author_id<>actor))
        or (p_action='remove' and not manager and msg.author_id<>actor) then
        raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501';
      end if;
      if p_action='edit' then
        v:=btrim(p_params->>'body');
        if coalesce(char_length(v),0) not between 1 and 4000 then raise exception 'GROUPS_MESSAGE_INVALID'; end if;
        update kx_groups_r299.messages m set body=v,edited_at=now() where m.id=mid;
      else
        update kx_groups_r299.messages m set body='-',removed_at=now(),pinned_at=null where m.id=mid;
      end if;
    elsif p_action in ('like','unlike') then
      if room.archived_at is not null or (p_action='like' and msg.author_id=actor) then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
      if p_action='like' then
        insert into kx_groups_r299.likes(message_id,user_id) values(mid,actor) on conflict do nothing;
      else delete from kx_groups_r299.likes l where l.message_id=mid and l.user_id=actor;
      end if;
    else
      if msg.author_id=actor then raise exception 'GROUPS_NOT_AVAILABLE' using errcode='42501'; end if;
      if p_action='block' then
        insert into kx_groups_r299.blocks(scope_kind,scope_id,blocker_id,blocked_id)
        values(k,sid,actor,msg.author_id) on conflict do nothing;
      else
        insert into kx_groups_r299.reports(message_id,reporter_id,reason,detail,evidence)
        values(mid,actor,p_params->>'reason',coalesce(btrim(p_params->>'detail'),''),msg.body)
        on conflict (message_id,reporter_id) do nothing;
      end if;
    end if;
  else
    raise exception 'GROUPS_ACTION_INVALID';
  end if;

  return jsonb_build_object('ok',true);
end
$$;

revoke all on function public.app_kx_group_command_r299(text,jsonb) from public, anon, authenticated, service_role;
comment on function public.app_kx_group_command_r299(text,jsonb) is
  'Staged local-only RPC: no client grant. No push, uploads, private cards, or external sharing.';
commit;

