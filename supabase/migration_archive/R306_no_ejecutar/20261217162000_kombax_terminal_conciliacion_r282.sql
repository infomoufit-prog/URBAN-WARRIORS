begin;

-- Keep the amount requested, the money actually confirmed, and its application separate.
create table kombax_payments.terminal_reconciliation_r282(
  sale_id uuid primary key references kombax_payments.terminal_sales_r81(id) on delete restrict,
  payment_id uuid unique references public.pagos(id) on delete restrict,
  amount_minor integer not null check(amount_minor>0),
  outcome text not null check(outcome in('applied','sale_confirmed','review')),
  reason text,
  confirmed_at timestamptz not null default now()
);
alter table kombax_payments.terminal_reconciliation_r282 enable row level security;
revoke all on kombax_payments.terminal_reconciliation_r282 from public,anon,authenticated;
grant all on kombax_payments.terminal_reconciliation_r282 to service_role;

alter function public.app_stripe_terminal_sale_prepare_internal_r81(uuid,text,uuid,uuid,integer,text,text,uuid,text) rename to app_stripe_terminal_sale_prepare_pre_r282;
revoke all on function public.app_stripe_terminal_sale_prepare_pre_r282(uuid,text,uuid,uuid,integer,text,text,uuid,text) from public,anon,authenticated,service_role;

create function public.app_stripe_terminal_sale_prepare_internal_r81(
  p_actor_id uuid,p_subject_type text,p_subject_id uuid,p_request_id uuid,p_amount_minor integer,
  p_concept text,p_source_kind text,p_reference_id uuid,p_channel text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_context jsonb; v_sale kombax_payments.terminal_sales_r81; v_fee public.cuotas; v_paid numeric;
begin
  if p_request_id is null or p_amount_minor is null or p_amount_minor<50 or p_amount_minor>10000000 then raise exception 'TERMINAL_AMOUNT_INVALID'; end if;
  v_context:=public.app_stripe_terminal_context_internal_r81(p_actor_id,p_subject_type,p_subject_id,true);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_actor_id::text||':'||p_request_id::text,0));
  select * into v_sale from kombax_payments.terminal_sales_r81 where actor_user_id=p_actor_id and request_id=p_request_id;
  if found then
    if row(v_sale.subject_type,v_sale.subject_id,v_sale.channel,v_sale.source_kind,v_sale.reference_id,v_sale.amount_minor,v_sale.concept)
       is distinct from row(p_subject_type,p_subject_id,p_channel,p_source_kind,p_reference_id,p_amount_minor,left(trim(p_concept),180))
    then raise exception 'TERMINAL_REQUEST_CHANGED'; end if;
    return jsonb_build_object('sale_id',v_sale.id,'attempt_id',v_sale.attempt_id,'stripe_account_id',v_context->>'stripe_account_id',
      'stripe_location_id',v_context->>'stripe_location_id','amount_minor',v_sale.amount_minor,'currency',lower(v_sale.currency),'concept',v_sale.concept);
  end if;
  if p_source_kind='club_fee' then
    select * into v_fee from public.cuotas where id=p_reference_id and club_id=p_subject_id for update;
    if not found or p_subject_type<>'club' or v_fee.estado::text not in('pendiente','vencida','parcialmente_pagada','pendiente_validacion','aplazada','fallida')
    then raise exception 'TERMINAL_FEE_INVALID'; end if;
    select coalesce(sum(importe),0) into v_paid from public.pagos where club_id=v_fee.club_id and cuota_id=v_fee.id and estado_validacion='validado';
    if p_amount_minor::numeric>greatest(v_fee.importe-v_paid,0)*100 then raise exception 'TERMINAL_AMOUNT_ABOVE_BALANCE'; end if;
    if exists(select 1 from kombax_payments.terminal_sales_r81 s
      where s.subject_type='club' and s.subject_id=p_subject_id and s.source_kind='club_fee' and s.reference_id=v_fee.id
        and s.status in('created','checkout_created','processing'))
    then raise exception 'TERMINAL_PAYMENT_IN_PROGRESS'; end if;
  end if;
  return public.app_stripe_terminal_sale_prepare_pre_r282(p_actor_id,p_subject_type,p_subject_id,p_request_id,p_amount_minor,p_concept,p_source_kind,p_reference_id,p_channel);
end $$;
revoke all on function public.app_stripe_terminal_sale_prepare_internal_r81(uuid,text,uuid,uuid,integer,text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.app_stripe_terminal_sale_prepare_internal_r81(uuid,text,uuid,uuid,integer,text,text,uuid,text) to service_role;

create or replace function public.app_stripe_event_apply_v267(p_event jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_type text:=p_event->>'type'; v_obj jsonb:=p_event#>'{data,object}'; v_sale kombax_payments.terminal_sales_r81;
  v_account text; v_sale_id uuid; v_pi text; v_fee public.cuotas; v_paid numeric; v_amount numeric; v_new_payment uuid;
  v_settled boolean; v_reason text; v_event_amount integer; v_outcome text;
begin
  v_pi:=case when v_type like 'payment_intent.%' then nullif(v_obj->>'id','') else nullif(v_obj->>'payment_intent','') end;
  begin v_sale_id:=nullif(v_obj#>>'{metadata,terminal_sale_id}','')::uuid; exception when invalid_text_representation then v_sale_id:=null; end;
  if v_sale_id is not null then
    select * into v_sale from kombax_payments.terminal_sales_r81 where id=v_sale_id for update;
  elsif v_pi is not null then
    select * into v_sale from kombax_payments.terminal_sales_r81 where stripe_payment_intent_id=v_pi order by id limit 1 for update;
  end if;
  if v_sale.id is null then
    if v_sale_id is not null then return jsonb_build_object('ok',false,'terminal','unknown_sale'); end if;
    return public.app_stripe_event_apply_v266(p_event);
  end if;
  select a.stripe_account_id into v_account from kombax_payments.connected_accounts a where a.id=v_sale.connected_account_id;
  if v_account is null or p_event->>'account' is distinct from v_account or v_pi is null
     or (v_sale.stripe_payment_intent_id is not null and v_sale.stripe_payment_intent_id<>v_pi)
     or (v_sale.stripe_payment_intent_id is null and v_obj#>>'{metadata,attempt_id}' is distinct from v_sale.attempt_id::text)
  then return jsonb_build_object('ok',false,'terminal','payment_does_not_match'); end if;

  if v_type in('charge.refunded','charge.dispute.created') then
    -- Do not silently erase the original payment or its receipt: refund/chargeback reconciliation is a separate accounting decision.
    update kombax_payments.terminal_sales_r81 set status=case when v_type='charge.dispute.created' then 'disputed' when coalesce(v_obj->>'refunded','false')='true' then 'refunded' else status end,
      failure_code='TERMINAL_REVERSAL_REVIEW',updated_at=now() where id=v_sale.id;
    insert into kombax_payments.terminal_reconciliation_r282(sale_id,amount_minor,outcome,reason)
      values(v_sale.id,v_sale.amount_minor,'review','terminal_reversal')
      on conflict(sale_id) do update set outcome='review',reason='terminal_reversal';
    return jsonb_build_object('ok',true,'terminal','review');
  end if;
  if v_sale.status in('succeeded','refunded','disputed') then return jsonb_build_object('ok',true,'terminal','already_final'); end if;
  if v_type in('payment_intent.processing','payment_intent.payment_failed','payment_intent.canceled') then
    update kombax_payments.terminal_sales_r81 set status=case v_type when 'payment_intent.processing' then 'processing' when 'payment_intent.canceled' then 'cancelled' else 'failed' end,
      stripe_payment_intent_id=v_pi,updated_at=now() where id=v_sale.id and status not in('cancelled','failed');
    update kombax_payments.payment_attempts a set status=s.status,stripe_payment_intent_id=v_pi,updated_at=now()
      from kombax_payments.terminal_sales_r81 s where s.id=v_sale.id and a.id=s.attempt_id;
    return jsonb_build_object('ok',true,'terminal','status_updated');
  end if;
  if v_type<>'payment_intent.succeeded' then return jsonb_build_object('ok',true,'terminal','awaiting_payment_confirmation'); end if;
  if coalesce(v_obj->>'amount_received','') !~ '^[0-9]{1,9}$' or lower(coalesce(v_obj->>'currency',''))<>lower(v_sale.currency)
  then return jsonb_build_object('ok',false,'terminal','invalid_amount_or_currency'); end if;
  v_event_amount:=(v_obj->>'amount_received')::integer;
  if v_event_amount<=0 then return jsonb_build_object('ok',false,'terminal','invalid_amount_or_currency'); end if;
  if exists(select 1 from kombax_payments.terminal_reconciliation_r282 where sale_id=v_sale.id) then
    return jsonb_build_object('ok',true,'terminal','already_recorded');
  end if;

  v_amount:=v_event_amount/100.0;
  if v_event_amount<>v_sale.amount_minor then v_reason:='amount_mismatch'; end if;
  if v_reason is null and v_sale.source_kind='club_fee' then
    select * into v_fee from public.cuotas where id=v_sale.reference_id and club_id=v_sale.subject_id for update;
    if not found or v_fee.estado::text not in('pendiente','vencida','parcialmente_pagada','pendiente_validacion','aplazada','fallida') then v_reason:='fee_not_open';
    else
      select coalesce(sum(importe),0) into v_paid from public.pagos where club_id=v_fee.club_id and cuota_id=v_fee.id and estado_validacion='validado';
      if v_paid+v_amount>v_fee.importe then v_reason:='balance_changed';
      else
        insert into public.pagos(club_id,cuota_id,socio_id,importe,fecha,metodo,referencia,estado_validacion,validado_en,observaciones)
        values(v_fee.club_id,v_fee.id,v_fee.socio_id,v_amount,current_date,'terminal',v_pi,'validado',now(),'Pago presencial confirmado')
        returning id into v_new_payment;
        v_settled:=v_paid+v_amount=v_fee.importe;
        update public.cuotas set estado=case when v_settled then 'pagada'::public.estado_cuota else 'parcialmente_pagada'::public.estado_cuota end,
          metodo_pago='terminal',stripe_payment_intent_id=v_pi,pagada_en=case when v_settled then now() else null end,
          avisos_pausados=case when v_settled then true else avisos_pausados end,ultimo_fallo=null,actualizado_en=now() where id=v_fee.id;
      end if;
    end if;
  end if;
  v_outcome:=case when v_reason is not null then 'review' when v_new_payment is not null then 'applied' else 'sale_confirmed' end;
  insert into kombax_payments.terminal_reconciliation_r282(sale_id,payment_id,amount_minor,outcome,reason)
    values(v_sale.id,v_new_payment,v_event_amount,v_outcome,v_reason);
  update kombax_payments.terminal_sales_r81 set status='succeeded',stripe_payment_intent_id=v_pi,
    failure_code=case when v_reason is not null then 'TERMINAL_RECONCILIATION_REVIEW' else null end,failure_message=v_reason,updated_at=now() where id=v_sale.id;
  update kombax_payments.payment_attempts set status='succeeded',stripe_payment_intent_id=v_pi,
    failure_code=case when v_reason is not null then 'TERMINAL_RECONCILIATION_REVIEW' else null end,failure_message=v_reason,updated_at=now() where id=v_sale.attempt_id;
  return jsonb_build_object('ok',true,'terminal',v_outcome,'payment_id',v_new_payment);
end $$;
revoke all on function public.app_stripe_event_apply_v267(jsonb) from public,anon,authenticated;
grant execute on function public.app_stripe_event_apply_v267(jsonb) to service_role;
commit;
