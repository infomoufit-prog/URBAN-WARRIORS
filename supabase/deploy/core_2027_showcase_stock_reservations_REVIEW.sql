-- REVIEW ONLY. Additive private stock holds. Apply after Showcase reconciliation/document migrations and before new Edge functions.
-- Logical holds do not decrement stock; the established paid transition decrements once.
begin;
create table if not exists kombax_payments.showcase_stock_holds_v1(
 id uuid primary key default gen_random_uuid(),attempt_id uuid not null unique references kombax_payments.payment_attempts(id) on delete restrict,
 order_id uuid not null unique references kombax_payments.showcase_orders(id) on delete restrict,provider_id uuid not null,actor_id uuid not null,
 state text not null default 'held' check(state in('held','consumed','released')),created_at timestamptz not null default now(),expires_at timestamptz not null,
 provider_started_at timestamptz,finished_at timestamptz,release_reason text,
 check((state='held' and finished_at is null) or (state<>'held' and finished_at is not null))
);
create table if not exists kombax_payments.showcase_stock_hold_items_v1(
 id uuid primary key default gen_random_uuid(),hold_id uuid not null references kombax_payments.showcase_stock_holds_v1(id) on delete restrict,
 product_id uuid not null,variant_key jsonb not null,variant_hash text not null,quantity integer not null check(quantity between 1 and 5000),
 tracked_variant boolean not null,tracked_product boolean not null,unique(hold_id,product_id,variant_hash)
);
create index if not exists idx_kx_showcase_hold_product_v1 on kombax_payments.showcase_stock_hold_items_v1(product_id,hold_id);
alter table kombax_payments.showcase_stock_holds_v1 enable row level security;
alter table kombax_payments.showcase_stock_hold_items_v1 enable row level security;
revoke all on kombax_payments.showcase_stock_holds_v1,kombax_payments.showcase_stock_hold_items_v1 from public,anon,authenticated,service_role;
-- Unknown stock on a physical product is not proof of available units. Digital/no-inventory is explicit and may be unlimited.
create or replace function public.app_kx_showcase_reserve_stock_v1(p_attempt_id uuid,p_actor_id uuid,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a kombax_payments.payment_attempts;o kombax_payments.showcase_orders;h kombax_payments.showcase_stock_holds_v1;
 product public.kombax_showcase_elementos;line record;qty bigint;reserved bigint;variant_count integer;variant_item jsonb;variant_stock bigint;
 item_count integer;product_count integer:=0;expected_products integer;line_total bigint;ts timestamptz:=clock_timestamp();
begin
 select * into a from kombax_payments.payment_attempts where id=p_attempt_id and kind='showcase_order' and actor_user_id=p_actor_id for update;
 if not found or p_actor_id is null or a.stripe_livemode is null then raise exception 'SHOWCASE_STOCK_ATTEMPT_REQUIRED';end if;
 select * into o from kombax_payments.showcase_orders where id=a.order_id and buyer_user_id=p_actor_id for update;
 if not found or o.status<>'received' or a.status in('succeeded','refunded','disputed','cancelled') or a.amount_minor is distinct from o.amount_total_minor or upper(a.currency)<>'EUR' or lower(a.currency) is distinct from lower(o.currency) or not exists(select 1 from kombax_payments.connected_accounts c where c.id=a.connected_account_id and c.subject_type='showcase_provider' and c.subject_id=o.seller_provider_id and c.status='active' and c.charges_enabled and c.payouts_enabled and c.configuration_compatible and c.charge_model='direct') then raise exception 'SHOWCASE_STOCK_ATTEMPT_MISMATCH';end if;
 -- Reused request IDs must still represent the identical canonical cart. Stock is
 -- intentionally removed from variant identity, because its count can change.
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then raise exception 'SHOWCASE_STOCK_REQUEST_INVALID';end if;
 if exists(select 1 from jsonb_array_elements(p_items) x(value) where coalesce(x.value->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(x.value->>'quantity','') !~ '^[1-9][0-9]{0,2}$' or (x.value ? 'variant' and jsonb_typeof(x.value->'variant') not in('object','null'))) then raise exception 'SHOWCASE_STOCK_REQUEST_INVALID';end if;
 if exists(select 1 from jsonb_array_elements(p_items) x(value) where (x.value->>'quantity')::integer>100) then raise exception 'SHOWCASE_STOCK_REQUEST_INVALID';end if;
 if exists((select (x.value->>'product_id')::uuid,case when x.value->'variant' is null or x.value->'variant'='null'::jsonb then '{}'::jsonb else (x.value->'variant')-'stock' end,sum((x.value->>'quantity')::integer)::bigint from jsonb_array_elements(p_items) x(value) group by 1,2)
 except (select i.product_id,case when i.variant is null or i.variant='null'::jsonb then '{}'::jsonb else i.variant-'stock' end,sum(i.quantity)::bigint from kombax_payments.showcase_order_items i where i.order_id=o.id group by 1,2))
 or exists((select i.product_id,case when i.variant is null or i.variant='null'::jsonb then '{}'::jsonb else i.variant-'stock' end,sum(i.quantity)::bigint from kombax_payments.showcase_order_items i where i.order_id=o.id group by 1,2)
 except (select (x.value->>'product_id')::uuid,case when x.value->'variant' is null or x.value->'variant'='null'::jsonb then '{}'::jsonb else (x.value->'variant')-'stock' end,sum((x.value->>'quantity')::integer)::bigint from jsonb_array_elements(p_items) x(value) group by 1,2)) then raise exception 'SHOWCASE_STOCK_REQUEST_CHANGED';end if;
 select * into h from kombax_payments.showcase_stock_holds_v1 where attempt_id=a.id for update;
 if found then
   -- Never silently reserve again after cancellation/expiry, or infer exposure from missing session.
   if h.state<>'held' or h.expires_at<=ts or h.provider_id is distinct from o.seller_provider_id or h.actor_id is distinct from p_actor_id or h.order_id is distinct from o.id then raise exception 'SHOWCASE_STOCK_RESERVATION_REVIEW';end if;
   return jsonb_build_object('reservation_id',h.id,'reused',true);
 end if;
 if a.stripe_checkout_session_id is not null or a.stripe_payment_intent_id is not null then raise exception 'SHOWCASE_STOCK_LEGACY_REVIEW';end if;
 select count(*),count(distinct i.product_id),coalesce(sum(i.quantity::bigint*i.unit_amount_minor),0) into item_count,expected_products,line_total from kombax_payments.showcase_order_items i where i.order_id=o.id;
 if item_count<1 or item_count>50 or expected_products<1 or line_total<>o.amount_total_minor or exists(select 1 from kombax_payments.showcase_order_items i where i.order_id=o.id and (i.product_id is null or i.quantity<1 or i.quantity>5000 or i.unit_amount_minor<=0 or (i.variant is not null and jsonb_typeof(i.variant) not in('object','null')))) then raise exception 'SHOWCASE_STOCK_ORDER_LINES_INVALID';end if;
 insert into kombax_payments.showcase_stock_holds_v1(attempt_id,order_id,provider_id,actor_id,expires_at) values(a.id,o.id,o.seller_provider_id,p_actor_id,ts+interval '2 minutes') returning * into h;
 -- Same lock order for all cart products, update/delete guards and paid settlement.
 for product in select e.* from public.kombax_showcase_elementos e where e.id in(select i.product_id from kombax_payments.showcase_order_items i where i.order_id=o.id) order by e.id for update loop
   product_count:=product_count+1;
   if product.marca_id is distinct from o.seller_provider_id or product.estado<>'publicado' or not product.commerce_enabled then raise exception 'SHOWCASE_STOCK_PRODUCT_SCOPE';end if;
   select sum(i.quantity)::bigint into qty from kombax_payments.showcase_order_items i where i.order_id=o.id and i.product_id=product.id;
   select coalesce(sum(i.quantity),0) into reserved from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 r on r.id=i.hold_id where i.product_id=product.id and r.id<>h.id and r.state='held' and (r.provider_started_at is not null or r.expires_at>clock_timestamp());
   if qty<1 or qty>5000 or (product.stock is not null and product.stock<reserved+qty) then raise exception 'SHOWCASE_STOCK_UNAVAILABLE';end if;
   for line in select case when i.variant is null or i.variant='null'::jsonb then '{}'::jsonb else i.variant-'stock' end variant_key,sum(i.quantity)::bigint quantity from kombax_payments.showcase_order_items i where i.order_id=o.id and i.product_id=product.id group by 1 loop
      variant_stock:=null;
      if line.variant_key='{}'::jsonb then
        if jsonb_typeof(product.variantes)='array' and jsonb_array_length(product.variantes)>0 then raise exception 'SHOWCASE_STOCK_VARIANT_REQUIRED';end if;
      else
        select count(*), (jsonb_agg(v.value)->0) into variant_count,variant_item from jsonb_array_elements(case when jsonb_typeof(product.variantes)='array' then product.variantes else '[]'::jsonb end) v(value) where v.value-'stock'=line.variant_key;
        if variant_count<>1 then raise exception 'SHOWCASE_STOCK_VARIANT_AMBIGUOUS_OR_CHANGED';end if;
        if variant_item ? 'stock' then
          if coalesce(variant_item->>'stock','') !~ '^[0-9]{1,9}$' then raise exception 'SHOWCASE_STOCK_VARIANT_INVALID';end if;
          variant_stock:=(variant_item->>'stock')::bigint;
          select coalesce(sum(i.quantity),0) into reserved from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 r on r.id=i.hold_id where i.product_id=product.id and i.variant_key=line.variant_key and r.id<>h.id and r.state='held' and (r.provider_started_at is not null or r.expires_at>clock_timestamp());
          if variant_stock<reserved+line.quantity then raise exception 'SHOWCASE_STOCK_VARIANT_UNAVAILABLE';end if;
        end if;
      end if;
      if product.stock is null and variant_stock is null and product.fulfillment is distinct from 'digital' then raise exception 'SHOWCASE_STOCK_PHYSICAL_UNTRACKED';end if;
      insert into kombax_payments.showcase_stock_hold_items_v1(hold_id,product_id,variant_key,variant_hash,quantity,tracked_variant,tracked_product) values(h.id,product.id,line.variant_key,md5(line.variant_key::text),line.quantity,variant_stock is not null,product.stock is not null);
   end loop;
 end loop;
 if product_count<>expected_products then raise exception 'SHOWCASE_STOCK_PRODUCT_MISSING';end if;
 return jsonb_build_object('reservation_id',h.id,'reused',false);
end $$;
revoke all on function public.app_kx_showcase_reserve_stock_v1(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_showcase_reserve_stock_v1(uuid,uuid,jsonb) to service_role;

-- Before any provider request, atomically record exposure and fix Stripe's expiration.
-- After exposure, wall-clock alone NEVER frees stock: only signed final expiry/failure does.
create or replace function public.app_kx_showcase_begin_stock_checkout_v1(p_attempt_id uuid,p_actor_id uuid,p_reservation_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a kombax_payments.payment_attempts;h kombax_payments.showcase_stock_holds_v1;ts timestamptz:=clock_timestamp();
begin
 select * into a from kombax_payments.payment_attempts where id=p_attempt_id and kind='showcase_order' and actor_user_id=p_actor_id for update;
 if not found or p_actor_id is null or a.stripe_livemode is null then raise exception 'SHOWCASE_STOCK_ATTEMPT_REQUIRED';end if;
 select * into h from kombax_payments.showcase_stock_holds_v1 where id=p_reservation_id and attempt_id=a.id and actor_id=p_actor_id and order_id=a.order_id for update;
 if not found or h.state<>'held' or h.expires_at<=ts or a.status in('succeeded','refunded','cancelled','disputed') then raise exception 'SHOWCASE_STOCK_RESERVATION_REVIEW';end if;
 if h.provider_started_at is null then
   if a.stripe_checkout_session_id is not null or a.stripe_payment_intent_id is not null then raise exception 'SHOWCASE_STOCK_LEGACY_REVIEW';end if;
   update kombax_payments.showcase_stock_holds_v1 set provider_started_at=ts,expires_at=to_timestamp(floor(extract(epoch from ts+interval '45 minutes'))) where id=h.id returning * into h;
 end if;
 return jsonb_build_object('reservation_id',h.id,'expires_at',extract(epoch from h.expires_at)::bigint);
end $$;
revoke all on function public.app_kx_showcase_begin_stock_checkout_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_showcase_begin_stock_checkout_v1(uuid,uuid,uuid) to service_role;

-- Catalog writes cannot delete a held product, change its seller, or reduce physical/variant stock below all held amounts.
create or replace function kombax_payments.guard_showcase_stock_holds_v1() returns trigger language plpgsql security definer set search_path='' as $$
declare total_held bigint;tracked boolean;v record;variant_count integer;variant_item jsonb;
begin
 select coalesce(sum(i.quantity),0),coalesce(bool_or(i.tracked_product),false) into total_held,tracked from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 r on r.id=i.hold_id where i.product_id=old.id and r.state='held' and (r.provider_started_at is not null or r.expires_at>clock_timestamp());
 if total_held=0 then if tg_op='DELETE' then return old;else return new;end if;end if;
 if tg_op='DELETE' then raise exception 'SHOWCASE_STOCK_RESERVED';end if;
 if new.marca_id is distinct from old.marca_id or new.fulfillment is distinct from old.fulfillment or (tracked and new.stock is null) or (new.stock is not null and new.stock<total_held) then raise exception 'SHOWCASE_STOCK_RESERVED';end if;
 for v in select i.variant_key,sum(i.quantity)::bigint qty,bool_or(i.tracked_variant) tracked from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 r on r.id=i.hold_id where i.product_id=old.id and r.state='held' and (r.provider_started_at is not null or r.expires_at>clock_timestamp()) group by i.variant_key loop
   if v.variant_key='{}'::jsonb then
      if jsonb_typeof(new.variantes)='array' and jsonb_array_length(new.variantes)>0 then raise exception 'SHOWCASE_STOCK_VARIANT_RESERVED';end if;
   else
      select count(*),(jsonb_agg(x.value)->0) into variant_count,variant_item from jsonb_array_elements(case when jsonb_typeof(new.variantes)='array' then new.variantes else '[]'::jsonb end) x(value) where x.value-'stock'=v.variant_key;
      if variant_count<>1 or (v.tracked and not(variant_item?'stock')) then raise exception 'SHOWCASE_STOCK_VARIANT_RESERVED';end if;
      if variant_item?'stock' then
         if coalesce(variant_item->>'stock','') !~ '^[0-9]{1,9}$' then raise exception 'SHOWCASE_STOCK_VARIANT_RESERVED';end if;
         if (variant_item->>'stock')::bigint<v.qty then raise exception 'SHOWCASE_STOCK_VARIANT_RESERVED';end if;
      end if;
   end if;
 end loop;
 return new;
end $$;
revoke all on function kombax_payments.guard_showcase_stock_holds_v1() from public,anon,authenticated,service_role;
drop trigger if exists trg_showcase_stock_holds_guard_v1 on public.kombax_showcase_elementos;
create trigger trg_showcase_stock_holds_guard_v1 before update of stock,variantes,marca_id,fulfillment or delete on public.kombax_showcase_elementos for each row execute function kombax_payments.guard_showcase_stock_holds_v1();

-- Existing stock decrement compared full variant JSON including mutable stock. Use
-- identity without stock, aggregate each identical variant once, never clamp an
-- insufficient paid decrement to zero. Parent stock is still deducted by R260.
create or replace function kombax_payments.apply_showcase_variant_stock_r83(p_order_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_line record;v_variants jsonb;v_item jsonb;v_count integer;v_next jsonb;v_stock bigint;
begin
 for v_line in select i.product_id,i.variant-'stock' variant_key,sum(i.quantity)::bigint quantity from kombax_payments.showcase_order_items i where i.order_id=p_order_id and i.variant is not null and i.variant not in('{}'::jsonb,'null'::jsonb) group by i.product_id,i.variant-'stock' order by i.product_id,md5((i.variant-'stock')::text) loop
  select e.variantes into v_variants from public.kombax_showcase_elementos e where e.id=v_line.product_id for update;
  if not found or jsonb_typeof(v_variants) is distinct from 'array' then raise exception 'SHOWCASE_STOCK_VARIANT_CHANGED';end if;
  select count(*),(jsonb_agg(x.value)->0) into v_count,v_item from jsonb_array_elements(v_variants) x(value) where x.value-'stock'=v_line.variant_key;
  if v_count<>1 then raise exception 'SHOWCASE_STOCK_VARIANT_AMBIGUOUS_OR_CHANGED';end if;
  if v_item?'stock' then
   if coalesce(v_item->>'stock','') !~ '^[0-9]{1,9}$' then raise exception 'SHOWCASE_STOCK_VARIANT_INVALID';end if;
   v_stock:=(v_item->>'stock')::bigint;if v_stock<v_line.quantity then raise exception 'SHOWCASE_STOCK_VARIANT_UNAVAILABLE';end if;
   select jsonb_agg(case when x.value-'stock'=v_line.variant_key then jsonb_set(x.value,'{stock}',to_jsonb(v_stock-v_line.quantity),true) else x.value end order by x.ordinality) into v_next from jsonb_array_elements(v_variants) with ordinality x(value,ordinality);
   update public.kombax_showcase_elementos set variantes=v_next,actualizado_en=now() where id=v_line.product_id;
  end if;
 end loop;
end $$;
revoke all on function kombax_payments.apply_showcase_variant_stock_r83(uuid) from public,anon,authenticated,service_role;
grant execute on function kombax_payments.apply_showcase_variant_stock_r83(uuid) to service_role;

-- Keep the existing authenticated/amount/mode guard authoritative. This wrapper adds
-- transactional stock reservation lifecycle only to correlated Showcase payments.
create or replace function public.app_kx_stripe_event_stock_guarded_apply_v2(p_event jsonb,p_configured_mode boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t text:=p_event->>'type';obj jsonb:=p_event#>'{data,object}';mid text:=obj#>>'{metadata,attempt_id}';hold_meta text:=obj#>>'{metadata,kx_stock_hold_id}';
 pi text;cs text;ids uuid[];matches integer;is_success boolean;is_release boolean;
 a kombax_payments.payment_attempts;o kombax_payments.showcase_orders;h kombax_payments.showcase_stock_holds_v1;
 product public.kombax_showcase_elementos;v record;variant_item jsonb;variant_count integer;qty bigint;held_qty bigint;tracked boolean;
 prod_count integer:=0;product_expected integer;expected_products jsonb:='[]';expected_variants jsonb:='[]';x jsonb;out jsonb;
begin
 is_success:=(t='payment_intent.succeeded' or (t in('checkout.session.completed','checkout.session.async_payment_succeeded') and obj->>'payment_status'='paid'));
 is_release:=t in('checkout.session.expired','checkout.session.async_payment_failed');
 -- Non-final payment events, refunds/disputes and other entities retain guard v1.
 if not coalesce(is_success,false) and not coalesce(is_release,false) then return public.app_kx_stripe_event_guarded_apply_v1(p_event,p_configured_mode);end if;
 pi:=case when t='payment_intent.succeeded' then obj->>'id' else obj->>'payment_intent' end;
 cs:=case when t like 'checkout.session.%' then obj->>'id' else null end;
 select coalesce(array_agg(p.id),'{}'::uuid[]),count(*) into ids,matches from kombax_payments.payment_attempts p where p.kind='showcase_order' and ((mid is not null and p.id::text=mid) or (pi is not null and p.stripe_payment_intent_id=pi) or (cs is not null and p.stripe_checkout_session_id=cs));
 if matches=0 then
   if hold_meta is not null then raise exception 'SHOWCASE_STOCK_RESERVATION_REVIEW';end if;
   return public.app_kx_stripe_event_guarded_apply_v1(p_event,p_configured_mode);
 end if;
 if matches<>1 then raise exception 'SHOWCASE_STOCK_REFERENCE_CONFLICT';end if;
 select * into strict a from kombax_payments.payment_attempts where id=ids[1] for update;
 select * into strict o from kombax_payments.showcase_orders where id=a.order_id for update;
 select * into h from kombax_payments.showcase_stock_holds_v1 where attempt_id=a.id for update;
 -- A previously settled order is never debited twice; legacy paid orders may lack a hold.
 if o.status in('payment_confirmed','preparing','shipped','delivered','refunded','incident') or a.status in('succeeded','refunded','disputed') then
  if h.id is not null and h.state<>'consumed' then raise exception 'SHOWCASE_STOCK_LEDGER_REVIEW';end if;
  return public.app_kx_stripe_event_guarded_apply_v1(p_event,p_configured_mode);
 end if;
 if h.id is null or h.order_id is distinct from o.id or h.provider_id is distinct from o.seller_provider_id or h.actor_id is distinct from a.actor_user_id or h.provider_started_at is null or hold_meta is distinct from h.id::text then raise exception 'SHOWCASE_STOCK_RESERVATION_REQUIRED';end if;
 if is_release then
   -- This call verifies exact Stripe account, session, mode, amount, and expiry/failure state.
   out:=public.app_kx_stripe_event_guarded_apply_v1(p_event,p_configured_mode);
   if h.state='held' then
    update kombax_payments.showcase_stock_holds_v1 set state='released',finished_at=clock_timestamp(),release_reason=t where id=h.id;
    update kombax_payments.payment_attempts set status=case when t='checkout.session.expired' then 'cancelled' else 'failed' end,updated_at=now() where id=a.id and status not in('succeeded','refunded','disputed');
    update kombax_payments.showcase_orders set status='cancelled',updated_at=now() where id=o.id and status='received';
    if found then insert into kombax_payments.showcase_order_history(order_id,from_status,to_status,source,detail) values(o.id,'received','cancelled','stripe',jsonb_build_object('event_id',p_event->>'id','reason',t));end if;
   end if;
   return out;
 end if;
 -- After a signed expiry/failure release, a late payment is a financial review,
 -- never an opportunity to steal stock from the subsequent buyer.
 if h.state<>'held' or o.status<>'received' then raise exception 'SHOWCASE_STOCK_RELEASED_PAYMENT_REVIEW';end if;
 -- Exact order quantities and stable variant keys must match the hold's immutable lines.
 if exists((select i.product_id,case when i.variant is null or i.variant='null'::jsonb then '{}'::jsonb else i.variant-'stock' end,sum(i.quantity)::bigint from kombax_payments.showcase_order_items i where i.order_id=o.id group by 1,2)
 except (select j.product_id,j.variant_key,j.quantity::bigint from kombax_payments.showcase_stock_hold_items_v1 j where j.hold_id=h.id))
 or exists((select j.product_id,j.variant_key,j.quantity::bigint from kombax_payments.showcase_stock_hold_items_v1 j where j.hold_id=h.id)
 except (select i.product_id,case when i.variant is null or i.variant='null'::jsonb then '{}'::jsonb else i.variant-'stock' end,sum(i.quantity)::bigint from kombax_payments.showcase_order_items i where i.order_id=o.id group by 1,2)) then raise exception 'SHOWCASE_STOCK_ORDER_CHANGED';end if;
 select count(distinct product_id) into product_expected from kombax_payments.showcase_stock_hold_items_v1 where hold_id=h.id;
 for product in select e.* from public.kombax_showcase_elementos e where e.id in(select j.product_id from kombax_payments.showcase_stock_hold_items_v1 j where j.hold_id=h.id) order by e.id for update loop
   prod_count:=prod_count+1;if product.marca_id is distinct from h.provider_id then raise exception 'SHOWCASE_STOCK_PRODUCT_SCOPE';end if;
   select sum(i.quantity),bool_or(i.tracked_product) into qty,tracked from kombax_payments.showcase_stock_hold_items_v1 i where i.hold_id=h.id and i.product_id=product.id;
   select coalesce(sum(i.quantity),0) into held_qty from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 r on r.id=i.hold_id where i.product_id=product.id and r.state='held' and (r.provider_started_at is not null or r.expires_at>clock_timestamp());
   if (tracked and product.stock is null) or (product.stock is not null and product.stock<held_qty) then raise exception 'SHOWCASE_STOCK_SETTLEMENT_UNAVAILABLE';end if;
   expected_products:=expected_products||jsonb_build_array(jsonb_build_object('product_id',product.id,'after',case when product.stock is not null then product.stock::bigint-qty end));
   for v in select i.variant_key,i.quantity,i.tracked_variant from kombax_payments.showcase_stock_hold_items_v1 i where i.hold_id=h.id and i.product_id=product.id and i.variant_key<>'{}'::jsonb loop
    select count(*),(jsonb_agg(y.value)->0) into variant_count,variant_item from jsonb_array_elements(case when jsonb_typeof(product.variantes)='array' then product.variantes else '[]'::jsonb end) y(value) where y.value-'stock'=v.variant_key;
    if variant_count<>1 or (v.tracked_variant and not(variant_item?'stock')) then raise exception 'SHOWCASE_STOCK_VARIANT_CHANGED';end if;
    if variant_item?'stock' then
      if coalesce(variant_item->>'stock','') !~ '^[0-9]{1,9}$' then raise exception 'SHOWCASE_STOCK_VARIANT_INVALID';end if;
      select coalesce(sum(i.quantity),0) into held_qty from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 r on r.id=i.hold_id where i.product_id=product.id and i.variant_key=v.variant_key and r.state='held' and (r.provider_started_at is not null or r.expires_at>clock_timestamp());
      if (variant_item->>'stock')::bigint<held_qty then raise exception 'SHOWCASE_STOCK_VARIANT_UNAVAILABLE';end if;
      expected_variants:=expected_variants||jsonb_build_array(jsonb_build_object('product_id',product.id,'variant_key',v.variant_key,'after',(variant_item->>'stock')::bigint-v.quantity));
    end if;
   end loop;
 end loop;
 if product_expected<1 or prod_count<>product_expected then raise exception 'SHOWCASE_STOCK_PRODUCT_MISSING';end if;
 -- Mark consumed BEFORE R260 decrements physical stock so the product write guard
 -- protects all *other* holds. Any error or invalid event rolls back consumption.
 update kombax_payments.showcase_stock_holds_v1 set state='consumed',finished_at=clock_timestamp() where id=h.id;
 out:=public.app_kx_stripe_event_guarded_apply_v1(p_event,p_configured_mode);
 if not exists(select 1 from kombax_payments.payment_attempts p join kombax_payments.showcase_orders s on s.id=p.order_id where p.id=a.id and p.status='succeeded' and s.status='payment_confirmed') then raise exception 'SHOWCASE_STOCK_SETTLEMENT_NOT_APPLIED';end if;
 for x in select value from jsonb_array_elements(expected_products) loop
  if not exists(select 1 from public.kombax_showcase_elementos e where e.id=(x->>'product_id')::uuid and e.stock::bigint is not distinct from (x->>'after')::bigint) then raise exception 'SHOWCASE_STOCK_DEBIT_MISMATCH';end if;
 end loop;
 for x in select value from jsonb_array_elements(expected_variants) loop
  if not exists(select 1 from public.kombax_showcase_elementos e cross join lateral jsonb_array_elements(e.variantes) y(value) where e.id=(x->>'product_id')::uuid and y.value-'stock'=x->'variant_key' and y.value->>'stock'=x->>'after') then raise exception 'SHOWCASE_STOCK_VARIANT_DEBIT_MISMATCH';end if;
 end loop;
 return out;
end $$;
revoke all on function public.app_kx_stripe_event_stock_guarded_apply_v2(jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_stripe_event_stock_guarded_apply_v2(jsonb,boolean) to service_role;
commit;
