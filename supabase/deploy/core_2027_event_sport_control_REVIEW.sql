-- 20211 REVIEW. Independent sports arrival/control; NEVER ticket admission or checkout.
-- Prerequisites: canonical events v033/v160/v161, official weighing v216/v218,
-- Sport ID v1/v3, private club card + adversarial guards, event lifecycle.
begin;
create schema kx_event_sport_control_private;
revoke all on schema kx_event_sport_control_private from public,anon,authenticated,service_role;
create table kx_event_sport_control_private.config(singleton boolean primary key default true check(singleton),enabled boolean not null default false,withdrawals_enabled boolean not null default false);
insert into kx_event_sport_control_private.config values(true,false,false);
alter table kx_event_sport_control_private.config enable row level security;
create table kx_event_sport_control_private.controls(
 event_source text not null check(event_source in ('kombax_event','club_event')),
 event_id uuid not null,registration_id uuid not null,
 revision integer not null default 0 check(revision>=0),
 declared_weight_kg numeric(6,2), -- captured before official weigh; null if historical provenance unknown
 arrived_at timestamptz,arrival_method text check(arrival_method in ('manual','sport_id','club_card')),
 license_review text not null default 'pending' check(license_review in ('pending','pass','fail','not_required')),
 weight_review text not null default 'pending' check(weight_review in ('pending','pass','fail')),
 document_review text not null default 'pending' check(document_review in ('pending','pass','fail','not_required')),
 incident_code text not null default 'none' check(incident_code in ('none','identity','license','weight','documents','other')),
 decision text not null default 'pending' check(decision in ('pending','apt','not_apt')),
 updated_at timestamptz not null default clock_timestamp(),updated_by uuid not null,
 primary key(event_source,event_id,registration_id)
);
create table kx_event_sport_control_private.ops(
 request_key uuid primary key,event_source text not null,event_id uuid not null,registration_id uuid not null,
 actor uuid not null,subject_type text not null,subject_id uuid not null,action text not null,
 expected_revision integer not null,payload_digest bytea not null,result_revision integer,created_at timestamptz not null default clock_timestamp()
);
create table kx_event_sport_control_private.audit(
 id bigint generated always as identity primary key,event_source text not null,event_id uuid not null,registration_id uuid not null,
 actor uuid not null,subject_type text not null,subject_id uuid not null,action text not null,revision integer not null,
 snapshot jsonb not null,created_at timestamptz not null default clock_timestamp()
);
create table kx_event_sport_control_private.qr_consent(
 event_id uuid not null,registration_id uuid not null,account_id uuid not null,profile_id uuid not null,
 revision integer not null check(revision>0),granted boolean not null,policy_version text not null default 'event-sport-id-qr-v1' check(policy_version='event-sport-id-qr-v1'),changed_at timestamptz not null default clock_timestamp(),
 primary key(event_id,registration_id)
);
create table kx_event_sport_control_private.qr_rate(
 account_id uuid not null,event_id uuid not null,minute timestamptz not null,attempts integer not null,
 primary key(account_id,event_id)
);
alter table kx_event_sport_control_private.controls enable row level security;
alter table kx_event_sport_control_private.ops enable row level security;
alter table kx_event_sport_control_private.audit enable row level security;
alter table kx_event_sport_control_private.qr_consent enable row level security;
alter table kx_event_sport_control_private.qr_rate enable row level security;
revoke all on all tables in schema kx_event_sport_control_private from public,anon,authenticated,service_role;

create function kx_event_sport_control_private.auth_live() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); sid text:=auth.jwt()->>'session_id';
begin
 if u is null or sid is null or sid !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 perform 1 from auth.users where id=u and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now() for share;
 if not found then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 perform 1 from auth.sessions where id=sid::uuid and user_id=u and (not_after is null or not_after>now()) for share;
 if not found then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 return u;
end$$;

-- Bind the selected organizer, not an account's arbitrary other role.
-- Explicit membership/direct profile checks exclude support-admin shortcuts.
create function kx_event_sport_control_private.scope(p_source text,p_event uuid,p_type text,p_subject uuid,p_write boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=kx_event_sport_control_private.auth_live(); e public.kombax_eventos_publicos; i public.eventos_competicion; state_open boolean; fed boolean:=false; model_class text;
begin
 if not exists(select 1 from kx_event_sport_control_private.config where singleton and enabled) or coalesce(p_source,'') not in ('kombax_event','club_event') or coalesce(p_type,'') not in ('club','perfil_directo') or p_subject is null or p_event is null then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 if p_type='club' then
  perform 1 from public.clubes where id=p_subject and activo for share;
  if not found then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
  perform 1 from public.miembros_club where club_id=p_subject and perfil_id=u and activo and
   (rol::text in ('direccion','secretaria','monitor') or coalesce(coordinacion,false) or (p_source='kombax_event' and rol::text='comunicacion')) for share;
  if not found then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 else
  perform 1 from public.perfiles_kombax_directos where id=p_subject and perfil_id=u and estado='activo' and verificacion_estado='verificado' and moderacion_estado='normal' and tipo in ('federacion','competidor','profesional') for share;
  if not found then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 end if;
 if p_source='club_event' then
  if p_type<>'club' or not coalesce(public.app_puede_gestionar_eventos_v033(p_subject),false) then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
  select * into i from public.eventos_competicion where id=p_event and club_id=p_subject and ciclo_estado='activo' for update;
  if not found then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
  state_open:=i.estado in ('abierto','cerrado');
  if p_write and not state_open then raise exception 'SPORT_CONTROL_CLOSED';end if;
  return jsonb_build_object('can_write',state_open,'weight_min',i.peso_min,'weight_max',i.peso_max,'docs_required',i.autorizacion_requerida or coalesce(btrim(i.documentacion_requerida),'')<>'','federation_required',false,'classification_known',true);
 end if;
 if not coalesce(public.app_kombax_eventos_sujeto_puede_organizar_v160(p_type,p_subject),false) then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 perform 1 from public.kombax_entitlements where sujeto_tipo=p_type and sujeto_id=p_subject and capacidad_clave='events.public.organize' and activa and inicia_en<=now() and (termina_en is null or termina_en>now()) for share;
 if not found then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 select * into e from public.kombax_eventos_publicos where id=p_event and tipo in ('open','interclub','velada','campeonato','torneo','federativo','exhibicion') for update;
 if not found or not coalesce(public.app_kombax_evento_puede_gestionar_v160(p_event),false) or exists(select 1 from kx_event_lifecycle_private.actions where event_id=p_event and operation='retire') then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 if (e.creador_tipo=p_type and (case when p_type='club' then e.creador_club_id else e.creador_perfil_directo_id end)=p_subject) is distinct from true then
  perform 1 from public.kombax_evento_entidades a join public.kombax_social_perfiles sp on sp.id=a.social_profile_id
  where a.evento_id=e.id and a.estado='aceptada' and a.puede_gestionar and sp.estado='activo' and sp.visible and sp.sujeto_tipo=p_type
    and (case when p_type='club' then sp.club_id else sp.perfil_directo_id end)=p_subject
    and coalesce(public.app_kombax_eventos_puede_actuar_social_v160(a.social_profile_id),false) for share of a,sp;
  if not found then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 end if;
 state_open:=e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') and not exists(select 1 from kx_event_lifecycle_private.actions where event_id=e.id);
 if p_write and not state_open then raise exception 'SPORT_CONTROL_CLOSED';end if;
 -- New event-class metadata is separate from editorial sport type; honour it
 -- when present. Legacy institutional events remain conservatively federative.
 if to_regclass('kx_event_model_private.settings') is not null then
  execute 'select event_class from kx_event_model_private.settings where event_id=$1' into model_class using e.id;
 end if;
 fed:=e.tipo='federativo' or coalesce(model_class='federated',false) or exists(select 1 from public.perfiles_kombax_directos where id=e.creador_perfil_directo_id and tipo='federacion');
 -- Public category plans are drafts, not official numerical limits.
 return jsonb_build_object('can_write',state_open,'weight_min',null,'weight_max',null,'docs_required',fed,'federation_required',fed,'classification_known',fed or coalesce(model_class='open',false));
end$$;

-- Default fail-closed until canonical federation permission/licence contract is integrated.
-- This does not infer a federation licence from Sport ID, member card or manual review.
create function kx_event_sport_control_private.federation_license_ready(p_event uuid,p_registration uuid,p_type text,p_subject uuid) returns boolean language plpgsql set search_path='' as $$
declare ok boolean;
begin
 if to_regprocedure('public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid)') is null then return false;end if;
 -- Fixed reviewed contract only; no dynamic provider or caller supplied function name.
 execute 'select public.app_kx_event_federated_license_valid_v1($1,$2,$3,$4)' into ok using p_event,p_registration,p_type,p_subject;
 return coalesce(ok,false);
exception when others then return false;
end$$;

-- Registration projection includes only canonical participation data, no contact, birthdate,
-- private weight history, image, licence number, tickets, payment or guardian details.
create function kx_event_sport_control_private.row_model(p_source text,p_event uuid,p_reg uuid,p_scope jsonb,p_type text,p_subject uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_event_sport_control_private.controls; n text; cat text; declared numeric; official numeric; weighed timestamptz; minimum numeric:=(p_scope->>'weight_min')::numeric; maximum numeric:=(p_scope->>'weight_max')::numeric; outside boolean; fed_required boolean:=coalesce((p_scope->>'federation_required')::boolean,false); fed_ok boolean:=false;
begin
 if p_source='kombax_event' then
  select nombre_publico,categoria,peso into n,cat,declared from public.kombax_evento_participantes_publicos where evento_id=p_event and id=p_reg and estado_inscripcion='aceptada';
  if not found then return null;end if;
  select weight_kg,weighed_at into official,weighed from public.kombax_event_official_weigh_ins_v218 where public_event_id=p_event and public_participant_id=p_reg and event_source=p_source;
 else
  select btrim(concat_ws(' ',nombre,apellidos)),categoria_texto,peso into n,cat,declared from public.evento_participantes where evento_id=p_event and id=p_reg and estado='confirmado' and club_id=p_subject;
  if not found then return null;end if;
  select weight_kg,weighed_at into official,weighed from public.kombax_event_official_weigh_ins_v218 where internal_event_id=p_event and internal_participant_id=p_reg and event_source=p_source;
 end if;
 select * into c from kx_event_sport_control_private.controls where event_source=p_source and event_id=p_event and registration_id=p_reg;
 -- Legacy v218 overwrote declared peso. Never label that value as a declaration if old official record exists.
 declared:=case when c.registration_id is not null then c.declared_weight_kg when official is null then declared else null end;
 outside:=coalesce(official<minimum,false) or coalesce(official>maximum,false);
 if fed_required then fed_ok:=coalesce(kx_event_sport_control_private.federation_license_ready(p_event,p_reg,p_type,p_subject),false);end if;
 return jsonb_build_object('id',p_reg,'name',n,'category',cat,'revision',coalesce(c.revision,0),'declared_weight_kg',declared,'official_weight_kg',official,'official_weighed_at',weighed,'weight_outside',outside,
 'arrived_at',c.arrived_at,'arrival_method',c.arrival_method,'license_review',coalesce(c.license_review,'pending'),'document_review',coalesce(c.document_review,'pending'),'weight_review',coalesce(c.weight_review,'pending'),'incident_code',coalesce(c.incident_code,'none'),
 'decision',case when c.decision='apt' and (not coalesce((p_scope->>'classification_known')::boolean,false) or outside or fed_required and not fed_ok or coalesce((p_scope->>'docs_required')::boolean,false) and c.document_review<>'pass') then 'pending' else coalesce(c.decision,'pending') end,'federation_license_ready',fed_ok);
end$$;

create function public.app_kx_event_sport_roster_v1(p_source text,p_event uuid,p_actor_type text,p_actor_id uuid,p_limit integer default 40,p_offset integer default 0) returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb; rows jsonb; total integer; lim integer:=least(80,greatest(1,coalesce(p_limit,40))); off integer:=least(10000,greatest(0,coalesce(p_offset,0)));
begin
 s:=kx_event_sport_control_private.scope(p_source,p_event,p_actor_type,p_actor_id,false);
 if p_source='kombax_event' then
  select count(*) into total from public.kombax_evento_participantes_publicos where evento_id=p_event and estado_inscripcion='aceptada';
  select coalesce(jsonb_agg(kx_event_sport_control_private.row_model(p_source,p_event,r.id,s,p_actor_type,p_actor_id) order by r.id),'[]') into rows from (select id from public.kombax_evento_participantes_publicos where evento_id=p_event and estado_inscripcion='aceptada' order by id limit lim offset off) r;
 else
  select count(*) into total from public.evento_participantes where evento_id=p_event and club_id=p_actor_id and estado='confirmado';
  select coalesce(jsonb_agg(kx_event_sport_control_private.row_model(p_source,p_event,r.id,s,p_actor_type,p_actor_id) order by r.id),'[]') into rows from (select id from public.evento_participantes where evento_id=p_event and club_id=p_actor_id and estado='confirmado' order by id limit lim offset off) r;
 end if;
 return s||jsonb_build_object('event_id',p_event,'source',p_source,'actor_type',p_actor_type,'actor_id',p_actor_id,'rows',rows,'total',total,'has_more',off+lim<total);
end$$;

-- Exact adult holder may grant or withdraw verification for own accepted public registration.
-- Withdrawal remains available after eligibility loss/registration withdrawal via saved ownership.
create function public.app_kx_event_sport_qr_consent_v1(p_event uuid,p_registration uuid,p_profile uuid,p_action text,p_expected_revision integer default null,p_policy text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=kx_event_sport_control_private.auth_live(); c kx_event_sport_control_private.qr_consent; valid_holder boolean; rev integer;
begin
 if p_event is null or p_registration is null or p_profile is null or coalesce(p_action,'') not in ('read','grant','withdraw') then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('sport-control-qr:'||p_event::text||':'||p_registration::text,0));
 select * into c from kx_event_sport_control_private.qr_consent where event_id=p_event and registration_id=p_registration for update;
 if c.registration_id is not null and (c.account_id<>u or c.profile_id<>p_profile) then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 valid_holder:=exists(select 1 from kx_event_sport_control_private.config where singleton and enabled and withdrawals_enabled) and exists(select 1 from public.kombax_evento_participantes_publicos r join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id join public.kombax_account_private_r117 a on a.perfil_id=d.perfil_id join public.kombax_eventos_publicos e on e.id=r.evento_id where r.id=p_registration and r.evento_id=p_event and r.estado_inscripcion='aceptada' and r.origen='kombax' and d.id=p_profile and d.perfil_id=u and d.tipo='competidor' and d.estado='activo' and d.moderacion_estado='normal' and d.verificacion_estado='verificado' and sp.estado='activo' and a.fecha_nacimiento<=(current_date-interval '18 years')::date and e.tipo in ('open','interclub','velada','campeonato','torneo','federativo','exhibicion') and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') and not exists(select 1 from kx_event_lifecycle_private.actions where event_id=e.id));
 if not valid_holder and c.registration_id is null then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 if p_action='read' then return jsonb_build_object('revision',coalesce(c.revision,0),'granted',coalesce(c.granted,false),'can_grant',valid_holder,'can_withdraw',coalesce(c.granted,false));end if;
 if coalesce(c.revision,0) is distinct from p_expected_revision or p_action='grant' and (not valid_holder or p_policy is distinct from 'event-sport-id-qr-v1') or p_action='withdraw' and c.registration_id is null then raise exception 'SPORT_CONTROL_CONSENT_STALE';end if;
 rev:=coalesce(c.revision,0)+1;
 insert into kx_event_sport_control_private.qr_consent(event_id,registration_id,account_id,profile_id,revision,granted,policy_version,changed_at) values(p_event,p_registration,u,p_profile,rev,p_action='grant','event-sport-id-qr-v1',clock_timestamp()) on conflict(event_id,registration_id) do update set revision=excluded.revision,granted=excluded.granted,changed_at=excluded.changed_at;
 return jsonb_build_object('revision',rev,'granted',p_action='grant','can_grant',valid_holder,'can_withdraw',p_action='grant');
end$$;

-- Account-level withdrawal remains possible even after feature disable or lost registration.
create function public.app_kx_event_sport_qr_withdraw_all_v1() returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 -- Do not require current event, profile, DOB, card, QR, or feature flag.
 -- Serialize with holder grants (auth_live holds SHARE) and scans (consent row SHARE).
 perform 1 from auth.users where id=u for update;
 if not found or kx_event_sport_control_private.auth_live() is distinct from u then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 update kx_event_sport_control_private.qr_consent set granted=false,revision=revision+1,changed_at=clock_timestamp() where account_id=u and granted;
 return true;
end$$;

-- Withdrawal/change of canonical registration never silently revives a prior grant.
create function kx_event_sport_control_private.retire_registration_consent() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  update kx_event_sport_control_private.qr_consent set granted=false,revision=revision+1,changed_at=clock_timestamp() where event_id=old.evento_id and registration_id=old.id and granted;
  return old;
 end if;
 if new.estado_inscripcion<>'aceptada' or new.competidor_social_profile_id is distinct from old.competidor_social_profile_id or new.evento_id is distinct from old.evento_id then
  update kx_event_sport_control_private.qr_consent set granted=false,revision=revision+1,changed_at=clock_timestamp() where event_id=old.evento_id and registration_id=old.id and granted;
 end if;
 return new;
end$$;
create trigger sport_control_registration_consent_retire before update or delete on public.kombax_evento_participantes_publicos for each row execute function kx_event_sport_control_private.retire_registration_consent();

create function kx_event_sport_control_private.on_registration_delete() returns trigger language plpgsql security definer set search_path='' as $$
declare source text:=case when tg_table_name='kombax_evento_participantes_publicos' then 'kombax_event' else 'club_event' end;
begin
 delete from kx_event_sport_control_private.controls where event_source=source and event_id=old.evento_id and registration_id=old.id;
 delete from kx_event_sport_control_private.ops where event_source=source and event_id=old.evento_id and registration_id=old.id;
 if source='kombax_event' then delete from kx_event_sport_control_private.qr_consent where event_id=old.evento_id and registration_id=old.id;end if;
 return old;
end$$;
create trigger sport_control_public_registration_cleanup after delete on public.kombax_evento_participantes_publicos for each row execute function kx_event_sport_control_private.on_registration_delete();
create trigger sport_control_club_registration_cleanup after delete on public.evento_participantes for each row execute function kx_event_sport_control_private.on_registration_delete();

create function kx_event_sport_control_private.qr_ok(p_source text,p_event uuid,p_reg uuid,p_type text,p_subject uuid,p_method text,p_token text) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); rate integer; minute_at timestamptz:=date_trunc('minute',clock_timestamp()); card kx_sport_id_private.cards; cc kx_club_card_private.cards; consent kx_event_sport_control_private.qr_consent; initial_consent kx_event_sport_control_private.qr_consent;
begin
 insert into kx_event_sport_control_private.qr_rate values(u,p_event,minute_at,1) on conflict(account_id,event_id) do update set minute=excluded.minute,attempts=case when qr_rate.minute=excluded.minute then qr_rate.attempts+1 else 1 end where qr_rate.minute<>excluded.minute or qr_rate.attempts<60 returning attempts into rate;
 if rate is null then return false;end if;
 if p_method='sport_id' and p_source='kombax_event' and exists(select 1 from kx_event_sport_control_private.config where singleton and withdrawals_enabled) and p_token~'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
  select * into initial_consent from kx_event_sport_control_private.qr_consent where event_id=p_event and registration_id=p_reg and granted;
  if not found then return false;end if;
  -- Same ordering as account-wide withdrawal: holder Auth, then consent row.
  perform 1 from auth.users where id=initial_consent.account_id and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now() for share;
  if not found then return false;end if;
  perform 1 from public.kombax_account_private_r117 where perfil_id=initial_consent.account_id and fecha_nacimiento<=(current_date-interval '18 years')::date for share;
  if not found then return false;end if;
  perform 1 from public.perfiles_kombax_directos where id=initial_consent.profile_id and perfil_id=initial_consent.account_id and tipo='competidor' and estado='activo' and moderacion_estado='normal' and verificacion_estado='verificado' for share;
  if not found then return false;end if;
  select * into consent from kx_event_sport_control_private.qr_consent where event_id=p_event and registration_id=p_reg and granted and account_id=initial_consent.account_id and profile_id=initial_consent.profile_id and revision=initial_consent.revision for share;
  if not found then return false;end if;
  select * into card from kx_sport_id_private.cards where token=p_token::uuid and account_id=consent.account_id and profile_id=consent.profile_id and role='competitor' and state='active' and expires_at>now() for share;
  if not found then return false;end if;
  if not exists(select 1 from public.kombax_evento_participantes_publicos r join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id join public.kombax_account_private_r117 a on a.perfil_id=d.perfil_id where r.id=p_reg and r.evento_id=p_event and r.estado_inscripcion='aceptada' and r.origen='kombax' and d.id=consent.profile_id and d.perfil_id=consent.account_id and d.tipo='competidor' and d.estado='activo' and d.moderacion_estado='normal' and d.verificacion_estado='verificado' and sp.estado='activo' and a.fecha_nacimiento<=(current_date-interval '18 years')::date) then return false;end if;
  return coalesce((kx_sport_id_private.verify(card.token)->>'valid')='true',false);
 elsif p_method='club_card' and p_source='club_event' and p_type='club' and p_token~'^[0-9a-f]{64}$' then
  -- In-club only, never export private club card credentials to federation/public event.
  select c.* into cc from kx_club_card_private.cards c join public.evento_participantes r on r.socio_id=c.socio_id and r.club_id=c.club_id where c.club_id=p_subject and r.evento_id=p_event and r.id=p_reg and r.estado='confirmado' and not r.externo and c.token_digest=sha256(convert_to(p_token,'UTF8')) for share of c;
  if not found then return false;end if;
  return coalesce((public.kx_club_card_verify_v1(p_subject,p_token)->>'valid')='true',false);
 end if;
 return false;
end$$;

-- Legacy v218 mutator updates participant.peso to official weight. While this
-- module is enabled, supported competitions must use the exact control operation
-- (same transaction's private pending op). No new privilege and no caller GUC bypass.
create function kx_event_sport_control_private.guard_official_insert() returns trigger language plpgsql security definer set search_path='' as $$
declare ev uuid; reg uuid; competitive boolean;
begin
 if not exists(select 1 from kx_event_sport_control_private.config where singleton and enabled) then return new;end if;
 if new.event_source='kombax_event' then
  ev:=new.public_event_id;reg:=new.public_participant_id;
  competitive:=exists(select 1 from public.kombax_eventos_publicos where id=ev and tipo in ('open','interclub','velada','campeonato','torneo','federativo','exhibicion'));
 elsif new.event_source='club_event' then ev:=new.internal_event_id;reg:=new.internal_participant_id;competitive:=true;
 else return new;end if;
 if not competitive then return new;end if;
 if new.verified_by is distinct from auth.uid() or not exists(
  select 1 from kx_event_sport_control_private.ops o join kx_event_sport_control_private.controls c on c.event_source=o.event_source and c.event_id=o.event_id and c.registration_id=o.registration_id
  where o.event_source=new.event_source and o.event_id=ev and o.registration_id=reg and o.actor=auth.uid() and o.action='weigh' and o.result_revision is null and o.expected_revision=c.revision and c.arrived_at is not null
 ) then raise exception 'SPORT_CONTROL_OFFICIAL_ROUTE_REQUIRED' using errcode='42501';end if;
 return new;
end$$;
create trigger sport_control_guard_official_insert before insert on public.kombax_event_official_weigh_ins_v218 for each row execute function kx_event_sport_control_private.guard_official_insert();

create function public.app_kx_event_sport_control_v1(p_source text,p_event uuid,p_actor_type text,p_actor_id uuid,p_registration uuid,p_action text,p_expected_revision integer,p_request_key uuid,p_payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb; r jsonb; result jsonb; c kx_event_sport_control_private.controls; req kx_event_sport_control_private.ops; u uuid:=auth.uid(); digest bytea; method text; val text; kg numeric; prep uuid; measurement uuid; source_weight numeric; new_rev integer;
begin
 s:=kx_event_sport_control_private.scope(p_source,p_event,p_actor_type,p_actor_id,true);
 if p_registration is null or coalesce(p_action,'') not in ('arrive','weigh','review','decision') or p_expected_revision is null or p_expected_revision<0 or p_request_key is null or jsonb_typeof(p_payload) is distinct from 'object' or length(p_payload::text)>500 then raise exception 'SPORT_CONTROL_INVALID';end if;
 if p_source='kombax_event' then perform 1 from public.kombax_evento_participantes_publicos where id=p_registration and evento_id=p_event and estado_inscripcion='aceptada' for update;
 else perform 1 from public.evento_participantes where id=p_registration and evento_id=p_event and club_id=p_actor_id and estado='confirmado' for update;end if;
 if not found then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 r:=kx_event_sport_control_private.row_model(p_source,p_event,p_registration,s,p_actor_type,p_actor_id);
 if r is null then raise exception 'SPORT_CONTROL_FORBIDDEN' using errcode='42501';end if;
 if p_action='arrive' then
  method:=p_payload->>'method';
  if coalesce(method,'') not in ('manual','sport_id','club_card') or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('method','token')) or (method='manual' and p_payload ? 'token') then raise exception 'SPORT_CONTROL_INVALID';end if;
  if method<>'manual' and not coalesce(kx_event_sport_control_private.qr_ok(p_source,p_event,p_registration,p_actor_type,p_actor_id,method,p_payload->>'token'),false) then
   -- Commit rate limit; do not create an arrival or disclose whether token/card exists.
   return jsonb_build_object('ok',false,'error','credential_unavailable');
  end if;
 elsif p_action='weigh' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'weight_kg') or jsonb_typeof(p_payload->'weight_kg') is distinct from 'number' or (p_payload->>'weight_kg') !~ '^[0-9]{2,3}(\.[0-9]{1,2})?$' then raise exception 'SPORT_CONTROL_WEIGHT_INVALID';end if;
  kg:=(p_payload->>'weight_kg')::numeric;
  if kg<15 or kg>300 then raise exception 'SPORT_CONTROL_WEIGHT_INVALID';end if;
 elsif p_action='review' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('license_review','weight_review','document_review','incident_code'))
    or coalesce(p_payload->>'license_review','') not in ('pending','pass','fail','not_required') or coalesce(p_payload->>'weight_review','') not in ('pending','pass','fail')
    or coalesce(p_payload->>'document_review','') not in ('pending','pass','fail','not_required') or coalesce(p_payload->>'incident_code','') not in ('none','identity','license','weight','documents','other') then raise exception 'SPORT_CONTROL_INVALID';end if;
 elsif p_action='decision' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'decision') or coalesce(p_payload->>'decision','') not in ('pending','apt','not_apt') then raise exception 'SPORT_CONTROL_INVALID';end if;
 end if;
 -- Never store QR token or its hash in operation or audit payload.
 digest:=sha256(convert_to((p_payload-'token')::text,'UTF8'));
 insert into kx_event_sport_control_private.ops(request_key,event_source,event_id,registration_id,actor,subject_type,subject_id,action,expected_revision,payload_digest) values(p_request_key,p_source,p_event,p_registration,u,p_actor_type,p_actor_id,p_action,p_expected_revision,digest) on conflict(request_key) do nothing;
 select * into req from kx_event_sport_control_private.ops where request_key=p_request_key for update;
 if req.actor<>u or req.event_source<>p_source or req.event_id<>p_event or req.registration_id<>p_registration or req.subject_type<>p_actor_type or req.subject_id<>p_actor_id or req.action<>p_action or req.expected_revision<>p_expected_revision or req.payload_digest<>digest then raise exception 'SPORT_CONTROL_REQUEST_REUSED';end if;
 if req.result_revision is not null then return jsonb_build_object('ok',true,'row',r,'replayed',true);end if;
 select * into c from kx_event_sport_control_private.controls where event_source=p_source and event_id=p_event and registration_id=p_registration for update;
 if coalesce(c.revision,0)<>p_expected_revision then raise exception 'SPORT_CONTROL_CONFLICT';end if;
 if c.registration_id is null then
  insert into kx_event_sport_control_private.controls(event_source,event_id,registration_id,declared_weight_kg,updated_by) values(p_source,p_event,p_registration,(r->>'declared_weight_kg')::numeric,u) returning * into c;
 end if;
 if p_action='arrive' then
  if c.arrived_at is not null then raise exception 'SPORT_CONTROL_ALREADY_ARRIVED';end if;
  c.arrived_at:=clock_timestamp();c.arrival_method:=method;c.decision:='pending';
 elsif p_action='weigh' then
  if c.arrived_at is null then raise exception 'SPORT_CONTROL_ARRIVAL_REQUIRED';end if;
  if r->>'official_weight_kg' is not null then raise exception 'SPORT_CONTROL_OFFICIAL_LOCKED';end if;
  -- Canonical v218 record (same uniqueness constraints), do NOT overwrite declared
  -- participant.peso or publish a private weigh-in; maintain linked official measurement.
  if p_source='kombax_event' then select id into prep from public.kombax_competition_preparations_v216 where public_participant_id=p_registration;
  else select id into prep from public.kombax_competition_preparations_v216 where internal_participant_id=p_registration;end if;
  if prep is not null then
   insert into public.kombax_weight_measurements_v216(preparation_id,weight_kg,measured_at,measurement_context,note,verification_kind,recorded_by,verified_by,verified_at)
   values(prep,kg,clock_timestamp(),'other','Pesaje oficial del evento','official',u,u,clock_timestamp()) returning id into measurement;
  end if;
  insert into public.kombax_event_official_weigh_ins_v218(event_source,public_event_id,public_participant_id,internal_event_id,internal_participant_id,preparation_id,measurement_id,weight_kg,weighed_at,verified_by)
  values(p_source,case when p_source='kombax_event' then p_event end,case when p_source='kombax_event' then p_registration end,case when p_source='club_event' then p_event end,case when p_source='club_event' then p_registration end,prep,measurement,kg,clock_timestamp(),u);
  c.weight_review:='pending';c.decision:='pending';
 elsif p_action='review' then
  if p_payload->>'weight_review'='pass' and (r->>'official_weight_kg' is null or (r->>'weight_outside')::boolean) then raise exception 'SPORT_CONTROL_WEIGHT_NOT_APPROVED';end if;
  if p_payload->>'document_review'='not_required' and (s->>'docs_required')::boolean or p_payload->>'license_review'='not_required' and (s->>'federation_required')::boolean then raise exception 'SPORT_CONTROL_REVIEW_REQUIRED';end if;
  c.license_review:=p_payload->>'license_review';c.weight_review:=p_payload->>'weight_review';c.document_review:=p_payload->>'document_review';c.incident_code:=p_payload->>'incident_code';c.decision:='pending';
 else
  val:=p_payload->>'decision';
  if val='apt' and (not coalesce((s->>'classification_known')::boolean,false) or c.arrived_at is null or r->>'official_weight_kg' is null or (r->>'weight_outside')::boolean or c.weight_review<>'pass'
     or c.license_review not in ('pass','not_required') or c.document_review not in ('pass','not_required') or c.incident_code<>'none'
     or (s->>'docs_required')::boolean and c.document_review<>'pass'
     or (s->>'federation_required')::boolean and not coalesce(kx_event_sport_control_private.federation_license_ready(p_event,p_registration,p_actor_type,p_actor_id),false)) then raise exception 'SPORT_CONTROL_NOT_READY';end if;
  c.decision:=val;
 end if;
 new_rev:=c.revision+1;
 update kx_event_sport_control_private.controls set revision=new_rev,arrived_at=c.arrived_at,arrival_method=c.arrival_method,license_review=c.license_review,weight_review=c.weight_review,document_review=c.document_review,incident_code=c.incident_code,decision=c.decision,updated_at=clock_timestamp(),updated_by=u where event_source=p_source and event_id=p_event and registration_id=p_registration;
 update kx_event_sport_control_private.ops set result_revision=new_rev where request_key=p_request_key;
 -- Audit records operation and non-PII status; no name, weight, photos, token, or credentials.
 insert into kx_event_sport_control_private.audit(event_source,event_id,registration_id,actor,subject_type,subject_id,action,revision,snapshot)
 values(p_source,p_event,p_registration,u,p_actor_type,p_actor_id,p_action,new_rev,jsonb_build_object('arrived',c.arrived_at is not null,'arrival_method',c.arrival_method,'license_review',c.license_review,'weight_review',c.weight_review,'document_review',c.document_review,'incident_code',c.incident_code,'decision',c.decision));
 result:=kx_event_sport_control_private.row_model(p_source,p_event,p_registration,s,p_actor_type,p_actor_id);
 return jsonb_build_object('ok',true,'row',result);
end$$;
revoke all on all functions in schema kx_event_sport_control_private from public,anon,authenticated,service_role;
revoke all on function public.app_kx_event_sport_roster_v1(text,uuid,text,uuid,integer,integer),public.app_kx_event_sport_qr_consent_v1(uuid,uuid,uuid,text,integer,text),public.app_kx_event_sport_control_v1(text,uuid,text,uuid,uuid,text,integer,uuid,jsonb),public.app_kx_event_sport_qr_withdraw_all_v1() from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_sport_roster_v1(text,uuid,text,uuid,integer,integer),public.app_kx_event_sport_qr_consent_v1(uuid,uuid,uuid,text,integer,text),public.app_kx_event_sport_control_v1(text,uuid,text,uuid,uuid,text,integer,uuid,jsonb),public.app_kx_event_sport_qr_withdraw_all_v1() to authenticated;
commit;
