-- REVIEW only. Default OFF. No event, room, recipient or message enabled by this migration.
-- Owner may enable the global gate after certification; each creator then
-- explicitly enables only their own eligible event. Existing denied events stay denied.
begin;
set local lock_timeout='3s';
do $$ begin
 if not exists(select 1 from pg_proc where oid='kx_event_work_r321.event_owner(uuid,uuid)'::regprocedure and md5(prosrc)='145c1b5f810e2fc1675c5311f57f22d8') then raise exception 'EVENT_WORK_OWNER_CONTRACT_CHANGED'; end if;
end $$;
create table kx_event_work_r321.self_activation_config(
 singleton boolean primary key default true check(singleton),enabled boolean not null default false
);
insert into kx_event_work_r321.self_activation_config(singleton,enabled) values(true,false);
create table kx_event_work_r321.self_activated_events(
 event_id uuid primary key references kx_event_work_r321.enabled_events(event_id) on delete cascade,
 creator uuid not null,subject_type text not null check(subject_type in('club','perfil_directo')),
 subject_id uuid not null,activated_at timestamptz not null default now()
);
alter table kx_event_work_r321.self_activation_config enable row level security;
alter table kx_event_work_r321.self_activated_events enable row level security;
revoke all on kx_event_work_r321.self_activation_config,kx_event_work_r321.self_activated_events from public,anon,authenticated,service_role;

create function kx_event_work_r321.eligible_creator_20233(e uuid,a uuid,t text,s uuid)
returns boolean language sql stable set search_path='' as $$
 select a is not null and t in('club','perfil_directo') and s is not null
 and exists(select 1 from auth.users u where u.id=a and u.deleted_at is null and not coalesce(u.is_anonymous,false)
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()))
 and kx_event_work_r321.adult(a)
 and exists(select 1 from public.kombax_eventos_publicos v where v.id=e and v.creado_por=a and v.creador_tipo=t
  and v.estado in('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso')
  and ((t='club' and v.creador_club_id=s and exists(select 1 from public.clubes c
     join public.miembros_club m on m.club_id=c.id where c.id=s and c.activo and m.perfil_id=a and m.activo
      and (m.rol::text in('direccion','secretaria','comunicacion') or coalesce(m.coordinacion,false))))
    or (t='perfil_directo' and v.creador_perfil_directo_id=s and exists(select 1 from public.perfiles_kombax_directos d
      where d.id=s and d.perfil_id=a and d.tipo in('profesional','competidor','marca','federacion')
       and d.estado='activo' and d.verificacion_estado='verificado' and d.workflow_estado in('verified','limited')))));
$$;
revoke all on function kx_event_work_r321.eligible_creator_20233(uuid,uuid,text,uuid) from public,anon,authenticated,service_role;

-- Preserve existing gated workspaces, but for newly self-activated events the
-- creator's authorization is continuously rechecked, including an invitation's
-- issuer (which need not equal auth.uid()). Loss of role does not allow new
-- management or acceptance of a stale issuer's invitation.
create or replace function kx_event_work_r321.event_owner(e uuid,a uuid)
returns boolean language sql stable set search_path='' as $$
 select kx_event_work_r321.adult(a) and kx_event_work_r321.event_open(e)
 and exists(select 1 from public.kombax_eventos_publicos v where v.id=e and v.creado_por=a)
 and (not exists(select 1 from kx_event_work_r321.self_activated_events z where z.event_id=e)
   or exists(select 1 from kx_event_work_r321.self_activated_events z where z.event_id=e and z.creator=a
     and kx_event_work_r321.eligible_creator_20233(e,a,z.subject_type,z.subject_id)));
$$;
revoke all on function kx_event_work_r321.event_owner(uuid,uuid) from public,anon,authenticated,service_role;

create function public.app_kx_event_workspace_activation_20233(p_event uuid,p_subject_type text,p_subject_id uuid,p_action text default 'status')
returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); gate boolean; existing boolean; eligible boolean;
begin
 if p_action not in('status','activate') or p_action is null or p_event is null or p_subject_type not in('club','perfil_directo') or p_subject_type is null or p_subject_id is null
 then raise exception 'EVENT_WORK_ACTIVATION_INVALID' using errcode='22023';end if;
 -- Subject and creator must be current, independent of user-supplied identity.
 eligible:=coalesce(kx_event_work_r321.eligible_creator_20233(p_event,a,p_subject_type,p_subject_id),false)
   and coalesce(kx_event_lifecycle_private.principal(p_event,p_subject_type,p_subject_id),false);
 if not eligible then
   if p_action='activate' then raise exception 'EVENT_WORK_ACTIVATION_DENIED' using errcode='42501';end if;
   return jsonb_build_object('status','unavailable','can_activate',false);
 end if;
 select c.enabled into gate from kx_event_work_r321.self_activation_config c where c.singleton;
 select f.enabled into existing from kx_event_work_r321.enabled_events f where f.event_id=p_event;
 if existing is true then return jsonb_build_object('status','active','can_activate',false);end if;
 if existing is false then
   if p_action='activate' then raise exception 'EVENT_WORK_ACTIVATION_DISABLED' using errcode='42501';end if;
   return jsonb_build_object('status','disabled','can_activate',false);
 end if;
 if not coalesce(gate,false) then
   if p_action='activate' then raise exception 'EVENT_WORK_ACTIVATION_DISABLED' using errcode='42501';end if;
   return jsonb_build_object('status','unavailable','can_activate',false);
 end if;
 if p_action='status' then return jsonb_build_object('status','ready','can_activate',true);end if;
 -- Serialize with the event row, config and any existing explicit Owner choice.
 perform 1 from kx_event_work_r321.self_activation_config c where c.singleton and c.enabled for share;
 if not found then raise exception 'EVENT_WORK_ACTIVATION_DISABLED' using errcode='42501';end if;
 perform 1 from public.kombax_eventos_publicos v where v.id=p_event for update;
 if not found or not kx_event_work_r321.eligible_creator_20233(p_event,a,p_subject_type,p_subject_id)
 or not kx_event_lifecycle_private.principal(p_event,p_subject_type,p_subject_id)
 then raise exception 'EVENT_WORK_ACTIVATION_DENIED' using errcode='42501';end if;
 insert into kx_event_work_r321.enabled_events(event_id,enabled) values(p_event,true) on conflict(event_id) do nothing;
 if found then
   insert into kx_event_work_r321.self_activated_events(event_id,creator,subject_type,subject_id) values(p_event,a,p_subject_type,p_subject_id);
 end if;
 select f.enabled into existing from kx_event_work_r321.enabled_events f where f.event_id=p_event for share;
 if existing is distinct from true then raise exception 'EVENT_WORK_ACTIVATION_DISABLED' using errcode='42501';end if;
 return jsonb_build_object('status','active','can_activate',false);
end;$$;
revoke all on function public.app_kx_event_workspace_activation_20233(uuid,text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_workspace_activation_20233(uuid,text,uuid,text) to authenticated;
commit;
