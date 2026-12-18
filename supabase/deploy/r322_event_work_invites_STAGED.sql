-- STAGED R322: invitations for private Events rooms. Requires staged R321. No data enabled here.
begin;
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
commit;
