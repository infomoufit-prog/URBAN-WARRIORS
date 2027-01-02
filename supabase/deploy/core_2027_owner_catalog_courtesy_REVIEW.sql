-- UNAPPLIED REVIEW ONLY. Exact +25 catalog courtesy; no raw paid entitlements, checkout or seller changes.
begin;
do $guard$
begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_commercial.provider_showcase_capacity_r72(uuid)') and md5(prosrc)='c52762afca8a57b7478678be79fa9768' and md5(pg_get_functiondef(oid))='d9f389017d9acefbb063c61b8a4500a3')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_capacity_r72(uuid,boolean)') and md5(prosrc)='1dff0d3185edd8e2c0c45f39cca65dbb' and md5(pg_get_functiondef(oid))='de8f275b960391abb3124e7007771c67')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_item_guard_v045()') and md5(prosrc)='f7163fab2711496643358ab25a798a19' and md5(pg_get_functiondef(oid))='2f3a24bdd5ab13c1bf6b049cc9c26c8a')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.owner_live()') and md5(prosrc)='8552bcb5439565a8ff217f92764986cd')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_marketplace.base_verification_r627(uuid)') and md5(prosrc)='17473b3de5432214a335132fa2f702df')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_puede_gestionar_v045(uuid)') and md5(prosrc)='6c32c6ba956efd6ab67e66983f40f905')
 then raise exception 'CATALOG_COURTESY_PREDECESSOR_REQUIRED';end if;
 if not exists(select 1 from pg_trigger where tgfoid='public.app_kombax_showcase_item_guard_v045()'::regprocedure and tgrelid='public.kombax_showcase_elementos'::regclass and not tgisinternal and tgenabled in('O','A'))
 then raise exception 'CATALOG_COURTESY_CONSUMER_TRIGGER_REQUIRED';end if;
end $guard$;
create schema kx_owner_catalog_courtesy_review;
revoke all on schema kx_owner_catalog_courtesy_review from public,anon,authenticated;
create table kx_owner_catalog_courtesy_review.gate(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_owner_catalog_courtesy_review.gate values(true,false);
create table kx_owner_catalog_courtesy_review.grants(id uuid primary key default gen_random_uuid(),provider_id uuid not null,subject_type text not null check(subject_type in('club','direct_profile')),subject_id uuid not null,
 blocks smallint not null check(blocks between 1 and 4),starts_at timestamptz not null,ends_at timestamptz not null,created_by uuid not null,created_at timestamptz not null default now(),reason text not null check(char_length(reason) between 10 and 500),
 revoked_at timestamptz,revoked_by uuid,revoke_reason text,check(ends_at>starts_at),check((revoked_at is null)=(revoked_by is null)),check((revoked_at is null)=(revoke_reason is null)));
create index on kx_owner_catalog_courtesy_review.grants(provider_id,starts_at,ends_at);
create table kx_owner_catalog_courtesy_review.audit(request_id uuid primary key,actor uuid not null,provider_id uuid not null,subject_type text not null,subject_id uuid not null,decision text not null,fingerprint jsonb not null,before_state jsonb,after_state jsonb,reconciled_count integer not null default 0,created_at timestamptz not null default now());
alter table kx_owner_catalog_courtesy_review.gate enable row level security;
alter table kx_owner_catalog_courtesy_review.grants enable row level security;
alter table kx_owner_catalog_courtesy_review.audit enable row level security;
revoke all on all tables in schema kx_owner_catalog_courtesy_review from public,anon,authenticated;
create function kx_owner_catalog_courtesy_review.scope_ok(p_provider uuid,p_type text,p_subject uuid)
returns boolean language sql stable security definer set search_path='' as $f$
 select exists(select 1 from public.kombax_showcase_marcas m where id=p_provider and
 ((p_type='club' and m.sujeto_tipo='club' and m.club_id=p_subject and m.perfil_directo_id is null and exists(select 1 from public.clubes c where c.id=p_subject))
 or (p_type='direct_profile' and m.perfil_directo_id=p_subject and m.club_id is null and exists(select 1 from public.perfiles_kombax_directos d where d.id=p_subject and d.tipo in('marca','federacion') and d.tipo=m.sujeto_tipo))));
$f$;
create function kx_owner_catalog_courtesy_review.eligible(p_provider uuid,p_type text,p_subject uuid)
returns boolean language sql stable security definer set search_path='' as $f$
 select kx_owner_catalog_courtesy_review.scope_ok(p_provider,p_type,p_subject)
 and exists(select 1 from public.kombax_showcase_marcas m where m.id=p_provider and m.verificada and m.estado='publicada')
 and coalesce((kombax_marketplace.base_verification_r627(p_provider)->>'verified')::boolean,false)
 and case when p_type='club' then exists(select 1 from public.clubes c where c.id=p_subject and c.activo) and kombax_commercial.active_plan_r64('club',p_subject) in('club','premium','club_pro')
 else exists(select 1 from public.perfiles_kombax_directos d where d.id=p_subject and d.tipo in('marca','federacion') and d.estado='activo' and d.verificacion_estado='verificado' and d.moderacion_estado='normal' and d.workflow_estado in('verified','limited')
  and ((d.tipo='marca' and kombax_commercial.active_plan_r64('direct_profile',p_subject) in('brand_start','brand_growth','marca_profesional'))
   or (d.tipo='federacion' and kombax_commercial.active_plan_r64('direct_profile',p_subject) in('federation','federation_partner','federacion_institucional')))) end;
$f$;
create function kx_owner_catalog_courtesy_review.active_blocks(p_provider uuid)
returns integer language sql stable security definer set search_path='' as $f$
 select coalesce((select sum(g.blocks)::integer from kx_owner_catalog_courtesy_review.grants g
 where g.provider_id=p_provider and g.revoked_at is null and g.starts_at<=statement_timestamp() and g.ends_at>statement_timestamp()
 and exists(select 1 from kx_owner_catalog_courtesy_review.gate where singleton and enabled)
 and kx_owner_catalog_courtesy_review.eligible(g.provider_id,g.subject_type,g.subject_id)),0);
$f$;
CREATE OR REPLACE FUNCTION kombax_commercial.provider_showcase_capacity_r72(p_provider_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_provider public.kombax_showcase_marcas;v_subject_type text;v_subject_id uuid;v_direct_type text;v_plan text;
 v_base integer;v_blocks integer:=0;v_courtesy integer:=0;v_total integer;v_active integer:=0;v_archived integer:=0;v_out integer:=0;
 v_plan_monthly integer:=0;v_enterprise_monthly integer;v_effective_monthly integer;v_recommend boolean:=false;
begin
 select * into v_provider from public.kombax_showcase_marcas where id=p_provider_id;
 if not found then raise exception 'SHOWCASE_PROVIDER_NOT_FOUND'; end if;
 if v_provider.sujeto_tipo='club' then v_subject_type:='club';v_subject_id:=v_provider.club_id;
 else v_subject_type:='direct_profile';v_subject_id:=v_provider.perfil_directo_id; end if;
 v_plan:=kombax_commercial.active_plan_r64(v_subject_type,v_subject_id);
 if v_provider.sujeto_tipo='club' then
   if v_plan in('enterprise','club_saas') then v_base:=null;
   elsif v_plan in('premium','club_pro') then v_base:=25;
   else v_base:=15; end if;
 else
   select tipo into v_direct_type from public.perfiles_kombax_directos where id=v_provider.perfil_directo_id;
   if v_direct_type='marca' then
     if v_plan in('brand_enterprise') then v_base:=null;
     elsif v_plan in('brand_growth','marca_profesional') then v_base:=100;
     else v_base:=25; end if;
   elsif v_direct_type='federacion' then v_base:=0;
   else v_base:=coalesce(nullif(public.app_kombax_plan_limite_v071(v_provider.perfil_directo_id,'showcase.items'),0),case when v_direct_type='competidor' then 15 else 30 end); end if;
 end if;
 if v_plan is null and coalesce(v_direct_type,'club')<>'profesional' then select coalesce((select slots from kombax_commercial.legacy_catalog_capacity_r118 where provider_id=p_provider_id),0) into v_base;end if;
 -- Owner-authorized five-profile pilot: catalog presentation only, never seller approval.
 if v_direct_type='competidor' and v_base is not null and exists(
   select 1 from kombax_pilot.competitor_grants g
   join public.perfiles_kombax_directos d on d.id=g.profile_id and d.perfil_id=g.account_id
   where g.profile_id=v_provider.perfil_directo_id and g.cohort_id='competitor-pilot-five-fix18'
     and d.tipo='competidor' and d.estado='activo' and d.verificacion_estado='verificado'
     and d.workflow_estado in ('verified','limited')
 ) then v_base:=greatest(v_base,15);end if;
 if v_base is not null and v_base>=0 then
   select count(*)::integer into v_blocks from kombax_commercial.entitlements_r64 e
   where e.subject_type=v_subject_type and e.subject_id=v_subject_id and e.entitlement_code='SHOWCASE_CATALOG_PLUS_25'
     and e.status='active' and coalesce(e.starts_at,now())<=now() and (e.ends_at is null or e.ends_at>now());
 end if;
 if v_base is not null and v_base>=0 then v_courtesy:=kx_owner_catalog_courtesy_review.active_blocks(p_provider_id);end if;
 v_total:=case when v_base is null then null else v_base+((v_blocks+v_courtesy)*25) end;
 select count(*)::integer into v_active from public.kombax_showcase_elementos where marca_id=p_provider_id and estado='publicado';
 select count(*)::integer into v_archived from public.kombax_showcase_elementos where marca_id=p_provider_id and estado='archivado';
 select count(*)::integer into v_out from public.kombax_showcase_elementos where marca_id=p_provider_id and estado='fuera_capacidad';
 if v_plan is not null then select standard_monthly_minor into v_plan_monthly from kombax_commercial.plan_pricing_r64 where plan_code=v_plan; end if;
 if v_provider.sujeto_tipo='club' then select standard_monthly_minor into v_enterprise_monthly from kombax_commercial.plan_pricing_r64 where plan_code='enterprise';
 elsif v_direct_type='marca' then select standard_monthly_minor into v_enterprise_monthly from kombax_commercial.plan_pricing_r64 where plan_code='brand_enterprise'; end if;
 v_effective_monthly:=coalesce(v_plan_monthly,0)+(v_blocks*800);
 v_recommend:=v_enterprise_monthly is not null and v_plan not in('enterprise','brand_enterprise') and v_effective_monthly>=v_enterprise_monthly;
 return jsonb_build_object('provider_id',p_provider_id,'subject_type',v_subject_type,'subject_id',v_subject_id,'plan_code',v_plan,
   'base_limit',v_base,'extra_blocks',v_blocks,'extra_slots',v_blocks*25,'courtesy_blocks',v_courtesy,'courtesy_slots',v_courtesy*25,'total_extra_slots',(v_blocks+v_courtesy)*25,'total_limit',v_total,'unlimited',v_total is null,
   'active_products',v_active,'archived_products',v_archived,'out_of_capacity_products',v_out,
   'available_slots',case when v_total is null then null else greatest(v_total-v_active,0) end,
   'addon',jsonb_build_object('code','SHOWCASE_CATALOG_PLUS_25','slots',25,'days',30,'price_minor',800,'renewable',true,'stackable',true),
   'effective_monthly_minor',v_effective_monthly,'enterprise_monthly_minor',v_enterprise_monthly,'enterprise_upgrade_recommended',v_recommend);
end $function$;
-- Preserve existing paid-block price and recommendation semantics; courtesy contributes only actual total capacity.
create function kx_owner_catalog_courtesy_review.reconcile(p_provider uuid,p_actor uuid,p_max_move integer default null)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare v_cap jsonb;v_limit integer;v_active integer;v_over integer;changed integer:=0;
begin
 if p_actor is null or p_actor<>auth.uid() then raise exception 'SHOWCASE_MANAGEMENT_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended('kx-showcase-capacity:'||p_provider::text,0));
 v_cap:=kombax_commercial.provider_showcase_capacity_r72(p_provider);v_limit:=nullif(v_cap->>'total_limit','')::integer;v_active:=coalesce((v_cap->>'active_products')::integer,0);
 if v_limit is not null and v_active>v_limit then
  v_over:=v_active-v_limit;
  if p_max_move is not null and v_over>p_max_move then raise exception 'CATALOG_COURTESY_STALE';end if;
  with overflow as(
   select id from public.kombax_showcase_elementos where marca_id=p_provider and estado='publicado'
   order by coalesce(publicado_en,creado_en) desc,id desc limit v_over for update
  ) update public.kombax_showcase_elementos e set estado='fuera_capacidad',commerce_enabled=false,actualizado_en=now(),actualizado_por=p_actor
   from overflow o where e.id=o.id and e.marca_id=p_provider and e.estado='publicado';
  get diagnostics changed=row_count;
  insert into public.kombax_actor_audit(actor_perfil_id,accion,objeto_tipo,objeto_id,detalle)
  values(p_actor,'showcase.capacity.reconcile','showcase_provider',p_provider,jsonb_build_object('moved_out_of_capacity',changed,'limit',v_limit));
  v_cap:=kombax_commercial.provider_showcase_capacity_r72(p_provider);
 end if;
 return jsonb_build_object('capacity',v_cap,'reconciled_count',changed,'deleted',false);
end $f$;
CREATE OR REPLACE FUNCTION public.app_kombax_showcase_item_guard_v045()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_cap jsonb;v_limit integer;v_count integer;
begin
 if jsonb_typeof(coalesce(new.galeria,'[]'::jsonb))<>'array' or jsonb_array_length(coalesce(new.galeria,'[]'::jsonb))>3 then raise exception 'SHOWCASE_GALLERY_MAX_3_ADDITIONAL'; end if;
 if new.estado='publicado' and (tg_op='INSERT' or old.estado is distinct from 'publicado' or old.marca_id is distinct from new.marca_id) then
   perform pg_advisory_xact_lock(hashtextextended('kx-showcase-capacity:'||new.marca_id::text,0));
   v_cap:=kombax_commercial.provider_showcase_capacity_r72(new.marca_id);v_limit:=nullif(v_cap->>'total_limit','')::integer;
   if v_limit=0 then raise exception 'SHOWCASE_PLAN_REQUIRED'; end if;
   if v_limit is not null then select count(*) into v_count from public.kombax_showcase_elementos where marca_id=new.marca_id and estado='publicado' and id<>new.id;
     if v_count>=v_limit then raise exception 'SHOWCASE_VISIBLE_LIMIT_REACHED_%',v_limit; end if; end if;
 end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_showcase_capacity_r72(p_provider_id uuid, p_reconcile boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 if not public.app_kombax_showcase_puede_gestionar_v045(p_provider_id) then raise exception 'SHOWCASE_MANAGEMENT_REQUIRED'; end if;
 if p_reconcile then return kx_owner_catalog_courtesy_review.reconcile(p_provider_id,auth.uid())->'capacity';end if;
 return kombax_commercial.provider_showcase_capacity_r72(p_provider_id);
end $function$;
create function kx_owner_catalog_courtesy_review.snapshot(p_provider uuid,p_type text,p_subject uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare v_cap jsonb;hist jsonb;lim integer;used integer;bonus integer;pending integer;after_revoke integer;
begin
 if not kx_owner_catalog_courtesy_review.scope_ok(p_provider,p_type,p_subject) then return null;end if;
 v_cap:=kombax_commercial.provider_showcase_capacity_r72(p_provider);
 lim:=nullif(v_cap->>'total_limit','')::integer;used:=coalesce((v_cap->>'active_products')::integer,0);bonus:=coalesce((v_cap->>'courtesy_slots')::integer,0);
 pending:=case when lim is null then 0 else greatest(used-lim,0) end;
 after_revoke:=case when lim is null then 0 else greatest(used-greatest(lim-bonus,0),0) end;
 select coalesce(jsonb_agg(to_jsonb(g) order by g.starts_at desc,g.id),'[]'::jsonb) into hist from
 (select x.id,x.blocks,x.starts_at,x.ends_at,x.revoked_at,x.reason from kx_owner_catalog_courtesy_review.grants x where x.provider_id=p_provider and x.subject_type=p_type and x.subject_id=p_subject order by (x.revoked_at is null and x.ends_at>now()) desc,x.starts_at desc,x.id limit 50)g;
 return jsonb_build_object('provider_id',p_provider,'subject_type',p_type,'subject_id',p_subject,'gate_enabled',coalesce((select enabled from kx_owner_catalog_courtesy_review.gate where singleton),false),
 'eligible',coalesce(kx_owner_catalog_courtesy_review.eligible(p_provider,p_type,p_subject),false),'capacity',v_cap,'courtesies',hist,
 'pending_reconciliation',pending,'would_move_after_revocation',after_revoke,'payment_status','unconfirmed','courtesy_charge_minor',0,'auto_expiry_reconcile',false);
end $f$;
revoke all on function kx_owner_catalog_courtesy_review.scope_ok(uuid,text,uuid),kx_owner_catalog_courtesy_review.eligible(uuid,text,uuid),kx_owner_catalog_courtesy_review.active_blocks(uuid),kx_owner_catalog_courtesy_review.reconcile(uuid,uuid,integer),kx_owner_catalog_courtesy_review.snapshot(uuid,text,uuid) from public,anon,authenticated;
create function public.app_kx_owner_catalog_courtesy_read_review(p_type text,p_subject uuid,p_provider uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare x jsonb;
begin
 if not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 x:=kx_owner_catalog_courtesy_review.snapshot(p_provider,p_type,p_subject);if x is null then raise exception 'CATALOG_COURTESY_SCOPE';end if;
 return x||jsonb_build_object('ok',true,'review_only',true,'revision',md5(x::text),'charge_performed',false);
end $f$;
create function public.app_kx_owner_catalog_courtesy_decide_review(p_type text,p_subject uuid,p_provider uuid,p_action text,p_grant uuid,p_blocks integer,p_start timestamptz,p_end timestamptz,p_reason text,p_revision text,p_request uuid,p_confirm boolean,p_confirm_overflow boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare actor uuid:=auth.uid();e boolean;prior kx_owner_catalog_courtesy_review.audit;f jsonb;x jsonb;fresh jsonb;g kx_owner_catalog_courtesy_review.grants;oldg jsonb;result jsonb;changed integer:=0;start_at timestamptz:=greatest(now(),p_start);moves integer;
begin
 if actor is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_type not in('club','direct_profile') or p_type is null or p_subject is null or p_provider is null or p_request is null or p_action not in('grant','revoke','reconcile') or p_action is null or p_confirm is distinct from true or p_confirm_overflow is null or char_length(btrim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'CATALOG_COURTESY_INVALID';end if;
 select enabled into e from kx_owner_catalog_courtesy_review.gate where singleton for share;
 if e is distinct from true then raise exception 'CATALOG_COURTESY_REVIEW_OFF' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('kx-catalog-courtesy-request:'||p_request::text,0));
 perform pg_advisory_xact_lock(hashtextextended('kx-showcase-capacity:'||p_provider::text,0));
 f:=jsonb_build_object('type',p_type,'subject',p_subject,'provider',p_provider,'action',p_action,'grant',p_grant,'blocks',p_blocks,'start',p_start,'end',p_end,'reason',btrim(p_reason),'revision',p_revision,'overflow',p_confirm_overflow);
 select * into prior from kx_owner_catalog_courtesy_review.audit where request_id=p_request;
 if found and(prior.actor<>actor or prior.fingerprint<>f) then raise exception 'CATALOG_COURTESY_REQUEST_CONFLICT';end if;
 perform 1 from public.kombax_showcase_marcas where id=p_provider for share;
 if not found or not coalesce(kx_owner_catalog_courtesy_review.scope_ok(p_provider,p_type,p_subject),false) or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'CATALOG_COURTESY_SCOPE';end if;
 x:=kx_owner_catalog_courtesy_review.snapshot(p_provider,p_type,p_subject);
 if x is null then raise exception 'CATALOG_COURTESY_SCOPE';end if;
 if prior.request_id is not null then return x||jsonb_build_object('ok',true,'review_only',true,'reused',true,'request_id',p_request,'operation',prior.decision,'revision',md5(x::text),'reconciled_count',prior.reconciled_count,'charge_performed',false);end if;
 if p_revision is distinct from md5(x::text) then raise exception 'CATALOG_COURTESY_STALE';end if;
 if p_action='grant' then
  if p_grant is not null or p_confirm_overflow or p_blocks is null or p_blocks not between 1 and 4 or p_start is null or p_end is null or p_start<now()-interval '5 minutes' or p_start>now()+interval '90 days' or p_end<=start_at or p_end>start_at+interval '90 days'
   or coalesce((x->>'eligible')::boolean,false)=false or x#>>'{capacity,total_limit}' is null then raise exception 'CATALOG_COURTESY_INELIGIBLE_OR_PERIOD';end if;
  if exists(select 1 from kx_owner_catalog_courtesy_review.grants q where q.provider_id=p_provider and q.revoked_at is null and q.starts_at<p_end and q.ends_at>start_at) then raise exception 'CATALOG_COURTESY_OVERLAP';end if;
  insert into kx_owner_catalog_courtesy_review.grants(provider_id,subject_type,subject_id,blocks,starts_at,ends_at,created_by,reason) values(p_provider,p_type,p_subject,p_blocks,start_at,p_end,actor,btrim(p_reason)) returning * into g;
 elsif p_action='revoke' then
  if p_grant is null or p_blocks is not null or p_start is not null or p_end is not null then raise exception 'CATALOG_COURTESY_INVALID';end if;
  select * into g from kx_owner_catalog_courtesy_review.grants where id=p_grant and provider_id=p_provider and subject_type=p_type and subject_id=p_subject and revoked_at is null for update;
  if not found then raise exception 'CATALOG_COURTESY_NOT_REVOCABLE';end if;
  oldg:=to_jsonb(g);
  moves:=case when g.starts_at<=statement_timestamp() and g.ends_at>statement_timestamp() then (x->>'would_move_after_revocation')::integer else (x->>'pending_reconciliation')::integer end;
  if moves>0 and not p_confirm_overflow then raise exception 'CATALOG_COURTESY_OVERFLOW_CONFIRM_REQUIRED';end if;
  update kx_owner_catalog_courtesy_review.grants set revoked_at=now(),revoked_by=actor,revoke_reason=btrim(p_reason) where id=g.id returning * into g;
  result:=kx_owner_catalog_courtesy_review.reconcile(p_provider,actor,moves);changed:=(result->>'reconciled_count')::integer;
 else
  if p_grant is not null or p_blocks is not null or p_start is not null or p_end is not null or not p_confirm_overflow then raise exception 'CATALOG_COURTESY_INVALID';end if;
  if (x->>'pending_reconciliation')::integer<=0 or not exists(select 1 from kx_owner_catalog_courtesy_review.grants q where q.provider_id=p_provider and q.subject_type=p_type and q.subject_id=p_subject and (q.revoked_at is not null or q.ends_at<=now())) then raise exception 'CATALOG_COURTESY_NO_OVERFLOW';end if;
  result:=kx_owner_catalog_courtesy_review.reconcile(p_provider,actor,(x->>'pending_reconciliation')::integer);changed:=(result->>'reconciled_count')::integer;
 end if;
 fresh:=kx_owner_catalog_courtesy_review.snapshot(p_provider,p_type,p_subject);
 if fresh is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'CATALOG_COURTESY_SCOPE';end if;
 insert into kx_owner_catalog_courtesy_review.audit(request_id,actor,provider_id,subject_type,subject_id,decision,fingerprint,before_state,after_state,reconciled_count)
 values(p_request,actor,p_provider,p_type,p_subject,p_action,f,x,fresh,changed);
 return fresh||jsonb_build_object('ok',true,'review_only',true,'reused',false,'request_id',p_request,'operation',p_action,'revision',md5(fresh::text),'reconciled_count',changed,'charge_performed',false);
end $f$;
revoke all on function public.app_kx_owner_catalog_courtesy_read_review(text,uuid,uuid),public.app_kx_owner_catalog_courtesy_decide_review(text,uuid,uuid,text,uuid,integer,timestamptz,timestamptz,text,text,uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_owner_catalog_courtesy_read_review(text,uuid,uuid),public.app_kx_owner_catalog_courtesy_decide_review(text,uuid,uuid,text,uuid,integer,timestamptz,timestamptz,text,text,uuid,boolean,boolean) to authenticated;
commit;
