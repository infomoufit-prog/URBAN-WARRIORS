begin;

-- Deliberately empty in every environment. Enable only for a synthetic club in an isolated Stripe/Supabase sandbox.
create table if not exists kombax_payments.sepa_auto_sandbox_clubs_r298(
 club_id uuid primary key references public.clubes(id),
 actor_id uuid not null references public.perfiles(id),
 starts_on date not null,
 enabled boolean not null default false
);
create table if not exists kombax_payments.sepa_auto_dispatch_r298(
 club_id uuid not null references public.clubes(id),
 cuota_id uuid not null references public.cuotas(id),
 attempt_id uuid not null unique references kombax_payments.payment_attempts(id),
 status text not null default 'reserved' check(status in ('reserved','submitted','needs_review')),
 stripe_payment_intent_id text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key (club_id,cuota_id)
);
alter table kombax_payments.sepa_auto_sandbox_clubs_r298 enable row level security;
alter table kombax_payments.sepa_auto_dispatch_r298 enable row level security;
revoke all on kombax_payments.sepa_auto_sandbox_clubs_r298,kombax_payments.sepa_auto_dispatch_r298 from public,anon,authenticated;

create or replace function public.app_sepa_auto_sandbox_candidates_r298(p_club_id uuid,p_fee_id uuid default null,p_limit integer default 3)
returns table(fee_id uuid,mandate_id uuid,stripe_mandate_id text,stripe_account_id text,stripe_payment_method_id text,amount_minor integer)
language sql stable security definer set search_path='' as $$
 select q.id,m.id,m.stripe_mandate_id,a.stripe_account_id,m.stripe_payment_method_id,
        round((q.importe-coalesce(p.validado,0))*100)::integer
 from kombax_payments.sepa_auto_sandbox_clubs_r298 cfg
 join public.clubes c on c.id=cfg.club_id and c.activo
 join public.cuotas q on q.club_id=cfg.club_id and q.categoria_financiera='cuota'
 join public.socios s on s.club_id=q.club_id and s.id=q.socio_id and s.estado='activo'
 join public.reglas_cobro r on r.club_id=q.club_id and r.id=q.regla_cobro_id and r.activa
 join kombax_payments.connected_accounts a on a.subject_type='club' and a.subject_id=q.club_id
   and a.status='active' and a.payouts_enabled and a.configuration_compatible and a.sepa_debit_payments_status='active'
 join kombax_payments.payment_method_preferences_r80 pref on pref.subject_type='club' and pref.subject_id=q.club_id and pref.sepa_enabled
 join lateral (
   select sm.* from kombax_payments.sepa_mandates_r80 sm
   where sm.connected_account_id=a.id and sm.club_id=q.club_id and sm.socio_id=q.socio_id and sm.status='active'
   order by sm.updated_at desc,sm.id desc limit 1
 ) m on m.stripe_mandate_id ~ '^mandate_[A-Za-z0-9]+$' and m.consented_at is not null and m.revoked_at is null
   and (m.payer_user_id=s.perfil_id or exists(select from public.tutores_socios t where t.club_id=q.club_id and t.socio_id=q.socio_id and t.tutor_perfil_id=m.payer_user_id))
 left join lateral (
   select sum(pg.importe) filter(where pg.estado_validacion='validado') validado,
          count(*) filter(where pg.estado_validacion='pendiente') pendientes
   from public.pagos pg where pg.club_id=q.club_id and pg.cuota_id=q.id
 ) p on true
 where cfg.enabled and cfg.club_id=p_club_id and (p_fee_id is null or q.id=p_fee_id)
   and q.generado_automaticamente
   and q.vencimiento>=cfg.starts_on and q.vencimiento<=(now() at time zone coalesce(nullif(c.zona_horaria,''),'Europe/Madrid'))::date
   and q.estado in ('pendiente','vencida','parcialmente_pagada')
   and round((q.importe-coalesce(p.validado,0))*100)>0 and coalesce(p.pendientes,0)=0
   and exists(select from public.miembros_club mc where mc.club_id=q.club_id and mc.perfil_id=cfg.actor_id and mc.activo and mc.rol in('direccion','economia'))
   and not exists(select from kombax_payments.sepa_auto_dispatch_r298 j where j.club_id=q.club_id and j.cuota_id=q.id)
   and not exists(select from kombax_payments.payment_attempts pa where pa.club_id=q.club_id and pa.cuota_id=q.id and pa.status in ('created','processing'))
 order by q.vencimiento,q.id limit greatest(1,least(coalesce(p_limit,3),5))
$$;

create or replace function public.app_sepa_auto_sandbox_claim_r298(p_club_id uuid,p_fee_id uuid,p_mandate_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid;v_candidate record;v_out jsonb;v_attempt uuid;
begin
 select cfg.actor_id into v_actor from kombax_payments.sepa_auto_sandbox_clubs_r298 cfg where cfg.club_id=p_club_id and cfg.enabled;
 if v_actor is null then return null; end if;
 perform 1 from public.cuotas q where q.id=p_fee_id and q.club_id=p_club_id for update skip locked;
 if not found then return null; end if;
 select * into v_candidate from public.app_sepa_auto_sandbox_candidates_r298(p_club_id,p_fee_id,1) q where q.mandate_id=p_mandate_id;
 if not found then return null; end if;
 perform 1 from kombax_payments.sepa_mandates_r80 m where m.id=p_mandate_id and m.status='active' and m.revoked_at is null for update;
 if not found then return null; end if;
 v_out:=public.app_stripe_sepa_charge_prepare_internal_r80(v_actor,p_fee_id,gen_random_uuid());
 v_attempt:=(v_out->>'attempt_id')::uuid;
 if not exists(select from kombax_payments.payment_attempts a where a.id=v_attempt and a.metadata->>'mandate_id'=p_mandate_id::text)
   or (v_out->>'amount_minor')::integer is distinct from v_candidate.amount_minor then
   raise exception 'SEPA_SANDBOX_CANDIDATE_CHANGED';
 end if;
 insert into kombax_payments.sepa_auto_dispatch_r298(club_id,cuota_id,attempt_id) values(p_club_id,p_fee_id,v_attempt);
 return v_out||jsonb_build_object('stripe_mandate_id',v_candidate.stripe_mandate_id);
end $$;

create or replace function public.app_sepa_auto_sandbox_record_r298(p_club_id uuid,p_attempt_id uuid,p_pi text,p_state text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_state not in('submitted','needs_review') or p_state is null
   or (p_pi is not null and p_pi !~ '^pi_[A-Za-z0-9]+$')
   or (p_state='submitted' and p_pi is null) then raise exception 'SEPA_SANDBOX_RESULT_INVALID'; end if;
 update kombax_payments.sepa_auto_dispatch_r298 j set status=p_state,stripe_payment_intent_id=coalesce(p_pi,j.stripe_payment_intent_id),updated_at=now()
 where j.club_id=p_club_id and j.attempt_id=p_attempt_id and (j.status='reserved' or j.status=p_state)
   and (p_pi is null or j.stripe_payment_intent_id is null or p_pi=j.stripe_payment_intent_id);
 if not found then return false; end if;
 if p_pi is not null then
   update kombax_payments.payment_attempts a set stripe_payment_intent_id=p_pi,updated_at=now()
   where a.id=p_attempt_id and a.club_id=p_club_id and (a.stripe_payment_intent_id is null or a.stripe_payment_intent_id=p_pi);
   if not found then raise exception 'SEPA_SANDBOX_INTENT_MISMATCH'; end if;
 end if;
 -- Never set cuota/pago to paid here. Existing verified Stripe webhook reconciles the result.
 return true;
end $$;

revoke all on function public.app_sepa_auto_sandbox_candidates_r298(uuid,uuid,integer),public.app_sepa_auto_sandbox_claim_r298(uuid,uuid,uuid),public.app_sepa_auto_sandbox_record_r298(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.app_sepa_auto_sandbox_candidates_r298(uuid,uuid,integer),public.app_sepa_auto_sandbox_claim_r298(uuid,uuid,uuid),public.app_sepa_auto_sandbox_record_r298(uuid,uuid,text,text) to service_role;
notify pgrst,'reload schema';
commit;
