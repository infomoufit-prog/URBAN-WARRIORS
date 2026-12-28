-- REVIEW ONLY. Apply after promotions draft P0; no entitlement seed.
begin;
-- Older preview entitlements lack an Owner decision. Fail closed without deleting drafts.
alter table kx_event_promotions_private.entitlements
 add column granted_by uuid, add column granted_at timestamptz,
 add column expires_at timestamptz, add column revoked_at timestamptz,
 add column revoked_by uuid, add column revision integer not null default 0 check(revision>=0);
update kx_event_promotions_private.entitlements set enabled=false where granted_at is null;
alter table kx_event_promotions_private.entitlements add constraint kx_event_promotions_entitlement_valid
 check(not enabled or (granted_by is not null and granted_at is not null and expires_at is not null
 and expires_at>granted_at and expires_at<=granted_at+interval '365 days' and revoked_at is null and revoked_by is null and revision>0));
create table kx_event_promotions_private.entitlement_audit(
 id uuid primary key default gen_random_uuid(), event_id uuid not null,
 actor_id uuid not null, action text not null check(action in ('grant','revoke')),
 revision integer not null check(revision>0), reason text not null check(char_length(reason) between 10 and 500),
 occurred_at timestamptz not null default clock_timestamp(), expires_at timestamptz,
 unique(event_id,revision)
);
alter table kx_event_promotions_private.entitlement_audit enable row level security;
revoke all on schema kx_event_promotions_private from public,anon,authenticated,service_role;
revoke all on all tables in schema kx_event_promotions_private from public,anon,authenticated,service_role;
-- Reuse the established signed/live auth session + current Owner AAL2 contract.
create function kx_event_promotions_private.owner_live() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(kx_event_publication_private.owner_live(),false)
$$;
create function kx_event_promotions_private.manager_live(p_event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(kx_event_publication_private.session_live() and kombax_payments.can_manage_event_r65(auth.uid(),p_event),false)
$$;
create function kx_event_promotions_private.entitled(p_event uuid) returns boolean language sql volatile security definer set search_path='' as $$
 select exists(select 1 from kx_event_promotions_private.entitlements g join public.kombax_eventos_publicos e on e.id=g.event_id
 where g.event_id=p_event and g.enabled and g.granted_by is not null and g.granted_at is not null and g.revoked_at is null and g.expires_at>clock_timestamp() and e.estado<>'cancelado')
$$;
create function public.app_kx_event_promotions_capability_v1(p_event_id uuid) returns jsonb language sql volatile security definer set search_path='' as $$
 select jsonb_build_object('event_id',p_event_id,'allowed',coalesce(kx_event_promotions_private.manager_live(p_event_id) and kx_event_promotions_private.entitled(p_event_id),false))
$$;
-- Existing API is moved to the private schema, leaving only the checked public wrapper.
alter function public.app_kx_event_promotions_draft_v1(uuid,text,jsonb) set schema kx_event_promotions_private;
alter function kx_event_promotions_private.app_kx_event_promotions_draft_v1(uuid,text,jsonb) rename to draft_core_v1;
revoke all on function kx_event_promotions_private.draft_core_v1(uuid,text,jsonb) from public,anon,authenticated,service_role;
create function public.app_kx_event_promotions_draft_v1(p_event_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not kx_event_promotions_private.manager_live(p_event_id) then raise exception 'EVENT_MANAGE_REQUIRED' using errcode='42501';end if;
 -- Shared event -> entitlement lock order agrees with draft core and Owner.
 -- FOR UPDATE prevents grant/revoke from racing a draft mutation; no lock for list.
 if p_action in ('save','archive') then
  perform 1 from public.kombax_eventos_publicos where id=p_event_id for share;
  perform 1 from kx_event_promotions_private.entitlements where event_id=p_event_id for update;
 end if;
 if not kx_event_promotions_private.entitled(p_event_id) then raise exception 'EVENT_PROMOTIONS_NOT_ENABLED' using errcode='42501';end if;
 if not kx_event_promotions_private.manager_live(p_event_id) then raise exception 'EVENT_MANAGE_REQUIRED' using errcode='42501';end if;
 return kx_event_promotions_private.draft_core_v1(p_event_id,p_action,p_payload);
end $$;
create function public.app_kx_event_promotions_owner_status_v1(p_event_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e record;g kx_event_promotions_private.entitlements;
begin
 if not kx_event_promotions_private.owner_live() then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 select id,nombre,estado into e from public.kombax_eventos_publicos where id=p_event_id;
 if not found then raise exception 'EVENT_NOT_FOUND';end if;
 select * into g from kx_event_promotions_private.entitlements where event_id=p_event_id;
 return jsonb_build_object('event_id',e.id,'name',e.nombre,'event_status',e.estado,
 'allowed',kx_event_promotions_private.entitled(p_event_id),'enabled',coalesce(g.enabled,false),
 'revision',coalesce(g.revision,0),'expires_at',g.expires_at,'revoked_at',g.revoked_at,
 'history',coalesce((select jsonb_agg(to_jsonb(a) order by a.revision desc) from
 (select revision,action,occurred_at,expires_at,reason from kx_event_promotions_private.entitlement_audit where event_id=p_event_id order by revision desc limit 25) a),'[]'::jsonb));
end $$;
create function public.app_kx_event_promotions_owner_decide_v1(p_event_id uuid,p_action text,p_days integer,p_expected_revision integer,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();e record;g kx_event_promotions_private.entitlements;rev integer;at_time timestamptz:=clock_timestamp();ending timestamptz;
begin
 if not kx_event_promotions_private.owner_live() then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_action is null or p_action not in ('grant','revoke') or p_expected_revision is null or p_expected_revision<0
 or char_length(btrim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'ENTITLEMENT_INVALID';end if;
 select id,estado into e from public.kombax_eventos_publicos where id=p_event_id for update;
 if not found then raise exception 'EVENT_NOT_FOUND';end if;
 if not kx_event_promotions_private.owner_live() then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 select * into g from kx_event_promotions_private.entitlements where event_id=p_event_id for update;
 rev:=coalesce(g.revision,0);
 if rev<>p_expected_revision then raise exception 'ENTITLEMENT_CONFLICT';end if;
 if p_action='grant' then
  if e.estado='cancelado' or p_days is null or p_days not between 1 and 365 then raise exception 'ENTITLEMENT_INVALID';end if;
  ending:=at_time+make_interval(days=>p_days);
  insert into kx_event_promotions_private.entitlements(event_id,enabled,granted_by,granted_at,expires_at,revoked_at,revoked_by,revision)
  values(p_event_id,true,actor,at_time,ending,null,null,rev+1)
  on conflict(event_id) do update set enabled=true,granted_by=actor,granted_at=at_time,expires_at=ending,revoked_at=null,revoked_by=null,revision=rev+1;
 else
  if p_days is not null or g.event_id is null or not g.enabled then raise exception 'ENTITLEMENT_NOT_GRANTED';end if;
  ending:=g.expires_at;
  update kx_event_promotions_private.entitlements set enabled=false,revoked_at=at_time,revoked_by=actor,revision=rev+1 where event_id=p_event_id;
 end if;
 insert into kx_event_promotions_private.entitlement_audit(event_id,actor_id,action,revision,reason,occurred_at,expires_at)
 values(p_event_id,actor,p_action,rev+1,btrim(p_reason),at_time,ending);
 return jsonb_build_object('ok',true,'event_id',p_event_id,'action',p_action,'revision',rev+1,'allowed',kx_event_promotions_private.entitled(p_event_id),'expires_at',ending);
end $$;
revoke all on all functions in schema kx_event_promotions_private from public,anon,authenticated,service_role;
revoke all on function public.app_kx_event_promotions_capability_v1(uuid),public.app_kx_event_promotions_draft_v1(uuid,text,jsonb),public.app_kx_event_promotions_owner_status_v1(uuid),public.app_kx_event_promotions_owner_decide_v1(uuid,text,integer,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_promotions_capability_v1(uuid),public.app_kx_event_promotions_draft_v1(uuid,text,jsonb),public.app_kx_event_promotions_owner_status_v1(uuid),public.app_kx_event_promotions_owner_decide_v1(uuid,text,integer,integer,text) to authenticated;
commit;
