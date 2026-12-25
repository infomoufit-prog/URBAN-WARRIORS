-- REVIEW ONLY: install after Showcase guard, before guarded checkout/webhook/refund Edge releases.
-- Mode is persisted before session creation; do not infer mode from historical payments.
begin;
alter table kombax_payments.payment_attempts add column if not exists stripe_livemode boolean;
alter table kombax_payments.payment_attempts add column if not exists stripe_checkout_expires_at bigint;

create function public.app_kx_event_bind_attempt_mode_v1(p_attempt_id uuid,p_actor_id uuid,p_event_id uuid,p_category_id uuid,p_quantity integer,p_stripe_account text,p_livemode boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a kombax_payments.payment_attempts; o kombax_payments.event_ticket_orders; expiry bigint;
begin
 if p_livemode is null or p_actor_id is null or p_attempt_id is null or p_event_id is null or p_quantity is null or p_quantity not between 1 and 20 or coalesce(p_stripe_account,'') !~ '^acct_[A-Za-z0-9]+$' then raise exception 'EVENT_MODE_REQUIRED';end if;
 select * into a from kombax_payments.payment_attempts where id=p_attempt_id and kind='event_ticket' and actor_user_id=p_actor_id for update;
 if not found or a.event_ticket_order_id is null or a.cuota_id is not null or a.order_id is not null then raise exception 'EVENT_MODE_ATTEMPT_MISMATCH';end if;
 select * into o from kombax_payments.event_ticket_orders where id=a.event_ticket_order_id for update;
 if not found or o.event_id is distinct from p_event_id or o.buyer_user_id is distinct from p_actor_id or o.ticket_category_id is distinct from p_category_id or o.quantity is distinct from p_quantity
   or a.currency is distinct from o.currency or upper(a.currency)<>'EUR' or a.amount_minor is distinct from o.checkout_total_minor or a.amount_minor<=0
   or a.seller_amount_minor is distinct from o.amount_total_minor or a.buyer_service_fee_minor is distinct from o.buyer_service_fee_minor
   or o.amount_total_minor<>o.unit_amount_minor::bigint*o.quantity or o.checkout_total_minor<>o.amount_total_minor::bigint+o.buyer_service_fee_minor
   or not exists(select 1 from kombax_payments.connected_accounts c where c.id=a.connected_account_id and c.subject_type=o.seller_subject_type and c.subject_id=o.seller_subject_id and c.stripe_account_id=p_stripe_account and c.charge_model='direct') then raise exception 'EVENT_MODE_ATTEMPT_MISMATCH';end if;
 if a.stripe_livemode is not null and a.stripe_livemode is distinct from p_livemode then raise exception 'EVENT_MODE_CHANGED';end if;
 if a.stripe_livemode is null and (a.stripe_checkout_session_id is not null or a.stripe_payment_intent_id is not null or o.stripe_checkout_session_id is not null or o.stripe_payment_intent_id is not null) then raise exception 'EVENT_LEGACY_MODE_REVIEW_REQUIRED';end if;
 if a.stripe_checkout_session_id is not null then
   if a.stripe_checkout_expires_at is null or o.stripe_checkout_session_id is distinct from a.stripe_checkout_session_id then raise exception 'EVENT_SESSION_REVIEW_REQUIRED';end if;
   expiry:=a.stripe_checkout_expires_at;
 else
   if o.status<>'pending_payment' or a.status<>'created' or o.stripe_checkout_session_id is not null or a.stripe_payment_intent_id is not null or o.stripe_payment_intent_id is not null then raise exception 'EVENT_SESSION_REVIEW_REQUIRED';end if;
   expiry:=floor(extract(epoch from o.expires_at))::bigint;
   if expiry<floor(extract(epoch from now()))::bigint+1800 then raise exception 'EVENT_RESERVATION_EXPIRES_TOO_SOON';end if;
 end if;
 if a.stripe_livemode is null then update kombax_payments.payment_attempts set stripe_livemode=p_livemode where id=a.id;end if;
 return jsonb_build_object('ok',true,'expires_at',expiry,'session_id',a.stripe_checkout_session_id);
end $$;

-- Only the Stripe response may attach a session: immutable references and no resetting a paid state.
create function public.app_kx_event_attach_attempt_v1(p_attempt_id uuid,p_actor_id uuid,p_stripe_account text,p_livemode boolean,p_session_id text,p_payment_intent_id text,p_expires_at bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare a kombax_payments.payment_attempts; o kombax_payments.event_ticket_orders;
begin
 if p_livemode is null or p_actor_id is null or p_expires_at is null or coalesce(p_session_id,'') !~ '^cs_[A-Za-z0-9_]+$' or (p_payment_intent_id is not null and p_payment_intent_id !~ '^pi_[A-Za-z0-9_]+$') then raise exception 'EVENT_ATTACH_INVALID';end if;
 select * into a from kombax_payments.payment_attempts where id=p_attempt_id and kind='event_ticket' and actor_user_id=p_actor_id for update;
 if not found or a.stripe_livemode is distinct from p_livemode then raise exception 'EVENT_ATTACH_MODE_MISMATCH';end if;
 select * into strict o from kombax_payments.event_ticket_orders where id=a.event_ticket_order_id for update;
 if o.buyer_user_id is distinct from p_actor_id or not exists(select 1 from kombax_payments.connected_accounts c where c.id=a.connected_account_id and c.stripe_account_id=p_stripe_account and c.subject_type=o.seller_subject_type and c.subject_id=o.seller_subject_id and c.charge_model='direct') then raise exception 'EVENT_ATTACH_ACCOUNT_MISMATCH';end if;
 if a.stripe_checkout_session_id is not null then
   if a.stripe_checkout_session_id is distinct from p_session_id or o.stripe_checkout_session_id is distinct from p_session_id or a.stripe_checkout_expires_at is distinct from p_expires_at or
    (p_payment_intent_id is not null and a.stripe_payment_intent_id is not null and p_payment_intent_id<>a.stripe_payment_intent_id) or o.stripe_payment_intent_id is distinct from a.stripe_payment_intent_id then raise exception 'EVENT_ATTACH_REFERENCE_CONFLICT';end if;
   -- Existing session lookup never replaces, clears, or reopens settlement.
   return true;
 end if;
 if a.status<>'created' or o.status<>'pending_payment' or o.stripe_checkout_session_id is not null or a.stripe_payment_intent_id is not null or o.stripe_payment_intent_id is not null or p_expires_at<>floor(extract(epoch from o.expires_at))::bigint then raise exception 'EVENT_ATTACH_RESERVATION_MISMATCH';end if;
 update kombax_payments.payment_attempts set stripe_checkout_session_id=p_session_id,stripe_payment_intent_id=p_payment_intent_id,stripe_checkout_expires_at=p_expires_at,status='checkout_created',updated_at=now() where id=a.id;
 update kombax_payments.event_ticket_orders set stripe_checkout_session_id=p_session_id,stripe_payment_intent_id=p_payment_intent_id,updated_at=now() where id=o.id;
 return true;
end $$;

-- Direct refund response validation: verify prepared refund belongs to this actor, order,
-- connected account and the same configured mode before any Stripe refund POST.
create function public.app_kx_event_validate_refund_mode_v1(p_refund_id uuid,p_actor_id uuid,p_order_id uuid,p_stripe_account text,p_payment_intent text,p_amount_minor integer,p_currency text,p_livemode boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_livemode is null or p_actor_id is null or p_order_id is null or not exists(
 select 1 from kombax_payments.commerce_refunds_r65 r join kombax_payments.payment_attempts a on a.event_ticket_order_id=r.event_ticket_order_id and a.stripe_payment_intent_id=r.stripe_payment_intent_id
 join kombax_payments.event_ticket_orders o on o.id=r.event_ticket_order_id
 join kombax_payments.connected_accounts c on c.id=a.connected_account_id
 where r.id=p_refund_id and r.actor_user_id=p_actor_id and r.scope='event' and r.event_ticket_order_id=p_order_id and a.kind='event_ticket' and a.actor_user_id=o.buyer_user_id
 and r.connected_account_id=a.connected_account_id and r.stripe_account_id=p_stripe_account and c.stripe_account_id=p_stripe_account and c.subject_type=o.seller_subject_type and c.subject_id=o.seller_subject_id and c.charge_model='direct'
 and a.stripe_livemode=p_livemode and a.status in('succeeded','refunded') and p_payment_intent=a.stripe_payment_intent_id and p_payment_intent=o.stripe_payment_intent_id
 and r.amount_requested_minor=p_amount_minor and p_amount_minor>0 and p_amount_minor<=a.amount_minor and upper(p_currency)=a.currency and r.currency=a.currency and o.currency=a.currency
 ) then raise exception 'EVENT_REFUND_MODE_OR_REFERENCE_MISMATCH';end if;
 return true;
end $$;

-- This wrapper is invoked after one-off first-refusal, before Showcase stock V2.
-- Own Event attempts never reach a legacy success path unless explicitly validated.
create function public.app_kx_event_ticket_guarded_apply_v2(p_event jsonb,p_configured_mode boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 t text:=p_event->>'type'; obj jsonb:=p_event#>'{data,object}'; ev text:=p_event->>'id';
 meta text:=obj#>>'{metadata,attempt_id}'; refmeta text:=obj#>>'{metadata,kombax_refund_id}';
 mid uuid; rid uuid; pi text; cs text; refundid text; linked_refund kombax_payments.commerce_refunds_r65;
 ids uuid[]; event_count integer; match_count integer;a kombax_payments.payment_attempts;o kombax_payments.event_ticket_orders;
 e public.kombax_eventos_publicos;cat public.kombax_event_ticket_categories_r265;
 account text; mode boolean; existing kombax_payments.webhook_events;out jsonb;forwarded jsonb;stored_status text;
 confirmed boolean:=false; reserved bigint; refunded bigint; expected_tickets bigint; new_expiry timestamptz;
begin
 if t is null or t not in ('payment_intent.succeeded','payment_intent.processing','payment_intent.payment_failed','payment_intent.canceled','checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired','charge.refunded','refund.created','refund.updated','refund.failed','charge.dispute.created') then return public.app_kx_stripe_event_stock_guarded_apply_v2(p_event,p_configured_mode);end if;
 if coalesce(meta,'') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then mid:=meta::uuid;end if;
 if coalesce(refmeta,'') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then rid:=refmeta::uuid;end if;
 pi:=case when t like 'payment_intent.%' then nullif(obj->>'id','') else nullif(obj->>'payment_intent','') end;
 cs:=case when t like 'checkout.session.%' then nullif(obj->>'id','') else null end;
 refundid:=case when t like 'refund.%' then nullif(obj->>'id','') else null end;
 if refundid is not null or rid is not null then
  select * into linked_refund from kombax_payments.commerce_refunds_r65 r where (refundid is not null and r.stripe_refund_id=refundid) or (rid is not null and r.id=rid) order by case when r.stripe_refund_id=refundid then 0 else 1 end limit 1;
 end if;
 select coalesce(array_agg(x.id),'{}'::uuid[]),count(*),count(*) filter(where x.kind='event_ticket' or x.event_ticket_order_id is not null) into ids,match_count,event_count
 from kombax_payments.payment_attempts x where (mid is not null and x.id=mid) or (pi is not null and x.stripe_payment_intent_id=pi) or (cs is not null and x.stripe_checkout_session_id=cs)
 or (linked_refund.event_ticket_order_id is not null and x.event_ticket_order_id=linked_refund.event_ticket_order_id and x.stripe_payment_intent_id=linked_refund.stripe_payment_intent_id);
 if event_count=0 then
   if obj#>>'{metadata,kind}'='event_ticket' or obj#>>'{metadata,ticket_category_id}' is not null or linked_refund.event_ticket_order_id is not null then raise exception 'EVENT_WEBHOOK_ATTEMPT_NOT_FOUND';end if;
   return public.app_kx_stripe_event_stock_guarded_apply_v2(p_event,p_configured_mode);
 end if;
 if event_count<>1 or match_count<>1 then raise exception 'EVENT_WEBHOOK_REFERENCE_CONFLICT';end if;
 select * into strict a from kombax_payments.payment_attempts where id=ids[1] for update;
 if a.kind is distinct from 'event_ticket' or a.event_ticket_order_id is null or a.order_id is not null or a.cuota_id is not null then raise exception 'EVENT_WEBHOOK_KIND_MISMATCH';end if;
 -- Serialize event capacity with the checkout creator; use original seller/amount from the order.
 select x.* into strict e from public.kombax_eventos_publicos x join kombax_payments.event_ticket_orders y on y.event_id=x.id where y.id=a.event_ticket_order_id for update of x;
 select * into strict o from kombax_payments.event_ticket_orders where id=a.event_ticket_order_id for update;
 if o.event_id is distinct from e.id then raise exception 'EVENT_WEBHOOK_REFERENCE_CONFLICT';end if;
 select c.stripe_account_id into account from kombax_payments.connected_accounts c where c.id=a.connected_account_id and c.subject_type=o.seller_subject_type and c.subject_id=o.seller_subject_id and c.charge_model='direct';
 if account is null or p_event->>'account' is distinct from account or a.actor_user_id is distinct from o.buyer_user_id or a.amount_minor is distinct from o.checkout_total_minor or a.amount_minor<=0
   or a.currency is distinct from o.currency or upper(a.currency)<>'EUR' or a.seller_amount_minor is distinct from o.amount_total_minor or a.buyer_service_fee_minor is distinct from o.buyer_service_fee_minor
   or o.amount_total_minor<>o.unit_amount_minor::bigint*o.quantity or o.checkout_total_minor<>o.amount_total_minor::bigint+o.buyer_service_fee_minor
   or a.stripe_checkout_session_id is null or a.stripe_checkout_expires_at is null or o.stripe_checkout_session_id is distinct from a.stripe_checkout_session_id or o.stripe_payment_intent_id is distinct from a.stripe_payment_intent_id
   then raise exception 'EVENT_WEBHOOK_ACCOUNT_OR_AMOUNT_MISMATCH';end if;
 if ev is null or ev !~ '^evt_[A-Za-z0-9_]+$' or jsonb_typeof(p_event->'livemode') is distinct from 'boolean' or a.stripe_livemode is null or p_configured_mode is null then raise exception 'EVENT_WEBHOOK_MODE_UNBOUND';end if;
 mode:=(p_event->>'livemode')::boolean;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ev,0));
 if mode is distinct from a.stripe_livemode or mode is distinct from p_configured_mode or (obj ? 'livemode' and (jsonb_typeof(obj->'livemode') is distinct from 'boolean' or obj->>'livemode' is distinct from mode::text)) then raise exception 'EVENT_WEBHOOK_MODE_MISMATCH';end if;
 if (meta is not null and mid is distinct from a.id) or coalesce(obj#>>'{metadata,terminal_sale_id}','')<>'' or (obj#>>'{metadata,kind}' is not null and obj#>>'{metadata,kind}'<>'event_ticket') then raise exception 'EVENT_WEBHOOK_METADATA_MISMATCH';end if;
 if lower(coalesce(obj->>'currency',''))<>lower(a.currency) then raise exception 'EVENT_WEBHOOK_CURRENCY_MISMATCH';end if;
 if t like 'checkout.session.%' then
   if cs is distinct from a.stripe_checkout_session_id or (a.stripe_payment_intent_id is not null and pi is not null and pi<>a.stripe_payment_intent_id)
       or obj->>'amount_total' is distinct from a.amount_minor::text or obj->>'expires_at' is distinct from a.stripe_checkout_expires_at::text or
       obj->>'mode' is distinct from 'payment' or obj#>>'{metadata,attempt_id}' is distinct from a.id::text or obj#>>'{metadata,kind}' is distinct from 'event_ticket' or
       nullif(obj#>>'{metadata,ticket_category_id}','') is distinct from o.ticket_category_id::text or obj->>'livemode' is distinct from mode::text then raise exception 'EVENT_WEBHOOK_SESSION_MISMATCH';end if;
   if t in('checkout.session.completed','checkout.session.async_payment_succeeded') and obj->>'payment_status'='paid' then
      if obj->>'status' is distinct from 'complete' or coalesce(pi,'') !~ '^pi_[A-Za-z0-9_]+$' then raise exception 'EVENT_WEBHOOK_PAYMENT_NOT_FINAL';end if;
      confirmed:=true;
   elsif t='checkout.session.async_payment_succeeded' then raise exception 'EVENT_WEBHOOK_PAYMENT_NOT_FINAL';
   elsif t in('checkout.session.completed','checkout.session.async_payment_failed') and (obj->>'status' is distinct from 'complete' or obj->>'payment_status' is distinct from 'unpaid' or coalesce(pi,'') !~ '^pi_[A-Za-z0-9_]+$') then raise exception 'EVENT_WEBHOOK_UNPAID_STATE_MISMATCH';
   elsif t='checkout.session.expired' and (obj->>'status' is distinct from 'expired' or obj->>'payment_status' is distinct from 'unpaid') then raise exception 'EVENT_WEBHOOK_EXPIRY_MISMATCH';end if;
 elsif t like 'payment_intent.%' then
   if a.stripe_payment_intent_id is null or pi is distinct from a.stripe_payment_intent_id or obj->>'amount' is distinct from a.amount_minor::text or obj->>'livemode' is distinct from mode::text or nullif(obj#>>'{metadata,ticket_category_id}','') is distinct from o.ticket_category_id::text then raise exception 'EVENT_WEBHOOK_INTENT_NOT_ATTACHED_OR_MISMATCH';end if;
   if t='payment_intent.succeeded' then
     if obj->>'status' is distinct from 'succeeded' or obj->>'amount_received' is distinct from a.amount_minor::text then raise exception 'EVENT_WEBHOOK_PAYMENT_NOT_FINAL';end if;
     confirmed:=true;
   end if;
 elsif t='charge.refunded' then
   if a.status not in('succeeded','refunded','disputed') then raise exception 'EVENT_WEBHOOK_REVERSAL_BEFORE_SETTLEMENT';end if;
   if a.stripe_payment_intent_id is null or pi is distinct from a.stripe_payment_intent_id or coalesce(obj->>'amount_refunded','') !~ '^[0-9]{1,9}$' or obj->>'amount' is distinct from a.amount_minor::text then raise exception 'EVENT_WEBHOOK_REFUND_MISMATCH';end if;
   if (obj->>'amount_refunded')::bigint<1 or (obj->>'amount_refunded')::bigint>a.amount_minor then raise exception 'EVENT_WEBHOOK_REFUND_AMOUNT_MISMATCH';end if;
 elsif t like 'refund.%' then
   if a.status not in('succeeded','refunded','disputed') then raise exception 'EVENT_WEBHOOK_REVERSAL_BEFORE_SETTLEMENT';end if;
   if linked_refund.id is not null then select * into strict linked_refund from kombax_payments.commerce_refunds_r65 where id=linked_refund.id for update;end if;
   if coalesce(refundid,'') !~ '^re_[A-Za-z0-9_]+$' or linked_refund.id is null or linked_refund.scope<>'event' or lower(linked_refund.currency) is distinct from lower(a.currency) or linked_refund.amount_requested_minor<1 or linked_refund.amount_requested_minor>a.amount_minor or linked_refund.event_ticket_order_id is distinct from o.id or linked_refund.connected_account_id is distinct from a.connected_account_id or linked_refund.stripe_account_id is distinct from account or linked_refund.stripe_payment_intent_id is distinct from a.stripe_payment_intent_id or pi is distinct from a.stripe_payment_intent_id or (refmeta is not null and rid is distinct from linked_refund.id) or (linked_refund.stripe_refund_id is not null and refundid is distinct from linked_refund.stripe_refund_id) or obj->>'amount' is distinct from linked_refund.amount_requested_minor::text or coalesce(obj->>'status','') not in('succeeded','pending','failed','canceled','requires_action') then raise exception 'EVENT_WEBHOOK_REFUND_MISMATCH';end if;
 elsif t='charge.dispute.created' then
   if a.status not in('succeeded','refunded','disputed') or a.stripe_payment_intent_id is null or pi is distinct from a.stripe_payment_intent_id or coalesce(obj->>'amount','') !~ '^[0-9]{1,9}$' then raise exception 'EVENT_WEBHOOK_DISPUTE_MISMATCH';end if;
   if (obj->>'amount')::bigint<1 or (obj->>'amount')::bigint>a.amount_minor then raise exception 'EVENT_WEBHOOK_DISPUTE_MISMATCH';end if;
 end if;
 select * into existing from kombax_payments.webhook_events z where z.stripe_event_id=ev;
 if found then
   if existing.stripe_account_id is distinct from account or existing.event_type is distinct from t or existing.livemode is distinct from mode or existing.payload is distinct from p_event or existing.status not in('processed','ignored') then raise exception 'EVENT_WEBHOOK_EVENT_CONFLICT';end if;
   return jsonb_build_object('ok',true,'duplicate',true,'event_id',ev);
 end if;

 if confirmed then
   if a.status in('refunded','disputed') or o.status in('refunded','disputed') then stored_status:='ignored';out:=jsonb_build_object('ok',true,'events','already_reversed');
   elsif a.status='succeeded' and o.status='paid' then stored_status:='processed';out:=jsonb_build_object('ok',true,'events','already_confirmed');
   elsif o.status not in('pending_payment','payment_failed') or a.status in('succeeded','cancelled') or e.estado in('borrador','cancelado','finalizado') or e.ticket_capacity is null then raise exception 'EVENT_PAYMENT_MANUAL_RECONCILIATION_REQUIRED';
   else
     -- Late/asynchronous confirmations must not oversell released reservations.
     select coalesce(sum(x.quantity),0) into reserved from kombax_payments.event_ticket_orders x where x.event_id=o.event_id and x.id<>o.id and (x.status='paid' or (x.status='pending_payment' and x.expires_at>now()));
     if reserved+o.quantity>e.ticket_capacity then raise exception 'EVENT_PAYMENT_CAPACITY_REVIEW_REQUIRED';end if;
     if o.ticket_category_id is not null then
       select * into cat from public.kombax_event_ticket_categories_r265 where id=o.ticket_category_id and event_id=o.event_id for update;
       if not found or cat.capacity is null then raise exception 'EVENT_PAYMENT_CAPACITY_REVIEW_REQUIRED';end if;
       select coalesce(sum(x.quantity),0) into reserved from kombax_payments.event_ticket_orders x where x.event_id=o.event_id and x.ticket_category_id=o.ticket_category_id and x.id<>o.id and (x.status='paid' or (x.status='pending_payment' and x.expires_at>now()));
       if reserved+o.quantity>cat.capacity then raise exception 'EVENT_PAYMENT_CAPACITY_REVIEW_REQUIRED';end if;
     end if;
     -- Legacy R260 recognises completed but not async_success. Normalize inside
     -- the same transaction, then restore exact signed evidence in webhook_events.
     forwarded:=case when t='checkout.session.async_payment_succeeded' then jsonb_set(p_event,'{type}','"checkout.session.completed"'::jsonb) else p_event end;
     out:=public.app_stripe_event_apply_v267(forwarded);
     if not exists(select 1 from kombax_payments.payment_attempts x join kombax_payments.event_ticket_orders y on y.id=x.event_ticket_order_id where x.id=a.id and x.status='succeeded' and y.status='paid' and y.paid_at is not null and x.stripe_payment_intent_id=pi and y.stripe_payment_intent_id=pi) then raise exception 'EVENT_WEBHOOK_SETTLEMENT_NOT_APPLIED';end if;
     select count(*) into expected_tickets from kombax_payments.event_tickets x where x.order_id=o.id and x.event_id=o.event_id and x.holder_user_id=o.buyer_user_id and x.status='active' and x.ticket_token is not null and x.ticket_index between 1 and o.quantity;
     if expected_tickets<>o.quantity or (select count(*) from kombax_payments.event_tickets x where x.order_id=o.id)<>o.quantity then raise exception 'EVENT_WEBHOOK_TICKETS_NOT_APPLIED';end if;
     stored_status:='processed';
   end if;
 elsif t='checkout.session.completed' then
   if a.status in('succeeded','refunded','disputed','cancelled') or o.status<>'pending_payment' then stored_status:='ignored';out:=jsonb_build_object('ok',true,'events','already_final');
   elsif o.expires_at<=now() then raise exception 'EVENT_ASYNC_RESERVATION_REVIEW_REQUIRED';
   else
     -- Complete but unpaid: no legacy call, no notification, no ticket/QR.
     -- Keep the exact pending reservation for async settlement, at most seven days
     -- and never beyond the event's start. Later settlement rechecks capacity.
     new_expiry:=greatest(o.expires_at,least(now()+interval '7 days',coalesce(e.fecha_inicio,now()+interval '7 days')));
     update kombax_payments.payment_attempts set status='processing',stripe_payment_intent_id=pi,updated_at=now() where id=a.id;
     update kombax_payments.event_ticket_orders set status='pending_payment',stripe_payment_intent_id=pi,expires_at=new_expiry,updated_at=now() where id=o.id;
     stored_status:='processed';out:=jsonb_build_object('ok',true,'events','awaiting_payment');
   end if;
 elsif t in('checkout.session.async_payment_failed','checkout.session.expired','payment_intent.payment_failed','payment_intent.canceled') then
   if a.status in('succeeded','refunded','disputed','cancelled') or o.status in('paid','refunded','disputed','cancelled') then stored_status:='ignored';out:=jsonb_build_object('ok',true,'events','already_final');
   else
     update kombax_payments.payment_attempts set status=case when t in('checkout.session.expired','payment_intent.canceled') then 'cancelled' else 'failed' end,
       stripe_payment_intent_id=coalesce(a.stripe_payment_intent_id,pi),failure_code=upper(replace(t,'.','_')),updated_at=now() where id=a.id;
     update kombax_payments.event_ticket_orders set status=case when t in('checkout.session.expired','payment_intent.canceled') then 'cancelled' else 'payment_failed' end,
       stripe_payment_intent_id=coalesce(o.stripe_payment_intent_id,pi),updated_at=now() where id=o.id;
     stored_status:='processed';out:=jsonb_build_object('ok',true,'events','payment_not_completed');
   end if;
 elsif t='payment_intent.processing' then
   stored_status:='ignored';out:=jsonb_build_object('ok',true,'events','awaiting_payment');
 elsif t='charge.refunded' then
   select coalesce(sum(r.amount_succeeded_minor),0) into refunded from kombax_payments.commerce_refunds_r65 r where r.event_ticket_order_id=o.id and r.status='succeeded' and r.connected_account_id=a.connected_account_id and r.stripe_payment_intent_id=pi and r.currency=a.currency;
   if refunded>=(obj->>'amount_refunded')::bigint then stored_status:='processed';out:=jsonb_build_object('ok',true,'events','refund_already_reconciled');
   elsif (obj->>'amount_refunded')::bigint<a.amount_minor then
     -- No allocation exists for refunds issued externally; do not guess which ticket.
     update kombax_payments.event_ticket_orders set refund_state='manual_review',refund_reason='Reembolso externo parcial: conciliación de entradas requerida',updated_at=now() where id=o.id;
     stored_status:='processed';out:=jsonb_build_object('ok',true,'events','manual_refund_review');
   else
     out:=public.app_stripe_event_apply_v267(p_event);
     if not exists(select 1 from kombax_payments.event_ticket_orders x where x.id=o.id and x.status='refunded') or exists(select 1 from kombax_payments.event_tickets x where x.order_id=o.id and x.status='active') then raise exception 'EVENT_WEBHOOK_REFUND_NOT_APPLIED';end if;
     stored_status:='processed';end if;
 elsif t='charge.dispute.created' then
   out:=public.app_stripe_event_apply_v267(p_event);
   if not exists(select 1 from kombax_payments.event_ticket_orders x where x.id=o.id and x.status='disputed') then raise exception 'EVENT_WEBHOOK_DISPUTE_NOT_APPLIED';end if;
   -- Disputed tickets cannot admit entry. Keep used ticket history intact.
   update kombax_payments.event_tickets set status='void',updated_at=now() where order_id=o.id and status='active';
   stored_status:='processed';
 else
   -- Exact prepared refund row (and original order/PI/account) only.
   forwarded:=case when t like 'refund.%' and obj->>'status'='canceled' then jsonb_set(p_event,'{type}','"refund.failed"'::jsonb) else p_event end;
   out:=public.app_stripe_event_apply_v267(forwarded);stored_status:='processed';
 end if;
 insert into kombax_payments.webhook_events(stripe_event_id,event_type,stripe_account_id,livemode,api_version,payload,status,processed_at)
 values(ev,t,account,mode,p_event->>'api_version',p_event,stored_status,now())
 on conflict(stripe_event_id) do update set event_type=excluded.event_type,payload=excluded.payload,status=excluded.status,processed_at=excluded.processed_at
 where kombax_payments.webhook_events.stripe_account_id=account and kombax_payments.webhook_events.livemode=mode;
 if not found then raise exception 'EVENT_WEBHOOK_EVENT_CONFLICT';end if;
 return coalesce(out,jsonb_build_object('ok',true));
end $$;
revoke all on function public.app_kx_event_bind_attempt_mode_v1(uuid,uuid,uuid,uuid,integer,text,boolean),public.app_kx_event_attach_attempt_v1(uuid,uuid,text,boolean,text,text,bigint),public.app_kx_event_validate_refund_mode_v1(uuid,uuid,uuid,text,text,integer,text,boolean),public.app_kx_event_ticket_guarded_apply_v2(jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_bind_attempt_mode_v1(uuid,uuid,uuid,uuid,integer,text,boolean),public.app_kx_event_attach_attempt_v1(uuid,uuid,text,boolean,text,text,bigint),public.app_kx_event_validate_refund_mode_v1(uuid,uuid,uuid,text,text,integer,text,boolean),public.app_kx_event_ticket_guarded_apply_v2(jsonb,boolean) to service_role;
commit;
