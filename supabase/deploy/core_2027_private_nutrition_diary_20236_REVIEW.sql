-- Private adult diary and descriptive coaching report. No public visibility,
-- calorie estimates, targets, prescriptions or AI transmission. Additive only.
begin;
create schema kx_nutrition_private;
revoke all on schema kx_nutrition_private from public,anon,authenticated,service_role;
create table kx_nutrition_private.consents(
 owner_id uuid primary key references public.perfiles(id) on delete cascade, version text not null check(version='nutrition-20236.1'), accepted_at timestamptz not null default now()
);
create table kx_nutrition_private.entries(
 id uuid primary key,owner_id uuid not null references public.perfiles(id) on delete cascade,
 scope_kind text not null check(scope_kind in ('member','competitor','prep')),scope_id uuid not null,
 kind text not null check(kind in ('meal','training','weight')),day date not null,
 meal text,food text,quantity numeric(12,3),unit text,method text,
 activity text,minutes int,intensity text,weight_kg numeric(6,3),measurement_time time(0),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),revision int not null default 1,
 check(coalesce((kind='meal' and meal in('breakfast','lunch','dinner','snack','other') and length(food) between 1 and 160 and quantity>0 and quantity<=100000 and unit in('g','kg','ml','l','unit','portion','cup','spoon','other') and (method is null or length(method)<=180) and activity is null and minutes is null and intensity is null and weight_kg is null and measurement_time is null) or
 (kind='training' and meal is null and food is null and quantity is null and unit is null and method is null and length(activity) between 1 and 120 and minutes between 1 and 1440 and intensity in('light','moderate','vigorous','unknown') and weight_kg is null and measurement_time is null) or
 (kind='weight' and meal is null and food is null and quantity is null and unit is null and method is null and activity is null and minutes is null and intensity is null and weight_kg between 15 and 300 and measurement_time is not null),false))
);
create index nutrition_entry_scope on kx_nutrition_private.entries(owner_id,scope_kind,scope_id,day,id);
create table kx_nutrition_private.grants(
 id uuid primary key,owner_id uuid not null references public.perfiles(id) on delete cascade,coach_id uuid not null references public.perfiles(id) on delete cascade,
 scope_kind text not null check(scope_kind in ('member','competitor','prep')),scope_id uuid not null,club_id uuid,
 date_from date not null,date_to date not null,created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '14 days',revoked_at timestamptz,
 check(owner_id<>coach_id and date_to>=date_from and date_to-date_from<=61)
);
create unique index nutrition_one_active_grant on kx_nutrition_private.grants(owner_id,coach_id,scope_kind,scope_id) where revoked_at is null;
create index nutrition_coach_grants on kx_nutrition_private.grants(coach_id,club_id,scope_kind,scope_id);
create table kx_nutrition_private.requests(
 id uuid primary key,actor uuid not null references public.perfiles(id) on delete cascade,operation text not null,payload_hash text not null,result jsonb not null,created_at timestamptz not null default now()
);
create table kx_nutrition_private.goals(
 id uuid primary key,owner_id uuid not null references public.perfiles(id) on delete cascade,
 scope_kind text not null check(scope_kind in ('member','competitor','prep')),scope_id uuid not null,
 goal_kind text not null check(goal_kind in ('training_log','meal_log','qualitative')),
 title text not null check(length(btrim(title)) between 1 and 120),notes text not null default '' check(length(notes)<=250),
 starts_on date not null,ends_on date not null,goal_count int,
 status text not null default 'active' check(status in ('active','paused','completed')),
 revision int not null default 1,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(ends_on>=starts_on and ends_on-starts_on<=365),
 check(coalesce((goal_kind='qualitative' and goal_count is null) or (goal_kind in ('training_log','meal_log') and goal_count between 1 and 100),false))
);
create index nutrition_goals_scope on kx_nutrition_private.goals(owner_id,scope_kind,scope_id,starts_on,id);
alter table kx_nutrition_private.goals enable row level security;
alter table kx_nutrition_private.consents enable row level security;
alter table kx_nutrition_private.entries enable row level security;
alter table kx_nutrition_private.grants enable row level security;
alter table kx_nutrition_private.requests enable row level security;
revoke all on all tables in schema kx_nutrition_private from public,anon,authenticated,service_role;
create function kx_nutrition_private.adult(a uuid) returns boolean language sql stable set search_path='' as $$
 select a is not null and kx_fed_event_transfer_private.active_account(a) and exists(select 1 from public.kombax_account_private_r117 x where x.perfil_id=a and x.fecha_nacimiento<=(current_date-interval '18 years')::date and x.fecha_nacimiento>=(current_date-interval '120 years')::date)
$$;
-- Resolve canonical subject from the original account and registration; never use
-- selected browser role, organizer permission, or a guessed name as authorization.
create function kx_nutrition_private.subject(k text,i uuid)
returns table(owner_id uuid,club_id uuid,member_id uuid,competitor_id uuid,prep_id uuid,label text,subject_name text)
language plpgsql stable set search_path='' as $$
declare p public.kombax_competition_preparations_v216; r record; s record; c record;
begin
 if k='member' then
  return query select m.perfil_id,m.club_id,m.id,null::uuid,null::uuid,cl.nombre,btrim(concat_ws(' ',m.nombre,m.apellidos)) from public.socios m join public.clubes cl on cl.id=m.club_id and cl.activo
  where m.id=i and m.estado='activo' and m.kombax_acceso_estado='activo' and m.kombax_acceso_modo='alumno' and kx_nutrition_private.adult(m.perfil_id)
   and (m.fecha_nacimiento is null or m.fecha_nacimiento<=(current_date-interval '18 years')::date)
   and exists(select 1 from public.miembros_club mc where mc.club_id=m.club_id and mc.perfil_id=m.perfil_id and mc.activo and mc.rol::text='alumno');
 elsif k='competitor' then
  return query select d.perfil_id,null::uuid,null::uuid,d.id,null::uuid,d.nombre_publico,d.nombre_publico from public.perfiles_kombax_directos d
  where d.id=i and d.tipo='competidor' and d.estado='activo' and kx_nutrition_private.adult(d.perfil_id) and (d.fecha_nacimiento_verificada is null or d.fecha_nacimiento_verificada<=(current_date-interval '18 years')::date);
 elsif k='prep' then
  select * into p from public.kombax_competition_preparations_v216 where id=i and status in('active','completed','archived');
  if p.id is null then return;end if;
  if p.socio_id is not null then
   select * into s from kx_nutrition_private.subject('member',p.socio_id);
   if not found or p.club_id is distinct from s.club_id then return;end if;
  elsif p.competitor_profile_id is not null then
   select * into s from kx_nutrition_private.subject('competitor',p.competitor_profile_id);
   if not found then return;end if;
  else return;end if;
  if p.event_source='club_event' then
   if p.socio_id is null or not exists(select 1 from public.evento_participantes ep join public.eventos_competicion e on e.id=ep.evento_id and e.club_id=ep.club_id and e.ciclo_estado='activo'
     where ep.id=p.internal_participant_id and ep.evento_id=p.internal_event_id and ep.club_id=p.club_id and ep.socio_id=p.socio_id and not ep.externo) then return;end if;
  elsif p.event_source='kombax_event' then
   if not exists(select 1 from public.kombax_evento_participantes_publicos ep join public.kombax_social_perfiles sp on sp.id=ep.competidor_social_profile_id
     left join public.identidades_sociales si on si.id=sp.identidad_social_id
     where ep.id=p.public_participant_id and ep.evento_id=p.event_id and ep.origen<>'externa'
     and ((p.competitor_profile_id is not null and sp.sujeto_tipo='perfil_directo' and sp.perfil_directo_id=p.competitor_profile_id)
       or (p.socio_id is not null and sp.sujeto_tipo='miembro' and si.socio_origen_id=p.socio_id and si.perfil_id=s.owner_id))) then return;end if;
  else return;end if;
  return query select s.owner_id,p.club_id,s.member_id,s.competitor_id,p.id,p.title,s.subject_name;
 end if;
end$$;
create function kx_nutrition_private.monitor(c uuid,m uuid,a uuid) returns boolean language sql stable set search_path='' as $$
 select c is not null and m is not null and a is not null and exists(select 1 from public.miembros_club mc where mc.club_id=c and mc.perfil_id=a and mc.activo and mc.rol::text='monitor')
 and (
 exists(select 1 from public.club_ambito_socios ax join public.club_ambitos_trabajo w on w.id=ax.ambito_id and w.club_id=ax.club_id and w.activo
 join public.club_ambito_equipo ae on ae.ambito_id=w.id and ae.club_id=w.club_id and ae.activo and ae.gestionar_seguimiento where ax.club_id=c and ax.socio_id=m and ax.activo and ae.perfil_id=a)
 or exists(select 1 from public.socio_disciplinas sd join public.grupos g on g.id=sd.grupo_id and g.club_id=sd.club_id and g.activo
 where sd.club_id=c and sd.socio_id=m and sd.activa and (g.monitor_principal_id=a or exists(select 1 from public.club_ambito_grupos ag join public.club_ambitos_trabajo w on w.id=ag.ambito_id and w.club_id=ag.club_id and w.activo
 join public.club_ambito_equipo ae on ae.ambito_id=w.id and ae.club_id=w.club_id and ae.activo and ae.gestionar_seguimiento where ag.club_id=c and ag.grupo_id=g.id and ag.activo and ae.perfil_id=a))))
$$;
create function kx_nutrition_private.coach_allowed(k text,i uuid,a uuid) returns boolean language plpgsql stable set search_path='' as $$
declare s record;
begin
 if not kx_nutrition_private.adult(a) then return false;end if;
 select * into s from kx_nutrition_private.subject(k,i);if not found or a=s.owner_id or not exists(select 1 from kx_nutrition_private.consents c where c.owner_id=s.owner_id) then return false;end if;
 if s.member_id is not null then
  if not kx_nutrition_private.monitor(s.club_id,s.member_id,a) then return false;end if;
  -- Event weight history requires the existing specific preparation read grant.
  if k='prep' then return exists(select 1 from public.kombax_preparation_access_v216 x where x.preparation_id=s.prep_id and x.perfil_id=a and x.status='active' and x.role_code in('trainer','preparer') and 'read'=any(x.permissions));end if;
  return k='member';
 elsif k='prep' then
  -- A direct competitor can share with their already authorized preparation
  -- trainer/preparer; no generic professional manager or organizer access.
  return exists(select 1 from public.kombax_preparation_access_v216 x join public.perfiles_kombax_directos d on d.perfil_id=a and d.tipo='profesional' and d.estado='activo' where x.preparation_id=s.prep_id and x.perfil_id=a and x.status='active' and x.role_code in('trainer','preparer') and 'read'=any(x.permissions))
  and (s.club_id is null or exists(select 1 from public.miembros_club m where m.club_id=s.club_id and m.perfil_id=a and m.activo and m.rol::text='monitor'));
 end if;
 return false;
end$$;
create function kx_nutrition_private.consented(a uuid) returns boolean language sql stable set search_path='' as $$select exists(select 1 from kx_nutrition_private.consents where owner_id=a and version='nutrition-20236.1')$$;
create function kx_nutrition_private.valid_range(a date,b date) returns boolean language sql stable set search_path='' as $$
 select a is not null and b is not null and a<=b and b-a<=61 and a>=current_date-interval '5 years' and b<=current_date
$$;
create function kx_nutrition_private.projection(x kx_nutrition_private.entries) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',x.id,'kind',x.kind,'day',x.day,'meal',x.meal,'food',x.food,'quantity',x.quantity,'unit',x.unit,'method',x.method,'activity',x.activity,'minutes',x.minutes,'intensity',x.intensity,'weight_kg',x.weight_kg,'measurement_time',to_char(x.measurement_time,'HH24:MI'),'revision',x.revision)
$$;
create function kx_nutrition_private.report(k text,i uuid,a date,b date) returns jsonb language plpgsql stable set search_path='' as $$
declare s record; items jsonb; weigh jsonb; attended jsonb;n int;
begin
 if not kx_nutrition_private.valid_range(a,b) then raise exception 'NUTRITION_RANGE';end if;
 select * into s from kx_nutrition_private.subject(k,i);if not found then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 select count(*) into n from kx_nutrition_private.entries where owner_id=s.owner_id and scope_kind=k and scope_id=i and day between a and b;
 if n>1800 then raise exception 'NUTRITION_RANGE_TOO_MANY';end if;
 select coalesce(jsonb_agg(kx_nutrition_private.projection(x) order by x.day,x.kind,x.created_at,x.id),'[]') into items from kx_nutrition_private.entries x where x.owner_id=s.owner_id and x.scope_kind=k and x.scope_id=i and x.day between a and b;
 -- Same canonical preparation weights. Exclude target, notes, photos and other
 -- preparers' names, even if an old weight read endpoint would expose them.
 select coalesce(jsonb_agg(jsonb_build_object('measured_at',q.measured_at,'weight_kg',q.weight_kg,'verification',q.verification_kind) order by q.measured_at),'[]') into weigh
 from (select m.measured_at,m.weight_kg,m.verification_kind from public.kombax_weight_measurements_v216 m where m.preparation_id=s.prep_id and (m.measured_at at time zone 'Europe/Madrid')::date between a and b order by m.measured_at,m.id limit 501) q;
 if jsonb_array_length(weigh)>500 then raise exception 'NUTRITION_RANGE_TOO_MANY';end if;
 select coalesce(jsonb_agg(jsonb_build_object('day',q.fecha,'activity',q.nombre,'scheduled_minutes',q.minutes,'attendance',q.estado) order by q.fecha,q.id),'[]') into attended
 from (select se.fecha,gr.nombre,extract(epoch from (se.hora_fin-se.hora_inicio))/60 minutes,at.estado::text estado,se.id
 from public.asistencias at join public.sesiones_entrenamiento se on se.id=at.sesion_id and se.club_id=at.club_id and se.ciclo_estado='activo'
 left join public.grupos gr on gr.id=se.grupo_id and gr.club_id=se.club_id
 where at.club_id=s.club_id and at.socio_id=s.member_id and at.ciclo_estado='activo' and at.estado::text in ('presente','retraso') and se.fecha between a and b
 and se.hora_fin>se.hora_inicio order by se.fecha,se.id limit 501) q;
 if jsonb_array_length(attended)>500 then raise exception 'NUTRITION_RANGE_TOO_MANY';end if;
 return jsonb_build_object('scope_kind',k,'scope_id',i,'label',s.label,'subject_name',s.subject_name,'date_from',a,'date_to',b,'entries',items,'weights',weigh,'attendance',attended);
end$$;
create function public.app_kx_nutrition_context_20236(p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s record; extras jsonb; candidates jsonb; grants jsonb; goals jsonb;
begin
 if not kx_event_publication_private.session_live() then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 select * into s from kx_nutrition_private.subject(p_kind,p_id);
 if not found or s.owner_id<>auth.uid() then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'label',q.label) order by q.label,q.id),'[]') into extras from (
 select p.id,z.label from public.kombax_competition_preparations_v216 p cross join lateral kx_nutrition_private.subject('prep',p.id) z
 where z.owner_id=s.owner_id and ((p_kind='member' and z.member_id=s.member_id) or (p_kind='competitor' and z.competitor_id=s.competitor_id)) order by p.updated_at desc limit 80) q;
 select coalesce(jsonb_agg(jsonb_build_object('id',q.perfil_id,'name',btrim(concat_ws(' ',q.nombre,q.apellidos))) order by q.nombre,q.apellidos),'[]') into candidates from (
 select distinct pp.id perfil_id,pp.nombre,pp.apellidos from public.perfiles pp join (
  select m.perfil_id from public.miembros_club m where m.club_id=s.club_id and m.activo and m.rol::text='monitor'
  union select g.perfil_id from public.kombax_preparation_access_v216 g where g.preparation_id=s.prep_id and g.status='active' and g.role_code in('trainer','preparer')
 ) a on a.perfil_id=pp.id where kx_nutrition_private.coach_allowed(p_kind,p_id,pp.id) limit 100) q;
 select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'coach_id',g.coach_id,'name',btrim(concat_ws(' ',pp.nombre,pp.apellidos)),'date_from',g.date_from,'date_to',g.date_to,'expires_at',g.expires_at,'revoked_at',g.revoked_at,'active',g.revoked_at is null and g.expires_at>now() and kx_nutrition_private.coach_allowed(p_kind,p_id,g.coach_id)) order by g.created_at desc),'[]') into grants from (select * from kx_nutrition_private.grants where owner_id=auth.uid() and scope_kind=p_kind and scope_id=p_id order by created_at desc limit 100) g join public.perfiles pp on pp.id=g.coach_id;
 select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'goal_kind',g.goal_kind,'title',g.title,'notes',g.notes,'starts_on',g.starts_on,'ends_on',g.ends_on,'goal_count',g.goal_count,'status',g.status,'revision',g.revision,'progress',case
 when g.goal_kind='training_log' then (select count(*) from kx_nutrition_private.entries e where e.owner_id=g.owner_id and e.scope_kind=g.scope_kind and e.scope_id=g.scope_id and e.kind='training' and e.day between g.starts_on and g.ends_on)
 when g.goal_kind='meal_log' then (select count(distinct e.day) from kx_nutrition_private.entries e where e.owner_id=g.owner_id and e.scope_kind=g.scope_kind and e.scope_id=g.scope_id and e.kind='meal' and e.day between g.starts_on and g.ends_on)
 else null end) order by g.starts_on,g.id),'[]') into goals
 from kx_nutrition_private.goals g where g.owner_id=auth.uid() and g.scope_kind=p_kind and g.scope_id=p_id and kx_nutrition_private.consented(s.owner_id);
 return jsonb_build_object('goals',goals,'label',s.label,'scope_kind',p_kind,'scope_id',p_id,'preparations',extras,'candidates',candidates,'grants',grants,'consented',kx_nutrition_private.consented(s.owner_id));
end$$;
create function public.app_kx_nutrition_report_20236(p_kind text,p_id uuid,p_from date,p_to date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s record;
begin
 if not kx_event_publication_private.session_live() then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 select * into s from kx_nutrition_private.subject(p_kind,p_id);
 if not found or s.owner_id<>auth.uid() or not kx_nutrition_private.consented(auth.uid()) then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 return kx_nutrition_private.report(p_kind,p_id,p_from,p_to);
end$$;
create function public.app_kx_nutrition_mutate_20236(p_kind text,p_id uuid,p_operation text,p_data jsonb,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare s record;o uuid:=auth.uid();h text;prev kx_nutrition_private.requests;row0 kx_nutrition_private.entries;r kx_nutrition_private.entries;g kx_nutrition_private.grants;rid uuid;rev int;day0 date;typ text;out jsonb;meal0 text;food0 text;qty numeric;unit0 text;method0 text;act0 text;mins int;intensity0 text;weight0 numeric;time0 time;coach uuid;from0 date;to0 date;goal0 kx_nutrition_private.goals;goal_kind0 text;goal_title text;goal_notes text;goal_status text;goal_target int;
begin
 if not kx_event_publication_private.session_live() or p_request is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>10000 then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 -- Revocation remains possible for the original grant owner even after losing
 -- eligibility/member linkage. It never grants access to the underlying data.
 if p_operation='revoke' then
  if p_data->>'confirmed' is distinct from 'true' then raise exception 'NUTRITION_CONFIRM';end if;
  update kx_nutrition_private.grants set revoked_at=coalesce(revoked_at,now()) where id=(p_data->>'id')::uuid and owner_id=o and scope_kind=p_kind and scope_id=p_id returning * into g;
  if not found then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
  return jsonb_build_object('id',g.id,'revoked',true);
 end if;
 select * into s from kx_nutrition_private.subject(p_kind,p_id);if not found or s.owner_id<>o or not kx_nutrition_private.consented(o) then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 h:=encode(sha256(convert_to(jsonb_build_array(p_kind,p_id,p_operation,p_data)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended('nutrition:'||o::text,0));
 if not kx_nutrition_private.consented(o) then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 select * into prev from kx_nutrition_private.requests where id=p_request;
 if found then
  if prev.actor<>o or prev.operation<>p_operation or prev.payload_hash<>h then raise exception 'NUTRITION_REQUEST_CONFLICT';end if;
  return prev.result;
 end if;
 rid:=(p_data->>'id')::uuid;
 if p_operation in ('goal_save','goal_delete') then
  if rid is null then raise exception 'NUTRITION_INVALID';end if;
  rev:=coalesce((p_data->>'revision')::int,0);
  select * into goal0 from kx_nutrition_private.goals where id=rid for update;
  if found and (goal0.owner_id<>o or goal0.scope_kind<>p_kind or goal0.scope_id<>p_id or goal0.revision<>rev) then raise exception 'NUTRITION_CONFLICT';end if;
  if goal0.id is null and rev<>0 then raise exception 'NUTRITION_CONFLICT';end if;
  if p_operation='goal_delete' then
   if goal0.id is null or p_data->>'confirmed' is distinct from 'true' then raise exception 'NUTRITION_CONFIRM';end if;
   delete from kx_nutrition_private.goals where id=rid and owner_id=o;
   out:=jsonb_build_object('id',rid,'deleted',true);
  else
   goal_kind0:=p_data->>'goal_kind';goal_title:=btrim(coalesce(p_data->>'title',''));goal_notes:=btrim(coalesce(p_data->>'notes',''));
   from0:=(p_data->>'starts_on')::date;to0:=(p_data->>'ends_on')::date;goal_target:=(p_data->>'goal_count')::int;goal_status:=p_data->>'status';
   if goal_kind0 is null or goal_kind0 not in ('training_log','meal_log','qualitative') or goal_status is null or goal_status not in ('active','paused','completed') or length(goal_title) not between 1 and 120 or length(goal_notes)>250 or from0 is null or to0 is null or from0<((now() at time zone 'Europe/Madrid')::date-365) or from0>((now() at time zone 'Europe/Madrid')::date+365) or to0<from0 or to0-from0>365 or (goal_kind0='qualitative' and goal_target is not null) or (goal_kind0<>'qualitative' and (goal_target is null or goal_target not between 1 and 100)) then raise exception 'NUTRITION_INVALID';end if;
   if goal0.id is null then
    if (select count(*) from kx_nutrition_private.goals where owner_id=o and scope_kind=p_kind and scope_id=p_id)>=100 then raise exception 'NUTRITION_GOAL_LIMIT';end if;
    insert into kx_nutrition_private.goals(id,owner_id,scope_kind,scope_id,goal_kind,title,notes,starts_on,ends_on,goal_count,status) values(rid,o,p_kind,p_id,goal_kind0,goal_title,goal_notes,from0,to0,goal_target,goal_status) returning * into goal0;
   else
    update kx_nutrition_private.goals set goal_kind=goal_kind0,title=goal_title,notes=goal_notes,starts_on=from0,ends_on=to0,goal_count=goal_target,status=goal_status,revision=revision+1,updated_at=now() where id=rid returning * into goal0;
   end if;
   out:=jsonb_build_object('id',goal0.id,'revision',goal0.revision);
  end if;
 elsif p_operation in('save','delete') then
  if rid is null then raise exception 'NUTRITION_INVALID';end if;
  rev:=coalesce((p_data->>'revision')::int,0);
  select * into row0 from kx_nutrition_private.entries where id=rid for update;
  if found and (row0.owner_id<>o or row0.scope_kind<>p_kind or row0.scope_id<>p_id or row0.revision<>rev) then raise exception 'NUTRITION_CONFLICT';end if;
  if row0.id is null and rev<>0 then raise exception 'NUTRITION_CONFLICT';end if;
  if p_operation='delete' then
   if p_data->>'confirmed' is distinct from 'true' or row0.id is null then raise exception 'NUTRITION_CONFIRM';end if;
   delete from kx_nutrition_private.entries where id=rid and owner_id=o;out:=jsonb_build_object('id',rid,'deleted',true);
  else
   day0:=(p_data->>'day')::date;typ:=p_data->>'kind';
   if not kx_nutrition_private.valid_range(day0,day0) or typ is null or typ not in('meal','training','weight') or (row0.id is not null and row0.kind<>typ) then raise exception 'NUTRITION_INVALID';end if;
   if typ='meal' then meal0:=p_data->>'meal';food0:=btrim(coalesce(p_data->>'food',''));qty:=(p_data->>'quantity')::numeric;unit0:=p_data->>'unit';method0:=nullif(btrim(coalesce(p_data->>'method','')),'');
    if meal0 is null or meal0 not in('breakfast','lunch','dinner','snack','other') or length(food0) not between 1 and 160 or qty is null or qty<=0 or qty>100000 or scale(qty)>3 or unit0 is null or unit0 not in('g','kg','ml','l','unit','portion','cup','spoon','other') or length(coalesce(method0,''))>180 then raise exception 'NUTRITION_INVALID';end if;
   elsif typ='training' then act0:=btrim(coalesce(p_data->>'activity',''));mins:=(p_data->>'minutes')::int;intensity0:=p_data->>'intensity';
    if length(act0) not between 1 and 120 or mins is null or mins not between 1 and 1440 or intensity0 is null or intensity0 not in('light','moderate','vigorous','unknown') then raise exception 'NUTRITION_INVALID';end if;
   else
    if p_data->>'measurement_time' is null or p_data->>'measurement_time' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'NUTRITION_INVALID';end if;
    time0:=(p_data->>'measurement_time')::time;weight0:=(p_data->>'weight_kg')::numeric;
    if weight0 is null or weight0 not between 15 and 300 or scale(weight0)>3 or (day0+time0)>date_trunc('minute',now() at time zone 'Europe/Madrid') then raise exception 'NUTRITION_INVALID';end if;
   end if;
   if row0.id is null then
    if (select count(*) from kx_nutrition_private.entries where owner_id=o and day=day0)>=50 then raise exception 'NUTRITION_DAILY_LIMIT';end if;
    insert into kx_nutrition_private.entries(id,owner_id,scope_kind,scope_id,kind,day,meal,food,quantity,unit,method,activity,minutes,intensity,weight_kg,measurement_time) values(rid,o,p_kind,p_id,typ,day0,meal0,food0,qty,unit0,method0,act0,mins,intensity0,weight0,time0) returning * into r;
   else
    update kx_nutrition_private.entries set day=day0,meal=meal0,food=food0,quantity=qty,unit=unit0,method=method0,activity=act0,minutes=mins,intensity=intensity0,weight_kg=weight0,measurement_time=time0,updated_at=now(),revision=revision+1 where id=rid returning * into r;
   end if;
   out:=kx_nutrition_private.projection(r);
  end if;
 elsif p_operation='share' then
  coach:=(p_data->>'coach_id')::uuid;from0:=(p_data->>'date_from')::date;to0:=(p_data->>'date_to')::date;
  if p_data->>'confirmed' is distinct from 'true' or not kx_nutrition_private.valid_range(from0,to0) or not kx_nutrition_private.coach_allowed(p_kind,p_id,coach) then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
  update kx_nutrition_private.grants set revoked_at=now() where owner_id=o and coach_id=coach and scope_kind=p_kind and scope_id=p_id and revoked_at is null;
  insert into kx_nutrition_private.grants(id,owner_id,coach_id,scope_kind,scope_id,club_id,date_from,date_to) values(p_request,o,coach,p_kind,p_id,s.club_id,from0,to0) returning * into g;
  out:=jsonb_build_object('id',g.id,'coach_id',coach,'date_from',g.date_from,'date_to',g.date_to,'expires_at',g.expires_at);
 else raise exception 'NUTRITION_INVALID';end if;
 -- Receipts contain minimal metadata, not copies of meals; a deleted row does not
 -- survive through an idempotency response. A retry of a prior edit returns only
 -- its exact revision, and the caller reads the current report separately.
 insert into kx_nutrition_private.requests(id,actor,operation,payload_hash,result) values(p_request,o,p_operation,h,jsonb_build_object('id',out->'id','revision',out->'revision','deleted',out->'deleted','coach_id',out->'coach_id','expires_at',out->'expires_at','date_from',out->'date_from','date_to',out->'date_to'));
 return jsonb_build_object('id',out->'id','revision',out->'revision','deleted',out->'deleted','coach_id',out->'coach_id','expires_at',out->'expires_at','date_from',out->'date_from','date_to',out->'date_to');
end$$;
create function public.app_kx_nutrition_coach_grants_20236(p_club uuid,p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_event_publication_private.session_live() then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'scope_kind',g.scope_kind,'scope_id',g.scope_id,'date_from',g.date_from,'date_to',g.date_to,'expires_at',g.expires_at,'subject_name',s.subject_name,'label',s.label) order by g.created_at desc),'[]') from kx_nutrition_private.grants g cross join lateral kx_nutrition_private.subject(g.scope_kind,g.scope_id) s
 where g.coach_id=auth.uid() and g.owner_id=s.owner_id and g.revoked_at is null and g.expires_at>now() and g.club_id is not distinct from p_club and s.club_id is not distinct from p_club
 and ((p_kind='member' and s.member_id=p_id) or (p_kind='prep' and s.prep_id=p_id)) and kx_nutrition_private.coach_allowed(g.scope_kind,g.scope_id,auth.uid()));
end$$;
create function public.app_kx_nutrition_coach_report_20236(p_grant uuid,p_club uuid,p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g kx_nutrition_private.grants;s record;
begin
 if not kx_event_publication_private.session_live() then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 select * into g from kx_nutrition_private.grants where id=p_grant and coach_id=auth.uid() and revoked_at is null and expires_at>now() and club_id is not distinct from p_club;
 if not found or not kx_nutrition_private.coach_allowed(g.scope_kind,g.scope_id,auth.uid()) then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 select * into s from kx_nutrition_private.subject(g.scope_kind,g.scope_id);
 if not found or s.owner_id<>g.owner_id or s.club_id is distinct from p_club or ((p_kind='member' and s.member_id=p_id) or (p_kind='prep' and s.prep_id=p_id)) is not true then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 return kx_nutrition_private.report(g.scope_kind,g.scope_id,g.date_from,g.date_to)||jsonb_build_object('grant_id',g.id,'expires_at',g.expires_at);
end$$;
-- Data deletion is available to the original owner regardless of age/link
-- changes (no read or disclosure): explicit confirmation per scope.
create function public.app_kx_nutrition_erase_20236(p_kind text,p_id uuid,p_confirm boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not kx_event_publication_private.session_live() or p_confirm is not true then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('nutrition:'||auth.uid()::text,0));
 delete from kx_nutrition_private.entries where owner_id=auth.uid() and scope_kind=p_kind and scope_id=p_id;
 delete from kx_nutrition_private.goals where owner_id=auth.uid() and scope_kind=p_kind and scope_id=p_id;
 delete from kx_nutrition_private.grants where owner_id=auth.uid() and scope_kind=p_kind and scope_id=p_id;
 -- Keep minimal idempotency receipts until full consent withdrawal to prevent late replay.
 return true;
end$$;
create function public.app_kx_nutrition_consent_20236(p_kind text,p_id uuid,p_version text,p_confirm boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare s record;a uuid:=auth.uid();
begin
 if not kx_event_publication_private.session_live() or p_version is distinct from 'nutrition-20236.1' or p_confirm is not true then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 select * into s from kx_nutrition_private.subject(p_kind,p_id);
 if not found or s.owner_id<>a then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('nutrition:'||a::text,0));
 insert into kx_nutrition_private.consents(owner_id,version) values(a,p_version) on conflict(owner_id) do nothing;
 return true;
end$$;
create function public.app_kx_nutrition_withdraw_20236(p_confirm boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid();
begin
 if not kx_event_publication_private.session_live() or p_confirm is not true then raise exception 'NUTRITION_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('nutrition:'||a::text,0));
 delete from kx_nutrition_private.consents where owner_id=a;
 delete from kx_nutrition_private.grants where owner_id=a;
 delete from kx_nutrition_private.entries where owner_id=a;
 delete from kx_nutrition_private.goals where owner_id=a;
 delete from kx_nutrition_private.requests where actor=a;
 return true;
end$$;
revoke all on all functions in schema kx_nutrition_private from public,anon,authenticated,service_role;
revoke all on function public.app_kx_nutrition_context_20236(text,uuid),public.app_kx_nutrition_report_20236(text,uuid,date,date),public.app_kx_nutrition_mutate_20236(text,uuid,text,jsonb,uuid),public.app_kx_nutrition_coach_grants_20236(uuid,text,uuid),public.app_kx_nutrition_coach_report_20236(uuid,uuid,text,uuid),public.app_kx_nutrition_erase_20236(text,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_nutrition_context_20236(text,uuid),public.app_kx_nutrition_report_20236(text,uuid,date,date),public.app_kx_nutrition_mutate_20236(text,uuid,text,jsonb,uuid),public.app_kx_nutrition_coach_grants_20236(uuid,text,uuid),public.app_kx_nutrition_coach_report_20236(uuid,uuid,text,uuid),public.app_kx_nutrition_erase_20236(text,uuid,boolean) to authenticated;
revoke all on function public.app_kx_nutrition_consent_20236(text,uuid,text,boolean),public.app_kx_nutrition_withdraw_20236(boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_nutrition_consent_20236(text,uuid,text,boolean),public.app_kx_nutrition_withdraw_20236(boolean) to authenticated;
commit;
