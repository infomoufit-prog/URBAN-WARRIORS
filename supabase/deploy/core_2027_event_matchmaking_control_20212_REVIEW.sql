-- 20212 incremental REVIEW: only federated matchmaking changes.
-- Apply after exact event matcher, canonical federation consent and sport control.
begin;
alter table kx_event_match_private.proposals add column if not exists federation_evidence jsonb;
alter table kx_event_match_private.proposals add column if not exists invalidated_at timestamptz;
alter table kx_event_match_private.proposals add column if not exists invalidation_reason text;
-- Institutional organizer is conservatively federative even if editorial type differs.
create or replace function kx_event_match_private.federated(p_event uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare result boolean; setting boolean:=false;
begin
 select e.tipo='federativo' or exists(select 1 from public.perfiles_kombax_directos d where d.id=e.creador_perfil_directo_id and d.tipo='federacion') into result from public.kombax_eventos_publicos e where e.id=p_event;
 if to_regclass('kx_event_model_private.settings') is not null then
  execute 'select exists(select 1 from kx_event_model_private.settings where event_id=$1 and event_class=''federated'')' into setting using p_event;
 end if;
 return coalesce(result,false) or coalesce(setting,false);
end $$;

-- Internal evidence only. Exact canonical rows are locked; a current v200 consent
-- and its license are bound to the registration and issuer, not inferred from a card.
-- No private identifiers, weight history or evidence leave this private schema.
create or replace function kx_event_match_private.control_stamp(p_event uuid,p_registration uuid,p_type text,p_subject uuid,p_fed uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctl kx_event_sport_control_private.controls; w public.kombax_event_official_weigh_ins_v218;
 consent kx_event_license_private.consents; scope jsonb; weigh_revision integer; decision_revision integer;
begin
 if not kx_event_match_private.federated(p_event) or not exists(select 1 from kx_event_sport_control_private.config where singleton and enabled for share) then return null; end if;
 scope:=kx_event_sport_control_private.scope('kombax_event',p_event,p_type,p_subject,false);
 if scope->'can_write' is distinct from 'true'::jsonb or scope->'classification_known' is distinct from 'true'::jsonb or scope->'federation_required' is distinct from 'true'::jsonb or scope->'docs_required' is distinct from 'true'::jsonb then return null;end if;
 select * into ctl from kx_event_sport_control_private.controls c where c.event_source='kombax_event' and c.event_id=p_event and c.registration_id=p_registration for share;
 if not found or ctl.revision<=0 or ctl.arrived_at is null or ctl.decision<>'apt' or ctl.license_review<>'pass' or ctl.weight_review<>'pass' or ctl.document_review<>'pass' or ctl.incident_code<>'none' then return null;end if;
 select * into w from public.kombax_event_official_weigh_ins_v218 x where x.event_source='kombax_event' and x.public_event_id=p_event and x.public_participant_id=p_registration for share;
 if not found or w.id is null or w.locked_at is null or w.verified_by is null or w.weighed_at<ctl.arrived_at or w.weighed_at>clock_timestamp() then return null;end if;
 -- Evidence must have arrived through the audited control route, with the current
 -- explicit decision AFTER that exact canonical weigh-in; a legacy/imported weight
 -- or a manually copied apt flag alone cannot satisfy the matcher.
 select max(a.revision) into weigh_revision from kx_event_sport_control_private.audit a
 join kx_event_sport_control_private.ops o on o.event_source=a.event_source and o.event_id=a.event_id and o.registration_id=a.registration_id and o.action='weigh' and o.result_revision=a.revision and o.actor=a.actor
 where a.event_source='kombax_event' and a.event_id=p_event and a.registration_id=p_registration and a.action='weigh'
 and a.actor=w.verified_by and w.weighed_at between o.created_at and a.created_at and a.revision<ctl.revision;
 select max(a.revision) into decision_revision from kx_event_sport_control_private.audit a
 join kx_event_sport_control_private.ops o on o.event_source=a.event_source and o.event_id=a.event_id and o.registration_id=a.registration_id and o.action='decision' and o.result_revision=a.revision and o.actor=a.actor
 where a.event_source='kombax_event' and a.event_id=p_event and a.registration_id=p_registration and a.action='decision' and a.revision=ctl.revision
 and a.snapshot->>'decision'='apt' and a.snapshot->>'license_review'='pass' and a.snapshot->>'weight_review'='pass' and a.snapshot->>'document_review'='pass' and a.snapshot->>'incident_code'='none'
 and w.weighed_at<=a.created_at;
 if weigh_revision is null or decision_revision is distinct from ctl.revision or weigh_revision>=decision_revision then return null;end if;
 select c.* into consent from kx_event_license_private.consents c join public.kombax_federation_licenses_v200 l on l.id=c.license_id
 join public.kombax_evento_participantes_publicos r on r.id=c.registration_id and r.evento_id=c.event_id and r.estado_inscripcion='aceptada'
 join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id
 join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id and d.perfil_id=c.holder_id
 where c.event_id=p_event and c.registration_id=p_registration and c.federation_id=p_fed and c.withdrawn_at is null for share of c,l,r,sp,d;
 if not found or not coalesce(public.app_kx_event_federated_license_valid_v1(p_event,p_registration,p_type,p_subject,p_fed),false) then return null;end if;
 return jsonb_build_object('control_revision',ctl.revision,'weigh_revision',weigh_revision,'weight_id',w.id,'weight_kg',w.weight_kg,'weighed_at',w.weighed_at,'locked_at',w.locked_at,
 'consent_revision',consent.revision,'consent_scope',consent.scope_version,'license_id',consent.license_id,'federation_id',p_fed);
end $$;

-- Existing eligible() calls this helper only when the event is federated.
create or replace function kx_event_match_private.fed_license(p_event uuid,p_registration uuid,p_type text,p_subject uuid,p_fed uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin return kx_event_match_private.control_stamp(p_event,p_registration,p_type,p_subject,p_fed) is not null; end $$;
create or replace function kx_event_match_private.pair_stamp(p_event uuid,p_anchor uuid,p_candidate uuid,p_type text,p_subject uuid,p_rules jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a jsonb; b jsonb;
begin
 a:=kx_event_match_private.control_stamp(p_event,p_anchor,p_type,p_subject,(p_rules->>'federation_id')::uuid);
 b:=kx_event_match_private.control_stamp(p_event,p_candidate,p_type,p_subject,(p_rules->>'federation_id')::uuid);
 if a is null or b is null then return null;end if;
 return jsonb_build_object('anchor',a,'candidate',b);
end $$;
create or replace function kx_event_match_private.capture_proposal_control() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if kx_event_match_private.federated(new.event_id) then
  new.federation_evidence:=kx_event_match_private.pair_stamp(new.event_id,new.anchor_id,new.candidate_id,new.subject_type,new.subject_id,new.rules);
  if new.federation_evidence is null then raise exception 'MATCHMAKING_CONTROL_REQUIRED';end if;
 end if;
 return new;
end $$;
drop trigger if exists match_capture_proposal_control on kx_event_match_private.proposals;
create trigger match_capture_proposal_control before insert on kx_event_match_private.proposals for each row execute function kx_event_match_private.capture_proposal_control();

-- A private generated federative proposal is never an official bout. Existing
-- manual independent fight management is not granted new rights by this overlay.
-- A stale proposal cannot be promoted or edited; cancellation remains permitted.
create or replace function kx_event_match_private.guard_federated_proposal_fight() returns trigger language plpgsql security definer set search_path='' as $$
declare p kx_event_match_private.proposals;
begin
 select * into p from kx_event_match_private.proposals where fight_id=old.id;
 if not found or (p.federation_evidence is null and not kx_event_match_private.federated(p.event_id)) then return new;end if;
 if new.estado='cancelado' and new.visible_publico=false and new.evento_id=old.evento_id and new.participante_a_id=old.participante_a_id and new.participante_b_id=old.participante_b_id then return new;end if;
 if new.visible_publico or new.estado<>'propuesto' or new.evento_id is distinct from old.evento_id or new.participante_a_id is distinct from old.participante_a_id or new.participante_b_id is distinct from old.participante_b_id then raise exception 'MATCHMAKING_PRIVATE_PROPOSAL_ONLY';end if;
 if p.invalidated_at is not null or p.federation_evidence is null or p.federation_evidence is distinct from kx_event_match_private.pair_stamp(p.event_id,p.anchor_id,p.candidate_id,p.subject_type,p.subject_id,p.rules) then raise exception 'MATCHMAKING_PROPOSAL_STALE';end if;
 return new;
end $$;
drop trigger if exists match_guard_federated_proposal_fight on public.kombax_evento_combates_publicos;
create trigger match_guard_federated_proposal_fight before update on public.kombax_evento_combates_publicos for each row execute function kx_event_match_private.guard_federated_proposal_fight();

-- Exact source change invalidates pending generated proposals, preserving original
-- proposal evidence and fight history. No notification, no public approval.
create or replace function kx_event_match_private.invalidate_federated_proposal(p_event uuid,p_registration uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin
 update kx_event_match_private.proposals p set invalidated_at=clock_timestamp(),invalidation_reason=p_reason
 where p.event_id=p_event and p_registration in(p.anchor_id,p.candidate_id) and p.invalidated_at is null and (p.federation_evidence is not null or kx_event_match_private.federated(p.event_id));
 -- Do NOT take a fight-row lock from consent/control triggers; the pending proposal
 -- is permanently invalidated above. Avoid source-lock -> fight-lock inversion.
end $$;
create or replace function kx_event_match_private.invalidate_control_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.event_source='kombax_event' then perform kx_event_match_private.invalidate_federated_proposal(old.event_id,old.registration_id,'control_changed');end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create or replace function kx_event_match_private.invalidate_consent_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform kx_event_match_private.invalidate_federated_proposal(old.event_id,old.registration_id,'consent_changed');
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create or replace function kx_event_match_private.invalidate_weight_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.event_source='kombax_event' then perform kx_event_match_private.invalidate_federated_proposal(old.public_event_id,old.public_participant_id,'weight_changed');end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
drop trigger if exists match_invalidate_control on kx_event_sport_control_private.controls;
create trigger match_invalidate_control after update or delete on kx_event_sport_control_private.controls for each row execute function kx_event_match_private.invalidate_control_trigger();
drop trigger if exists match_invalidate_consent on kx_event_license_private.consents;
create trigger match_invalidate_consent after update or delete on kx_event_license_private.consents for each row execute function kx_event_match_private.invalidate_consent_trigger();
drop trigger if exists match_invalidate_weight on public.kombax_event_official_weigh_ins_v218;
create trigger match_invalidate_weight after update or delete on public.kombax_event_official_weigh_ins_v218 for each row execute function kx_event_match_private.invalidate_weight_trigger();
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
  if old.invalidated_at is not null or (old.federation_evidence is not null or kx_event_match_private.federated(p_event)) and (old.federation_evidence is null or old.federation_evidence is distinct from kx_event_match_private.pair_stamp(p_event,p_anchor,p_candidate,p_actor_type,p_actor_id,p_rules)) then raise exception 'MATCHMAKING_PROPOSAL_STALE';end if;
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

revoke all on all functions in schema kx_event_match_private from public,anon,authenticated,service_role;
commit;
