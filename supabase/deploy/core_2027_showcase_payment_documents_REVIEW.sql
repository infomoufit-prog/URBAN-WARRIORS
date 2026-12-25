-- REVIEW ONLY. No payment, tax invoice, notification, or data mutation.
-- Buyer and exact seller finance manager receive one canonical, derived payment
-- document. A repeat read keeps the same original payment date/reference and
-- recomputes refund state; it never creates another financial entry.
begin;
-- Snapshot only the canonical product's existing public KOMBAX image at order creation.
-- Never fetch arbitrary URLs or expose private storage. A missing image is optional.
alter table kombax_payments.showcase_order_items add column if not exists document_image_url text;
create or replace function kombax_payments.snapshot_showcase_document_image_v1() returns trigger
language plpgsql security definer set search_path='' as $$
declare image text; provider uuid;
begin
 select o.seller_provider_id,e.imagen_url into provider,image from kombax_payments.showcase_orders o
 join public.kombax_showcase_elementos e on e.id=new.product_id and e.marca_id=o.seller_provider_id
 where o.id=new.order_id;
 if not found then raise exception 'SHOWCASE_DOCUMENT_PRODUCT_SCOPE_MISMATCH'; end if;
 new.document_image_url:=case
 when image ~* '^/assets/[A-Za-z0-9][A-Za-z0-9._/-]*[.](png|jpe?g|webp|avif)$' and position('..' in image)=0 then image
 when image ~* ('^https://poggsobhtutbuagjiydc[.]supabase[.]co/storage/v1/object/public/kombax-public-media/[0-9a-f-]{36}/showcase/'||provider::text||'/[A-Za-z0-9_-]+[.](png|jpe?g|webp|avif)$') then image
 else null end;
 return new;
end $$;
revoke all on function kombax_payments.snapshot_showcase_document_image_v1() from public,anon,authenticated,service_role;
drop trigger if exists trg_showcase_document_image_v1 on kombax_payments.showcase_order_items;
create trigger trg_showcase_document_image_v1 before insert on kombax_payments.showcase_order_items for each row execute function kombax_payments.snapshot_showcase_document_image_v1();
-- Index private lookup keys so receipt reads do not scan all historical payments.
create index if not exists idx_kx_showcase_doc_attempt_order on kombax_payments.payment_attempts(order_id) where order_id is not null;
create index if not exists idx_kx_showcase_doc_history_order on kombax_payments.showcase_order_history(order_id,created_at);
create index if not exists idx_kx_showcase_doc_webhook_intent on kombax_payments.webhook_events(stripe_account_id,(payload#>>'{data,object,id}')) where status='processed' and event_type='payment_intent.succeeded';
create index if not exists idx_kx_showcase_doc_webhook_payment on kombax_payments.webhook_events(stripe_account_id,(payload#>>'{data,object,payment_intent}')) where status='processed' and event_type in('checkout.session.completed','checkout.session.async_payment_succeeded','charge.refunded');
create or replace function public.app_kx_showcase_payment_document_v1(p_order_id uuid,p_provider_id uuid default null,p_kind text default 'receipt')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 v_uid uuid:=auth.uid(); v_order kombax_payments.showcase_orders; v_attempt kombax_payments.payment_attempts;
 v_provider public.kombax_showcase_marcas; v_account text; v_history timestamptz; v_mode boolean;
 v_mode_count integer; v_count integer; v_lines jsonb; v_lines_total bigint;
 v_refunded bigint; v_external_refunded bigint; v_refund_processing boolean;
begin
 if v_uid is null or p_order_id is null or p_kind is null or p_kind not in ('receipt','invoice_draft') then raise exception 'SHOWCASE_DOCUMENT_FORBIDDEN'; end if;
 select * into v_order from kombax_payments.showcase_orders where id=p_order_id;
 if not found then raise exception 'SHOWCASE_DOCUMENT_FORBIDDEN'; end if;
 if p_provider_id is null then
   if v_order.buyer_user_id is distinct from v_uid then raise exception 'SHOWCASE_DOCUMENT_FORBIDDEN'; end if;
 else
   if v_order.seller_provider_id is distinct from p_provider_id or not (
    exists(select 1 from public.kombax_showcase_gestores g where g.marca_id=p_provider_id and g.perfil_id=v_uid and g.activo and g.rol='responsable')
    or exists(select 1 from public.kombax_showcase_marcas m join public.miembros_club mc on mc.club_id=m.club_id
       where m.id=p_provider_id and mc.perfil_id=v_uid and mc.activo and mc.rol in('direccion','secretaria','economia'))
    or exists(select 1 from public.kombax_showcase_marcas m join public.perfiles_kombax_directos d on d.id=m.perfil_directo_id
       where m.id=p_provider_id and (d.perfil_id=v_uid or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=d.id and g.perfil_id=v_uid and g.estado='activo' and g.rol in('owner','admin'))))
   ) then raise exception 'SHOWCASE_DOCUMENT_FORBIDDEN'; end if;
 end if;
 -- A status alone cannot prove payment. Require settled Stripe attempt + history
 -- + processed signed webhook's account, intent, amount, currency and mode.
 if v_order.status not in('payment_confirmed','preparing','shipped','delivered','refunded') or coalesce(v_order.amount_total_minor,0)<=0 then return jsonb_build_object('available',false,'reason','awaiting_confirmation'); end if;
 select count(*) into v_count from kombax_payments.payment_attempts a where a.order_id=v_order.id and a.kind='showcase_order' and a.status in('succeeded','refunded');
 if v_count<>1 then return jsonb_build_object('available',false,'reason','reconciliation_required'); end if;
 select * into v_attempt from kombax_payments.payment_attempts a where a.order_id=v_order.id and a.kind='showcase_order' and a.status in('succeeded','refunded');
 if v_attempt.actor_user_id is distinct from v_order.buyer_user_id
  or v_attempt.amount_minor is distinct from v_order.amount_total_minor or lower(v_attempt.currency) is distinct from lower(v_order.currency) or upper(v_order.currency)<>'EUR'
  or v_order.stripe_payment_intent_id is distinct from v_attempt.stripe_payment_intent_id
  or coalesce(v_attempt.stripe_payment_intent_id,'') !~ '^pi_[A-Za-z0-9]+$' then return jsonb_build_object('available',false,'reason','reconciliation_required'); end if;
 select a.stripe_account_id into v_account from kombax_payments.connected_accounts a where a.id=v_attempt.connected_account_id and a.subject_type='showcase_provider' and a.subject_id=v_order.seller_provider_id and a.charge_model='direct';
 if v_account is null then return jsonb_build_object('available',false,'reason','reconciliation_required'); end if;
 select min(h.created_at) into v_history from kombax_payments.showcase_order_history h where h.order_id=v_order.id and h.from_status='received' and h.to_status='payment_confirmed' and h.source='stripe' and nullif(h.detail->>'event_id','') is not null;
 if v_history is null then return jsonb_build_object('available',false,'reason','reconciliation_required'); end if;
 select count(distinct e.livemode),bool_or(e.livemode) into v_mode_count,v_mode from kombax_payments.webhook_events e
 where e.status='processed' and e.stripe_account_id=v_account and e.payload->>'account'=v_account
   and e.payload->>'livemode' in('true','false') and e.livemode=(e.payload->>'livemode'='true')
   and lower(e.payload#>>'{data,object,currency}')=lower(v_attempt.currency)
   and (
     (e.event_type='payment_intent.succeeded' and e.payload#>>'{data,object,id}'=v_attempt.stripe_payment_intent_id
      and e.payload#>>'{data,object,status}'='succeeded' and e.payload#>>'{data,object,amount_received}'=v_attempt.amount_minor::text)
     or (e.event_type in('checkout.session.completed','checkout.session.async_payment_succeeded') and e.payload#>>'{data,object,payment_intent}'=v_attempt.stripe_payment_intent_id
      and e.payload#>>'{data,object,id}'=v_attempt.stripe_checkout_session_id and e.payload#>>'{data,object,payment_status}'='paid' and e.payload#>>'{data,object,amount_total}'=v_attempt.amount_minor::text)
   );
 if v_mode_count<>1 or v_mode is null then return jsonb_build_object('available',false,'reason','reconciliation_required'); end if;
 select coalesce(jsonb_agg(jsonb_build_object('name',i.product_name,'quantity',i.quantity,'unit_amount_minor',i.unit_amount_minor,'total_minor',i.unit_amount_minor::bigint*i.quantity,'image_url',i.document_image_url,'variant',left(coalesce(nullif(i.variant->>'label',''),nullif(i.variant->>'name',''),nullif(i.variant->>'nombre',''),nullif(i.variant->>'value',''),nullif(i.variant->>'sku',''),nullif(concat_ws(' · ',i.variant->>'size',i.variant->>'color',i.variant->>'material'),'')),160)) order by i.id),'[]'::jsonb),coalesce(sum(i.unit_amount_minor::bigint*i.quantity),0) into v_lines,v_lines_total from kombax_payments.showcase_order_items i where i.order_id=v_order.id;
 if jsonb_array_length(v_lines)=0 or jsonb_array_length(v_lines)>50 or v_lines_total<>v_order.amount_total_minor then return jsonb_build_object('available',false,'reason','reconciliation_required'); end if;
 select coalesce(sum(r.amount_succeeded_minor) filter(where r.status='succeeded'),0),coalesce(bool_or(r.status in('prepared','processing','pending')),false) into v_refunded,v_refund_processing
 from kombax_payments.commerce_refunds_r65 r where r.showcase_order_id=v_order.id and r.connected_account_id=v_attempt.connected_account_id and r.stripe_payment_intent_id=v_attempt.stripe_payment_intent_id and lower(r.currency)=lower(v_attempt.currency);
 -- Refund totals reported by Stripe may include refunds performed outside KOMBAX;
 -- use the maximum (not sum) of provider cumulative and local successful refunds.
 select coalesce(max(case when e.payload#>>'{data,object,amount_refunded}' ~ '^[0-9]{1,9}$' then (e.payload#>>'{data,object,amount_refunded}')::bigint end),0) into v_external_refunded
 from kombax_payments.webhook_events e where e.event_type='charge.refunded' and e.status='processed' and e.stripe_account_id=v_account and e.payload->>'account'=v_account and e.livemode=v_mode and e.payload#>>'{data,object,payment_intent}'=v_attempt.stripe_payment_intent_id and lower(e.payload#>>'{data,object,currency}')=lower(v_attempt.currency);
 v_refunded:=greatest(v_refunded,v_external_refunded);
 if v_refunded<0 or v_refunded>v_order.amount_total_minor or (v_order.status='refunded' and v_refunded<>v_order.amount_total_minor) then return jsonb_build_object('available',false,'reason','reconciliation_required'); end if;
 if p_kind='invoice_draft' and (v_refunded>0 or v_refund_processing or v_order.status='refunded') then return jsonb_build_object('available',false,'reason','refund_review'); end if;
 select * into v_provider from public.kombax_showcase_marcas where id=v_order.seller_provider_id;
 return jsonb_build_object('available',true,'kind',p_kind,'formal_available',false,'test_mode',not v_mode,
   'document_number',case when p_kind='receipt' then 'SC-'||v_order.order_number end,'order_number',v_order.order_number,'payment_confirmed_at',v_history,'seller_name',v_order.seller_name,'logo_url',v_provider.logo_url,
   'recipient_name',nullif(left(v_order.shipping_name,180),''),'currency',upper(v_attempt.currency),'original_amount_minor',v_order.amount_total_minor,'refunded_minor',v_refunded,'net_paid_minor',v_order.amount_total_minor-v_refunded,'refund_processing',v_refund_processing,'order_status',v_order.status,'lines',v_lines);
end $$;
revoke all on function public.app_kx_showcase_payment_document_v1(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_showcase_payment_document_v1(uuid,uuid,text) to authenticated;
commit;
