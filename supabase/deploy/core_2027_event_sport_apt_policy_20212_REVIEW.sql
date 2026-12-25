-- REVIEW after 20211 sport control, 20212 verified publication and club registration.
-- No activation, backfill, or change to declared/official weights. Prior recorded
-- apt remains audit history; only an explicit current decision records new proof.
begin;
alter table kx_event_sport_control_private.controls add column if not exists federation_apt_stamp jsonb;

-- Internal verdict. Never return this private stamp through public RPCs.
-- Reuse exact publication/registration policy and live licence consent; never
-- derive a category from editable matcher rules or a declared weight.
create or replace function kx_event_sport_control_private.federated_policy_verdict(p_event uuid,p_registration uuid,p_type text,p_subject uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.kombax_evento_participantes_publicos; w public.kombax_event_official_weigh_ins_v218;
 c kx_event_license_private.consents; pol jsonb; age_on_event int; dob date; event_day date; lo numeric; hi numeric;
begin
 -- Exact organizer is already scoped by callers, but enforce independently.
 if not coalesce(kx_event_fed_coord_private.organizer(p_event,p_type,p_subject),false) then return '{}'::jsonb;end if;
 perform kx_event_publication_private.lock_registration_policy(p_event);
 select * into r from public.kombax_evento_participantes_publicos where id=p_registration and evento_id=p_event and estado_inscripcion='aceptada' and origen='kombax' for share;
 if not found then return '{}'::jsonb;end if;
 pol:=kx_event_publication_private.registration_policy(p_event,r.disciplina,r.categoria);
 if pol->>'eligible' is distinct from 'true' or coalesce(pol->>'policy_version','')='' then return '{}'::jsonb;end if;
 lo:=(pol->>'weight_min')::numeric;hi:=(pol->>'weight_max')::numeric;
 if lo is null or hi is null or lo<=0 or hi<lo or hi>=500 then return '{}'::jsonb;end if;
 select * into w from public.kombax_event_official_weigh_ins_v218 where event_source='kombax_event' and public_event_id=p_event and public_participant_id=p_registration for share;
 -- Explicit readiness separate from outside; lack of evidence must not become
 -- a false out-of-category weight. Canonical official weight only.
 if w.id is not null and (w.weight_kg<lo or w.weight_kg>hi) then return jsonb_build_object('weight_outside',true);end if;
 -- Unique consent for exact holder and issuer; ambiguous sources fail closed.
 select x.* into c from kx_event_license_private.consents x
 join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id and sp.sujeto_tipo='perfil_directo'
 join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id and d.perfil_id=x.holder_id
 where x.event_id=p_event and x.registration_id=p_registration and x.federation_id::text=pol->>'federation_id' and x.withdrawn_at is null
 for share of x,sp,d;
 if not found then return '{}'::jsonb;end if;
 perform kx_event_club_reg_private.lock_source(p_event,c.club_id,c.license_id);
 -- Lock source policy authority and active parties in the same transaction.
 perform 1 from kx_event_club_reg_private.proposals q where q.registration_id=p_registration for share;
 perform 1 from auth.users u join kx_event_publication_private.policies p on p.reviewed_by=u.id where p.event_id=p_event for share of u;
 perform 1 from auth.users u join public.perfiles_kombax_directos d on d.perfil_id=u.id where d.id=c.federation_id for share of u;
 if not coalesce(public.app_kx_event_federated_license_valid_v1(p_event,p_registration,p_type,p_subject,c.federation_id),false) then return '{}'::jsonb;end if;
 select a.fecha_nacimiento,e.fecha_inicio::date into dob,event_day
 from public.kombax_federation_licenses_v200 l
 join public.socios s on s.id=l.holder_club_member_id and s.club_id=c.club_id and s.perfil_id=c.holder_id
 join public.perfiles_kombax_directos d on d.id=l.holder_direct_profile_id and d.perfil_id=c.holder_id and d.tipo='competidor'
 join public.kombax_account_private_r117 a on a.perfil_id=c.holder_id and a.fecha_nacimiento=s.fecha_nacimiento and a.fecha_nacimiento=d.fecha_nacimiento_verificada
 join public.kombax_eventos_publicos e on e.id=p_event
 where l.id=c.license_id and l.federation_profile_id=c.federation_id and l.holder_profile_id=c.holder_id
 and lower(btrim(l.discipline))=lower(btrim(r.disciplina)) and lower(btrim(l.category))=lower(btrim(r.categoria))
 and kx_fed_event_transfer_private.active_account(c.holder_id)
 for share of l,s,d,a;
 if not found or dob is null or event_day is null or dob>(current_date-interval '18 years')::date then return '{}'::jsonb;end if;
 age_on_event:=extract(year from age(event_day,dob))::int;
 if (pol->>'age_min') is null or age_on_event not between (pol->>'age_min')::int and coalesce((pol->>'age_max')::int,120) then return '{}'::jsonb;end if;
 -- Revalidate after locks. Missing actual weigh means licensing may be ready,
 -- but no apt stamp, ever. Legacy unaudited imports cannot establish proof.
 if pol is distinct from kx_event_publication_private.registration_policy(p_event,r.disciplina,r.categoria) then return '{}'::jsonb;end if;
 if w.id is null or w.locked_at is null or w.verified_by is null or w.weighed_at>clock_timestamp() or w.weight_kg is null or not exists(
  select 1 from kx_event_sport_control_private.audit a join kx_event_sport_control_private.ops o on o.event_source=a.event_source and o.event_id=a.event_id and o.registration_id=a.registration_id and o.actor=a.actor and o.action='weigh' and o.result_revision=a.revision
  where a.event_source='kombax_event' and a.event_id=p_event and a.registration_id=p_registration and a.action='weigh' and a.actor=w.verified_by and w.weighed_at between o.created_at and a.created_at
 ) then return jsonb_build_object('policy_ready',true);end if;
 return jsonb_build_object('policy_ready',true,'stamp',jsonb_build_object('policy_version',pol->>'policy_version','federation_id',c.federation_id,'discipline',r.disciplina,'category',r.categoria,'consent_revision',c.revision,'consent_scope',c.scope_version,'license_id',c.license_id,'weight_id',w.id,'weight_kg',w.weight_kg,'weighed_at',w.weighed_at,'locked_at',w.locked_at));
end$$;
create or replace function kx_event_sport_control_private.federated_apt_stamp(p_event uuid,p_registration uuid,p_type text,p_subject uuid)
returns jsonb language sql security definer set search_path='' as $$
 select kx_event_sport_control_private.federated_policy_verdict(p_event,p_registration,p_type,p_subject)->'stamp'
$$;

-- Bind new apt to the exact authorized, pending decision operation. No UPDATE of
-- historical audits. This trigger is also a defence against noncanonical writes.
create or replace function kx_event_sport_control_private.guard_federated_apt() returns trigger language plpgsql security definer set search_path='' as $$
declare o kx_event_sport_control_private.ops; proof jsonb;
begin
 if new.event_source<>'kombax_event' or not exists(
  select 1 from public.kombax_eventos_publicos e left join kx_event_model_private.settings m on m.event_id=e.id where e.id=new.event_id and (m.event_class='federated' or e.tipo='federativo' or exists(select 1 from public.perfiles_kombax_directos d where d.id=e.creador_perfil_directo_id and d.tipo='federacion'))
 ) then new.federation_apt_stamp:=null;return new;end if;
 if new.decision<>'apt' then new.federation_apt_stamp:=null;return new;end if;
 if tg_op<>'UPDATE' then raise exception 'SPORT_CONTROL_NOT_READY';end if;
 select * into o from kx_event_sport_control_private.ops where event_source=new.event_source and event_id=new.event_id and registration_id=new.registration_id and actor=auth.uid() and action='decision' and expected_revision=old.revision and result_revision is null;
 if not found or new.revision<>old.revision+1 or new.updated_by<>auth.uid() or new.arrived_at is null or new.license_review<>'pass' or new.weight_review<>'pass' or new.document_review<>'pass' or new.incident_code<>'none' then raise exception 'SPORT_CONTROL_NOT_READY';end if;
 proof:=kx_event_sport_control_private.federated_apt_stamp(new.event_id,new.registration_id,o.subject_type,o.subject_id);
 if proof is null then raise exception 'SPORT_CONTROL_NOT_READY';end if;
 new.federation_apt_stamp:=proof;return new;
end$$;
drop trigger if exists sport_control_federated_apt_guard on kx_event_sport_control_private.controls;
create trigger sport_control_federated_apt_guard before insert or update on kx_event_sport_control_private.controls for each row execute function kx_event_sport_control_private.guard_federated_apt();

do $$begin
 if to_regprocedure('kx_event_sport_control_private.row_model_20211(text,uuid,uuid,jsonb,text,uuid)') is null then
  alter function kx_event_sport_control_private.row_model(text,uuid,uuid,jsonb,text,uuid) rename to row_model_20211;
 end if;
end$$;
create or replace function kx_event_sport_control_private.row_model(p_source text,p_event uuid,p_reg uuid,p_scope jsonb,p_type text,p_subject uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; v jsonb; c kx_event_sport_control_private.controls;
begin
 r:=kx_event_sport_control_private.row_model_20211(p_source,p_event,p_reg,p_scope,p_type,p_subject);
 if r is null or p_source<>'kombax_event' then return r;end if;
 select * into c from kx_event_sport_control_private.controls where event_source=p_source and event_id=p_event and registration_id=p_reg;
 if not coalesce((p_scope->>'federation_required')::boolean,false) then
  if c.decision='apt' and c.federation_apt_stamp is not null then return r||jsonb_build_object('decision_recorded','apt','decision','pending');end if;
  return r;
 end if;
 v:=kx_event_sport_control_private.federated_policy_verdict(p_event,p_reg,p_type,p_subject);
 return r||jsonb_build_object('weight_outside',coalesce((v->>'weight_outside')::boolean,false),
  'federation_license_ready',coalesce((r->>'federation_license_ready')::boolean,false) and coalesce((v->>'policy_ready')::boolean,false),
  'federation_policy_ready',coalesce((v->>'policy_ready')::boolean,false),
  'federation_apt_ready',v->'stamp' is not null,
  'decision_recorded',coalesce(c.decision,'pending'),
  'decision',case when c.decision='apt' and (v->'stamp' is null or c.federation_apt_stamp is distinct from v->'stamp') then 'pending' else r->>'decision' end);
end$$;
revoke all on function kx_event_sport_control_private.federated_policy_verdict(uuid,uuid,text,uuid), kx_event_sport_control_private.federated_apt_stamp(uuid,uuid,text,uuid), kx_event_sport_control_private.guard_federated_apt(), kx_event_sport_control_private.row_model_20211(text,uuid,uuid,jsonb,text,uuid),kx_event_sport_control_private.row_model(text,uuid,uuid,jsonb,text,uuid) from public,anon,authenticated,service_role;
commit;
