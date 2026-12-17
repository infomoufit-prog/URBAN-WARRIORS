begin;

create or replace function public.app_stripe_terminal_sale_attach_internal_r81(p_sale_id uuid,p_payment_intent_id text,p_checkout_session_id text,p_status text)
returns void language plpgsql security definer set search_path='' as $$
declare v_sale kombax_payments.terminal_sales_r81;
begin
  if p_payment_intent_id is not null and p_payment_intent_id !~ '^pi_' then raise exception 'PAYMENT_INTENT_INVALID'; end if;
  if p_checkout_session_id is not null and p_checkout_session_id !~ '^cs_' then raise exception 'CHECKOUT_SESSION_INVALID'; end if;
  select * into v_sale from kombax_payments.terminal_sales_r81 where id=p_sale_id for update;
  if not found then raise exception 'TERMINAL_SALE_NOT_FOUND'; end if;
  if (v_sale.stripe_payment_intent_id is not null and p_payment_intent_id is not null and v_sale.stripe_payment_intent_id<>p_payment_intent_id)
     or (v_sale.stripe_checkout_session_id is not null and p_checkout_session_id is not null and v_sale.stripe_checkout_session_id<>p_checkout_session_id)
  then raise exception 'TERMINAL_SESSION_CHANGED'; end if;
  if v_sale.status in('succeeded','refunded','disputed','cancelled') then return; end if;
  update kombax_payments.terminal_sales_r81
    set stripe_payment_intent_id=coalesce(p_payment_intent_id,stripe_payment_intent_id),
        stripe_checkout_session_id=coalesce(p_checkout_session_id,stripe_checkout_session_id),
        status=case when p_status in('checkout_created','processing') then p_status else status end,updated_at=now() where id=p_sale_id;
  update kombax_payments.payment_attempts
    set stripe_payment_intent_id=coalesce(p_payment_intent_id,stripe_payment_intent_id),
        stripe_checkout_session_id=coalesce(p_checkout_session_id,stripe_checkout_session_id),
        status=case when p_status='processing' then 'processing' else status end,updated_at=now() where id=v_sale.attempt_id;
end $$;

create function public.app_kx_terminal_confirmation_r282(p_sale_id uuid)
returns jsonb language plpgsql security definer stable set search_path='' as $$
declare v_sale kombax_payments.terminal_sales_r81; v_entry kombax_payments.terminal_reconciliation_r282;
begin
  select * into v_sale from kombax_payments.terminal_sales_r81 where id=p_sale_id;
  if auth.uid() is null or v_sale.id is null or not coalesce(kombax_payments.can_charge_subject_r81(auth.uid(),v_sale.subject_type,v_sale.subject_id),false)
  then raise exception 'TERMINAL_SALE_NOT_AVAILABLE'; end if;
  select * into v_entry from kombax_payments.terminal_reconciliation_r282 where sale_id=v_sale.id;
  return jsonb_build_object('status',v_sale.status,'outcome',v_entry.outcome,'amount_minor',v_entry.amount_minor);
end $$;
revoke all on function public.app_kx_terminal_confirmation_r282(uuid) from public,anon;
grant execute on function public.app_kx_terminal_confirmation_r282(uuid) to authenticated;
commit;
