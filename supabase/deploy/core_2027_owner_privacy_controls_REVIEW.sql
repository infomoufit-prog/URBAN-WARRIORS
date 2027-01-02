-- UNAPPLIED REVIEW ONLY. No new destructive grant or executor. Account-only legacy path gate OFF.
begin;
do $guard$ begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_deletion_finalize_v119(uuid,boolean,integer)') and md5(prosrc)='c384f32915774bb0329dffa7c92d0ae5' and md5(pg_get_functiondef(oid))='71805c07db2adf1b2f24b54aee7e460e' and proacl::text='{postgres=X/postgres,authenticated=X/postgres}' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_deletion_finalize_v119_pre_critical_139(uuid,boolean,integer)') and md5(prosrc)='ac6df6a77187d935518a2a246e6e545c' and md5(pg_get_functiondef(oid))='8902e68b5b13fb93eab4c9ed2f0f83a5' and proacl::text='{postgres=X/postgres}' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_deletion_plan_v119(uuid)') and md5(prosrc)='f1b4c7eee88dd2216f59c4129399f3fd' and md5(pg_get_functiondef(oid))='9f08fb885800d236969da1cd96339fc9' and proacl::text='{postgres=X/postgres,authenticated=X/postgres}' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_deletion_plan_v119_pre_critical_139(uuid)') and md5(prosrc)='68e74ec58f534af37ecfc0400fba9b18' and md5(pg_get_functiondef(oid))='4f2e900275e3fe780c392f7faf2d5a37' and proacl::text='{postgres=X/postgres}' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_deletion_queue_v119(text,integer)') and md5(prosrc)='b685c9255650261e27a435e8b98f4749' and md5(pg_get_functiondef(oid))='1bd19f11dadc4a4fc6e14ced0bfe45c8' and proacl::text='{postgres=X/postgres,authenticated=X/postgres}' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_eliminacion_mutate_v047(text,jsonb,uuid)') and md5(prosrc)='8821bf3c294ba8a7bce77e29031ab63f' and md5(pg_get_functiondef(oid))='430f09967b2dc2ffa905e9a0536a2f8e' and proacl::text='{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_platform_critical_authorized_v139()') and md5(prosrc)='3a3112fbe52c7178a14d233b9dc2944a' and md5(pg_get_functiondef(oid))='fb9439af89e2d2056d86d8cbe626fe63' and proacl::text='{postgres=X/postgres,service_role=X/postgres}' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.owner_live()') and md5(prosrc)='8552bcb5439565a8ff217f92764986cd' and md5(pg_get_functiondef(oid))='f654c1d7f024a236bf935c9095ad6b6f' and proacl::text='{postgres=X/postgres}' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_content_action_r118(text,uuid,text,text,jsonb,text)') and md5(prosrc)='1436ed3175d364ee43c487f4b553b647' and md5(pg_get_functiondef(oid))='cffe94dc81a6ab2f0aa85f95290d54d3' and proacl::text='{postgres=X/postgres,authenticated=X/postgres}' and pg_get_userbyid(proowner)='postgres')
 or to_regclass('public.kombax_solicitudes_eliminacion') is null or to_regclass('storage.objects') is null or to_regclass('auth.users') is null
 or not exists(select 1 from information_schema.columns where table_schema='auth' and table_name='users' and column_name='deleted_at')
 then raise exception 'OWNER_PRIVACY_PREDECESSOR_REQUIRED';end if;
 if exists(select 1 from public.kombax_solicitudes_eliminacion where ejecucion_iniciada_en is not null and completado_en is null) then raise exception 'OWNER_PRIVACY_EXISTING_EXECUTION_RECONCILE';end if;
end $guard$;
create schema kx_owner_privacy_private;
revoke all on schema kx_owner_privacy_private from public,anon,authenticated,service_role;
create table kx_owner_privacy_private.gate(singleton boolean primary key check(singleton),execution_enabled boolean not null default false);
insert into kx_owner_privacy_private.gate values(true,false);
create table kx_owner_privacy_private.reviews(request_id uuid primary key,owner_id uuid not null,record_id uuid not null,expected_updated_at timestamptz not null,fingerprint text not null,result jsonb not null,prior_state text not null,decision text not null,created_at timestamptz not null default clock_timestamp());
create table kx_owner_privacy_private.execution(record_id uuid primary key,owner_id uuid not null,target uuid not null,started_at timestamptz not null,completed_at timestamptz,receipt jsonb);
alter table kx_owner_privacy_private.gate enable row level security;
alter table kx_owner_privacy_private.reviews enable row level security;
alter table kx_owner_privacy_private.execution enable row level security;
revoke all on all tables in schema kx_owner_privacy_private from public,anon,authenticated,service_role;
create function kx_owner_privacy_private.owner_guard() returns uuid language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid();s text:=auth.jwt()->>'session_id';
begin
 if u is null or kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_PRIVACY_AAL2_REQUIRED' using errcode='42501';end if;
 perform 1 from public.kombax_platform_admins where perfil_id=u and activo and nivel::text='owner' for share;
 if not found then raise exception 'OWNER_PRIVACY_AAL2_REQUIRED' using errcode='42501';end if;
 perform 1 from auth.sessions a where a.id=s::uuid and a.user_id=u and (a.not_after is null or a.not_after>clock_timestamp()) for share;
 if not found or kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_PRIVACY_AAL2_REQUIRED' using errcode='42501';end if;
 if exists(select 1 from public.kombax_platform_entity_sessions e where e.actor_perfil_id=u and e.auth_session_id=s and e.terminado_en is null and e.expira_en>clock_timestamp()) then raise exception 'OWNER_PRIVACY_SUPPORT_DENIED' using errcode='42501';end if;
 return u;
exception when invalid_text_representation then raise exception 'OWNER_PRIVACY_AAL2_REQUIRED' using errcode='42501';end $f$;
revoke all on function kx_owner_privacy_private.owner_guard() from public,anon,authenticated,service_role;
-- Preserve exact holder request/cancel behavior behind a private legacy function.
alter function public.app_kombax_eliminacion_mutate_v047(text,jsonb,uuid) rename to kx_privacy_holder_mutate_pre_review;
revoke all on function public.kx_privacy_holder_mutate_pre_review(text,jsonb,uuid) from public,anon,authenticated,service_role;
create function public.app_kombax_eliminacion_mutate_v047(p_operation text,p_payload jsonb,p_request_id uuid) returns jsonb language plpgsql security definer set search_path='' as $f$
declare u uuid;v_req public.kombax_solicitudes_eliminacion;old kx_owner_privacy_private.reviews;v_id uuid;v_expect timestamptz;v_decision text;v_note text;v_resolution text;res jsonb;keys text[];
begin
 if p_request_id is null or p_operation is null then raise exception 'OWNER_PRIVACY_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 if p_operation in('kombax.deletion.request','kombax.deletion.cancel') then
  if exists(select 1 from kx_owner_privacy_private.reviews where request_id=p_request_id) then raise exception 'OWNER_PRIVACY_REQUEST_CONFLICT';end if;
  return public.kx_privacy_holder_mutate_pre_review(p_operation,p_payload,p_request_id);
 end if;
 if p_operation<>'kombax.deletion.review' then raise exception 'OWNER_PRIVACY_INVALID';end if;
 u:=kx_owner_privacy_private.owner_guard();
 if jsonb_typeof(p_payload) is distinct from 'object' or length(p_payload::text)>5000 then raise exception 'OWNER_PRIVACY_INVALID';end if;
 select array_agg(k order by k) into keys from jsonb_object_keys(p_payload) k;
 if keys is distinct from array['confirm','estado','expected_updated_at','nota_retencion','resolucion','solicitud_id']::text[]
 or p_payload->'confirm' is distinct from 'true'::jsonb or exists(select 1 from unnest(array['estado','expected_updated_at','nota_retencion','resolucion','solicitud_id']) k where jsonb_typeof(p_payload->k) is distinct from 'string')
 then raise exception 'OWNER_PRIVACY_INVALID';end if;
 v_id:=(p_payload->>'solicitud_id')::uuid;v_expect:=(p_payload->>'expected_updated_at')::timestamptz;v_decision:=p_payload->>'estado';v_note:=btrim(p_payload->>'nota_retencion');v_resolution:=btrim(p_payload->>'resolucion');
 if v_decision not in('in_review','needs_information','confirmed','rejected') or length(v_note) not between 10 and 1200 or length(v_resolution)>2000 or(v_decision in('confirmed','rejected') and(length(v_resolution)<10 or v_note='La solicitud no borra automáticamente trazabilidad económica o legal que deba conservarse.')) then raise exception 'OWNER_PRIVACY_INVALID';end if;
 select * into old from kx_owner_privacy_private.reviews where request_id=p_request_id;
 if found then
  if old.owner_id<>u or old.fingerprint is distinct from encode(sha256(convert_to(p_payload::text,'UTF8')),'hex') then raise exception 'OWNER_PRIVACY_REQUEST_CONFLICT' using errcode='42501';end if;
  return old.result||jsonb_build_object('reused',true);
 end if;
 if exists(select 1 from public.app_mutation_requests where request_id=p_request_id) then raise exception 'OWNER_PRIVACY_REQUEST_CONFLICT';end if;
 select * into v_req from public.kombax_solicitudes_eliminacion where id=v_id for update;
 if not found then raise exception 'OWNER_PRIVACY_NOT_FOUND';end if;
 if v_req.actualizado_en is distinct from v_expect then raise exception 'OWNER_PRIVACY_STALE';end if;
 if v_req.estado not in('requested','in_review','needs_information') or v_req.ejecucion_iniciada_en is not null or v_req.completado_en is not null then raise exception 'OWNER_PRIVACY_TRANSITION';end if;
 if v_decision='confirmed' and (v_req.alcance<>'account' or exists(select 1 from public.kombax_platform_admins where perfil_id=v_req.perfil_id and activo)) then raise exception 'OWNER_PRIVACY_SCOPE';end if;
 if kx_owner_privacy_private.owner_guard() is distinct from u then raise exception 'OWNER_PRIVACY_AAL2_REQUIRED' using errcode='42501';end if;
 res:=jsonb_build_object('ok',true,'operation',p_operation,'request_id',p_request_id,'id',v_id,'estado',v_decision,'reused',false,'execution_performed',false);
 insert into kx_owner_privacy_private.reviews(request_id,owner_id,record_id,expected_updated_at,fingerprint,result,prior_state,decision) values(p_request_id,u,v_id,v_expect,encode(sha256(convert_to(p_payload::text,'UTF8')),'hex'),res,v_req.estado,v_decision);
 update public.kombax_solicitudes_eliminacion set estado=v_decision,resolucion=nullif(v_resolution,''),nota_retencion=v_note,resuelto_por=u,actualizado_en=clock_timestamp() where id=v_id returning * into v_req;
 res:=res||jsonb_build_object('actualizado_en',v_req.actualizado_en);
 update kx_owner_privacy_private.reviews set result=res where request_id=p_request_id;
 return res;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then raise exception 'OWNER_PRIVACY_INVALID';end $f$;
revoke all on function public.app_kombax_eliminacion_mutate_v047(text,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_eliminacion_mutate_v047(text,jsonb,uuid) to authenticated,service_role;
-- Existing queue stays compatible for authenticated genuine Owner, no role-only disclosure.
CREATE OR REPLACE FUNCTION public.app_kombax_deletion_queue_v119(p_estado text DEFAULT NULL::text, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, perfil_id uuid, alcance text, perfil_directo_id uuid, club_id uuid, estado text, motivo text, nota_retencion text, resolucion text, solicitado_en timestamp with time zone, actualizado_en timestamp with time zone, completado_en timestamp with time zone, ejecucion_iniciada_en timestamp with time zone, anonimizado_en timestamp with time zone)
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  perform kx_owner_privacy_private.owner_guard();
  return query
  select s.id,s.perfil_id,s.alcance,s.perfil_directo_id,s.club_id,s.estado,
         s.motivo,s.nota_retencion,s.resolucion,s.solicitado_en,s.actualizado_en,
         s.completado_en,s.ejecucion_iniciada_en,s.anonimizado_en
  from public.kombax_solicitudes_eliminacion s
  where p_estado is null or s.estado=lower(p_estado)
  order by case s.estado when 'confirmed' then 0 when 'in_review' then 1 when 'requested' then 2 else 3 end,
           s.solicitado_en asc
  limit least(greatest(coalesce(p_limit,50),1),100);
end $function$;
create function public.kx_owner_privacy_read_review(p_page integer default 1,p_id uuid default null,p_state text default null)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare u uuid:=kx_owner_privacy_private.owner_guard();out jsonb;g boolean;
begin
 if p_page is null or p_page not between 1 and 1000 or(p_state is not null and p_state not in('requested','in_review','needs_information','confirmed','rejected','cancelled','completed')) then raise exception 'OWNER_PRIVACY_INVALID';end if;
 select execution_enabled into g from kx_owner_privacy_private.gate where singleton;
 if p_id is not null and not exists(select 1 from public.kombax_solicitudes_eliminacion where id=p_id) then raise exception 'OWNER_PRIVACY_NOT_FOUND';end if;
 select jsonb_build_object('ok',true,'execution_enabled',g,'page',p_page,'total',(select count(*) from public.kombax_solicitudes_eliminacion s where p_state is null or s.estado=p_state),
 'rows',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'ref',right(s.perfil_id::text,8),'alcance',s.alcance,'estado',s.estado,'motivo',s.motivo,'nota_retencion',s.nota_retencion,'resolucion',s.resolucion,'solicitado_en',s.solicitado_en,'actualizado_en',s.actualizado_en,'ejecucion_iniciada_en',s.ejecucion_iniciada_en,'completado_en',s.completado_en,
 'reviewable',s.estado in('requested','in_review','needs_information') and s.ejecucion_iniciada_en is null and s.completado_en is null,
 'execute_available',g and s.alcance='account' and s.estado='confirmed' and s.completado_en is null and exists(select 1 from kx_owner_privacy_private.reviews v where v.record_id=s.id and v.decision='confirmed') and not exists(select 1 from public.kombax_platform_admins a where a.perfil_id=s.perfil_id and a.activo),
 'provider_proof',case when s.completado_en is not null then case when exists(select 1 from kx_owner_privacy_private.execution e where e.record_id=s.id and e.completed_at is not null) then 'verified' else 'legacy_unverified' end when s.ejecucion_iniciada_en is not null then 'pending' else 'not_started' end,
 'audit',coalesce((select jsonb_agg(jsonb_build_object('from',r.prior_state,'to',r.decision,'at',r.created_at) order by r.created_at desc) from kx_owner_privacy_private.reviews r where r.record_id=s.id),'[]'::jsonb)) order by s.solicitado_en,s.id)
 from (select * from public.kombax_solicitudes_eliminacion s where (p_id is null or s.id=p_id) and (p_id is not null or p_state is null or s.estado=p_state) order by s.solicitado_en,s.id limit 50 offset case when p_id is null then(p_page-1)*50 else 0 end)s),'[]'::jsonb)) into out;
 return out;
end $f$;
revoke all on function public.kx_owner_privacy_read_review(integer,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_owner_privacy_read_review(integer,uuid,text) to authenticated;
-- The existing Edge Function calls the same RPC without modification; never accept an unverified storage plan.
create or replace function public.app_kombax_deletion_plan_v119(p_solicitud_id uuid) returns jsonb language plpgsql security definer set search_path='' as $f$
declare u uuid:=kx_owner_privacy_private.owner_guard();r public.kombax_solicitudes_eliminacion;p jsonb;e kx_owner_privacy_private.execution;
begin
 if not public.app_kombax_platform_critical_authorized_v139() then raise exception 'KOMBAX_CRITICAL_OTP_REQUIRED';end if;
 perform 1 from kx_owner_privacy_private.gate where singleton and execution_enabled for share;
 if not found then raise exception 'OWNER_PRIVACY_EXECUTION_OFF';end if;
 select * into r from public.kombax_solicitudes_eliminacion where id=p_solicitud_id for update;
 if not found or r.alcance<>'account' or r.estado<>'confirmed' or r.completado_en is not null then raise exception 'OWNER_PRIVACY_SCOPE';end if;
 if not exists(select 1 from kx_owner_privacy_private.reviews where record_id=r.id and decision='confirmed' and result->>'actualizado_en' is not null) then raise exception 'OWNER_PRIVACY_REVIEW_REQUIRED';end if;
 select * into e from kx_owner_privacy_private.execution where record_id=r.id for update;
 if found and (e.owner_id<>u or e.target<>r.perfil_id or e.completed_at is not null) then raise exception 'OWNER_PRIVACY_EXECUTION_SCOPE';end if;
 p:=public.app_kombax_deletion_plan_v119_pre_critical_139(p_solicitud_id);
 if p->>'request_id' is distinct from r.id::text or p->>'target_profile_id' is distinct from r.perfil_id::text or jsonb_typeof(p->'storage_objects') is distinct from 'array' then raise exception 'OWNER_PRIVACY_PLAN_INVALID';end if;
 -- Shared reference and retention are not certified for account-wide media deletion.
 -- A nonempty storage plan stays blocked; never send it to the service executor.
 if jsonb_array_length(p->'storage_objects')<>0 or exists(select 1 from storage.objects o where o.owner=r.perfil_id or o.owner_id=r.perfil_id::text) then raise exception 'OWNER_PRIVACY_STORAGE_REVIEW_REQUIRED';end if;
 if e.record_id is null then insert into kx_owner_privacy_private.execution(record_id,owner_id,target,started_at) values(r.id,u,r.perfil_id,clock_timestamp());end if;
 return p;
end $f$;
create or replace function public.app_kombax_deletion_finalize_v119(p_solicitud_id uuid,p_auth_anonymized boolean,p_storage_removed integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare u uuid:=kx_owner_privacy_private.owner_guard();r public.kombax_solicitudes_eliminacion;e kx_owner_privacy_private.execution;p jsonb;result jsonb;
begin
 if not public.app_kombax_platform_critical_authorized_v139() then raise exception 'KOMBAX_CRITICAL_OTP_REQUIRED';end if;
 select * into r from public.kombax_solicitudes_eliminacion where id=p_solicitud_id for update;
 if not found or r.alcance<>'account' then raise exception 'OWNER_PRIVACY_SCOPE';end if;
 select * into e from kx_owner_privacy_private.execution where record_id=r.id for update;
 if not found or e.owner_id<>u or e.target<>r.perfil_id then raise exception 'OWNER_PRIVACY_EXECUTION_SCOPE';end if;
 if e.completed_at is not null then return e.receipt;end if;
 if r.estado<>'confirmed' or r.completado_en is not null or r.ejecucion_iniciada_en is null or p_auth_anonymized is distinct from true or p_storage_removed is distinct from 0 then raise exception 'OWNER_PRIVACY_PROVIDER_PROOF_REQUIRED';end if;
 -- Server-side provider evidence, not the client assertion: actual Auth soft deletion,
 -- no target-owned storage objects, and the same no-file legacy plan rechecked.
 perform 1 from auth.users a where a.id=e.target and a.deleted_at>=e.started_at for share;
 if not found or exists(select 1 from auth.sessions a where a.user_id=e.target and (a.not_after is null or a.not_after>clock_timestamp())) or exists(select 1 from storage.objects o where o.owner=e.target or o.owner_id=e.target::text)
 then raise exception 'OWNER_PRIVACY_PROVIDER_PROOF_REQUIRED';end if;
 p:=public.app_kombax_deletion_plan_v119_pre_critical_139(p_solicitud_id);
 if jsonb_typeof(p->'storage_objects') is distinct from 'array' or jsonb_array_length(p->'storage_objects')<>0 or p->>'target_profile_id' is distinct from e.target::text then raise exception 'OWNER_PRIVACY_STORAGE_REVIEW_REQUIRED';end if;
 result:=public.app_kombax_deletion_finalize_v119_pre_critical_139(p_solicitud_id,true,0);
 if result->'ok' is distinct from 'true'::jsonb or not exists(select 1 from public.kombax_solicitudes_eliminacion s where s.id=r.id and s.estado='completed' and s.completado_en is not null) then raise exception 'OWNER_PRIVACY_FINALIZE_UNCONFIRMED';end if;
 update kx_owner_privacy_private.execution set completed_at=clock_timestamp(),receipt=result where record_id=r.id;
 return result;
end $f$;
-- Keep reversible moderator actions unchanged; only permanent content deletion requires live AAL2 Owner.
alter function public.app_kombax_content_action_r118(text,uuid,text,text,jsonb,text) rename to kx_privacy_moderation_action_pre_review;
revoke all on function public.kx_privacy_moderation_action_pre_review(text,uuid,text,text,jsonb,text) from public,anon,authenticated,service_role;
create function public.app_kombax_content_action_r118(p_channel text,p_id uuid,p_action text,p_reason text,p_patch jsonb default '{}'::jsonb,p_confirmation text default ''::text)
returns jsonb language plpgsql security definer set search_path='' as $f$
begin
 if p_action='delete' then perform kx_owner_privacy_private.owner_guard();end if;
 return public.kx_privacy_moderation_action_pre_review(p_channel,p_id,p_action,p_reason,p_patch,p_confirmation);
end $f$;
revoke all on function public.app_kombax_content_action_r118(text,uuid,text,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_content_action_r118(text,uuid,text,text,jsonb,text) to authenticated;
commit;
