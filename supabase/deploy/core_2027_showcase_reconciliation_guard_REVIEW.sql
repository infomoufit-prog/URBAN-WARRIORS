-- REVIEW ONLY. Deploy DB before the guarded Stripe Checkout/Webhook Edge versions.
-- No live payment or historical mode inference. Missing legacy mode fails closed.
begin;
alter table kombax_payments.payment_attempts add column if not exists stripe_livemode boolean;
create or replace function public.app_kx_showcase_bind_attempt_mode_v1(p_attempt_id uuid,p_actor_id uuid,p_stripe_account text,p_livemode boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare a kombax_payments.payment_attempts;
begin
 if p_livemode is null or p_attempt_id is null or p_actor_id is null or coalesce(p_stripe_account,'') !~ '^acct_[A-Za-z0-9]+$' then raise exception 'SHOWCASE_MODE_REQUIRED'; end if;
 select * into a from kombax_payments.payment_attempts where id=p_attempt_id and kind='showcase_order' and actor_user_id=p_actor_id for update;
 if not found or not exists(select 1 from kombax_payments.connected_accounts c join kombax_payments.showcase_orders o on o.id=a.order_id where c.id=a.connected_account_id and c.subject_type='showcase_provider' and c.subject_id=o.seller_provider_id and c.stripe_account_id=p_stripe_account and c.charge_model='direct' and o.buyer_user_id=p_actor_id and upper(a.currency)='EUR' and a.amount_minor=o.amount_total_minor) then raise exception 'SHOWCASE_MODE_ATTEMPT_MISMATCH'; end if;
 if a.stripe_livemode is not null then
   if a.stripe_livemode is distinct from p_livemode then raise exception 'SHOWCASE_MODE_CHANGED'; end if;
   return true;
 end if;
 if a.stripe_checkout_session_id is not null or a.stripe_payment_intent_id is not null then raise exception 'SHOWCASE_LEGACY_MODE_REVIEW_REQUIRED'; end if;
 update kombax_payments.payment_attempts set stripe_livemode=p_livemode where id=a.id;
 return true;
end $$;
revoke all on function public.app_kx_showcase_bind_attempt_mode_v1(uuid,uuid,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_showcase_bind_attempt_mode_v1(uuid,uuid,text,boolean) to service_role;

create or replace function public.app_kx_stripe_event_guarded_apply_v1(p_event jsonb,p_configured_mode boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 t text:=p_event->>'type'; obj jsonb:=p_event#>'{data,object}'; ev text:=p_event->>'id';
 meta text:=obj#>>'{metadata,attempt_id}'; refmeta text:=obj#>>'{metadata,kombax_refund_id}';
 mid uuid; rid uuid; pi text; cs text; refundid text; linked_refund kombax_payments.commerce_refunds_r65;
 ids uuid[]; showcase_count integer; match_count integer; a kombax_payments.payment_attempts; o kombax_payments.showcase_orders;
 account text; mode boolean; existing kombax_payments.webhook_events; out jsonb; forwarded jsonb; stored_status text; confirmed boolean:=false;
begin
 -- Non-Showcase branches (account, club fees, Events, Terminal, unrelated provider
 -- transactions) retain the existing R307 handler. Correlation is not trusted from
 -- kind supplied by frontend; it comes from server-owned attempt references.
 if t is null or t not in ('payment_intent.succeeded','payment_intent.processing','payment_intent.payment_failed','payment_intent.canceled','checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired','charge.refunded','refund.created','refund.updated','refund.failed','charge.dispute.created') then return public.app_stripe_event_apply_v267(p_event); end if;
 if coalesce(meta,'') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then mid:=meta::uuid; end if;
 if coalesce(refmeta,'') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then rid:=refmeta::uuid; end if;
 pi:=case when t like 'payment_intent.%' then nullif(obj->>'id','') else nullif(obj->>'payment_intent','') end;
 cs:=case when t like 'checkout.session.%' then nullif(obj->>'id','') else null end;
 refundid:=case when t like 'refund.%' then nullif(obj->>'id','') else null end;
 if refundid is not null or rid is not null then
  select * into linked_refund from kombax_payments.commerce_refunds_r65 r where (refundid is not null and r.stripe_refund_id=refundid) or (rid is not null and r.id=rid) order by case when r.stripe_refund_id=refundid then 0 else 1 end limit 1;
 end if;
 select coalesce(array_agg(x.id),'{}'::uuid[]),count(*),count(*) filter(where x.kind='showcase_order') into ids,match_count,showcase_count
 from kombax_payments.payment_attempts x where (mid is not null and x.id=mid) or (pi is not null and x.stripe_payment_intent_id=pi) or (cs is not null and x.stripe_checkout_session_id=cs)
 or (linked_refund.showcase_order_id is not null and x.order_id=linked_refund.showcase_order_id and x.stripe_payment_intent_id=linked_refund.stripe_payment_intent_id);
 if showcase_count=0 then
   if obj#>>'{metadata,kind}'='showcase_order' or linked_refund.showcase_order_id is not null then raise exception 'SHOWCASE_WEBHOOK_ATTEMPT_NOT_FOUND'; end if;
   return public.app_stripe_event_apply_v267(p_event);
 end if;
 if showcase_count<>1 or match_count<>1 then raise exception 'SHOWCASE_WEBHOOK_REFERENCE_CONFLICT'; end if;
 select * into strict a from kombax_payments.payment_attempts where id=ids[1] for update;
 select * into strict o from kombax_payments.showcase_orders where id=a.order_id for update;
 select c.stripe_account_id into account from kombax_payments.connected_accounts c where c.id=a.connected_account_id and c.subject_type='showcase_provider' and c.subject_id=o.seller_provider_id and c.charge_model='direct';
 if account is null or p_event->>'account' is distinct from account or a.actor_user_id is distinct from o.buyer_user_id or a.amount_minor is distinct from o.amount_total_minor or a.amount_minor<=0 or lower(a.currency) is distinct from lower(o.currency) or upper(a.currency)<>'EUR' or (o.stripe_payment_intent_id is not null and o.stripe_payment_intent_id is distinct from a.stripe_payment_intent_id) then raise exception 'SHOWCASE_WEBHOOK_ACCOUNT_OR_AMOUNT_MISMATCH'; end if;
 if ev is null or ev !~ '^evt_[A-Za-z0-9_]+$' or jsonb_typeof(p_event->'livemode') is distinct from 'boolean' or a.stripe_livemode is null or p_configured_mode is null then raise exception 'SHOWCASE_WEBHOOK_MODE_UNBOUND'; end if;
 mode:=(p_event->>'livemode')::boolean;
 -- Globally serialize the same Stripe event ID before inspecting its audit row.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ev,0));
 if mode is distinct from a.stripe_livemode or mode is distinct from p_configured_mode or (obj ? 'livemode' and (jsonb_typeof(obj->'livemode') is distinct from 'boolean' or obj->>'livemode' is distinct from mode::text)) then raise exception 'SHOWCASE_WEBHOOK_MODE_MISMATCH'; end if;
 if (meta is not null and mid is distinct from a.id) or coalesce(obj#>>'{metadata,terminal_sale_id}','')<>'' or (obj#>>'{metadata,kind}' is not null and obj#>>'{metadata,kind}'<>'showcase_order') then raise exception 'SHOWCASE_WEBHOOK_METADATA_MISMATCH'; end if;
 if lower(coalesce(obj->>'currency',''))<>lower(a.currency) then raise exception 'SHOWCASE_WEBHOOK_CURRENCY_MISMATCH'; end if;
 if t like 'checkout.session.%' then
   if a.stripe_checkout_session_id is null or cs is distinct from a.stripe_checkout_session_id or (a.stripe_payment_intent_id is not null and pi is not null and pi<>a.stripe_payment_intent_id) or obj->>'amount_total' is distinct from a.amount_minor::text then raise exception 'SHOWCASE_WEBHOOK_SESSION_MISMATCH'; end if;
   if t in('checkout.session.completed','checkout.session.async_payment_succeeded') and obj->>'payment_status'='paid' then
      if obj->>'status' is distinct from 'complete' or coalesce(pi,'') !~ '^pi_[A-Za-z0-9]+$' then raise exception 'SHOWCASE_WEBHOOK_PAYMENT_NOT_FINAL'; end if;
      confirmed:=true;
   elsif t='checkout.session.async_payment_succeeded' then raise exception 'SHOWCASE_WEBHOOK_PAYMENT_NOT_FINAL';
   elsif t='checkout.session.async_payment_failed' and (obj->>'status' is distinct from 'complete' or obj->>'payment_status' is distinct from 'unpaid') then raise exception 'SHOWCASE_WEBHOOK_FAILURE_MISMATCH';
   elsif t='checkout.session.expired' and (obj->>'status' is distinct from 'expired' or obj->>'payment_status' is distinct from 'unpaid') then raise exception 'SHOWCASE_WEBHOOK_EXPIRY_MISMATCH'; end if;
 elsif t like 'payment_intent.%' then
   -- Until Stripe's exact Session attaches its PI, retry instead of inferring it
   -- from metadata; the paid Session is allowed to attach the first PI atomically.
   if a.stripe_payment_intent_id is null or pi is distinct from a.stripe_payment_intent_id or obj->>'amount' is distinct from a.amount_minor::text then raise exception 'SHOWCASE_WEBHOOK_INTENT_NOT_ATTACHED_OR_MISMATCH'; end if;
   if t='payment_intent.succeeded' then
      if obj->>'status' is distinct from 'succeeded' or obj->>'amount_received' is distinct from a.amount_minor::text then raise exception 'SHOWCASE_WEBHOOK_PAYMENT_NOT_FINAL'; end if;
      confirmed:=true;
   end if;
 elsif t='charge.refunded' then
   if a.status not in('succeeded','refunded','disputed') then raise exception 'SHOWCASE_WEBHOOK_REVERSAL_BEFORE_SETTLEMENT';end if;
   if a.stripe_payment_intent_id is null or pi is distinct from a.stripe_payment_intent_id or coalesce(obj->>'amount_refunded','') !~ '^[0-9]{1,9}$' then raise exception 'SHOWCASE_WEBHOOK_REFUND_MISMATCH'; end if;
   if (obj->>'amount_refunded')::bigint < 1 or (obj->>'amount_refunded')::bigint > a.amount_minor or obj->>'amount' is distinct from a.amount_minor::text then raise exception 'SHOWCASE_WEBHOOK_REFUND_AMOUNT_MISMATCH'; end if;
 elsif t like 'refund.%' then
   if a.status not in('succeeded','refunded','disputed') then raise exception 'SHOWCASE_WEBHOOK_REVERSAL_BEFORE_SETTLEMENT';end if;
   if coalesce(refundid,'') !~ '^re_[A-Za-z0-9]+$' or linked_refund.id is null or linked_refund.scope<>'showcase' or lower(linked_refund.currency) is distinct from lower(a.currency) or linked_refund.amount_requested_minor<1 or linked_refund.amount_requested_minor>a.amount_minor or linked_refund.showcase_order_id is distinct from o.id or linked_refund.connected_account_id is distinct from a.connected_account_id or linked_refund.stripe_account_id is distinct from account or linked_refund.stripe_payment_intent_id is distinct from a.stripe_payment_intent_id or pi is distinct from a.stripe_payment_intent_id or (refmeta is not null and rid is distinct from linked_refund.id) or (linked_refund.stripe_refund_id is not null and refundid is distinct from linked_refund.stripe_refund_id) or obj->>'amount' is distinct from linked_refund.amount_requested_minor::text then raise exception 'SHOWCASE_WEBHOOK_REFUND_MISMATCH'; end if;
 elsif t='charge.dispute.created' then
   if a.status not in('succeeded','refunded','disputed') then raise exception 'SHOWCASE_WEBHOOK_REVERSAL_BEFORE_SETTLEMENT';end if;
   if a.stripe_payment_intent_id is null or pi is distinct from a.stripe_payment_intent_id or coalesce(obj->>'amount','') !~ '^[0-9]{1,9}$' then raise exception 'SHOWCASE_WEBHOOK_DISPUTE_MISMATCH'; end if;
   if (obj->>'amount')::bigint<1 or (obj->>'amount')::bigint>a.amount_minor then raise exception 'SHOWCASE_WEBHOOK_DISPUTE_MISMATCH'; end if;
 end if;
 select * into existing from kombax_payments.webhook_events e where e.stripe_event_id=ev;
 if found then
   if existing.stripe_account_id is distinct from account or existing.event_type is distinct from t or existing.livemode is distinct from mode or existing.payload is distinct from p_event or existing.status not in('processed','ignored') then raise exception 'SHOWCASE_WEBHOOK_EVENT_CONFLICT'; end if;
   return jsonb_build_object('ok',true,'duplicate',true,'event_id',ev);
 end if;
 -- Never call the legacy success path for an unpaid Checkout event. It can enqueue
 -- notifications/analytics even when R260 does not transition the underlying order.
 if confirmed then
   if a.status in('refunded','disputed') or o.status in('refunded','incident') then
     stored_status:='ignored';out:=jsonb_build_object('ok',true,'showcase','already_reversed');
   elsif a.status='succeeded' and o.status in('payment_confirmed','preparing','shipped','delivered') then
     stored_status:='processed';out:=jsonb_build_object('ok',true,'showcase','already_confirmed');
   elsif o.status is distinct from 'received' or a.status='succeeded' then raise exception 'SHOWCASE_WEBHOOK_ORDER_REVIEW_REQUIRED';
   else
     -- R260 recognises checkout.session.completed but not async_payment_succeeded.
     -- Internally normalise the type for the existing atomic settlement contract;
     -- restore the exact signed event and type in the audit row before commit.
     forwarded:=case when t='checkout.session.async_payment_succeeded' then jsonb_set(p_event,'{type}','"checkout.session.completed"'::jsonb) else p_event end;
     out:=public.app_stripe_event_apply_v267(forwarded);
     if not exists(select 1 from kombax_payments.payment_attempts x join kombax_payments.showcase_orders y on y.id=x.order_id where x.id=a.id and x.status='succeeded' and y.status='payment_confirmed' and x.stripe_payment_intent_id=pi and y.stripe_payment_intent_id=pi) then raise exception 'SHOWCASE_WEBHOOK_SETTLEMENT_NOT_APPLIED'; end if;
     stored_status:='processed';
   end if;
 elsif t in('checkout.session.completed','checkout.session.expired') then
   stored_status:='ignored';out:=jsonb_build_object('ok',true,'showcase','awaiting_payment');
 elsif t like 'payment_intent.%' and a.status in('succeeded','refunded','disputed') then
   stored_status:='ignored';out:=jsonb_build_object('ok',true,'showcase','already_final');
 elsif t='checkout.session.async_payment_failed' then
   update kombax_payments.payment_attempts set status='failed',failure_code='STRIPE_ASYNC_PAYMENT_FAILED',updated_at=now() where id=a.id and status not in('succeeded','refunded','disputed');
   stored_status:='processed';out:=jsonb_build_object('ok',true,'showcase','payment_failed');
 else
   out:=public.app_stripe_event_apply_v267(p_event);stored_status:='processed';
 end if;
 insert into kombax_payments.webhook_events(stripe_event_id,event_type,stripe_account_id,livemode,api_version,payload,status,processed_at)
 values(ev,t,account,mode,p_event->>'api_version',p_event,stored_status,now())
 on conflict(stripe_event_id) do update set event_type=excluded.event_type,payload=excluded.payload,status=excluded.status,processed_at=excluded.processed_at
 where kombax_payments.webhook_events.stripe_account_id=account and kombax_payments.webhook_events.livemode=mode;
 if not found then raise exception 'SHOWCASE_WEBHOOK_EVENT_CONFLICT'; end if;
 return coalesce(out,jsonb_build_object('ok',true));
end $$;
revoke all on function public.app_kx_stripe_event_guarded_apply_v1(jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_stripe_event_guarded_apply_v1(jsonb,boolean) to service_role;
commit;
