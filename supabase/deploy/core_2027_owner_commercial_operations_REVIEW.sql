-- UNAPPLIED REVIEW ONLY. Exact selected-organization adapter; no new sales, verification or grants.
begin;
do $g$
begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_commercial_owner_service_mutate_r628(uuid,text,text,uuid)') and md5(prosrc)='cbce34c83e11a1d215fd66857d9e6471')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_marketplace_owner_seller_review_r627(uuid,text,text,uuid)') and md5(prosrc)='9f99f348f46bb8b26d73a645371f2a20')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.owner_live()') and md5(prosrc)='8552bcb5439565a8ff217f92764986cd')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_commercial.event_ticketing_active_r628(uuid)') and md5(prosrc)='5f1414ae05c55901e69d9fc5510e874a')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_marketplace.seller_ready_r627(uuid)') and md5(prosrc)='a087a1b2e0f0cae3096f82d40f4078c8')
 then raise exception 'OWNER_COMMERCIAL_PREDECESSOR_REQUIRED';end if;
end $g$;
create schema kx_owner_commercial_operations_review;
revoke all on schema kx_owner_commercial_operations_review from public,anon,authenticated;
create table kx_owner_commercial_operations_review.gate(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_owner_commercial_operations_review.gate values(true,false);
create table kx_owner_commercial_operations_review.audit(
 request_id uuid primary key, actor uuid not null, subject_type text not null, subject_id uuid not null,
 kind text not null, row_id uuid not null, decision text not null, legacy_request_id uuid not null unique,
 fingerprint jsonb not null, before_status text not null, after_status text not null, created_at timestamptz not null default now());
alter table kx_owner_commercial_operations_review.gate enable row level security;
alter table kx_owner_commercial_operations_review.audit enable row level security;
revoke all on all tables in schema kx_owner_commercial_operations_review from public,anon,authenticated;
create function kx_owner_commercial_operations_review.subject(p_type text,p_subject uuid)
returns jsonb language sql stable security definer set search_path='' as $f$
 select case when p_type='club' then (
  select jsonb_build_object('type','club','id',c.id,'active',c.activo,'source_type','club') from public.clubes c where c.id=p_subject
 ) when p_type='direct_profile' then (
  select jsonb_build_object('type','direct_profile','id',d.id,'active',d.estado='activo' and d.verificacion_estado='verificado' and d.workflow_estado in('verified','limited') and d.moderacion_estado='normal','source_type',d.tipo) from public.perfiles_kombax_directos d where d.id=p_subject and d.tipo in('federacion','marca')
 ) end;
$f$;
create function kx_owner_commercial_operations_review.ticket(p_type text,p_subject uuid,p_row uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare rowv record;s jsonb;v jsonb;seller jsonb;pl text;ent boolean;effective boolean;
begin
 s:=kx_owner_commercial_operations_review.subject(p_type,p_subject);if s is null then return null;end if;
 select a.id,a.status,a.updated_at,e.id event_id,e.nombre,e.estado,e.ticket_capacity,e.ticketing_mode,e.ticketing_enabled,e.fecha_fin
 into rowv from kombax_commercial.service_access a join public.kombax_eventos_publicos e on e.id=a.subject_id
 where a.id=p_row and a.subject_type='event' and a.service_code='events_ticketing'
 and ((p_type='club' and e.creador_tipo='club' and e.creador_club_id=p_subject and e.creador_perfil_directo_id is null)
 or (p_type='direct_profile' and e.creador_tipo='perfil_directo' and e.creador_perfil_directo_id=p_subject and e.creador_club_id is null));
 if not found then return null;end if;
 -- An unverified/suspended direct profile or missing published brand seller cannot resolve event seller; show unknown, not false.
 if coalesce((s->>'active')::boolean,false) then
  begin
   seller:=kombax_payments.event_seller_r625(rowv.event_id);
   pl:=kombax_commercial.seller_plan_r64(seller->>'subject_type',(seller->>'subject_id')::uuid);
   effective:=kombax_commercial.event_ticketing_active_r628(rowv.event_id);
   ent:=kombax_commercial.entitlement_active_r64('event',rowv.event_id,'EVENT_TICKETING',rowv.event_id);
  exception when no_data_found then pl:=null;effective:=null;ent:=null;
  when raise_exception then
   if sqlerrm not in('EVENT_BRAND_SHOWCASE_PROVIDER_REQUIRED','EVENT_SELLER_PROFILE_NOT_SUPPORTED','EVENT_SELLER_NOT_RESOLVED') then raise;end if;
   pl:=null;effective:=null;ent:=null;
  end;
 end if;
 v:=jsonb_build_object('id',rowv.id,'event_id',rowv.event_id,'title',rowv.nombre,'status',rowv.status,'updated_at',rowv.updated_at,
 'event_state',rowv.estado,'capacity',rowv.ticket_capacity,'ticketing_mode',rowv.ticketing_mode,'ticketing_configured',rowv.ticketing_enabled,'event_ends_at',rowv.fecha_fin,
 'subject_active',(s->>'active')::boolean,'plan',pl,'included_by_plan',case when effective is null then null else coalesce(pl in('enterprise','brand_enterprise'),false) end,
 'independent_entitlement',ent,'commercial_access_effective',effective,'paid_status','unconfirmed','checkout_ready','not_checked');
 return v||jsonb_build_object('revision',md5(v::text));
end $f$;
create function kx_owner_commercial_operations_review.seller(p_type text,p_subject uuid,p_row uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare s jsonb;rowv record;v jsonb;
begin
 s:=kx_owner_commercial_operations_review.subject(p_type,p_subject);if s is null then return null;end if;
 select a.id,a.status,a.updated_at,a.provider_id,a.compliance_statement,a.marketplace_statement,m.nombre,m.estado,m.verificada
 into rowv from kombax_marketplace.seller_applications a join public.kombax_showcase_marcas m on m.id=a.provider_id
 where a.id=p_row and ((p_type='club' and m.sujeto_tipo='club' and m.club_id=p_subject and m.perfil_directo_id is null)
 or (p_type='direct_profile' and m.sujeto_tipo=s->>'source_type' and m.perfil_directo_id=p_subject and m.club_id is null));
 if not found then return null;end if;
 v:=jsonb_build_object('id',rowv.id,'provider_id',rowv.provider_id,'title',rowv.nombre,'status',rowv.status,'updated_at',rowv.updated_at,
 'provider_state',rowv.estado,'provider_verified',rowv.verificada,'subject_active',(s->>'active')::boolean,
 'declarations',rowv.compliance_statement and rowv.marketplace_statement,'policies_ready',kombax_marketplace.seller_policies_ready_r627(rowv.provider_id),
 'base_verified',coalesce((kombax_marketplace.base_verification_r627(rowv.provider_id)->>'verified')::boolean,false),
 'selling_ready',kombax_marketplace.seller_ready_r627(rowv.provider_id),'verification_action','existing_verified_application_review_only');
 return v||jsonb_build_object('revision',md5(v::text));
end $f$;
revoke all on function kx_owner_commercial_operations_review.subject(text,uuid), kx_owner_commercial_operations_review.ticket(text,uuid,uuid), kx_owner_commercial_operations_review.seller(text,uuid,uuid) from public,anon,authenticated;
create function public.app_kx_owner_commercial_operations_read_review(p_type text,p_subject uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare s jsonb;t jsonb;b jsonb;
begin
 if not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 s:=kx_owner_commercial_operations_review.subject(p_type,p_subject);if s is null then raise exception 'OWNER_COMMERCIAL_SUBJECT_INVALID';end if;
 select coalesce(jsonb_agg(kx_owner_commercial_operations_review.ticket(p_type,p_subject,a.id) order by a.requested_at desc,a.id),'[]'::jsonb)
 into t from (select a.id,a.requested_at from kombax_commercial.service_access a join public.kombax_eventos_publicos e on e.id=a.subject_id where a.subject_type='event' and a.service_code='events_ticketing'
 and ((p_type='club' and e.creador_tipo='club' and e.creador_club_id=p_subject and e.creador_perfil_directo_id is null)
 or (p_type='direct_profile' and e.creador_tipo='perfil_directo' and e.creador_perfil_directo_id=p_subject and e.creador_club_id is null)) order by a.requested_at desc,a.id limit 100)a;
 select coalesce(jsonb_agg(kx_owner_commercial_operations_review.seller(p_type,p_subject,a.id) order by a.updated_at desc,a.id),'[]'::jsonb)
 into b from (select a.id,a.updated_at from kombax_marketplace.seller_applications a join public.kombax_showcase_marcas m on m.id=a.provider_id
 where ((p_type='club' and m.sujeto_tipo='club' and m.club_id=p_subject and m.perfil_directo_id is null)
 or (p_type='direct_profile' and m.sujeto_tipo=s->>'source_type' and m.perfil_directo_id=p_subject and m.club_id is null)) order by a.updated_at desc,a.id limit 100)a;
 return jsonb_build_object('ok',true,'review_only',true,'subject',s,'gate_enabled',coalesce((select enabled from kx_owner_commercial_operations_review.gate where singleton),false),
 'ticketing',t,'sellers',b,'limit_per_kind',100,'ticketing_scope','existing_addon_only','seller_scope','review_limit_suspend_only','billing_activation_performed',false);
end $f$;
create function public.app_kx_owner_commercial_operations_decide_review(
 p_type text,p_subject uuid,p_kind text,p_row uuid,p_revision text,p_decision text,p_note text,p_request uuid,p_confirm boolean,p_contract_ack boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare s jsonb;v jsonb;fresh jsonb;result jsonb;actor uuid:=auth.uid();e boolean;prior kx_owner_commercial_operations_review.audit;f jsonb;legacy uuid:=gen_random_uuid();st text;scope_id uuid;
begin
 if actor is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_kind not in('ticketing','seller') or p_kind is null or p_row is null or p_subject is null or p_request is null or p_confirm is distinct from true
 or p_decision is null or char_length(btrim(coalesce(p_note,''))) not between 10 and 500 then raise exception 'OWNER_COMMERCIAL_INVALID';end if;
 select enabled into e from kx_owner_commercial_operations_review.gate where singleton for share;
 if e is distinct from true then raise exception 'OWNER_COMMERCIAL_REVIEW_OFF' using errcode='42501';end if;
 s:=kx_owner_commercial_operations_review.subject(p_type,p_subject);if s is null then raise exception 'OWNER_COMMERCIAL_SUBJECT_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended('kx-owner-commercial:'||p_request::text,0));
 f:=jsonb_build_object('type',p_type,'subject',p_subject,'kind',p_kind,'row',p_row,'revision',p_revision,'decision',p_decision,'note',btrim(p_note),'contract_ack',p_contract_ack);
 select * into prior from kx_owner_commercial_operations_review.audit where request_id=p_request;
 if found and(prior.actor<>actor or prior.fingerprint<>f) then raise exception 'OWNER_COMMERCIAL_REQUEST_CONFLICT';end if;
 -- Serialize exact organization identity and row owner relationship before status changes.
 if p_type='club' then perform 1 from public.clubes where id=p_subject for share;
 elsif p_type='direct_profile' then perform 1 from public.perfiles_kombax_directos where id=p_subject and tipo in('federacion','marca') for share;
 end if;
 if not found then raise exception 'OWNER_COMMERCIAL_SUBJECT_INVALID';end if;
 s:=kx_owner_commercial_operations_review.subject(p_type,p_subject);if s is null then raise exception 'OWNER_COMMERCIAL_SUBJECT_INVALID';end if;
 if p_kind='ticketing' then
  v:=kx_owner_commercial_operations_review.ticket(p_type,p_subject,p_row);if v is null then raise exception 'OWNER_COMMERCIAL_SCOPE';end if;
  scope_id:=(v->>'event_id')::uuid;
  perform 1 from public.kombax_eventos_publicos where id=scope_id for share;
  perform 1 from kombax_commercial.service_access where id=p_row and subject_type='event' and service_code='events_ticketing' and subject_id=scope_id for update;
  if not found then raise exception 'OWNER_COMMERCIAL_SCOPE';end if;
  v:=kx_owner_commercial_operations_review.ticket(p_type,p_subject,p_row);
 else
  v:=kx_owner_commercial_operations_review.seller(p_type,p_subject,p_row);if v is null then raise exception 'OWNER_COMMERCIAL_SCOPE';end if;
  scope_id:=(v->>'provider_id')::uuid;
  perform 1 from public.kombax_showcase_marcas where id=scope_id for share;
  perform 1 from kombax_marketplace.seller_applications where id=p_row and provider_id=scope_id for update;
  if not found then raise exception 'OWNER_COMMERCIAL_SCOPE';end if;
  v:=kx_owner_commercial_operations_review.seller(p_type,p_subject,p_row);
 end if;
 if v is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_COMMERCIAL_SCOPE';end if;
 if prior.request_id is not null then
  return jsonb_build_object('ok',true,'review_only',true,'reused',true,'request_id',p_request,'kind',p_kind,'subject',s,'data',v,'original_decision',prior.decision,'billing_activation_performed',false,'verification_performed',false);
 end if;
 if p_revision is distinct from v->>'revision' then raise exception 'OWNER_COMMERCIAL_STALE';end if;
 st:=v->>'status';
 if p_kind='ticketing' then
  if p_decision<>'active' and p_contract_ack is distinct from false then raise exception 'OWNER_COMMERCIAL_INVALID';end if;
  if not ((st in('requested','under_review') and p_decision in('under_review','active','rejected','cancelled'))
   or (st='active' and p_decision in('suspended','cancelled'))
   or (st='suspended' and p_decision in('active','cancelled'))) or p_decision=st then raise exception 'OWNER_COMMERCIAL_TRANSITION';end if;
  if p_decision='active' and (p_contract_ack is distinct from true or coalesce((v->>'subject_active')::boolean,false)=false
    or v->>'event_state' in('finalizado','cancelado') or v->>'commercial_access_effective' is null) then raise exception 'OWNER_COMMERCIAL_ACTIVATION_NEEDS_REVIEW';end if;
  result:=public.app_kombax_commercial_owner_service_mutate_r628(p_row,p_decision,btrim(p_note),legacy);
  fresh:=kx_owner_commercial_operations_review.ticket(p_type,p_subject,p_row);
 else
  -- Verification remains solely in dedicated existing legal evidence review; this adapter cannot verify a seller.
  if not ((st in('submitted','under_review','needs_information') and p_decision in('under_review','needs_information','rejected'))
   or (st in('verified','limited','suspended') and p_decision in('limited','suspended'))
   or (st in('limited','suspended') and p_decision='rejected')) or p_decision=st then raise exception 'OWNER_COMMERCIAL_SELLER_TRANSITION';end if;
  if p_contract_ack is distinct from false then raise exception 'OWNER_COMMERCIAL_INVALID';end if;
  result:=public.app_kombax_marketplace_owner_seller_review_r627(p_row,p_decision,btrim(p_note),legacy);
  fresh:=kx_owner_commercial_operations_review.seller(p_type,p_subject,p_row);
 end if;
 if result->>'ok' is distinct from 'true' or fresh is null or fresh->>'status' is distinct from p_decision then raise exception 'OWNER_COMMERCIAL_UNCONFIRMED';end if;
 insert into kx_owner_commercial_operations_review.audit(request_id,actor,subject_type,subject_id,kind,row_id,decision,legacy_request_id,fingerprint,before_status,after_status)
 values(p_request,actor,p_type,p_subject,p_kind,p_row,p_decision,legacy,f,st,fresh->>'status');
 return jsonb_build_object('ok',true,'review_only',true,'reused',false,'request_id',p_request,'kind',p_kind,'subject',s,'data',fresh,'billing_activation_performed',false,'verification_performed',false);
end $f$;
revoke all on function public.app_kx_owner_commercial_operations_read_review(text,uuid),public.app_kx_owner_commercial_operations_decide_review(text,uuid,text,uuid,text,text,text,uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_owner_commercial_operations_read_review(text,uuid),public.app_kx_owner_commercial_operations_decide_review(text,uuid,text,uuid,text,text,text,uuid,boolean,boolean) to authenticated;
commit;
