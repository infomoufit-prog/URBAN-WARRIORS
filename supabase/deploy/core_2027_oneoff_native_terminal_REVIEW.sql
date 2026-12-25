-- Additive, isolated native card-present contract; must follow oneoff collection + checkout V2.
-- No R81/R282 sale or cuota rows: same operation, one authoritative receipt/ledger.
begin;
create table kx_collection_private.native_attempts(
 id uuid primary key default gen_random_uuid(), operation_id uuid not null references kx_collection_private.operations(id),
 connected_account_id uuid not null references kombax_payments.connected_accounts(id), stripe_account_id text not null,
 stripe_location_id text not null check(stripe_location_id~'^tml_[A-Za-z0-9_]+$'), created_by uuid not null, channel text not null check(channel in('tap_to_pay_android','tap_to_pay_ios')),
 amount_minor int not null check(amount_minor between 50 and 10000000), livemode bool not null,
 state text not null default 'creating' check(state in('creating','attached','processing','payment_failed','cancelled','paid','review')),
 payment_intent_id text unique,created_at timestamptz not null default now());
create unique index on kx_collection_private.native_attempts(operation_id) where state<>'cancelled';
create table kx_collection_private.native_events(event_id text primary key,attempt_id uuid not null references kx_collection_private.native_attempts(id),kind text not null,received_at timestamptz not null default now());
alter table kx_collection_private.native_attempts enable row level security;
alter table kx_collection_private.native_events enable row level security;
revoke all on kx_collection_private.native_attempts,kx_collection_private.native_events from public,anon,authenticated;
-- All checkout and native contenders serialize on the same collection operation. No money or external calls in SQL.
create function kx_collection_private.prevent_checkout_during_native() returns trigger language plpgsql set search_path='' as $$begin
 perform 1 from kx_collection_private.operations where id=new.operation_id for update;
 if exists(select 1 from kx_collection_private.native_attempts where operation_id=new.operation_id and state<>'cancelled') then raise exception 'NATIVE_PAYMENT_IN_PROGRESS';end if;
 return new;
end$$;
create trigger oneoff_checkout_exclusive before insert on kx_collection_private.card_attempts for each row execute function kx_collection_private.prevent_checkout_during_native();
create function public.app_kx_collection_native_prepare_internal_v1(p_actor uuid,p_club uuid,p_id uuid,p_livemode boolean,p_channel text,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$declare v kx_collection_private.operations;n kx_collection_private.native_attempts;c kombax_payments.connected_accounts;ctx jsonb;begin
 if p_confirm is distinct from true or p_livemode is null or p_channel is null or p_channel not in('tap_to_pay_android','tap_to_pay_ios') or not kx_collection_private.can_manage(p_club,p_actor) then raise exception 'NOT_AUTHORIZED';end if;
 select * into v from kx_collection_private.operations where id=p_id and club_id=p_club for update;
 if not found or v.method<>'card' or v.state<>'pending' or v.provider_review or v.amount_minor<50 or v.available_on>kx_collection_private.today() or (v.provider_livemode is not null and v.provider_livemode is distinct from p_livemode) then raise exception 'INVALID_OPERATION';end if;
 if exists(select 1 from kx_collection_private.card_attempts where operation_id=v.id and state not in('expired','failed')) then raise exception 'CHECKOUT_PAYMENT_IN_PROGRESS';end if;
 select * into c from kombax_payments.connected_accounts where subject_type='club' and subject_id=p_club and club_id=p_club and status='active' and details_submitted and charges_enabled and payouts_enabled and configuration_compatible for share;if not found then raise exception 'CONNECTED_ACCOUNT_NOT_READY';end if;
 perform public.app_stripe_payment_method_gate_internal_r80(c.stripe_account_id,'card','club_oneoff_native');
 ctx:=public.app_stripe_terminal_context_internal_r81(p_actor,'club',p_club,true);
 if ctx->>'connected_account_id' is distinct from c.id::text or ctx->>'stripe_account_id' is distinct from c.stripe_account_id or coalesce(ctx->>'stripe_location_id','')!~'^tml_[A-Za-z0-9_]+$' or ctx->'tap_to_pay_enabled' is distinct from 'true'::jsonb then raise exception 'TERMINAL_NOT_READY';end if;
 select * into n from kx_collection_private.native_attempts where operation_id=v.id and state<>'cancelled' for update;
 if found then
  if n.state<>'creating' or n.created_by<>p_actor or n.channel<>p_channel or n.connected_account_id<>c.id or n.stripe_account_id<>c.stripe_account_id or n.stripe_location_id<>ctx->>'stripe_location_id' or n.amount_minor<>v.amount_minor or n.livemode is distinct from p_livemode or n.created_at<now()-interval '23 hours' then raise exception 'NATIVE_RECONCILIATION_REQUIRED';end if;
 else insert into kx_collection_private.native_attempts(operation_id,connected_account_id,stripe_account_id,stripe_location_id,created_by,channel,amount_minor,livemode) values(v.id,c.id,c.stripe_account_id,ctx->>'stripe_location_id',p_actor,p_channel,v.amount_minor,p_livemode) returning * into n;end if;
 update kx_collection_private.operations set provider_livemode=p_livemode where id=v.id;
 return jsonb_build_object('attempt_id',n.id,'operation_id',v.id,'amount_minor',n.amount_minor,'concept',v.concept,'stripe_account_id',n.stripe_account_id,'stripe_location_id',n.stripe_location_id,'livemode',n.livemode,'channel',n.channel);
end$$;
create function public.app_kx_collection_native_attach_internal_v1(p_attempt uuid,p_account text,p_pi text,p_amount int,p_currency text,p_livemode boolean) returns void language plpgsql security definer set search_path='' as $$declare n kx_collection_private.native_attempts;v kx_collection_private.operations;begin
 select * into v from kx_collection_private.operations where id=(select operation_id from kx_collection_private.native_attempts where id=p_attempt) for update;select * into n from kx_collection_private.native_attempts where id=p_attempt for update;
 if not found or v.state<>'pending' or v.provider_review or n.state not in('creating','attached') or n.amount_minor is distinct from p_amount or p_currency is distinct from 'eur' or n.stripe_account_id is distinct from p_account or n.livemode is distinct from p_livemode or coalesce(p_pi,'')!~'^pi_[A-Za-z0-9_]+$' or (n.payment_intent_id is not null and n.payment_intent_id is distinct from p_pi) then raise exception 'INVALID_NATIVE_INTENT';end if;
 update kx_collection_private.native_attempts set payment_intent_id=p_pi,state='attached' where id=n.id;
end$$;
create function public.app_kx_collection_native_event_internal_v1(p_event jsonb,p_configured_mode boolean) returns jsonb language plpgsql security definer set search_path='' as $$declare n kx_collection_private.native_attempts;v kx_collection_private.operations;ev kx_collection_private.native_events;o jsonb:=p_event#>'{data,object}';kind text:=p_event->>'type';eid text:=p_event->>'id';attempt text;pi text;begin
 if kind in('payment_intent.succeeded','payment_intent.processing','payment_intent.payment_failed','payment_intent.canceled') then
  pi:=o->>'id';attempt:=o#>>'{metadata,kx_oneoff_native_attempt}';
  if attempt is null then select * into n from kx_collection_private.native_attempts where payment_intent_id=pi;elsif attempt~'^[0-9a-fA-F-]{36}$' then select * into n from kx_collection_private.native_attempts where id=attempt::uuid;if not found then raise exception 'UNKNOWN_NATIVE_ATTEMPT';end if;else raise exception 'INVALID_METADATA';end if;
 elsif kind in('charge.refunded','charge.dispute.created') then
  pi:=o->>'payment_intent';select * into n from kx_collection_private.native_attempts where payment_intent_id=pi;
  if not found and o#>>'{metadata,kx_oneoff_native_attempt}' is not null then raise exception 'NATIVE_REVIEW_RETRY';end if;
 else return jsonb_build_object('handled',false);end if;
 if n.id is null then return jsonb_build_object('handled',false);end if;
 select * into v from kx_collection_private.operations where id=n.operation_id for update;select * into n from kx_collection_private.native_attempts where id=n.id for update;
 if coalesce(eid,'')!~'^evt_[A-Za-z0-9_]+$' or n.livemode is distinct from p_configured_mode or p_event->'livemode' is distinct from to_jsonb(n.livemode) or p_event->>'account' is distinct from n.stripe_account_id or pi is null or pi is distinct from n.payment_intent_id then raise exception 'NATIVE_EVENT_MISMATCH';end if;
 select * into ev from kx_collection_private.native_events where event_id=eid;if found then if ev.attempt_id<>n.id or ev.kind<>kind then raise exception 'EVENT_CONFLICT';end if;return jsonb_build_object('handled',true,'duplicate',true);end if;
 if kind in('charge.refunded','charge.dispute.created') then
  if n.state not in('paid','review') or v.state<>'paid' then raise exception 'NATIVE_REVIEW_RETRY';end if;
  update kx_collection_private.operations set provider_review=true where id=v.id returning * into v;update kx_collection_private.native_attempts set state='review' where id=n.id;perform kx_collection_private.record_event(v,'provider_review',null);
 else
  if o#>>'{metadata,kx_oneoff_native_attempt}' is distinct from n.id::text or o#>>'{metadata,kx_collection_operation}' is distinct from v.id::text or o->>'amount' is distinct from n.amount_minor::text or o->>'currency' is distinct from 'eur' or o->'livemode' is distinct from to_jsonb(n.livemode) or o->'payment_method_types' is distinct from '["card_present"]'::jsonb then raise exception 'NATIVE_INTENT_MISMATCH';end if;
  if kind='payment_intent.succeeded' then
   if o->>'status' is distinct from 'succeeded' or o->>'amount_received' is distinct from n.amount_minor::text then raise exception 'NATIVE_AMOUNT_MISMATCH';end if;
   if n.state in('paid','review') and v.state='paid' then null;
   elsif v.state<>'pending' or v.provider_review or n.state not in('attached','processing','payment_failed') then raise exception 'NATIVE_RECONCILIATION_REQUIRED';
   else update kx_collection_private.native_attempts set state='paid' where id=n.id;update kx_collection_private.operations set state='paid',settled_at=now(),settled_by=n.created_by where id=v.id returning * into v;perform kx_collection_private.record_event(v,'paid',null);perform kx_collection_private.notice(v,'paid');if v.receipt_mode='auto' then v:=kx_collection_private.issue_receipt(v);end if;end if;
  elsif n.state in('paid','review','cancelled') then null; -- stale transition; never undo an observed successful payment
  elsif kind='payment_intent.canceled' and o->>'status'='canceled' then update kx_collection_private.native_attempts set state='cancelled' where id=n.id;
  elsif kind='payment_intent.processing' and o->>'status'='processing' then update kx_collection_private.native_attempts set state='processing' where id=n.id;
  elsif kind='payment_intent.payment_failed' and o->>'status'='requires_payment_method' then update kx_collection_private.native_attempts set state='payment_failed' where id=n.id;perform kx_collection_private.notice(v,'payment_failed'); -- PI can still be recovered; do not permit alternative payment
  else raise exception 'INVALID_NATIVE_STATUS';end if;
 end if;
 insert into kx_collection_private.native_events(event_id,attempt_id,kind) values(eid,n.id,kind);return jsonb_build_object('handled',true);
end$$;
revoke all on function kx_collection_private.prevent_checkout_during_native() from public,anon,authenticated;
revoke all on function public.app_kx_collection_native_prepare_internal_v1(uuid,uuid,uuid,boolean,text,boolean),public.app_kx_collection_native_attach_internal_v1(uuid,text,text,int,text,boolean),public.app_kx_collection_native_event_internal_v1(jsonb,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_collection_native_prepare_internal_v1(uuid,uuid,uuid,boolean,text,boolean),public.app_kx_collection_native_attach_internal_v1(uuid,text,text,int,text,boolean),public.app_kx_collection_native_event_internal_v1(jsonb,boolean) to service_role;
commit;
