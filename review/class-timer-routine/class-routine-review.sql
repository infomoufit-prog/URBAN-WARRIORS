-- REVIEW ONLY. Optional saved timing routine for one exact authorized class.
-- No rewrite of custom_plan, no student data, official result, attendance, or background start.
begin;
do $$begin
 if to_regclass('public.sesiones_entrenamiento') is null or to_regclass('kx_custom_class_private.standalone') is null
 or to_regprocedure('kx_event_publication_private.session_live()') is null
 or to_regprocedure('public.monitor_asignado_a_grupo_v057(uuid)') is null
 or (select md5(prosrc) from pg_proc where oid='public.monitor_asignado_a_grupo_v057(uuid)'::regprocedure) is distinct from '91976cd0db9a488b784bfb1611309f8c'
 or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='sesiones_entrenamiento' and column_name='custom_plan_revision')
 or has_table_privilege('authenticated','public.sesiones_entrenamiento','UPDATE')
 or has_table_privilege('authenticated','kx_custom_class_private.standalone','UPDATE')
 then raise exception 'TIMER_ROUTINE_SOURCE_DRIFT';end if;
end$$;
create schema kx_training_timer_private;
revoke all on schema kx_training_timer_private from public,anon,authenticated,service_role;
create table kx_training_timer_private.gate(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_training_timer_private.gate values(true,false);
-- exact independent routine; never stored as fake class exercise, attendance or result.
create function kx_training_timer_private.valid_preset(p jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare a jsonb; k text; v numeric;
begin
 if p is null or jsonb_typeof(p)<>'object' or length(p::text)>1000 or not(p ?& array['version','mode','rounds','work','rest','warmup','sound','audio']) or (select count(*) from jsonb_object_keys(p))<>8 then return false;end if;
 if jsonb_typeof(p->'version')<>'number' or p->>'version'<>'1' or jsonb_typeof(p->'mode')<>'string' or p->>'mode' not in ('intervals','stopwatch') or jsonb_typeof(p->'sound')<>'boolean' then return false;end if;
 foreach k in array array['rounds','work','rest','warmup'] loop
  if jsonb_typeof(p->k)<>'number' or (p->>k)!~'^[0-9]{1,4}$' then return false;end if;
  v:=(p->>k)::numeric;
  if (k='rounds' and v not between 1 and 99) or (k='work' and v not between 1 and 3600) or (k='rest' and v not between 0 and 1800) or (k='warmup' and v not between 0 and 900) then return false;end if;
 end loop;
 a:=p->'audio';if a is null or jsonb_typeof(a)<>'object' or not(a ?& array['work','rest','finish','volume','countdown','vibration']) or (select count(*) from jsonb_object_keys(a))<>6 then return false;end if;
 foreach k in array array['work','rest','finish'] loop if jsonb_typeof(a->k)<>'string' or a->>k not in ('silent','bell','whistle','tone','applause') then return false;end if;end loop;
 return jsonb_typeof(a->'volume')='number' and a->>'volume'~'^[0-9]{1,3}$' and (a->>'volume')::numeric between 0 and 100 and jsonb_typeof(a->'countdown')='boolean' and jsonb_typeof(a->'vibration')='boolean';
exception when others then return false;end$$;
create table kx_training_timer_private.routines(
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubes(id) on delete cascade,
 session_id uuid unique references public.sesiones_entrenamiento(id) on delete cascade,
 standalone_id uuid unique references kx_custom_class_private.standalone(id) on delete cascade,
 source_context text not null check(source_context~'^[0-9a-f]{64}$'),
 revision integer not null check(revision>0),preset jsonb,
 updated_at timestamptz not null default now(),check((session_id is null)<>(standalone_id is null)),
 check(preset is null or kx_training_timer_private.valid_preset(preset))
);
create table kx_training_timer_private.requests(
 request_id uuid primary key, actor uuid not null, club_id uuid not null,
 routine_id uuid not null references kx_training_timer_private.routines(id) on delete cascade,
 fingerprint bytea not null, revision integer not null check(revision>0),created_at timestamptz not null default now()
);
alter table kx_training_timer_private.gate enable row level security;
alter table kx_training_timer_private.routines enable row level security;
alter table kx_training_timer_private.requests enable row level security;
revoke all on all tables in schema kx_training_timer_private from public,anon,authenticated,service_role;
revoke all on function kx_training_timer_private.valid_preset(jsonb) from public,anon,authenticated,service_role;
create function public.kx_class_timer_routine_review_v1(p_club uuid,p_role text,p_source text,p_session uuid,p_action text,p_context text default null,p_expected_revision integer default null,p_request uuid default null,p_preset jsonb default null)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); gate_on boolean; se public.sesiones_entrenamiento; st kx_custom_class_private.standalone; g public.grupos; r kx_training_timer_private.routines; replay kx_training_timer_private.requests;
 context_token text; fingerprint bytea; can_edit boolean; has_routine boolean; stale boolean; next_preset jsonb; receipt jsonb;
begin
 if actor is null or p_club is null or p_session is null or p_role is null or p_role not in ('direccion','secretaria','coordinacion','monitor') or p_source is null or p_source not in ('group','standalone') or p_action is null or p_action not in ('read','save','clear') or kx_event_publication_private.session_live() is not true then raise exception 'TIMER_ROUTINE_DENIED';end if;
 -- A disable/role revocation waits for an in-flight authorized operation.
 select enabled into gate_on from kx_training_timer_private.gate where singleton for share;
 if gate_on is not true then raise exception 'TIMER_ROUTINE_DISABLED';end if;
 perform 1 from public.clubes c where c.id=p_club and c.activo for share;
 if not found then raise exception 'TIMER_ROUTINE_DENIED';end if;
 perform 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=actor and m.activo and (m.rol::text=p_role or p_role='coordinacion' and coalesce(m.coordinacion,false) and m.rol::text in ('direccion','secretaria','monitor')) for share;
 if not found then raise exception 'TIMER_ROUTINE_DENIED';end if;
 if p_source='group' then
  select * into se from public.sesiones_entrenamiento s where s.id=p_session and s.club_id=p_club and s.ciclo_estado='activo' and s.estado in ('programada','en_curso') for update;
  if not found then raise exception 'TIMER_ROUTINE_DENIED';end if;
  select * into g from public.grupos where id=se.grupo_id and club_id=p_club and activo for share;
  if not found then raise exception 'TIMER_ROUTINE_DENIED';end if;
  if p_role='monitor' then
   if g.monitor_principal_id is distinct from actor then
    perform 1 from public.club_ambito_grupos ag join public.club_ambitos_trabajo a on a.id=ag.ambito_id and a.club_id=ag.club_id and a.activo join public.club_ambito_equipo ae on ae.ambito_id=a.id and ae.club_id=a.club_id and ae.activo where ag.club_id=p_club and ag.grupo_id=g.id and ag.activo and ae.perfil_id=actor for share of ag,a,ae;
    if not found then raise exception 'TIMER_ROUTINE_DENIED';end if;
   end if;
   if public.monitor_asignado_a_grupo_v057(g.id) is not true then raise exception 'TIMER_ROUTINE_DENIED';end if;
  end if;
  can_edit:=true;
  context_token:=encode(sha256(convert_to(jsonb_build_array(p_source,p_club,se.id,se.grupo_id,g.monitor_principal_id,se.monitor_id,se.fecha,se.hora_inicio,se.hora_fin,se.custom_plan_revision,se.serie_id)::text,'UTF8')),'hex');
  select * into r from kx_training_timer_private.routines where session_id=p_session and club_id=p_club for update;
 else
  select * into st from kx_custom_class_private.standalone s where s.id=p_session and s.club_id=p_club and s.estado in ('programada','en_curso') for update;
  if not found or p_role='monitor' and st.monitor_id is distinct from actor then raise exception 'TIMER_ROUTINE_DENIED';end if;
  -- Mirror existing standalone ownership rules: assigned third-party monitor may read, creator/self may edit.
  can_edit:=p_role<>'monitor' or st.created_by=actor and st.monitor_id=actor;
  context_token:=encode(sha256(convert_to(jsonb_build_array(p_source,p_club,st.id,st.created_by,st.monitor_id,st.fecha,st.hora_inicio,st.hora_fin,st.custom_plan_revision)::text,'UTF8')),'hex');
  select * into r from kx_training_timer_private.routines where standalone_id=p_session and club_id=p_club for update;
 end if;
 has_routine:=r.id is not null;
 stale:=has_routine and r.preset is not null and r.source_context<>context_token;
 if p_action='read' then
  if p_context is not null or p_expected_revision is not null or p_request is not null or p_preset is not null then raise exception 'TIMER_ROUTINE_INVALID';end if;
 else
  if not can_edit then raise exception 'TIMER_ROUTINE_DENIED';end if;
  if p_context is null or p_expected_revision is null or p_expected_revision<0 or p_request is null or (p_action='save' and not kx_training_timer_private.valid_preset(p_preset)) or (p_action='clear' and p_preset is not null) then raise exception 'TIMER_ROUTINE_INVALID';end if;
  if p_context<>context_token then raise exception 'TIMER_ROUTINE_STALE';end if;
  next_preset:=case when p_action='save' then p_preset else null end;
  fingerprint:=sha256(convert_to(jsonb_build_array(actor,p_club,p_role,p_source,p_session,p_action,p_context,p_expected_revision,next_preset)::text,'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,2049));
  select * into replay from kx_training_timer_private.requests where request_id=p_request;
  if found then
   if replay.actor<>actor or replay.club_id<>p_club or replay.fingerprint<>fingerprint or not has_routine or replay.routine_id<>r.id then raise exception 'TIMER_ROUTINE_CONFLICT';end if;
   if stale or r.revision<>replay.revision or r.preset is distinct from next_preset then raise exception 'TIMER_ROUTINE_STALE';end if;
  else
   if coalesce(r.revision,0)<>p_expected_revision then raise exception 'TIMER_ROUTINE_STALE';end if;
   if p_action='clear' and (not has_routine or r.preset is null) then raise exception 'TIMER_ROUTINE_INVALID';end if;
   if has_routine then
    update kx_training_timer_private.routines set preset=next_preset,source_context=context_token,revision=r.revision+1,updated_at=now() where id=r.id returning * into r;
   else
    insert into kx_training_timer_private.routines(club_id,session_id,standalone_id,source_context,revision,preset) values(p_club,case when p_source='group' then p_session end,case when p_source='standalone' then p_session end,context_token,1,next_preset) returning * into r;
   end if;
   insert into kx_training_timer_private.requests(request_id,actor,club_id,routine_id,fingerprint,revision) values(p_request,actor,p_club,r.id,fingerprint,r.revision);
  end if;
  stale:=false;
  receipt:=jsonb_build_object('request_id',p_request,'operation',p_action,'revision',r.revision);
 end if;
 return jsonb_build_object('source',p_source,'club_id',p_club,'session_id',p_session,'context',context_token,'revision',coalesce(r.revision,0),'stale',coalesce(stale,false),'can_edit',can_edit,'preset',case when stale then null else r.preset end,'confirmed',receipt);
end$$;
revoke all on function public.kx_class_timer_routine_review_v1(uuid,text,text,uuid,text,text,integer,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.kx_class_timer_routine_review_v1(uuid,text,text,uuid,text,text,integer,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
