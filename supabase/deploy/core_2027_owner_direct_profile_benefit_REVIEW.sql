-- DEPLOYMENT CANDIDATE ONLY / UNAPPLIED. Owner APIs callable by authenticated only; gate defaults OFF. Requires exact club resolver predecessor.
begin;
do $guard$
begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_commercial.effective_benefit_r97(text,uuid,timestamp with time zone)') and md5(prosrc)='cc74af5bb6ea2a9bb423a2701dad070e') then
  raise exception 'DIRECT_BENEFIT_CLUB_PREDECESSOR_REQUIRED';end if;
end $guard$;
create schema kx_owner_direct_benefit_review;
revoke all on schema kx_owner_direct_benefit_review from public,anon,authenticated;
create table kx_owner_direct_benefit_review.gate(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_owner_direct_benefit_review.gate values(true,false);
-- Dedicated courtesy records, not subscription or raw benefit rows.
create table kx_owner_direct_benefit_review.grants(
 id uuid primary key default gen_random_uuid(),profile_id uuid not null,plan_code text not null references kombax_commercial.plan_pricing_r64(plan_code),
 source text not null check(source in ('owner_direct_courtesy','owner_direct_founder')),starts_at timestamptz not null,ends_at timestamptz not null,
 created_by uuid not null,created_at timestamptz not null default now(),reason text not null check(char_length(reason) between 10 and 500),
 revoked_at timestamptz,revoked_by uuid,revoke_reason text,
 check(ends_at>starts_at),check((revoked_at is null)=(revoked_by is null)),check((revoked_at is null)=(revoke_reason is null)));
create table kx_owner_direct_benefit_review.audit(request_id uuid primary key,actor uuid not null,profile_id uuid not null,action text not null check(action in('grant','revoke')),fingerprint jsonb not null,before_value jsonb,after_value jsonb,response jsonb not null,created_at timestamptz not null default now());
alter table kx_owner_direct_benefit_review.gate enable row level security;
alter table kx_owner_direct_benefit_review.grants enable row level security;
alter table kx_owner_direct_benefit_review.audit enable row level security;
revoke all on all tables in schema kx_owner_direct_benefit_review from public,anon,authenticated;
create function kx_owner_direct_benefit_review.eligible(p_profile uuid,p_plan text)
returns boolean language sql stable security definer set search_path='' as $f$
 select exists(select 1 from public.perfiles_kombax_directos d
 join kombax_commercial.plan_pricing_r64 p on p.plan_code=p_plan and p.active
 where d.id=p_profile and d.estado='activo' and d.verificacion_estado='verificado' and d.workflow_estado in('verified','limited')
 and ((d.tipo='marca' and p.audience='brand' and p_plan in('brand_start','brand_growth','brand_enterprise'))
   or (d.tipo='federacion' and p.audience='federation' and p_plan in('federation','federation_partner'))));
$f$;
create or replace function kombax_commercial.effective_benefit_r97(p_subject_type text,p_subject_id uuid,p_at timestamptz default now())
returns text language sql stable security definer set search_path='' as $$
 with selected as (
  select b.plan_code,b.source from kombax_commercial.plan_benefits_r97 b
  where b.subject_type=p_subject_type and b.subject_id=p_subject_id and b.starts_at<=p_at and b.ends_at>p_at
  order by b.created_at desc limit 1
 ), direct_courtesy as (
  select d.plan_code from kx_owner_direct_benefit_review.grants d
  where p_subject_type='direct_profile' and d.profile_id=p_subject_id and d.revoked_at is null and d.starts_at<=p_at and d.ends_at>p_at
    and not exists(select 1 from selected)
    and exists(select 1 from kx_owner_direct_benefit_review.gate g where g.singleton and g.enabled)
    and kx_owner_direct_benefit_review.eligible(d.profile_id,d.plan_code)
    and not exists(select 1 from public.kombax_suscripciones s where s.sujeto_tipo='perfil_directo' and s.sujeto_id=p_subject_id and s.estado in('prueba','activa')
      and (s.inicia_en is null or s.inicia_en<=p_at) and (s.termina_en is null or s.termina_en>p_at))
  order by d.created_at desc,d.id limit 1
 )
 select coalesce((select case when p_subject_type='club' and b.source in('owner_manual_founder','owner_manual_courtesy')
 and coalesce((select case s.modalidad when 'enterprise' then 3 when 'premium' then 2 when 'club' then 1 else 99 end
 from public.kombax_suscripciones s where s.sujeto_tipo='club' and s.sujeto_id=p_subject_id and s.estado in('prueba','activa')
 and (s.inicia_en is null or s.inicia_en<=p_at) and (s.termina_en is null or s.termina_en>p_at)
 order by s.actualizado_en desc,s.creado_en desc limit 1),0)>case b.plan_code when 'enterprise' then 3 when 'premium' then 2 when 'club' then 1 else 0 end
 then null else b.plan_code end from selected b),(select d.plan_code from direct_courtesy d));
$$;
-- Original resolver ACL is preserved by CREATE OR REPLACE; do not broaden.
revoke all on function kx_owner_direct_benefit_review.eligible(uuid,text) from public,anon,authenticated;
create function kx_owner_direct_benefit_review.snapshot(p_profile uuid)
returns jsonb language sql stable security definer set search_path='' as $f$
 select jsonb_build_object('profile_id',d.id,'profile_type',d.tipo,'profile_state',d.estado,
 'verification',d.verificacion_estado,'workflow',d.workflow_estado,'effective_plan',kombax_commercial.active_plan_r64('direct_profile',d.id),
 'gate_enabled',coalesce((select enabled from kx_owner_direct_benefit_review.gate where singleton),false),
 'subscription_count',(select count(*) from public.kombax_suscripciones s where s.sujeto_tipo='perfil_directo' and s.sujeto_id=d.id),
 'subscriptions',coalesce((select jsonb_agg(to_jsonb(s) order by s.actualizado_en desc,s.id) from
 (select x.id,x.modalidad plan,x.estado status,x.inicia_en starts_at,x.termina_en ends_at,x.actualizado_en
 from public.kombax_suscripciones x where x.sujeto_tipo='perfil_directo' and x.sujeto_id=d.id order by (x.estado in('prueba','activa')) desc,x.actualizado_en desc,x.id limit 50)s),'[]'::jsonb),
 'legacy_benefit_count',(select count(*) from kombax_commercial.plan_benefits_r97 b where b.subject_type='direct_profile' and b.subject_id=d.id),
 'legacy_benefits',coalesce((select jsonb_agg(to_jsonb(b) order by b.starts_at desc,b.id) from
 (select x.id,x.plan_code,x.source,x.starts_at,x.ends_at from kombax_commercial.plan_benefits_r97 x where x.subject_type='direct_profile' and x.subject_id=d.id order by (x.ends_at>now()) desc,x.starts_at desc,x.id limit 50)b),'[]'::jsonb),
 'courtesy_count',(select count(*) from kx_owner_direct_benefit_review.grants x where x.profile_id=d.id),
 'courtesies',coalesce((select jsonb_agg(to_jsonb(g) order by g.starts_at desc,g.id) from
 (select x.id,x.plan_code,x.source,x.starts_at,x.ends_at,x.revoked_at,x.reason from kx_owner_direct_benefit_review.grants x where x.profile_id=d.id order by (x.revoked_at is null and x.ends_at>now()) desc,x.starts_at desc,x.id limit 50)g),'[]'::jsonb),
 'payment_status','unconfirmed','invoice_status','unconfirmed','ai_credits_changed',false,'verification_changed',false)
 from public.perfiles_kombax_directos d where d.id=p_profile and d.tipo in('marca','federacion');
$f$;
revoke all on function kx_owner_direct_benefit_review.snapshot(uuid) from public,anon,authenticated;
create function public.app_kx_owner_direct_benefit_read_review(p_profile uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare s jsonb;begin
 if not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 s:=kx_owner_direct_benefit_review.snapshot(p_profile);if s is null then raise exception 'DIRECT_PROFILE_NOT_FOUND';end if;
 return s||jsonb_build_object('ok',true,'revision',md5(s::text),'review_only',true);
end $f$;
create function public.app_kx_owner_direct_benefit_mutate_review(p_request uuid,p_profile uuid,p_revision text,p_action text,p_plan text,p_program text,p_start timestamptz,p_end timestamptz,p_reason text,p_grant uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare actor uuid:=auth.uid();e boolean;s jsonb;f jsonb;prior kx_owner_direct_benefit_review.audit;g kx_owner_direct_benefit_review.grants;old_g jsonb;start_at timestamptz:=greatest(p_start,now());out jsonb;
begin
 if actor is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_request is null or p_profile is null or p_action not in('grant','revoke') or p_action is null or p_confirm is distinct from true or char_length(btrim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'DIRECT_BENEFIT_INVALID';end if;
 select enabled into e from kx_owner_direct_benefit_review.gate where singleton for share;
 -- Gate prevents creation and resolver use. Owner may still revoke existing own courtesy during emergency.
 if p_action='grant' and e is distinct from true then raise exception 'DIRECT_BENEFIT_REVIEW_OFF' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('kx-owner-direct-benefit:'||p_request::text,0));
 f:=jsonb_build_object('profile',p_profile,'revision',p_revision,'action',p_action,'plan',p_plan,'program',p_program,'start',p_start,'end',p_end,'reason',btrim(p_reason),'grant',p_grant);
 select * into prior from kx_owner_direct_benefit_review.audit where request_id=p_request;
 if found and(prior.actor<>actor or prior.fingerprint<>f) then raise exception 'DIRECT_BENEFIT_REQUEST_CONFLICT';end if;
 -- Same lock ordering as club predecessor; serialize with subscription and legacy founder/pilot writers.
 lock table kombax_commercial.plan_benefits_r97 in share row exclusive mode;
 lock table public.kombax_suscripciones in share mode;
 perform 1 from public.perfiles_kombax_directos where id=p_profile and tipo in('marca','federacion') for update;
 if not found or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'DIRECT_PROFILE_NOT_FOUND_OR_OWNER';end if;
 if prior.request_id is not null then return prior.response;end if;
 s:=kx_owner_direct_benefit_review.snapshot(p_profile);
 if s is null or p_revision is distinct from md5(s::text) then raise exception 'DIRECT_BENEFIT_STALE';end if;
 if p_action='grant' then
  if p_grant is not null or p_plan is null or p_program not in('courtesy','founder') or p_program is null or p_start is null or p_end is null or p_start<now()-interval '5 minutes' or p_start>now()+interval '1 year' or p_end<=start_at or p_end>start_at+interval '1 year' or not kx_owner_direct_benefit_review.eligible(p_profile,p_plan) then raise exception 'DIRECT_BENEFIT_ELIGIBILITY_OR_PERIOD';end if;
  -- No paid/trial overlap, no rank inference. Actual paid subscription arriving later always takes precedence.
  if exists(select 1 from public.kombax_suscripciones x where x.sujeto_tipo='perfil_directo' and x.sujeto_id=p_profile and x.estado in('prueba','activa') and coalesce(x.inicia_en,'-infinity')<p_end and coalesce(x.termina_en,'infinity')>start_at) then raise exception 'DIRECT_BENEFIT_SUBSCRIPTION_CONFLICT';end if;
  if exists(select 1 from kombax_commercial.plan_benefits_r97 b where b.subject_type='direct_profile' and b.subject_id=p_profile and b.starts_at<p_end and b.ends_at>start_at) then raise exception 'DIRECT_BENEFIT_LEGACY_CONFLICT';end if;
  if exists(select 1 from kx_owner_direct_benefit_review.grants x where x.profile_id=p_profile and x.revoked_at is null and x.starts_at<p_end and x.ends_at>start_at) then raise exception 'DIRECT_BENEFIT_OVERLAP';end if;
  insert into kx_owner_direct_benefit_review.grants(profile_id,plan_code,source,starts_at,ends_at,created_by,reason)
  values(p_profile,p_plan,'owner_direct_'||p_program,start_at,p_end,actor,btrim(p_reason)) returning * into g;
 else
  if p_grant is null or p_plan is not null or p_program is not null or p_start is not null or p_end is not null then raise exception 'DIRECT_BENEFIT_REVOKE_INVALID';end if;
  select * into g from kx_owner_direct_benefit_review.grants where id=p_grant and profile_id=p_profile and revoked_at is null for update;
  if not found then raise exception 'DIRECT_BENEFIT_NOT_REVOCABLE';end if;
  old_g:=to_jsonb(g);
  update kx_owner_direct_benefit_review.grants set revoked_at=now(),revoked_by=actor,revoke_reason=btrim(p_reason) where id=g.id returning * into g;
 end if;
 s:=kx_owner_direct_benefit_review.snapshot(p_profile);
 out:=s||jsonb_build_object('ok',true,'revision',md5(s::text),'review_only',true,'operation',p_action,'benefit_id',g.id,'billing_activation_performed',false,'ai_credits_changed',false,'verification_changed',false);
 insert into kx_owner_direct_benefit_review.audit values(p_request,actor,p_profile,p_action,f,old_g,to_jsonb(g),out,now());return out;
end $f$;
revoke all on function public.app_kx_owner_direct_benefit_read_review(uuid), public.app_kx_owner_direct_benefit_mutate_review(uuid,uuid,text,text,text,text,timestamptz,timestamptz,text,uuid,boolean) from public,anon,authenticated;
-- Expose only the two exact Owner wrappers; both recheck Owner live session+AAL2 and scope.
-- Gate OFF denies creation/resolver use; a genuine Owner may revoke an existing sidecar grant even while OFF.
grant execute on function public.app_kx_owner_direct_benefit_read_review(uuid), public.app_kx_owner_direct_benefit_mutate_review(uuid,uuid,text,text,text,text,timestamptz,timestamptz,text,uuid,boolean) to authenticated;
-- No direct table/schema access, no anon execute, gate OFF. No plan rows/identity/payment/credit changes.
commit;
