-- Free admission is not a payment, does not alter paid order tables, and is restricted to public compliant events.
begin;
create schema if not exists kx_free_event_private;
revoke all on schema kx_free_event_private from public,anon,authenticated;
grant usage on schema kx_free_event_private to anon,authenticated;
create table if not exists kx_free_event_private.settings (
 event_id uuid primary key references public.kombax_eventos_publicos(id) on delete cascade,
 enabled boolean not null default false,
 capacity integer not null check(capacity between 1 and 1000),
 label text not null check(length(btrim(label)) between 2 and 90),
 updated_by uuid,
 updated_at timestamptz not null default now()
);
create table if not exists kx_free_event_private.admissions (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references kx_free_event_private.settings(event_id) on delete cascade,
 holder_id uuid not null references public.perfiles(id) on delete cascade,
 token uuid unique not null default gen_random_uuid(),
 status text not null default 'active' check(status in ('active','used','cancelled')),
 issued_at timestamptz not null default now(), used_at timestamptz, used_by uuid,
 updated_at timestamptz not null default now(),
 unique(event_id,holder_id)
);
alter table kx_free_event_private.settings enable row level security;
alter table kx_free_event_private.admissions enable row level security;
revoke all on all tables in schema kx_free_event_private from public,anon,authenticated;
create or replace function kx_free_event_private.ready(p_event uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.kombax_eventos_publicos e
 where e.id=p_event and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') and e.visibilidad='publico'
 and e.publicado_en<=now() and e.fecha_inicio is not null and coalesce(e.fecha_fin,e.fecha_inicio+interval '1 day')>now()
 and not e.ticketing_enabled and e.ticketing_mode='none' and nullif(btrim(coalesce(e.tickets_url,'')),'') is null
 and e.aforo>0 and coalesce((select v.mode from public.kombax_event_visibility_v236 v where v.event_id=e.id),'public')='public'
 and coalesce((kombax_compliance.organizer_status_r630(e.id)->>'verified')::boolean,false)
 and kombax_compliance.event_compliance_ready_r630(e.id)
 and not exists(select 1 from kombax_payments.event_ticket_orders o where o.event_id=e.id))
$$;
create or replace function kx_free_event_private.info(p_event uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when s.enabled and kx_free_event_private.ready(s.event_id) and e.fecha_inicio>now() and exists(select 1 from public.app_kx_public_events_explorer_r316(p_id=>e.id,p_limit=>1)) then jsonb_build_object('enabled',true,'label',s.label,'remaining',greatest(0,least(s.capacity,e.aforo)-(select count(*) from kx_free_event_private.admissions a where a.event_id=s.event_id and a.status in ('active','used')))) else null end
 from kx_free_event_private.settings s join public.kombax_eventos_publicos e on e.id=s.event_id where s.event_id=p_event
$$;
create or replace function kx_free_event_private.manager(p_event uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s kx_free_event_private.settings%rowtype;e public.kombax_eventos_publicos%rowtype; n int; used int;
begin
 if auth.uid() is null or not public.app_kombax_evento_puede_gestionar_v160(p_event) then raise exception 'EVENT_MANAGE_REQUIRED';end if;
 select * into e from public.kombax_eventos_publicos where id=p_event;
 select * into s from kx_free_event_private.settings where event_id=p_event;
 select count(*) filter(where status in ('active','used')),count(*) filter(where status='used') into n,used from kx_free_event_private.admissions where event_id=p_event;
 return jsonb_build_object('ready',kx_free_event_private.ready(p_event) and e.fecha_inicio>now(),'enabled',coalesce(s.enabled,false),'capacity',coalesce(s.capacity,least(e.aforo,1000)),'max_capacity',least(coalesce(e.aforo,0),1000),'label',s.label,'reserved',n,'used',used);
end $$;
create or replace function kx_free_event_private.configure(p_event uuid,p_enabled boolean,p_capacity integer,p_label text) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.kombax_eventos_publicos%rowtype;s kx_free_event_private.settings%rowtype;n integer;
begin
 if auth.uid() is null or not public.app_kombax_evento_puede_gestionar_v160(p_event) then raise exception 'EVENT_MANAGE_REQUIRED';end if;
 if p_enabled is null then raise exception 'FREE_CONFIG_INVALID';end if;
 select * into strict e from public.kombax_eventos_publicos where id=p_event for update;
 if not p_enabled then
  update kx_free_event_private.settings set enabled=false,updated_by=auth.uid(),updated_at=now() where event_id=p_event;
  return kx_free_event_private.manager(p_event);
 end if;
 if not kx_free_event_private.ready(p_event) or e.fecha_inicio<=now() then raise exception 'FREE_EVENT_REQUIREMENTS';end if;
 if p_capacity is null or p_capacity not between 1 and least(e.aforo,1000) or length(btrim(coalesce(p_label,''))) not between 2 and 90 then raise exception 'FREE_CONFIG_INVALID';end if;
 select count(*) into n from kx_free_event_private.admissions where event_id=p_event and status in ('active','used');
 if p_capacity<n then raise exception 'FREE_CAPACITY_RESERVED';end if;
 insert into kx_free_event_private.settings(event_id,enabled,capacity,label,updated_by) values(p_event,true,p_capacity,btrim(p_label),auth.uid())
 on conflict(event_id) do update set enabled=true,capacity=excluded.capacity,label=excluded.label,updated_by=auth.uid(),updated_at=now();
 return kx_free_event_private.manager(p_event);
end $$;
create or replace function kx_free_event_private.reserve(p_event uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();e public.kombax_eventos_publicos%rowtype;s kx_free_event_private.settings%rowtype;a kx_free_event_private.admissions%rowtype;n integer;
begin
 if u is null then raise exception 'AUTH_REQUIRED';end if;
 if not exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento<=(current_date-interval '18 years')::date) or coalesce((kombax_compliance.commercial_age_status_r63(u)->>'minor')::boolean,false) then raise exception 'FREE_ADULT_REQUIRED';end if;
 select * into strict e from public.kombax_eventos_publicos where id=p_event for update;
 if not kx_free_event_private.ready(p_event) or e.fecha_inicio<=now() then raise exception 'FREE_EVENT_REQUIREMENTS';end if;
 select * into s from kx_free_event_private.settings where event_id=p_event;
 if not found or not s.enabled then raise exception 'FREE_NOT_AVAILABLE';end if;
 select * into a from kx_free_event_private.admissions where event_id=p_event and holder_id=u for update;
 if found and a.status in ('active','used') then return jsonb_build_object('id',a.id,'token',a.token,'status',a.status,'event_id',p_event);end if;
 select count(*) into n from kx_free_event_private.admissions where event_id=p_event and status in ('active','used');
 if n>=least(s.capacity,e.aforo) then raise exception 'FREE_SOLD_OUT';end if;
 insert into kx_free_event_private.admissions(event_id,holder_id) values(p_event,u)
 on conflict(event_id,holder_id) do update set token=gen_random_uuid(),status='active',issued_at=now(),used_at=null,used_by=null,updated_at=now() returning * into a;
 return jsonb_build_object('id',a.id,'token',a.token,'status',a.status,'event_id',p_event);
end $$;
create or replace function kx_free_event_private.mine() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 return (select coalesce(jsonb_agg(to_jsonb(x) order by x.start_at desc),'[]'::jsonb) from (
 select a.id,a.event_id,a.token,a.status,case when public.app_kombax_event_can_view_v236(e.id) then e.nombre else null end as event_name,case when public.app_kombax_event_can_view_v236(e.id) then e.fecha_inicio else null end as start_at,s.label,
 (a.status='active' and kx_free_event_private.ready(a.event_id)) as valid
 from kx_free_event_private.admissions a join kx_free_event_private.settings s on s.event_id=a.event_id
 join public.kombax_eventos_publicos e on e.id=a.event_id where a.holder_id=auth.uid() order by e.fecha_inicio desc limit 150
 )x);
end $$;
create or replace function kx_free_event_private.cancel(p_event uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a kx_free_event_private.admissions%rowtype;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 perform 1 from public.kombax_eventos_publicos where id=p_event for update;
 update kx_free_event_private.admissions set status='cancelled',token=gen_random_uuid(),updated_at=now() where event_id=p_event and holder_id=auth.uid() and status='active' returning * into a;
 if not found then raise exception 'FREE_NOT_CANCELLABLE';end if;
 return jsonb_build_object('status',a.status);
end $$;
create or replace function kx_free_event_private.checkin(p_event uuid,p_token uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a kx_free_event_private.admissions%rowtype;
begin
 if auth.uid() is null or not coalesce((public.app_kombax_event_ticket_access_status_r6252(p_event)->>'can_checkin')::boolean,false) then raise exception 'EVENT_ACCESS_REQUIRED';end if;
 perform 1 from public.kombax_eventos_publicos where id=p_event for update;
 select * into a from kx_free_event_private.admissions where token=p_token and event_id=p_event for update;
 if not found then return jsonb_build_object('outcome','invalid');end if;
 if a.status='used' then return jsonb_build_object('outcome','already_used','used_at',a.used_at);end if;
 if a.status='cancelled' or not kx_free_event_private.ready(p_event) then return jsonb_build_object('outcome','cancelled');end if;
 if exists(select 1 from public.kombax_eventos_publicos where id=p_event and fecha_inicio>now()+interval '24 hours') then return jsonb_build_object('outcome','invalid','reason','FREE_CHECKIN_NOT_OPEN');end if;
 update kx_free_event_private.admissions set status='used',used_at=now(),used_by=auth.uid(),updated_at=now() where id=a.id;
 return jsonb_build_object('outcome','valid','ticket_code','FREE-'||upper(left(replace(a.id::text,'-',''),12)),'used_at',now());
end $$;
-- Prevent paid and free inventory from competing, including legacy paid configuration.
create or replace function kx_free_event_private.guard_event() returns trigger language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if not exists(select 1 from kx_free_event_private.settings where event_id=new.id) then return new;end if;
 select count(*) into n from kx_free_event_private.admissions where event_id=new.id and status in ('active','used');
 if (new.ticketing_enabled or new.ticketing_mode<>'none' or nullif(btrim(coalesce(new.tickets_url,'')),'') is not null) and (n>0 or exists(select 1 from kx_free_event_private.settings where event_id=new.id and enabled)) then raise exception 'FREE_EVENT_SEPARATE_INVENTORY';end if;
 if n>0 and (new.aforo is null or new.aforo<n) then raise exception 'FREE_CAPACITY_RESERVED';end if;
 return new;
end $$;
revoke all on function kx_free_event_private.ready(uuid),kx_free_event_private.guard_event(),kx_free_event_private.info(uuid),kx_free_event_private.manager(uuid),kx_free_event_private.configure(uuid,boolean,integer,text),kx_free_event_private.reserve(uuid),kx_free_event_private.mine(),kx_free_event_private.cancel(uuid),kx_free_event_private.checkin(uuid,uuid) from public,anon,authenticated;
create trigger kx_free_event_guard_v1 before update of ticketing_enabled,ticketing_mode,tickets_url,aforo on public.kombax_eventos_publicos for each row execute function kx_free_event_private.guard_event();
grant execute on function kx_free_event_private.info(uuid) to anon,authenticated;
grant execute on function kx_free_event_private.manager(uuid),kx_free_event_private.configure(uuid,boolean,integer,text),kx_free_event_private.reserve(uuid),kx_free_event_private.mine(),kx_free_event_private.cancel(uuid),kx_free_event_private.checkin(uuid,uuid) to authenticated;
create or replace function public.kx_free_event_info_v1(p_event uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kx_free_event_private.info(p_event)$$;
create or replace function public.kx_free_event_manager_v1(p_event uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kx_free_event_private.manager(p_event)$$;
create or replace function public.kx_free_event_configure_v1(p_event uuid,p_enabled boolean,p_capacity integer,p_label text) returns jsonb language sql security invoker set search_path='' as $$select kx_free_event_private.configure(p_event,p_enabled,p_capacity,p_label)$$;
create or replace function public.kx_free_event_reserve_v1(p_event uuid) returns jsonb language sql security invoker set search_path='' as $$select kx_free_event_private.reserve(p_event)$$;
create or replace function public.kx_free_event_mine_v1() returns jsonb language sql stable security invoker set search_path='' as $$select kx_free_event_private.mine()$$;
create or replace function public.kx_free_event_cancel_v1(p_event uuid) returns jsonb language sql security invoker set search_path='' as $$select kx_free_event_private.cancel(p_event)$$;
create or replace function public.kx_free_event_checkin_v1(p_event uuid,p_token uuid) returns jsonb language sql security invoker set search_path='' as $$select kx_free_event_private.checkin(p_event,p_token)$$;
revoke all on function public.kx_free_event_info_v1(uuid),public.kx_free_event_manager_v1(uuid),public.kx_free_event_configure_v1(uuid,boolean,integer,text),public.kx_free_event_reserve_v1(uuid),public.kx_free_event_mine_v1(),public.kx_free_event_cancel_v1(uuid),public.kx_free_event_checkin_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.kx_free_event_info_v1(uuid) to anon,authenticated;
grant execute on function public.kx_free_event_manager_v1(uuid),public.kx_free_event_configure_v1(uuid,boolean,integer,text),public.kx_free_event_reserve_v1(uuid),public.kx_free_event_mine_v1(),public.kx_free_event_cancel_v1(uuid),public.kx_free_event_checkin_v1(uuid,uuid) to authenticated;
commit;
