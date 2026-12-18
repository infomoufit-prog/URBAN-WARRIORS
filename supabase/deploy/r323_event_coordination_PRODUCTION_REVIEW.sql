-- PRODUCTION DELTA FOR REVIEW ONLY. This does not enable Events or change R307.
-- Do not apply this and the individual R312-R323 files to the same database.
begin;
set local lock_timeout='3s';
set local statement_timeout='55s';
do $$ begin
  if to_regclass('public.kombax_evento_participantes_publicos') is null
    or to_regclass('public.kombax_eventos_publicos') is null
    or to_regprocedure('public.app_kx_event_workspace_r323(uuid,uuid,text,jsonb)') is not null
    or to_regnamespace('kx_event_work_r321') is not null
    or to_regnamespace('kx_event_invite_r322') is not null then
    raise exception 'R323 baseline mismatch: use the reviewed production ledger';
  end if;
end $$;
-- qa/event-gate-r312/STAGED_event_participant_gate_r312.sql

-- Isolated permission proof. No message routes and no event enrollments inserted.
create schema kx_event_participant_gate_r312;
revoke all on schema kx_event_participant_gate_r312 from public,anon,authenticated,service_role;
create table kx_event_participant_gate_r312.enabled_events(
 event_id uuid primary key references public.kombax_eventos_publicos(id),
 enabled boolean not null default false
);
alter table kx_event_participant_gate_r312.enabled_events enable row level security;
revoke all on kx_event_participant_gate_r312.enabled_events from public,anon,authenticated,service_role;

create function public.app_kx_event_participant_available_r312(p_event uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists (
   select 1
   from kx_event_participant_gate_r312.enabled_events x
   join public.kombax_eventos_publicos e on e.id=x.event_id
   join public.kombax_evento_participantes_publicos p on p.evento_id=e.id
   join public.kombax_social_perfiles sp on sp.id=p.competidor_social_profile_id
   join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id
   join public.kombax_account_private_r117 a on a.perfil_id=d.perfil_id
   where x.event_id=p_event and x.enabled
     and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso')
     and p.origen='kombax' and p.estado_inscripcion='aceptada'
     and sp.sujeto_tipo='perfil_directo' and sp.estado='activo'
     and d.tipo='competidor' and d.estado='activo' and d.perfil_id=auth.uid()
     and a.fecha_nacimiento <= (current_date-interval '18 years')::date
 );
$$;
revoke all on function public.app_kx_event_participant_available_r312(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_participant_available_r312(uuid) to authenticated;


-- supabase/deploy/r315_event_participant_chat_STAGED.sql
-- STAGED, depends on reviewed R312. R315 is an independent replacement candidate for the unapplied R314 proposal. No existing object is modified.

create schema kx_event_chat_r315;
revoke all on schema kx_event_chat_r315 from public,anon,authenticated,service_role;
create table kx_event_chat_r315.enabled_events(event_id uuid primary key references public.kombax_eventos_publicos(id),enabled boolean not null default false);
alter table kx_event_chat_r315.enabled_events enable row level security;
create table kx_event_chat_r315.consents(event_id uuid not null references public.kombax_eventos_publicos(id),actor uuid not null,registration_id uuid not null references public.kombax_evento_participantes_publicos(id),registration_version text not null,active boolean not null default false,accepted_at timestamptz not null default now(),primary key(event_id,actor,registration_id,registration_version));
create table kx_event_chat_r315.messages(id uuid primary key default gen_random_uuid(),event_id uuid not null,actor uuid not null,registration_id uuid not null,registration_version text not null,request_id uuid not null,body text not null check(length(btrim(body)) between 1 and 2000),created_at timestamptz not null default clock_timestamp(),unique(event_id,actor,request_id),foreign key(event_id,actor,registration_id,registration_version) references kx_event_chat_r315.consents(event_id,actor,registration_id,registration_version));
create index kx_event_chat_r315_history on kx_event_chat_r315.messages(event_id,created_at desc,id desc);
alter table kx_event_chat_r315.consents enable row level security;alter table kx_event_chat_r315.messages enable row level security;
revoke all on all tables in schema kx_event_chat_r315 from public,anon,authenticated,service_role;
-- One unambiguous canonical registration per event; no inference from name, email or presenter.
create function kx_event_chat_r315.registration(e uuid,a uuid) returns table(registration_id uuid,registration_version text) language sql stable set search_path='' as $$
 select (array_agg(p.id))[1],(array_agg(extract(epoch from p.actualizado_en)::text||':'||extract(epoch from v.actualizado_en)::text))[1] from public.kombax_evento_participantes_publicos p
 join public.kombax_social_perfiles sp on sp.id=p.competidor_social_profile_id join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id
 join public.kombax_account_private_r117 g on g.perfil_id=d.perfil_id
 join public.kombax_eventos_publicos v on v.id=p.evento_id join kx_event_participant_gate_r312.enabled_events x on x.event_id=v.id and x.enabled
 where p.evento_id=e and d.perfil_id=a and p.origen='kombax' and p.estado_inscripcion='aceptada' and sp.sujeto_tipo='perfil_directo' and sp.estado='activo' and d.tipo='competidor' and d.estado='activo'
 and exists(select 1 from kx_event_chat_r315.enabled_events y where y.event_id=e and y.enabled) and p.actualizado_en is not null and v.actualizado_en is not null and g.fecha_nacimiento<=(current_date-interval '18 years')::date and v.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') having count(*)=1;
$$;
revoke all on function kx_event_chat_r315.registration(uuid,uuid) from public,anon,authenticated,service_role;
create function public.app_kx_event_participant_chat_r315(p_event uuid,p_action text,p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid();rid uuid; rv text; opt boolean; req uuid; data text;mid uuid; anchor timestamptz; anchor_id uuid;
begin
 if a is null or jsonb_typeof(p) is distinct from 'object' then raise exception 'EVENT_CHAT_UNAVAILABLE' using errcode='42501';end if;
 -- A user may revoke their own consent even after registration ceases to be eligible.
 if p_action='leave' then update kx_event_chat_r315.consents set active=false where event_id=p_event and actor=a;return jsonb_build_object('ok',true);end if;
 select registration_id,registration_version into rid,rv from kx_event_chat_r315.registration(p_event,a);
 if rid is null then raise exception 'EVENT_CHAT_UNAVAILABLE' using errcode='42501';end if;
 opt:=exists(select 1 from kx_event_chat_r315.consents z where z.event_id=p_event and z.actor=a and z.registration_id=rid and z.registration_version=rv and z.active);
 if p_action='availability' then return jsonb_build_object('available',true,'opted_in',opt);end if;
 if p_action='join' then
  if p->>'consentVersion' is distinct from 'coordination-text-v2' then raise exception 'CONSENT_REQUIRED';end if;
  insert into kx_event_chat_r315.consents(event_id,actor,registration_id,registration_version,active) values(p_event,a,rid,rv,true) on conflict(event_id,actor,registration_id,registration_version) do update set active=true,accepted_at=now();return jsonb_build_object('ok',true);
 end if;
 if not opt then raise exception 'EVENT_CHAT_UNAVAILABLE' using errcode='42501';end if;
 if p_action='history' then
  anchor:=(p->>'beforeAt')::timestamptz;anchor_id:=(p->>'beforeId')::uuid;if(anchor is null)<>(anchor_id is null) then raise exception 'EVENT_CHAT_CURSOR';end if;
  return (select coalesce(jsonb_agg(to_jsonb(z) order by z.created_at desc,z.id desc),'[]'::jsonb) from (select m.id,m.body,m.created_at,m.actor=a as mine from kx_event_chat_r315.messages m where m.event_id=p_event and exists(select 1 from kx_event_chat_r315.registration(p_event,m.actor) r where r.registration_id=m.registration_id and r.registration_version=m.registration_version) and exists(select 1 from kx_event_chat_r315.consents c where c.event_id=p_event and c.actor=m.actor and c.registration_id=m.registration_id and c.registration_version=m.registration_version and c.active) and (anchor is null or (m.created_at,m.id)<(anchor,anchor_id)) order by m.created_at desc,m.id desc limit 60) z);
 elsif p_action='send' then
  req:=(p->>'requestId')::uuid;data:=btrim(p->>'body');if req is null or coalesce(length(data),0) not between 1 and 2000 then raise exception 'EVENT_CHAT_MESSAGE_INVALID';end if;
  insert into kx_event_chat_r315.messages(event_id,actor,registration_id,registration_version,request_id,body) values(p_event,a,rid,rv,req,data) on conflict(event_id,actor,request_id) do nothing returning id into mid;
  if mid is null then select m.id into mid from kx_event_chat_r315.messages m where m.event_id=p_event and m.actor=a and m.registration_id=rid and m.registration_version=rv and m.request_id=req and m.body=data;if mid is null then raise exception 'EVENT_CHAT_REQUEST_CONFLICT';end if;end if;
  return jsonb_build_object('id',mid);
 end if;
 raise exception 'EVENT_CHAT_OPERATION_INVALID';
end $$;
revoke all on function public.app_kx_event_participant_chat_r315(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_participant_chat_r315(uuid,text,jsonb) to authenticated;




-- supabase/deploy/r318_event_conversation_index_STAGED.sql

-- STAGED. Additive private Events conversations index. Requires exact R315 and changes no pre-existing object.
create function public.app_kx_event_conversation_index_r318(p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a uuid:=auth.uid(); n integer:=least(60,greatest(1,coalesce(p_limit,30))); result jsonb;
begin
 if a is null then raise exception 'EVENT_CHAT_UNAVAILABLE' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(row_data) order by row_data.title,row_data.event_id),'[]'::jsonb) into result
 from (
   select event.id as event_id,event.nombre as title,
     exists (select 1 from kx_event_chat_r315.consents c
        where c.event_id=event.id and c.actor=a and c.registration_id=r.registration_id
          and c.registration_version=r.registration_version and c.active) as opted_in
   from (
     select distinct p.evento_id
     from public.perfiles_kombax_directos d
     join public.kombax_social_perfiles sp on sp.perfil_directo_id=d.id
     join public.kombax_evento_participantes_publicos p on p.competidor_social_profile_id=sp.id
     where d.perfil_id=a and p.origen='kombax' and p.estado_inscripcion='aceptada'
   ) mine
   join public.kombax_eventos_publicos event on event.id=mine.evento_id
   cross join lateral kx_event_chat_r315.registration(event.id,a) r
   where r.registration_id is not null
   order by event.nombre,event.id limit n
 ) row_data;
 return result;
end $$;
revoke all on function public.app_kx_event_conversation_index_r318(integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_conversation_index_r318(integer) to authenticated;


-- supabase/deploy/r321_event_workspaces_STAGED.sql
-- STAGED: isolate from production and all existing chats. No rooms or events enabled here.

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


-- supabase/deploy/r322_event_work_invites_STAGED.sql
-- STAGED R322: invitations for private Events rooms. Requires staged R321. No data enabled here.

set local lock_timeout='3s';
create schema kx_event_invite_r322;
revoke all on schema kx_event_invite_r322 from public,anon,authenticated,service_role;
create table kx_event_invite_r322.links(
 id uuid primary key default gen_random_uuid(), room_id uuid not null references kx_event_work_r321.rooms(id),
 issuer uuid not null, token_hash bytea not null unique, recipient_hash bytea not null,
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours',
 redeemed_at timestamptz, redeemed_by uuid, revoked_at timestamptz,
 check((redeemed_at is null)=(redeemed_by is null)));
create index on kx_event_invite_r322.links(issuer,created_at desc);
alter table kx_event_invite_r322.links enable row level security;
revoke all on kx_event_invite_r322.links from public,anon,authenticated,service_role;

create function kx_event_invite_r322.verified_mail(a uuid) returns text
language sql stable set search_path='' as $$
 select lower(btrim(u.email)) from auth.users u where u.id=a
 and coalesce(u.is_anonymous,false)=false and u.email_confirmed_at is not null and length(btrim(u.email)) between 3 and 254
 and kx_event_work_r321.adult(u.id);
$$;
-- Candidates already linked to this event: accepted registrations or membership in a room in this event.
-- No global search, email, telephone, or user metadata is returned.
create function kx_event_invite_r322.directory(e uuid,r uuid)
returns table(actor uuid,label text,member_state text,eligible boolean) language sql stable set search_path='' as $$
 with room as (select w.id,w.kind from kx_event_work_r321.rooms w where w.id=r and w.event_id=e and not w.archived),
 competition as (
  select distinct d.perfil_id as actor,d.nombre_publico as label
  from public.kombax_evento_participantes_publicos p
  join public.kombax_social_perfiles s on s.id=p.competidor_social_profile_id
  join public.perfiles_kombax_directos d on d.id=s.perfil_directo_id
  where p.evento_id=e and exists(select 1 from kx_event_chat_r315.registration(e,d.perfil_id) q where q.registration_id=p.id)
 ), workers as (
  select distinct m.actor from kx_event_work_r321.rooms w join kx_event_work_r321.members m on m.room_id=w.id
  where w.event_id=e and not w.archived and w.kind in ('organization','team') and m.active and m.accepted
 ), target as (select m.actor,m.active,m.accepted from kx_event_work_r321.members m where m.room_id=r),
 ids as (select actor from competition union select actor from workers union select actor from target)
 select z.actor,coalesce(nullif(btrim(c.label),''),nullif(btrim(concat_ws(' ',u.nombre,u.apellidos)),''),'Cuenta Kombax')::text,
 case when t.active and t.accepted then 'member' when t.active then 'pending' when t.actor is not null then 'revoked' else 'available' end,
 (case v.kind when 'competitors' then c.actor is not null when 'collections' then w.actor is not null else true end)
 from ids z cross join room v left join competition c on c.actor=z.actor left join workers w on w.actor=z.actor
 left join target t on t.actor=z.actor left join public.perfiles u on u.id=z.actor
 where kx_event_invite_r322.verified_mail(z.actor) is not null;
$$;

create function kx_event_invite_r322.dispatch(e uuid,r uuid,op text,p jsonb,a uuid)
returns jsonb language plpgsql set search_path='' as $$
declare room kx_event_work_r321.rooms; claim kx_event_invite_r322.links; token text; mailbox text; target uuid; query text; created uuid; res jsonb;
begin
 if a is null or jsonb_typeof(p) is distinct from 'object' or kx_event_invite_r322.verified_mail(a) is null then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
 if op='claimLink' then
  token:=p->>'token';
  if token is null or token !~ '^[a-f0-9]{64}$' or p->>'notice' is distinct from 'event-work-v1' then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
  select l.* into claim from kx_event_invite_r322.links l where l.token_hash=sha256(convert_to(token,'UTF8'));
  if not found then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
  -- Same lock order as issuing and revoking: room first, then invitation row.
  select w.* into room from kx_event_work_r321.rooms w where w.id=claim.room_id and not w.archived for update;
  if not found or room.kind not in ('organization','team') or not kx_event_work_r321.event_open(room.event_id)
     or not kx_event_work_r321.event_owner(room.event_id,claim.issuer) then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
  select l.* into claim from kx_event_invite_r322.links l where l.id=claim.id for update;
  mailbox:=kx_event_invite_r322.verified_mail(a);
  if claim.revoked_at is not null or claim.redeemed_at is not null or claim.expires_at<=clock_timestamp()
     or claim.recipient_hash is distinct from sha256(convert_to(token||':'||mailbox,'UTF8'))
     or exists(select 1 from kx_event_work_r321.members m where m.room_id=room.id and m.actor=a and not m.active)
     then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
  insert into kx_event_work_r321.members(room_id,actor,active,accepted) values(room.id,a,true,true)
   on conflict(room_id,actor) do update set accepted=true where kx_event_work_r321.members.active;
  update kx_event_invite_r322.links set redeemed_at=clock_timestamp(),redeemed_by=a where id=claim.id;
  return jsonb_build_object('event_id',room.event_id,'room_id',room.id);
 end if;
 if not kx_event_work_r321.event_owner(e,a) then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
 select w.* into room from kx_event_work_r321.rooms w where w.id=r and w.event_id=e and not w.archived for update;
 if not found then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
 if op='search' then
  query:=lower(btrim(coalesce(p->>'query','')));
  if length(query)>100 then raise exception 'SEARCH_INVALID';end if;
  select coalesce(jsonb_agg(to_jsonb(d) order by d.label,d.actor),'[]'::jsonb) into res from
   (select * from kx_event_invite_r322.directory(e,r) z where z.actor<>a and (query='' or strpos(lower(z.label),query)>0) order by z.label,z.actor limit 30) d;
  return res;
 end if;
 if op in ('inviteProfile','revokeProfile') then
  target:=(p->>'actor')::uuid;
  if op='inviteProfile' and not exists(select 1 from kx_event_invite_r322.directory(e,r) d where d.actor=target and d.actor<>a and d.eligible)
     then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
  return kx_event_work_r321.dispatch(e,r,case when op='inviteProfile' then 'invite' else 'revoke' end,jsonb_build_object('actor',target),a);
 end if;
 if room.kind not in ('organization','team') then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
 if op='createLink' then
  mailbox:=lower(btrim(p->>'email'));
  if mailbox is null or length(mailbox)>254 or mailbox !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise exception 'INVITE_UNAVAILABLE' using errcode='42501';end if;
  perform pg_advisory_xact_lock(hashtextextended(a::text,322));
  if (select count(*) from kx_event_invite_r322.links where issuer=a and created_at>now()-interval '1 day')>=25 then raise exception 'INVITE_LIMIT';end if;
  token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  insert into kx_event_invite_r322.links(room_id,issuer,token_hash,recipient_hash)
   values(r,a,sha256(convert_to(token,'UTF8')),sha256(convert_to(token||':'||mailbox,'UTF8'))) returning id into created;
  return jsonb_build_object('id',created,'token',token,'hours',24);
 end if;
 if op='listLinks' then
  return (select coalesce(jsonb_agg(to_jsonb(z) order by z.created_at desc),'[]'::jsonb)
   from (select id,created_at,expires_at,redeemed_at,revoked_at from kx_event_invite_r322.links where room_id=r order by created_at desc limit 25) z);
 end if;
 if op='revokeLink' then
  update kx_event_invite_r322.links set revoked_at=clock_timestamp() where room_id=r and id=(p->>'id')::uuid and redeemed_at is null and revoked_at is null;
  return jsonb_build_object('ok',true);
 end if;
 raise exception 'INVITE_OPERATION_INVALID';
end $$;
revoke all on all functions in schema kx_event_invite_r322 from public,anon,authenticated,service_role;

create function public.app_kx_event_invite_r322(p_event uuid,p_room uuid,p_action text,p jsonb default '{}'::jsonb)
returns jsonb language sql security definer set search_path='' as $$
 select kx_event_invite_r322.dispatch(p_event,p_room,p_action,p,auth.uid());
$$;
revoke all on function public.app_kx_event_invite_r322(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_invite_r322(uuid,uuid,text,jsonb) to authenticated;


-- supabase/deploy/r322_event_private_media_bucket_STAGED.sql

-- STAGED, all enabling remains server-side and sandbox-only.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('kx-private-event-media-r322','kx-private-event-media-r322',false,6291456,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']) on conflict (id) do nothing;
do $$ begin
 if not exists(select 1 from storage.buckets where id='kx-private-event-media-r322' and not public and file_size_limit=6291456 and allowed_mime_types=array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
 then raise exception 'EVENT_MEDIA_BUCKET_CONFIGURATION_MISMATCH'; end if;
end $$;
create policy kx_private_event_media_r322_no_client on storage.objects as restrictive for all to anon,authenticated
using(bucket_id<>'kx-private-event-media-r322') with check(bucket_id<>'kx-private-event-media-r322');


-- supabase/deploy/r323_event_workspace_index_STAGED.sql
-- STAGED: private workspace index for Mensajería and event coordination. Depends on R321 and R322.

create function public.app_kx_event_workspace_index_r323(p_limit integer default 40) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a uuid:=auth.uid(); n int:=least(60,greatest(1,coalesce(p_limit,40)));
begin
 if kx_event_invite_r322.verified_mail(a) is null then raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';end if;
 return (
  select coalesce(jsonb_agg(to_jsonb(z) order by z.title,z.event_id),'[]'::jsonb) from (
   select event.id as event_id,event.nombre as title,kx_event_work_r321.event_owner(event.id,a) as manager
   from (
    select w.event_id from kx_event_work_r321.members m join kx_event_work_r321.rooms w on w.id=m.room_id
    where m.actor=a and m.active and not w.archived and kx_event_work_r321.invited(w.id,a)
    union
    select f.event_id from kx_event_work_r321.enabled_events f join public.kombax_eventos_publicos v on v.id=f.event_id
    where v.creado_por=a and f.enabled and kx_event_work_r321.event_owner(v.id,a)
   ) candidates join public.kombax_eventos_publicos event on event.id=candidates.event_id
   order by event.nombre,event.id limit n
  ) z
 );
end $$;
revoke all on function public.app_kx_event_workspace_index_r323(integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_workspace_index_r323(integer) to authenticated;
-- Existing R321 is still staged, not deployed to users. Only the R323 gateway is exposed after this chain.
create function public.app_kx_event_workspace_r323(p_event uuid,p_room uuid,p_action text,p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid();
begin
 if kx_event_invite_r322.verified_mail(a) is null or p_action not in ('rooms','create','history','send','accept','archive') then
  raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';
 end if;
 return kx_event_work_r321.dispatch(p_event,p_room,p_action,p,a);
end $$;
revoke all on function public.app_kx_event_workspace_r323(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_workspace_r323(uuid,uuid,text,jsonb) to authenticated;
revoke execute on function public.app_kx_event_work_r321(uuid,uuid,text,jsonb) from authenticated;



do $$ begin
  if exists(select 1 from kx_event_work_r321.enabled_events)
    or exists(select 1 from kx_event_chat_r315.enabled_events)
    or exists(select 1 from kx_event_invite_r322.links)
    or has_function_privilege('anon','public.app_kx_event_workspace_r323(uuid,uuid,text,jsonb)','execute')
    or has_function_privilege('authenticated','public.app_kx_event_media_r321(uuid,uuid,uuid,text,uuid,uuid,text,integer)','execute')
    or not exists(select 1 from storage.buckets where id='kx-private-event-media-r322' and not public) then
    raise exception 'R323 unexpectedly exposed';
  end if;
end $$;
commit;