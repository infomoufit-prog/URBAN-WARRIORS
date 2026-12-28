-- 20236 · personalized one-off classes. Review only; apply after approval.
-- Preserve the existing canonical group/session/attendance/reservation model.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.app_guardar_sesion(uuid,uuid,uuid,date,time,time,text,text,text,text)'::regprocedure) is distinct from 'a1b6236acc130b8a9243b2fbb495e00a'
 or (select md5(prosrc) from pg_proc where oid='public.app_mutate_v160(text,jsonb,uuid)'::regprocedure) is distinct from '30d4c328caa1d75fdec88681ddfc7503'
 or (select md5(prosrc) from pg_proc where oid='public.monitor_asignado_a_grupo_v057(uuid)'::regprocedure) is distinct from '91976cd0db9a488b784bfb1611309f8c'
 or has_table_privilege('authenticated','public.sesiones_entrenamiento','INSERT')
 or has_table_privilege('authenticated','public.sesiones_entrenamiento','UPDATE')
 or has_table_privilege('anon','public.sesiones_entrenamiento','SELECT')
 then raise exception 'CUSTOM_CLASS_SOURCE_DRIFT';end if;
end$$;
alter table public.sesiones_entrenamiento
 add column custom_plan jsonb,
 add column custom_plan_revision integer not null default 0,
 add constraint kx_custom_class_plan_revision check ((custom_plan is null and custom_plan_revision=0) or (custom_plan is not null and jsonb_typeof(custom_plan)='object' and custom_plan_revision>0 and serie_id is null));
create schema kx_custom_class_private;
revoke all on schema kx_custom_class_private from public,anon,authenticated,service_role;
-- Old clients can still edit normal sessions; a personalized class may never
-- change its owning group/tenant, so its attendance and reservations remain valid.
create function kx_custom_class_private.preserve_session_group() returns trigger language plpgsql set search_path='' as $$
begin
 if old.custom_plan is not null and (new.club_id is distinct from old.club_id or new.grupo_id is distinct from old.grupo_id) then raise exception 'CUSTOM_CLASS_GROUP_IMMUTABLE';end if;
 return new;
end$$;
revoke all on function kx_custom_class_private.preserve_session_group() from public,anon,authenticated,service_role;
create trigger kx_custom_class_group_guard before update of club_id,grupo_id on public.sesiones_entrenamiento for each row execute function kx_custom_class_private.preserve_session_group();

create table kx_custom_class_private.requests(
 request_id uuid primary key, actor uuid not null, club_id uuid not null,
 session_id uuid not null references public.sesiones_entrenamiento(id) on delete cascade,
 fingerprint bytea not null, revision integer not null check(revision>0), created_at timestamptz not null default now()
);
alter table kx_custom_class_private.requests enable row level security;
revoke all on kx_custom_class_private.requests from public,anon,authenticated,service_role;

create function kx_custom_class_private.valid_plan(p_plan jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare exercise jsonb; k text; v jsonb; upper_bound integer;
begin
 if p_plan is null or jsonb_typeof(p_plan)<>'object' or pg_column_size(p_plan)>16000 then return false;end if;
 if not (p_plan ?& array['version','title','exercises']) or exists(select 1 from jsonb_object_keys(p_plan) x where x not in ('version','title','exercises')) or p_plan->'version' is distinct from '1'::jsonb then return false;end if;
 if p_plan->'title' <> 'null'::jsonb and (jsonb_typeof(p_plan->'title')<>'string' or length(btrim(p_plan->>'title')) not between 1 and 100 or p_plan->>'title' ~ '[[:cntrl:]]') then return false;end if;
 if jsonb_typeof(p_plan->'exercises')<>'array' then return false;end if;
 if jsonb_array_length(p_plan->'exercises') not between 1 and 12 then return false;end if;
 for exercise in select value from jsonb_array_elements(p_plan->'exercises') loop
  if jsonb_typeof(exercise)<>'object' then return false;end if;
  if not (exercise ?& array['kind','name','duration_min','rounds','reps','intensity']) or exists(select 1 from jsonb_object_keys(exercise) x where x not in ('kind','name','duration_min','rounds','reps','intensity')) then return false;end if;
  if jsonb_typeof(exercise->'kind')<>'string' or exercise->>'kind' not in ('jump_rope','burpees','running','custom') then return false;end if;
  if exercise->>'kind'='custom' then
   if jsonb_typeof(exercise->'name')<>'string' or length(btrim(exercise->>'name')) not between 1 and 80 or exercise->>'name' ~ '[[:cntrl:]]' then return false;end if;
  elsif exercise->'name' is distinct from 'null'::jsonb then return false;end if;
  foreach k in array array['duration_min','rounds','reps'] loop
   v:=exercise->k;upper_bound:=case k when 'duration_min' then 240 when 'rounds' then 50 else 1000 end;
   if v is distinct from 'null'::jsonb then
    if jsonb_typeof(v)<>'number' or v::text !~ '^[0-9]{1,4}$' then return false;end if;
    if (v::text)::integer not between 1 and upper_bound then return false;end if;
   end if;
  end loop;
  if exercise->'intensity' is distinct from 'null'::jsonb and (jsonb_typeof(exercise->'intensity')<>'string' or exercise->>'intensity' not in ('low','moderate','high')) then return false;end if;
 end loop;
 return true;
end$$;
revoke all on function kx_custom_class_private.valid_plan(jsonb) from public,anon,authenticated,service_role;

-- New narrow entry point calls the existing governed save inside the same transaction.
-- Role supplied by the selected space is validated independently against active real club memberships.
create function public.kx_club_custom_class_save_v1(
 p_club uuid,p_role text,p_request uuid,p_session uuid,p_group uuid,p_expected_revision integer,
 p_date date,p_start time,p_end time,p_monitor text,p_status text,p_observation text,p_code text,p_plan jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); existing kx_custom_class_private.requests; se public.sesiones_entrenamiento; result jsonb; sid uuid; fingerprint bytea; revision integer; payload jsonb;
begin
 if actor_id is null or p_club is null or p_group is null or p_request is null or p_role is null or p_role not in ('direccion','secretaria','coordinacion','monitor') then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
 perform 1 from public.clubes c where c.id=p_club and c.activo for share;
 if not found then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
 perform 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=actor_id and m.activo
   and (m.rol::text=p_role or p_role='coordinacion' and coalesce(m.coordinacion,false) and m.rol::text in ('direccion','secretaria','monitor')) for share;
 if not found then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
 perform 1 from public.grupos g where g.id=p_group and g.club_id=p_club and g.activo for share;
 if not found then raise exception 'CUSTOM_CLASS_GROUP_REQUIRED';end if;
 if p_role='monitor' and not public.monitor_asignado_a_grupo_v057(p_group) then raise exception 'CUSTOM_CLASS_NOT_AUTHORIZED';end if;
 if p_expected_revision is null or p_expected_revision<0 or (p_session is null and p_expected_revision<>0) or (p_session is not null and p_expected_revision=0)
 or p_date is null or not isfinite(p_date) or p_start is null or (p_end is not null and p_end<=p_start)
 or p_status is null or p_status not in ('programada','en_curso') or (p_session is null and p_status<>'programada')
 or length(coalesce(p_monitor,''))>100 or length(coalesce(p_observation,''))>1000 or length(coalesce(p_code,''))>60
 or not kx_custom_class_private.valid_plan(p_plan) then raise exception 'CUSTOM_CLASS_INVALID';end if;
 payload:=jsonb_build_object('club_id',p_club,'id',p_session,'grupo_id',p_group,'fecha',p_date,'hora_inicio',p_start,'hora_fin',p_end,'monitor_nombre',coalesce(p_monitor,''),'estado',p_status,'observacion_general',coalesce(p_observation,''),'codigo_acceso',coalesce(p_code,''));
 fingerprint:=sha256(convert_to(jsonb_build_object('role',p_role,'payload',payload,'revision',p_expected_revision,'plan',p_plan)::text,'UTF8'));
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,2036));
 select * into existing from kx_custom_class_private.requests where request_id=p_request;
 if found then
  if existing.actor<>actor_id or existing.club_id<>p_club or existing.fingerprint<>fingerprint then raise exception 'CUSTOM_CLASS_REQUEST_REUSED';end if;
  select * into se from public.sesiones_entrenamiento where id=existing.session_id and club_id=p_club and grupo_id=p_group and ciclo_estado='activo';
  if not found or se.custom_plan_revision<>existing.revision or se.custom_plan is distinct from p_plan or se.fecha<>p_date or se.hora_inicio<>p_start or se.hora_fin is distinct from p_end or se.estado<>p_status then raise exception 'CUSTOM_CLASS_STALE';end if;
  return jsonb_build_object('id',se.id,'revision',se.custom_plan_revision,'request_id',p_request,'plan',se.custom_plan);
 end if;
 if exists(select 1 from public.app_mutation_requests where request_id=p_request) then raise exception 'CUSTOM_CLASS_REQUEST_REUSED';end if;
 if p_session is not null then
  select * into se from public.sesiones_entrenamiento where id=p_session and club_id=p_club for update;
  if not found or se.grupo_id<>p_group or se.serie_id is not null or se.ciclo_estado<>'activo' or se.custom_plan is null
  or se.custom_plan_revision<>p_expected_revision or se.estado not in ('programada','en_curso') or se.estado<>p_status then raise exception 'CUSTOM_CLASS_STALE';end if;
 end if;
 result:=public.app_mutate_v160('sesion.guardar',payload,p_request);
 if result->>'ok' is distinct from 'true' or result->>'operation' is distinct from 'sesion.guardar' or result->>'request_id' is distinct from p_request::text or result->>'backend_version' is distinct from '1.6.0' then raise exception 'CUSTOM_CLASS_UNCONFIRMED';end if;
 begin sid:=(result#>>'{data,id}')::uuid;exception when others then raise exception 'CUSTOM_CLASS_UNCONFIRMED';end;
 if sid is null or (p_session is not null and sid<>p_session) then raise exception 'CUSTOM_CLASS_UNCONFIRMED';end if;
 update public.sesiones_entrenamiento set custom_plan=p_plan,custom_plan_revision=p_expected_revision+1
 where id=sid and club_id=p_club and grupo_id=p_group and serie_id is null and ciclo_estado='activo' and custom_plan_revision=p_expected_revision and fecha=p_date and hora_inicio=p_start and hora_fin is not distinct from p_end and estado=p_status
 returning custom_plan_revision into revision;
 if not found then raise exception 'CUSTOM_CLASS_UNCONFIRMED';end if;
 insert into kx_custom_class_private.requests(request_id,actor,club_id,session_id,fingerprint,revision)
 values(p_request,actor_id,p_club,sid,fingerprint,revision);
 return jsonb_build_object('id',sid,'revision',revision,'request_id',p_request,'plan',p_plan);
end$$;
revoke all on function public.kx_club_custom_class_save_v1(uuid,text,uuid,uuid,uuid,integer,date,time,time,text,text,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_custom_class_save_v1(uuid,text,uuid,uuid,uuid,integer,date,time,time,text,text,text,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
