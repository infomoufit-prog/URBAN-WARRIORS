-- 20236 · personalized independent calendar classes without synthetic groups.
-- Requires core_2027_club_custom_classes_REVIEW.sql. No change to canonical sessions.
begin;
do $$begin
 if to_regprocedure('kx_custom_class_private.valid_plan(jsonb)') is null
 or to_regprocedure('kx_event_publication_private.session_live()') is null
 or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='sesiones_entrenamiento' and column_name='grupo_id' and is_nullable='NO')
 then raise exception 'CUSTOM_CLASS_SOURCE_DRIFT';end if;
end$$;
create table kx_custom_class_private.standalone(
 id uuid primary key default gen_random_uuid(),club_id uuid not null references public.clubes(id) on delete cascade,created_by uuid not null,
 fecha date not null check(isfinite(fecha)),hora_inicio time not null,hora_fin time,monitor_id uuid,monitor_nombre text not null default '' check(length(monitor_nombre)<=200),
 observacion_general text not null default '' check(length(observacion_general)<=1000),estado text not null check(estado in ('programada','en_curso','completada','cancelada')),
 custom_plan jsonb not null check(kx_custom_class_private.valid_plan(custom_plan)),custom_plan_revision integer not null check(custom_plan_revision>0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),check(hora_fin is null or hora_fin>hora_inicio)
);
create index kx_custom_standalone_calendar on kx_custom_class_private.standalone(club_id,fecha,hora_inicio,id);
create table kx_custom_class_private.standalone_requests(
 request_id uuid primary key,actor uuid not null,club_id uuid not null,class_id uuid not null references kx_custom_class_private.standalone(id) on delete cascade,
 fingerprint bytea not null,revision int not null check(revision>0),created_at timestamptz not null default now()
);
alter table kx_custom_class_private.standalone enable row level security;
alter table kx_custom_class_private.standalone_requests enable row level security;
revoke all on kx_custom_class_private.standalone,kx_custom_class_private.standalone_requests from public,anon,authenticated,service_role;
create function kx_custom_class_private.standalone_allowed(p_club uuid,p_role text) returns boolean language sql stable set search_path='' as $$
 select kx_event_publication_private.session_live() and auth.uid() is not null and p_role in ('direccion','secretaria','coordinacion','monitor')
 and exists(select 1 from public.clubes c where c.id=p_club and c.activo)
 and exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=auth.uid() and m.activo
 and (m.rol::text=p_role or p_role='coordinacion' and coalesce(m.coordinacion,false) and m.rol::text in ('direccion','secretaria','monitor')))
$$;
create function kx_custom_class_private.standalone_projection(r kx_custom_class_private.standalone,p_role text) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'club_id',r.club_id,'standalone',true,'grupo_id',null,'fecha',r.fecha,'hora_inicio',r.hora_inicio,'hora_fin',r.hora_fin,'monitor_id',r.monitor_id,'monitor_nombre',r.monitor_nombre,'observacion_general',r.observacion_general,'estado',r.estado,'custom_plan',r.custom_plan,'custom_plan_revision',r.custom_plan_revision,'can_edit',r.estado in ('programada','en_curso') and (p_role<>'monitor' or r.created_by=auth.uid() and r.monitor_id=auth.uid()))
$$;
create function public.kx_club_custom_standalone_monitors_v1(p_club uuid,p_role text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if kx_custom_class_private.standalone_allowed(p_club,p_role) is not true then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',r.name) order by r.name,r.id),'[]') from (
 select distinct p.id,left(btrim(concat_ws(' ',p.nombre,p.apellidos)),200) name from public.miembros_club m join public.perfiles p on p.id=m.perfil_id
 where m.club_id=p_club and m.activo and m.rol::text='monitor' and (p_role<>'monitor' or p.id=auth.uid()) limit 300) r);
end$$;
create function public.kx_club_custom_standalone_list_v1(p_club uuid,p_role text,p_from date,p_to date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare n integer;
begin
 if kx_custom_class_private.standalone_allowed(p_club,p_role) is not true then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
 if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_to<p_from or p_to-p_from>30 then raise exception 'CUSTOM_CLASS_INVALID';end if;
 select count(*) into n from kx_custom_class_private.standalone where club_id=p_club and fecha between p_from and p_to and (p_role<>'monitor' or monitor_id=auth.uid());
 if n>1000 then raise exception 'CUSTOM_CLASS_RANGE_LIMIT';end if;
 return (select coalesce(jsonb_agg(kx_custom_class_private.standalone_projection(r,p_role) order by r.fecha,r.hora_inicio,r.id),'[]') from kx_custom_class_private.standalone r where r.club_id=p_club and r.fecha between p_from and p_to and (p_role<>'monitor' or r.monitor_id=auth.uid()));
end$$;
create function public.kx_club_custom_standalone_save_v1(
 p_club uuid,p_role text,p_request uuid,p_session uuid,p_expected_revision integer,
 p_date date,p_start time,p_end time,p_monitor uuid,p_status text,p_observation text,p_plan jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid();existing kx_custom_class_private.standalone_requests;
 r kx_custom_class_private.standalone;fingerprint bytea;payload jsonb;monitor0 uuid;monitor_name text:='';
begin
 if kx_custom_class_private.standalone_allowed(p_club,p_role) is not true then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
 perform 1 from public.clubes c where c.id=p_club and c.activo for share;
 if not found then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
 perform 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=actor_id and m.activo
 and (m.rol::text=p_role or p_role='coordinacion' and coalesce(m.coordinacion,false) and m.rol::text in ('direccion','secretaria','monitor')) for share;
 if not found or kx_event_publication_private.session_live() is not true then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
 monitor0:=p_monitor;
 if p_role='monitor' then
  if p_monitor is not null and p_monitor<>actor_id then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
  monitor0:=actor_id;
 end if;
 if monitor0 is not null then
  select left(btrim(concat_ws(' ',p.nombre,p.apellidos)),200) into monitor_name
  from public.miembros_club m join public.perfiles p on p.id=m.perfil_id where m.club_id=p_club and m.perfil_id=monitor0 and m.activo and m.rol::text='monitor' limit 1 for share of m;
  if not found then
   -- Cancellation preserves the existing monitor label even after their role ended.
   if p_role='monitor' or p_status is distinct from 'cancelada' or p_session is null then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
   select x.monitor_nombre into monitor_name from kx_custom_class_private.standalone x where x.id=p_session and x.club_id=p_club and x.monitor_id=monitor0;
   if not found then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
  end if;
 end if;
 if p_request is null or p_expected_revision is null or p_expected_revision<0 or (p_session is null and p_expected_revision<>0) or (p_session is not null and p_expected_revision=0)
 or p_date is null or not isfinite(p_date) or p_start is null or extract(second from p_start)<>0 or (p_end is not null and (p_end<=p_start or extract(second from p_end)<>0))
 or p_status is null or p_status not in ('programada','en_curso','completada','cancelada') or (p_session is null and p_status<>'programada')
 or length(coalesce(p_observation,''))>1000 or not kx_custom_class_private.valid_plan(p_plan)
 then raise exception 'CUSTOM_CLASS_INVALID';end if;
 payload:=jsonb_build_object('role',p_role,'club',p_club,'class',p_session,'revision',p_expected_revision,'fecha',p_date,'inicio',p_start,'fin',p_end,'monitor',monitor0,'estado',p_status,'observacion',coalesce(p_observation,''),'plan',p_plan);
 fingerprint:=sha256(convert_to(payload::text,'UTF8'));
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,2036));
 select * into existing from kx_custom_class_private.standalone_requests where request_id=p_request;
 if found then
  if existing.actor<>actor_id or existing.club_id<>p_club or existing.fingerprint<>fingerprint then raise exception 'CUSTOM_CLASS_REQUEST_REUSED';end if;
  select * into r from kx_custom_class_private.standalone where id=existing.class_id and club_id=p_club;
  if not found or r.custom_plan_revision<>existing.revision or (p_role='monitor' and (r.monitor_id is distinct from actor_id or r.created_by<>actor_id)) then raise exception 'CUSTOM_CLASS_STALE';end if;
  return kx_custom_class_private.standalone_projection(r,p_role)||jsonb_build_object('request_id',p_request,'revision',r.custom_plan_revision);
 end if;
 if exists(select 1 from kx_custom_class_private.requests where request_id=p_request) or exists(select 1 from public.app_mutation_requests where request_id=p_request) then raise exception 'CUSTOM_CLASS_REQUEST_REUSED';end if;
 if p_session is null then
  perform pg_advisory_xact_lock(hashtextextended(p_club::text||p_date::text,2037));
  if (select count(*) from kx_custom_class_private.standalone where club_id=p_club and fecha=p_date)>=100 then raise exception 'CUSTOM_CLASS_RANGE_LIMIT';end if;
  insert into kx_custom_class_private.standalone(club_id,created_by,fecha,hora_inicio,hora_fin,monitor_id,monitor_nombre,observacion_general,estado,custom_plan,custom_plan_revision)
  values(p_club,actor_id,p_date,p_start,p_end,monitor0,monitor_name,coalesce(p_observation,''),p_status,p_plan,1) returning * into r;
 else
  select * into r from kx_custom_class_private.standalone where id=p_session and club_id=p_club for update;
  if not found or r.custom_plan_revision<>p_expected_revision or r.estado not in ('programada','en_curso') or (p_role='monitor' and (r.created_by<>actor_id or r.monitor_id is distinct from actor_id)) then raise exception 'CUSTOM_CLASS_STALE';end if;
  update kx_custom_class_private.standalone set fecha=p_date,hora_inicio=p_start,hora_fin=p_end,monitor_id=monitor0,monitor_nombre=monitor_name,observacion_general=coalesce(p_observation,''),estado=p_status,custom_plan=p_plan,custom_plan_revision=custom_plan_revision+1,updated_at=now() where id=p_session returning * into r;
 end if;
 insert into kx_custom_class_private.standalone_requests values(p_request,actor_id,p_club,r.id,fingerprint,r.custom_plan_revision,now());
 return kx_custom_class_private.standalone_projection(r,p_role)||jsonb_build_object('request_id',p_request,'revision',r.custom_plan_revision);
end$$;
revoke all on function kx_custom_class_private.standalone_allowed(uuid,text),kx_custom_class_private.standalone_projection(kx_custom_class_private.standalone,text) from public,anon,authenticated,service_role;
revoke all on function public.kx_club_custom_standalone_monitors_v1(uuid,text),public.kx_club_custom_standalone_list_v1(uuid,text,date,date),public.kx_club_custom_standalone_save_v1(uuid,text,uuid,uuid,integer,date,time,time,uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_custom_standalone_monitors_v1(uuid,text),public.kx_club_custom_standalone_list_v1(uuid,text,date,date),public.kx_club_custom_standalone_save_v1(uuid,text,uuid,uuid,integer,date,time,time,uuid,text,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
