-- REVIEW only; disabled until explicit release. Private proposals, never public auto-pairing.
begin;
create schema if not exists kx_event_match_private;
revoke all on schema kx_event_match_private from public,anon,authenticated;
create table if not exists kx_event_match_private.release (singleton boolean primary key check(singleton), enabled boolean not null default false);
insert into kx_event_match_private.release(singleton) values(true) on conflict do nothing;
create table if not exists kx_event_match_private.proposals (
 request_id uuid primary key, actor uuid not null, event_id uuid not null,
 subject_type text not null, subject_id uuid not null, anchor_id uuid not null, candidate_id uuid not null,
 rules jsonb not null, fight_id uuid not null unique, created_at timestamptz not null default now()
);
alter table kx_event_match_private.release enable row level security;
alter table kx_event_match_private.proposals enable row level security;
revoke all on all tables in schema kx_event_match_private from public,anon,authenticated;

create or replace function kx_event_match_private.guard(p_event uuid,p_type text,p_subject uuid)
returns public.kombax_eventos_publicos language plpgsql security definer set search_path='' as $$
declare e public.kombax_eventos_publicos; federated boolean:=false;
begin
 if not exists(select 1 from kx_event_match_private.release where singleton and enabled) then raise exception 'MATCHMAKING_DISABLED'; end if;
 if auth.uid() is null or not exists(select 1 from auth.users u join auth.sessions s on s.user_id=u.id where u.id=auth.uid() and u.deleted_at is null and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()) and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()) for share of u,s) then raise exception 'MATCHMAKING_SESSION'; end if;
 if p_type='club' then
  if not exists(select 1 from public.clubes c join public.miembros_club m on m.club_id=c.id where c.id=p_subject and c.activo and m.perfil_id=auth.uid() and m.activo and (m.rol='direccion' or coalesce(m.coordinacion,false)) for share of c,m) then raise exception 'MATCHMAKING_SUBJECT'; end if;
 elsif p_type='perfil_directo' then
  if not exists(select 1 from public.perfiles_kombax_directos d where d.id=p_subject and d.perfil_id=auth.uid() and d.estado='activo' and d.verificacion_estado='verificado' and d.moderacion_estado='normal' and d.tipo in ('federacion','profesional','competidor') for share) then raise exception 'MATCHMAKING_SUBJECT'; end if;
 else raise exception 'MATCHMAKING_SUBJECT'; end if;
 perform kx_event_lifecycle_private.assert_save_actor(p_event,p_type,p_subject);
 select * into e from public.kombax_eventos_publicos where id=p_event for update;
 if to_regclass('kx_event_model_private.settings') is not null then execute 'select exists(select 1 from kx_event_model_private.settings where event_id=$1 and event_class=''federated'')' into federated using p_event; end if;
 if (e.tipo='federativo' or federated) and to_regprocedure('public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid,uuid)') is null then raise exception 'MATCHMAKING_FEDERATION_BRIDGE_REQUIRED'; end if;
 if e.id is null or e.fecha_inicio is null or e.fecha_inicio<=now() or e.tipo not in ('open','interclub','velada','campeonato','torneo','federativo') or e.estado not in ('borrador','publicado','inscripciones_abiertas','inscripciones_cerradas','proximo') then raise exception 'MATCHMAKING_EVENT'; end if;
 return e;
end $$;

create or replace function kx_event_match_private.rules(p jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare k text; v numeric;
begin
 if jsonb_typeof(p) is distinct from 'object' or p->'confirmed' is distinct from 'true'::jsonb or jsonb_typeof(p->'different_clubs') is distinct from 'boolean' or length(btrim(coalesce(p->>'reference',''))) not between 3 and 160 or length(btrim(coalesce(p->>'discipline',''))) not between 1 and 100 or length(btrim(coalesce(p->>'category',''))) not between 1 and 100 or coalesce(p->>'federation_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 foreach k in array array['min_age','max_age','max_age_gap','min_weight','max_weight','max_weight_gap','min_fights','max_weighin_hours'] loop
  if jsonb_typeof(p->k) is distinct from 'number' then return false; end if;
  v:=(p->>k)::numeric;
  if k not in ('min_weight','max_weight','max_weight_gap') and v<>trunc(v) then return false; end if;
 end loop;
 return (p->>'min_age')::numeric between 18 and 99 and (p->>'max_age')::numeric between (p->>'min_age')::numeric and 99 and (p->>'max_age_gap')::numeric between 0 and 10
 and (p->>'min_weight')::numeric between 15 and 300 and (p->>'max_weight')::numeric between (p->>'min_weight')::numeric and 300 and (p->>'max_weight_gap')::numeric between 0 and 10
 and (p->>'min_fights')::numeric between 0 and 9999 and (p->>'max_weighin_hours')::numeric between 1 and 72;
end $$;

-- Minimal context from exact accepted registrations. No age or private evidence leaves server.
create or replace function public.app_kx_event_matchmaking_context_v1(p_event uuid,p_actor_type text,p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform kx_event_match_private.guard(p_event,p_actor_type,p_actor_id);
 return jsonb_build_object('event_id',p_event,'actor_type',p_actor_type,'actor_id',p_actor_id,
 'registrations',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.nombre_publico,'discipline',r.disciplina,'category',r.categoria) order by r.nombre_publico) from public.kombax_evento_participantes_publicos r
 join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id and sp.visible and sp.estado='activo'
 join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id and d.tipo='competidor' and d.estado='activo' and d.publico and d.verificacion_estado='verificado' and d.moderacion_estado='normal'
 join public.kombax_account_private_r117 b on b.perfil_id=d.perfil_id and b.fecha_nacimiento=d.fecha_nacimiento_verificada and b.fecha_nacimiento<=(current_date-interval '18 years')::date
 join auth.users u on u.id=d.perfil_id and u.deleted_at is null and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 join public.kx_sport_athletes_r280 a on a.competitor_id=d.id and a.account_id=d.perfil_id and a.visible
 join public.kombax_fighter_discovery_v221 f on f.competitor_profile_id=d.id and f.social_profile_id=sp.id and f.discoverable
 where r.evento_id=p_event and r.estado_inscripcion='aceptada' and r.origen='kombax'),'[]'::jsonb),
 'federations',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.nombre_publico) order by d.nombre_publico) from public.perfiles_kombax_directos d where d.tipo='federacion' and d.estado='activo' and d.publico and d.verificacion_estado='verificado' and d.moderacion_estado='normal'),'[]'::jsonb));
end $$;

-- Federation source is exact event-specific consent; never infer v200 from a public card.
create or replace function kx_event_match_private.federated(p_event uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare result boolean; setting boolean:=false;
begin
 select e.tipo='federativo' into result from public.kombax_eventos_publicos e where e.id=p_event;
 if to_regclass('kx_event_model_private.settings') is not null then
  execute 'select exists(select 1 from kx_event_model_private.settings where event_id=$1 and event_class=''federated'')' into setting using p_event;
 end if;
 return coalesce(result,false) or coalesce(setting,false);
end $$;
create or replace function kx_event_match_private.fed_license(p_event uuid,p_registration uuid,p_type text,p_subject uuid,p_fed uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare allowed boolean;
begin
 if to_regprocedure('public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid,uuid)') is null then return false; end if;
 execute 'select public.app_kx_event_federated_license_valid_v1($1,$2,$3,$4,$5)' into allowed using p_event,p_registration,p_type,p_subject,p_fed;
 return coalesce(allowed,false);
end $$;

-- Internal DTO includes private ages solely for the hard comparison; never exposed or logged.
create or replace function kx_event_match_private.eligible(p_event uuid,p_start timestamptz,p_actor_type text,p_actor_id uuid,p_rules jsonb)
returns table(registration_id uuid,account_id uuid,name text,club_id uuid,club_name text,age_years integer,weight numeric,level text,fights integer)
language plpgsql security definer set search_path='' as $$
begin
 if not kx_event_match_private.rules(p_rules) then raise exception 'MATCHMAKING_RULES'; end if;
 if not exists(select 1 from public.perfiles_kombax_directos d where d.id=(p_rules->>'federation_id')::uuid and d.tipo='federacion' and d.estado='activo' and d.publico and d.verificacion_estado='verificado' and d.moderacion_estado='normal' for share) then raise exception 'MATCHMAKING_ISSUER'; end if;
 return query
 select r.id,d.perfil_id,r.nombre_publico,r.club_social_profile_id,r.club_nombre,
 extract(year from age(p_start::date,b.fecha_nacimiento))::integer,w.weight_kg,f.competition_level,f.fight_count_declared
 from public.kombax_evento_participantes_publicos r
 join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id and sp.visible and sp.estado='activo'
 join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id and d.tipo='competidor' and d.estado='activo' and d.publico and d.verificacion_estado='verificado' and d.moderacion_estado='normal'
 join public.kombax_account_private_r117 b on b.perfil_id=d.perfil_id and b.fecha_nacimiento=d.fecha_nacimiento_verificada
 join auth.users u on u.id=d.perfil_id and u.deleted_at is null and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 join public.kombax_fighter_discovery_v221 f on f.competitor_profile_id=d.id and f.social_profile_id=sp.id and f.discoverable
 join public.kombax_event_official_weigh_ins_v218 w on w.event_source='kombax_event' and w.public_event_id=p_event and w.public_participant_id=r.id
 join public.kx_sport_athletes_r280 a on a.competitor_id=d.id and a.account_id=d.perfil_id and a.visible
 where r.evento_id=p_event and r.estado_inscripcion='aceptada' and r.origen='kombax'
 and lower(btrim(r.disciplina))=lower(btrim(p_rules->>'discipline')) and lower(btrim(r.categoria))=lower(btrim(p_rules->>'category'))
 and exists(select 1 from unnest(f.disciplines) x where lower(btrim(x))=lower(btrim(p_rules->>'discipline')))
 and f.competition_level in ('amateur','semi_pro','professional','elite') and f.fight_count_declared between (p_rules->>'min_fights')::integer and 9999
 and b.fecha_nacimiento <= (current_date-interval '18 years')::date and extract(year from age(p_start::date,b.fecha_nacimiento)) between (p_rules->>'min_age')::integer and (p_rules->>'max_age')::integer
 and w.verified_by is not null and w.locked_at is not null and w.weighed_at<=now() and w.weighed_at<=p_start and w.weighed_at>=p_start-make_interval(hours=>(p_rules->>'max_weighin_hours')::integer)
 and w.weight_kg between (p_rules->>'min_weight')::numeric and (p_rules->>'max_weight')::numeric
 and (case when kx_event_match_private.federated(p_event) then kx_event_match_private.fed_license(p_event,r.id,p_actor_type,p_actor_id,(p_rules->>'federation_id')::uuid) else exists(select 1 from public.kx_sport_licenses_r280 l where l.athlete_id=a.id and l.issuer_id=(p_rules->>'federation_id')::uuid and l.kind='competitor' and l.status='verified' and l.verified_at is not null and l.valid_from<=current_date and l.valid_until>=greatest(p_start::date,(select coalesce(e.fecha_fin,e.fecha_inicio)::date from public.kombax_eventos_publicos e where e.id=p_event)) and lower(btrim(l.discipline))=lower(btrim(p_rules->>'discipline')) and lower(btrim(l.category))=lower(btrim(p_rules->>'category')) for share) end)
 and not exists(select 1 from public.kombax_evento_combates_publicos c where c.evento_id=p_event and c.estado<>'cancelado' and r.id in(c.participante_a_id,c.participante_b_id))
 for share of r,sp,d,b,f,w,a,u;
end $$;

create or replace function public.app_kx_event_matchmaking_search_v1(p_event uuid,p_actor_type text,p_actor_id uuid,p_anchor uuid,p_rules jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.kombax_eventos_publicos; result jsonb;
begin
 e:=kx_event_match_private.guard(p_event,p_actor_type,p_actor_id);
 with eligible as materialized(select * from kx_event_match_private.eligible(p_event,e.fecha_inicio,p_actor_type,p_actor_id,p_rules)),
 anchor as (select * from eligible where registration_id=p_anchor),
 matches as (
 select c.registration_id,c.name,c.club_name,c.level,c.fights,c.weight,
 30 as level_score,greatest(0,30-abs(c.fights-a.fights)*3) as record_score,
 greatest(0,25-round(abs(c.weight-a.weight)*5)::integer) as weight_score,
 case when c.club_id is not null and a.club_id is not null and c.club_id<>a.club_id then 15 else 0 end as club_score
 from eligible c cross join anchor a where c.registration_id<>a.registration_id and c.account_id<>a.account_id
 and c.level=a.level and abs(c.age_years-a.age_years)<=(p_rules->>'max_age_gap')::integer and abs(c.weight-a.weight)<=(p_rules->>'max_weight_gap')::numeric
 and (not (p_rules->>'different_clubs')::boolean or (c.club_id is not null and a.club_id is not null and c.club_id<>a.club_id))
 ), ranked as (select *,level_score+record_score+weight_score+club_score as score from matches order by level_score+record_score+weight_score+club_score desc,registration_id limit 50)
 select jsonb_build_object('event_id',p_event,'actor_type',p_actor_type,'actor_id',p_actor_id,'anchor_id',p_anchor,'anchor_eligible',exists(select 1 from anchor),'candidates',coalesce((select jsonb_agg(to_jsonb(r) order by r.score desc,r.registration_id) from ranked r),'[]'::jsonb)) into result;
 return result;
end $$;

create or replace function public.app_kx_event_matchmaking_propose_v1(p_event uuid,p_actor_type text,p_actor_id uuid,p_anchor uuid,p_candidate uuid,p_rules jsonb,p_request_id uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare old kx_event_match_private.proposals; r jsonb; outrow jsonb; fid uuid; e public.kombax_eventos_publicos;
begin
 -- Lock in the legacy fight insertion order before the event row.
 perform pg_advisory_xact_lock(hashtextextended(p_event::text,2010130));
 e:=kx_event_match_private.guard(p_event,p_actor_type,p_actor_id);
 if p_confirm is distinct from true or p_request_id is null or p_anchor is null or p_candidate is null or p_anchor=p_candidate or not kx_event_match_private.rules(p_rules) then raise exception 'MATCHMAKING_CONFIRM'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,2021101));
 select * into old from kx_event_match_private.proposals where request_id=p_request_id;
 if found then
  if old.actor<>auth.uid() or old.event_id<>p_event or old.subject_type<>p_actor_type or old.subject_id<>p_actor_id or old.anchor_id<>p_anchor or old.candidate_id<>p_candidate or old.rules<>p_rules or not exists(select 1 from public.kombax_evento_combates_publicos c where c.id=old.fight_id and c.evento_id=p_event and c.participante_a_id=p_anchor and c.participante_b_id=p_candidate and c.estado='propuesto' and not c.visible_publico) then raise exception 'MATCHMAKING_REPLAY'; end if;
  return jsonb_build_object('event_id',p_event,'actor_type',p_actor_type,'actor_id',p_actor_id,'fight_id',old.fight_id,'state','propuesto','visible_publico',false,'replayed',true);
 end if;
 r:=public.app_kx_event_matchmaking_search_v1(p_event,p_actor_type,p_actor_id,p_anchor,p_rules);
 if not exists(select 1 from jsonb_array_elements(r->'candidates') c where c->>'registration_id'=p_candidate::text) then raise exception 'MATCHMAKING_INELIGIBLE'; end if;
 if exists(select 1 from public.app_mutation_requests q where q.request_id=p_request_id) then raise exception 'MATCHMAKING_REPLAY'; end if;
 outrow:=public.app_kombax_eventos_mutate_v253('event.fight.save',jsonb_build_object('evento_id',p_event,'sujeto_tipo',p_actor_type,'sujeto_id',p_actor_id,'workspace_club_id',case when p_actor_type='club' then p_actor_id end,'participante_a_id',p_anchor,'participante_b_id',p_candidate,'disciplina',p_rules->>'discipline','categoria',p_rules->>'category','estado','propuesto','visible_publico',false,'destacado',false,'co_estelar',false),p_request_id);
 fid:=(outrow->'data'->>'id')::uuid;
 if outrow->'ok' is distinct from 'true'::jsonb or fid is null or not exists(select 1 from public.kombax_evento_combates_publicos c where c.id=fid and c.evento_id=p_event and c.participante_a_id=p_anchor and c.participante_b_id=p_candidate and c.estado='propuesto' and not c.visible_publico) then raise exception 'MATCHMAKING_WRITE'; end if;
 insert into kx_event_match_private.proposals(request_id,actor,event_id,subject_type,subject_id,anchor_id,candidate_id,rules,fight_id) values(p_request_id,auth.uid(),p_event,p_actor_type,p_actor_id,p_anchor,p_candidate,p_rules,fid);
 return jsonb_build_object('event_id',p_event,'actor_type',p_actor_type,'actor_id',p_actor_id,'fight_id',fid,'state','propuesto','visible_publico',false,'replayed',false);
end $$;
revoke all on all functions in schema kx_event_match_private from public,anon,authenticated;
revoke all on function public.app_kx_event_matchmaking_context_v1(uuid,text,uuid),public.app_kx_event_matchmaking_search_v1(uuid,text,uuid,uuid,jsonb),public.app_kx_event_matchmaking_propose_v1(uuid,text,uuid,uuid,uuid,jsonb,uuid,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_event_matchmaking_context_v1(uuid,text,uuid),public.app_kx_event_matchmaking_search_v1(uuid,text,uuid,uuid,jsonb),public.app_kx_event_matchmaking_propose_v1(uuid,text,uuid,uuid,uuid,jsonb,uuid,boolean) to authenticated;
commit;
