-- Incremental 20212 REVIEW after matcher-control and approved publication policy.
-- Current official measured weight and exact issuer/category/age bounds are authoritative.
begin;
create or replace function kx_event_match_private.control_stamp(p_event uuid,p_registration uuid,p_type text,p_subject uuid,p_fed uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctl kx_event_sport_control_private.controls; w public.kombax_event_official_weigh_ins_v218;
 consent kx_event_license_private.consents; scope jsonb; policy jsonb; apt_stamp jsonb; discipline text; category text; weigh_revision integer; decision_revision integer;
begin
 if not kx_event_match_private.federated(p_event) or not exists(select 1 from kx_event_sport_control_private.config where singleton and enabled for share) then return null; end if;
 scope:=kx_event_sport_control_private.scope('kombax_event',p_event,p_type,p_subject,false);
 if scope->'can_write' is distinct from 'true'::jsonb or scope->'classification_known' is distinct from 'true'::jsonb or scope->'federation_required' is distinct from 'true'::jsonb or scope->'docs_required' is distinct from 'true'::jsonb then return null;end if;
 select * into ctl from kx_event_sport_control_private.controls c where c.event_source='kombax_event' and c.event_id=p_event and c.registration_id=p_registration for share;
 if not found or ctl.revision<=0 or ctl.arrived_at is null or ctl.decision<>'apt' or ctl.license_review<>'pass' or ctl.weight_review<>'pass' or ctl.document_review<>'pass' or ctl.incident_code<>'none' then return null;end if;
 select * into w from public.kombax_event_official_weigh_ins_v218 x where x.event_source='kombax_event' and x.public_event_id=p_event and x.public_participant_id=p_registration for share;
 if not found or w.id is null or w.locked_at is null or w.verified_by is null or w.weighed_at<ctl.arrived_at or w.weighed_at>clock_timestamp() then return null;end if;
 -- The official measured weight, not the declaration or organizer's rule input,
 -- must be inside the currently approved exact category. A missing/revoked policy
 -- is never inferred from the license or sport-control declaration.
 if to_regprocedure('kx_event_publication_private.registration_policy(uuid,text,text)') is null or to_regprocedure('kx_event_publication_private.lock_registration_policy(uuid)') is null then return null;end if;
 select r.disciplina,r.categoria into discipline,category from public.kombax_evento_participantes_publicos r where r.id=p_registration and r.evento_id=p_event and r.estado_inscripcion='aceptada' for share;
 if not found then return null;end if;
 perform kx_event_publication_private.lock_registration_policy(p_event);
 policy:=kx_event_publication_private.registration_policy(p_event,discipline,category);
 if policy->'eligible' is distinct from 'true'::jsonb or policy->>'federation_id' is distinct from p_fed::text or coalesce(policy->>'policy_version','')='' or jsonb_typeof(policy->'weight_min') is distinct from 'number' or jsonb_typeof(policy->'weight_max') is distinct from 'number' or w.weight_kg not between (policy->>'weight_min')::numeric and (policy->>'weight_max')::numeric then return null;end if;
 if jsonb_typeof(policy->'age_min') is distinct from 'number' or not exists(select 1 from public.kombax_evento_participantes_publicos r join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id join public.kombax_account_private_r117 b on b.perfil_id=d.perfil_id and b.fecha_nacimiento=d.fecha_nacimiento_verificada join public.kombax_eventos_publicos e on e.id=r.evento_id where r.id=p_registration and r.evento_id=p_event and b.fecha_nacimiento<=(current_date-interval '18 years')::date and extract(year from age(e.fecha_inicio::date,b.fecha_nacimiento)) between (policy->>'age_min')::numeric and coalesce((policy->>'age_max')::numeric,120) for share of r,sp,d,b) then return null;end if;
 if to_regprocedure('kx_event_sport_control_private.federated_apt_stamp(uuid,uuid,text,uuid)') is null then return null;end if;
 apt_stamp:=kx_event_sport_control_private.federated_apt_stamp(p_event,p_registration,p_type,p_subject);
 if apt_stamp is null or (to_jsonb(ctl)->'federation_apt_stamp') is distinct from apt_stamp then return null;end if;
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
 'policy_version',policy->>'policy_version','apt_stamp',apt_stamp,'consent_revision',consent.revision,'consent_scope',consent.scope_version,'license_id',consent.license_id,'federation_id',p_fed);
end $$;

revoke all on function kx_event_match_private.control_stamp(uuid,uuid,text,uuid,uuid) from public,anon,authenticated,service_role;
commit;
