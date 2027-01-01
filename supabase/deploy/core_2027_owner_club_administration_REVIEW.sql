-- REVIEW ONLY. Existing effective_plan contract consumes plan_benefits_r97.
begin;
-- Safeguard newly introduced manual benefits only. Existing founder/pilot semantics unchanged.
do $$begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_commercial.effective_benefit_r97(text,uuid,timestamp with time zone)') and md5(prosrc) in ('ded7b72327bc20f005dc2d7db56c5f64','cc74af5bb6ea2a9bb423a2701dad070e')) then raise exception 'BENEFIT_RESOLVER_CONTRACT_CHANGED';end if;
end $$;
create or replace function kombax_commercial.effective_benefit_r97(p_subject_type text,p_subject_id uuid,p_at timestamptz default now())
returns text language sql stable security definer set search_path='' as $$
 with selected as (
  select b.plan_code,b.source from kombax_commercial.plan_benefits_r97 b
  where b.subject_type=p_subject_type and b.subject_id=p_subject_id and b.starts_at<=p_at and b.ends_at>p_at
  order by b.created_at desc limit 1
 )
 select case when p_subject_type='club' and b.source in('owner_manual_founder','owner_manual_courtesy')
 and coalesce((select case s.modalidad when 'enterprise' then 3 when 'premium' then 2 when 'club' then 1 else 99 end
 from public.kombax_suscripciones s where s.sujeto_tipo='club' and s.sujeto_id=p_subject_id and s.estado in('prueba','activa')
 and (s.inicia_en is null or s.inicia_en<=p_at) and (s.termina_en is null or s.termina_en>p_at)
 order by s.actualizado_en desc,s.creado_en desc limit 1),0)>case b.plan_code when 'enterprise' then 3 when 'premium' then 2 when 'club' then 1 else 0 end
 then null else b.plan_code end from selected b;
$$;
create schema if not exists kx_owner_club_admin_private;
revoke all on schema kx_owner_club_admin_private from public,anon,authenticated,service_role;
create table if not exists kx_owner_club_admin_private.benefit_audit(
 id uuid primary key default gen_random_uuid(), club_id uuid not null, actor uuid not null,
 action text not null check(action in ('grant','replace','revoke')), reason text not null,
 before_value jsonb, after_value jsonb, created_at timestamptz not null default now()
);
alter table kx_owner_club_admin_private.benefit_audit enable row level security;
revoke all on kx_owner_club_admin_private.benefit_audit from public,anon,authenticated,service_role;
create or replace function kx_owner_club_admin_private.snapshot(p_club uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'club_id',c.id,'club_active',c.activo,
 'effective_plan',kombax_commercial.active_plan_r64('club',c.id),
 'pricing',(select jsonb_build_object('events_monthly_limit',p.events_monthly_limit,'ticketing_mode',p.ticketing_mode,'commerce_mode',p.commerce_mode,'showcase_model_limit',p.showcase_model_limit) from kombax_commercial.plan_pricing_r64 p where p.plan_code=kombax_commercial.active_plan_r64('club',c.id) and p.active),
 'verification',(select jsonb_build_object('id',a.id,'status',a.estado,'updated_at',a.actualizado_en) from public.kombax_solicitudes_alta a where a.club_id=c.id and a.tipo='club' order by a.actualizado_en desc,a.id desc limit 1),
 'subscriptions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'status',s.estado,'plan',s.modalidad,'provider',s.proveedor,'has_reference',nullif(btrim(s.referencia_externa),'') is not null,'starts_at',s.inicia_en,'ends_at',s.termina_en) order by s.actualizado_en desc,s.id) from (select * from public.kombax_suscripciones where sujeto_tipo='club' and sujeto_id=c.id order by (estado in('prueba','activa')) desc,actualizado_en desc,id limit 50) s),'[]'::jsonb),
 'benefits',coalesce((select jsonb_agg(to_jsonb(b)-'created_by' order by b.starts_at desc,b.id) from (select * from kombax_commercial.plan_benefits_r97 where subject_type='club' and subject_id=c.id order by (ends_at>now()) desc,starts_at desc,id limit 100) b),'[]'::jsonb),
 'subscription_count',(select count(*) from public.kombax_suscripciones where sujeto_tipo='club' and sujeto_id=c.id),'benefit_count',(select count(*) from kombax_commercial.plan_benefits_r97 where subject_type='club' and subject_id=c.id),
 'history',coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'reason',h.reason,'created_at',h.created_at) order by h.created_at desc,h.id) from (select * from kx_owner_club_admin_private.benefit_audit where club_id=c.id order by created_at desc,id limit 20) h),'[]'::jsonb),
 'payment_status','unconfirmed','invoice_status','unconfirmed')
 from public.clubes c where c.id=p_club
$$;
revoke all on function kx_owner_club_admin_private.snapshot(uuid) from public,anon,authenticated,service_role;
create or replace function public.app_kx_owner_club_admin_read_v1(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s jsonb;begin
 if kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 s:=kx_owner_club_admin_private.snapshot(p_club);
 if s is null then raise exception 'CLUB_NOT_FOUND';end if;
 return s||jsonb_build_object('ok',true,'revision',md5(s::text));
end $$;
create or replace function public.app_kx_owner_club_search_v1(p_name text,p_zone text,p_federation text,p_active boolean,p_page integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if coalesce(p_page,0) not between 1 and 10000 or length(coalesce(p_name,''))>160 or length(coalesce(p_zone,''))>120 or length(coalesce(p_federation,''))>160 then raise exception 'INVALID_SEARCH';end if;
 return (with filtered as (
 select c.id,c.nombre,concat_ws(', ',nullif(p.ciudad,''),nullif(p.provincia,''),nullif(p.pais,'')) location
 from public.clubes c left join public.perfiles_club_publicos p on p.club_id=c.id
 where (p_active is null or c.activo=p_active)
 and strpos(lower(concat_ws(' ',c.nombre,c.slug,c.id::text)),lower(btrim(coalesce(p_name,''))))>0
 and strpos(lower(concat_ws(' ',p.ciudad,p.provincia,p.pais)),lower(btrim(coalesce(p_zone,''))))>0
 and (btrim(coalesce(p_federation,''))='' or exists(
 select 1 from kx_fed_aff_private.terms tt join kx_fed_aff_private.requests rq on rq.id=tt.request_id and rq.status='accepted'
 join public.kombax_federation_club_relationships_v200 rr on rr.id=tt.relationship_id and rr.club_id=tt.club_id and rr.federation_profile_id=tt.federation_profile_id
 join public.perfiles_kombax_directos ff on ff.id=tt.federation_profile_id
 where tt.club_id=c.id and c.activo and tt.ended_at is null and tt.valid_from<=current_date and tt.valid_until>=current_date and rr.status='active'
 and ff.tipo='federacion' and ff.estado='activo' and ff.verificacion_estado='verificado' and strpos(lower(ff.nombre_publico),lower(btrim(p_federation)))>0))
 ), paged as(select * from filtered order by nombre,id limit 10 offset (p_page-1)*10)
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(paged) order by nombre,id) from paged),'[]'::jsonb)));
end $$;
revoke all on function public.app_kx_owner_club_search_v1(text,text,text,boolean,integer) from public,anon,service_role;
grant execute on function public.app_kx_owner_club_search_v1(text,text,text,boolean,integer) to authenticated;
create or replace function public.app_kx_owner_club_index_v1(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if coalesce(cardinality(p_ids),0) not between 1 and 20 then raise exception 'INVALID_PAGE_SIZE';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('club_id',c.id,'effective_plan',kombax_commercial.active_plan_r64('club',c.id),
 'verification',(select a.estado from public.kombax_solicitudes_alta a where a.club_id=c.id and a.tipo='club' order by a.actualizado_en desc,a.id desc limit 1),
 'payment_status','unconfirmed','benefit',(select jsonb_build_object('source',b.source,'ends_at',b.ends_at) from kombax_commercial.plan_benefits_r97 b where b.subject_type='club' and b.subject_id=c.id and b.starts_at<=now() and b.ends_at>now() order by b.created_at desc limit 1))
 ) from public.clubes c where c.id=any(p_ids)),'[]'::jsonb);
end $$;
revoke all on function public.app_kx_owner_club_index_v1(uuid[]) from public,anon,service_role;
grant execute on function public.app_kx_owner_club_index_v1(uuid[]) to authenticated;
create or replace function public.app_kx_owner_club_benefit_v1(p_club uuid,p_revision text,p_action text,p_plan text,p_program text,p_start timestamptz,p_end timestamptz,p_reason text,p_replace boolean,p_benefit uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s jsonb; b kombax_commercial.plan_benefits_r97%rowtype; new_b kombax_commercial.plan_benefits_r97%rowtype; old_value jsonb; start_at timestamptz:=greatest(p_start,now()); action text;
begin
 if kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_action not in ('grant','revoke') or p_action is null or length(btrim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'INVALID_ACTION_OR_REASON';end if;
 -- Serialize with existing founder/pilot insertion writers, not merely this RPC.
 lock table kombax_commercial.plan_benefits_r97 in share row exclusive mode;
 lock table public.kombax_suscripciones in share mode;
 perform 1 from public.clubes where id=p_club for update;
 s:=kx_owner_club_admin_private.snapshot(p_club);
 if s is null or p_revision is distinct from md5(s::text) then raise exception 'STALE_CLUB_REVIEW';end if;
 if p_action='revoke' then
  select * into b from kombax_commercial.plan_benefits_r97 where id=p_benefit and subject_type='club' and subject_id=p_club and source in('owner_manual_founder','owner_manual_courtesy') and ends_at>now() for update;
  if not found then raise exception 'BENEFIT_NOT_REVOCABLE';end if;
  old_value:=to_jsonb(b);
  if b.starts_at>=now() then delete from kombax_commercial.plan_benefits_r97 where id=b.id;
  else update kombax_commercial.plan_benefits_r97 set ends_at=now() where id=b.id returning * into new_b;end if;
  action:='revoke';
 else
  if coalesce((s->>'club_active')::boolean,false)=false or p_plan not in('club','premium','enterprise') or p_plan is null or p_program not in('founder','courtesy') or p_program is null or p_start is null or p_end is null or p_start<now()-interval '5 minutes' or p_start>now()+interval '1 year' or p_end<=start_at or p_end>start_at+interval '1 year 1 day' or not exists(select 1 from kombax_commercial.plan_pricing_r64 where plan_code=p_plan and audience='club' and active) then raise exception 'INVALID_BENEFIT';end if;
  if exists(select 1 from public.kombax_suscripciones x where x.sujeto_tipo='club' and x.sujeto_id=p_club and x.estado in('prueba','activa') and coalesce(x.inicia_en,'-infinity')<p_end and coalesce(x.termina_en,'infinity')>start_at and case x.modalidad when 'enterprise' then 3 when 'premium' then 2 when 'club' then 1 else 99 end>case p_plan when 'enterprise' then 3 when 'premium' then 2 else 1 end) then raise exception 'BENEFIT_WOULD_DOWNGRADE_SUBSCRIPTION';end if;
  -- Explicit replacement only of one currently active benefit; scheduled conflicts require review.
  if (select count(*) from kombax_commercial.plan_benefits_r97 x where x.subject_type='club' and x.subject_id=p_club and x.starts_at<p_end and x.ends_at>start_at)>1 then raise exception 'MULTIPLE_BENEFIT_CONFLICT';end if;
  select * into b from kombax_commercial.plan_benefits_r97 x where x.subject_type='club' and x.subject_id=p_club and x.starts_at<p_end and x.ends_at>start_at for update;
  if found then
   if p_replace is distinct from true or b.id is distinct from p_benefit or b.starts_at>=now() or start_at<=b.starts_at then raise exception 'BENEFIT_CONFLICT_REVIEW_REQUIRED';end if;
   old_value:=to_jsonb(b);
   update kombax_commercial.plan_benefits_r97 set ends_at=start_at where id=b.id;
   action:='replace';
  else action:='grant';end if;
  insert into kombax_commercial.plan_benefits_r97(subject_type,subject_id,benefit_code,plan_code,starts_at,ends_at,source,created_by)
  values('club',p_club,'MANUAL_COMPENSATION',p_plan,start_at,p_end,'owner_manual_'||p_program,auth.uid()) returning * into new_b;
 end if;
 insert into kx_owner_club_admin_private.benefit_audit(club_id,actor,action,reason,before_value,after_value) values(p_club,auth.uid(),action,btrim(p_reason),old_value,to_jsonb(new_b));
 return public.app_kx_owner_club_admin_read_v1(p_club)||jsonb_build_object('operation',action,'benefit_id',coalesce(new_b.id,b.id),'billing_activation_performed',false);
end $$;
revoke all on function public.app_kx_owner_club_admin_read_v1(uuid), public.app_kx_owner_club_benefit_v1(uuid,text,text,text,text,timestamptz,timestamptz,text,boolean,uuid) from public,anon,service_role;
grant execute on function public.app_kx_owner_club_admin_read_v1(uuid), public.app_kx_owner_club_benefit_v1(uuid,text,text,text,text,timestamptz,timestamptz,text,boolean,uuid) to authenticated;
commit;
