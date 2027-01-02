-- UNAPPLIED REVIEW ONLY. Exact event Ticketing activation courtesy, not free admission or paid sale.
-- Gate OFF. Do not activate until reviewed matching Edge adapter validates attach boolean and native/provider-sandbox checks pass.
begin;
do $guard$
begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_commercial.event_ticketing_active_r628(uuid)') and md5(prosrc)='5f1414ae05c55901e69d9fc5510e874a' and md5(pg_get_functiondef(oid))='47bb745a4ea591643f59d46a7c5c9417' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_event_commercial_status_r628(uuid)') and md5(prosrc)='a93ce3dbaef2e345b4fa5de15edd0561' and md5(pg_get_functiondef(oid))='75cb27fc0913154940a76b830d2eea3b' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kx_event_attach_attempt_v1(uuid,uuid,text,boolean,text,text,bigint)') and md5(prosrc)='4614134883f9c0524f4243f904f506a1' and md5(pg_get_functiondef(oid))='4ef5924543d793b6fba3ab5c6bfc3bc3' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kx_event_bind_attempt_mode_v1(uuid,uuid,uuid,uuid,integer,text,boolean)') and md5(prosrc)='f853a2ea3f9c48c29adf864dd13bf7c2' and md5(pg_get_functiondef(oid))='11fe5b797248c592bf4211f89b331e0c' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_stripe_checkout_prepare_internal_v259(uuid,text,uuid,integer,uuid)') and md5(prosrc)='e04e0372117021cf9f2f1f5fae648e92' and md5(pg_get_functiondef(oid))='a1ea8284cd4f140cbad1b65ac7c45ae1' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_stripe_checkout_prepare_ticket_category_r266(uuid,uuid,uuid,integer,uuid)') and md5(prosrc)='c38b0e8c14f4c74d3481190c51e51a0e' and md5(pg_get_functiondef(oid))='f506d31d5728c493ced890cba04b8b31' and pg_get_userbyid(proowner)='postgres')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.owner_live()') and md5(prosrc)='8552bcb5439565a8ff217f92764986cd')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_event_ticket_checkout_gate_r628(uuid,uuid)') and md5(prosrc)='a8bfaa435077e7447330d731d2a7ede6')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_checkout_adult_gate_r629(uuid,text)') and md5(prosrc)='d7c3e4ae18faaff3f5e9e4339b24f578')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_compliance.organizer_status_r630(uuid)') and md5(prosrc)='fc0b8b95f83c6b32990f559ff04cf3dd')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_compliance.event_compliance_ready_r630(uuid)') and md5(prosrc)='8174e06da9059ad8809bcd812339a6ba')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kombax_commercial.event_contracts_ready_r628(uuid)') and md5(prosrc)='7435881d09124180b008ba23fd318dfb')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kx_free_event_private.ready(uuid)') and md5(prosrc)='ba771af782158888ab6842ed0e702c86')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kx_free_event_private.guard_event()') and md5(prosrc)='43f2350c01ef41ed209924003eec7fc8')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_event_ticketing_mutate_r6253(uuid,jsonb,uuid)') and md5(prosrc)='ec59051512d11357fc01ad2c76f1d8dc' and md5(pg_get_functiondef(oid))='6892eb2b1e4ef290d21e50f3f0f8bda0')
 then raise exception 'TICKET_COURTESY_PREDECESSOR_REQUIRED';end if;
 if not exists(select 1 from pg_trigger where tgfoid='kx_free_event_private.guard_event()'::regprocedure and tgrelid='public.kombax_eventos_publicos'::regclass and not tgisinternal and tgenabled in('O','A')) then raise exception 'TICKET_COURTESY_FREE_GUARD_REQUIRED';end if;
 if not exists(select 1 from information_schema.columns where table_schema='kombax_payments' and table_name='event_ticket_orders' and column_name='expires_at' and column_default='(now() + ''00:35:00''::interval)') then raise exception 'TICKET_COURTESY_RESERVATION_CONTRACT_REQUIRED';end if;
end $guard$;
create schema kx_owner_ticket_courtesy_review;
revoke all on schema kx_owner_ticket_courtesy_review from public,anon,authenticated;
create table kx_owner_ticket_courtesy_review.gate(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_owner_ticket_courtesy_review.gate values(true,false);
create table kx_owner_ticket_courtesy_review.grants(id uuid primary key default gen_random_uuid(),event_id uuid not null,subject_type text not null check(subject_type in('club','direct_profile')),subject_id uuid not null,max_capacity integer not null check(max_capacity between 1 and 1000),
 starts_at timestamptz not null,ends_at timestamptz not null,created_by uuid not null,created_at timestamptz not null default now(),reason text not null check(char_length(reason) between 10 and 500),
 revoked_at timestamptz,revoked_by uuid,revoke_reason text,check(ends_at>starts_at),check((revoked_at is null)=(revoked_by is null)),check((revoked_at is null)=(revoke_reason is null)));
create index on kx_owner_ticket_courtesy_review.grants(event_id,starts_at,ends_at);
create table kx_owner_ticket_courtesy_review.attempts(attempt_id uuid primary key,event_id uuid not null,actor uuid not null,grant_id uuid not null references kx_owner_ticket_courtesy_review.grants(id),authorized_until timestamptz not null,prepared_at timestamptz not null default now(),bound_at timestamptz,attached_at timestamptz,delivery_allowed boolean);
create index on kx_owner_ticket_courtesy_review.attempts(event_id);
create table kx_owner_ticket_courtesy_review.audit(request_id uuid primary key,actor uuid not null,event_id uuid not null,subject_type text not null,subject_id uuid not null,decision text not null,fingerprint jsonb not null,before_state jsonb,after_state jsonb,created_at timestamptz not null default now());
alter table kx_owner_ticket_courtesy_review.gate enable row level security;
alter table kx_owner_ticket_courtesy_review.grants enable row level security;
alter table kx_owner_ticket_courtesy_review.attempts enable row level security;
alter table kx_owner_ticket_courtesy_review.audit enable row level security;
revoke all on all tables in schema kx_owner_ticket_courtesy_review from public,anon,authenticated;
CREATE OR REPLACE FUNCTION kx_owner_ticket_courtesy_review.legacy_active(p_event_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_seller jsonb;v_plan text;
begin
  v_seller:=kombax_payments.event_seller_r625(p_event_id);
  v_plan:=kombax_commercial.seller_plan_r64(v_seller->>'subject_type',(v_seller->>'subject_id')::uuid);
  if v_plan in('enterprise','brand_enterprise') then return true; end if;
  return exists(select 1 from kombax_commercial.service_access a where a.subject_type='event' and a.subject_id=p_event_id and a.service_code='events_ticketing' and a.status='active')
    or kombax_commercial.entitlement_active_r64('event',p_event_id,'EVENT_TICKETING',p_event_id);
end $function$;
create function kx_owner_ticket_courtesy_review.scope_ok(p_event uuid,p_type text,p_subject uuid)
returns boolean language sql stable security definer set search_path='' as $f$
 select exists(select 1 from public.kombax_eventos_publicos e where e.id=p_event and
 ((p_type='club' and e.creador_tipo='club' and e.creador_club_id=p_subject and e.creador_perfil_directo_id is null and exists(select 1 from public.clubes c where c.id=p_subject))
 or (p_type='direct_profile' and e.creador_tipo='perfil_directo' and e.creador_perfil_directo_id=p_subject and e.creador_club_id is null and exists(select 1 from public.perfiles_kombax_directos d where d.id=p_subject and d.tipo in('federacion','marca')))));
$f$;
create function kx_owner_ticket_courtesy_review.eligible(p_event uuid,p_type text,p_subject uuid,p_at timestamptz)
returns boolean language plpgsql stable security definer set search_path='' as $f$
begin
 if not kx_owner_ticket_courtesy_review.scope_ok(p_event,p_type,p_subject) then return false;end if;
 if not exists(select 1 from public.kombax_eventos_publicos e where e.id=p_event and e.estado not in('cancelado','finalizado') and e.fecha_inicio is not null and coalesce(e.fecha_fin,e.fecha_inicio+interval '1 day')>p_at
 and e.ticket_capacity between 1 and least(1000,coalesce((select (value#>>'{}')::integer from kombax_commercial.runtime_config_r64 where config_key='large_event_threshold'),1000))) then return false;end if;
 if p_type='club' and not exists(select 1 from public.clubes c where id=p_subject and activo) then return false;end if;
 if p_type='direct_profile' and not exists(select 1 from public.perfiles_kombax_directos d where d.id=p_subject and d.tipo in('federacion','marca') and d.estado='activo' and d.verificacion_estado='verificado' and d.moderacion_estado='normal' and d.workflow_estado in('verified','limited')) then return false;end if;
 if exists(select 1 from kx_free_event_private.settings where event_id=p_event and enabled) or exists(select 1 from kx_free_event_private.admissions where event_id=p_event and status in('active','used')) then return false;end if;
 begin
  return coalesce((kombax_compliance.organizer_status_r630(p_event)->>'verified')::boolean,false);
 exception when no_data_found then return false;
 when raise_exception then if sqlerrm in('EVENT_BRAND_SHOWCASE_PROVIDER_REQUIRED','EVENT_SELLER_PROFILE_NOT_SUPPORTED','EVENT_SELLER_NOT_RESOLVED') then return false;else raise;end if;
 end;
end $f$;
create function kx_owner_ticket_courtesy_review.current_grant(p_event uuid,p_at timestamptz)
returns uuid language sql stable security definer set search_path='' as $f$
 select g.id from kx_owner_ticket_courtesy_review.grants g join public.kombax_eventos_publicos e on e.id=g.event_id
 where g.event_id=p_event and g.revoked_at is null and g.starts_at<=p_at and g.ends_at>p_at
 and e.ticket_capacity<=g.max_capacity and coalesce(e.fecha_fin,e.fecha_inicio+interval '1 day')>=p_at
 and exists(select 1 from kx_owner_ticket_courtesy_review.gate where singleton and enabled)
 and kx_owner_ticket_courtesy_review.eligible(g.event_id,g.subject_type,g.subject_id,p_at)
 order by g.starts_at desc,g.id limit 1;
$f$;
CREATE OR REPLACE FUNCTION kombax_commercial.event_ticketing_active_r628(p_event_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 return kx_owner_ticket_courtesy_review.legacy_active(p_event_id) OR kx_owner_ticket_courtesy_review.current_grant(p_event_id,statement_timestamp()) is not null;
end $function$;
-- New authorization is checked inside the real attempt and bind transactions, not only in the Edge preflight.
create function kx_owner_ticket_courtesy_review.checkout_guard(p_event uuid,p_actor uuid,p_min_seconds integer)
returns uuid language plpgsql security definer set search_path='' as $f$
declare g uuid;deadline timestamptz;enabled boolean;
begin
 if p_event is null or p_actor is null or p_min_seconds not in(0,2100) then raise exception 'TICKET_COURTESY_CHECKOUT_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended('kx-event-ticket-courtesy:'||p_event::text,0));
 -- Existing paid, included, independent entitlement semantics untouched.
 if kx_owner_ticket_courtesy_review.legacy_active(p_event) then return null;end if;
 select gate.enabled into enabled from kx_owner_ticket_courtesy_review.gate gate where singleton for share;
 -- When review is OFF and no courtesy has ever existed for this event, preserve old Edge-gated behavior.
 if enabled is distinct from true and not exists(select 1 from kx_owner_ticket_courtesy_review.grants where event_id=p_event) then return null;end if;
 g:=kx_owner_ticket_courtesy_review.current_grant(p_event,clock_timestamp());
 if g is null then raise exception 'TICKET_COURTESY_EXPIRED_OR_REVOKED';end if;
 select least(q.ends_at,coalesce(e.fecha_fin,e.fecha_inicio+interval '1 day')) into strict deadline from kx_owner_ticket_courtesy_review.grants q join public.kombax_eventos_publicos e on e.id=q.event_id where q.id=g;
 if deadline<clock_timestamp()+make_interval(secs=>p_min_seconds) then raise exception 'TICKET_COURTESY_RESERVATION_TOO_CLOSE';end if;
 perform public.app_kombax_checkout_adult_gate_r629(p_actor,'event_ticket');
 perform public.app_event_ticket_checkout_gate_r628(p_actor,p_event);
 if not coalesce((kombax_compliance.organizer_status_r630(p_event)->>'verified')::boolean,false) then raise exception 'EVENT_ORGANIZER_VERIFICATION_REQUIRED';end if;
 if not coalesce(kombax_compliance.event_compliance_ready_r630(p_event),false) then raise exception 'EVENT_COMPLIANCE_REQUIRED';end if;
 return g;
end $f$;
CREATE OR REPLACE FUNCTION public.app_stripe_checkout_prepare_internal_v259(p_actor_id uuid, p_kind text, p_reference_id uuid, p_quantity integer, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_attempt kombax_payments.payment_attempts;v_account kombax_payments.connected_accounts;v_fee public.cuotas;v_item public.kombax_showcase_elementos;
  v_provider public.kombax_showcase_marcas;v_order kombax_payments.showcase_orders;v_ticket_order kombax_payments.event_ticket_orders;
  v_event public.kombax_eventos_publicos;v_seller jsonb;v_amount int;v_face int;v_platform_pct int;v_buyer_fee int;v_total_platform int;
  v_qty int:=greatest(1,least(coalesce(p_quantity,1),100));v_name text;v_seller_name text;v_reserved int:=0;v_collect_shipping boolean:=false;v_courtesy uuid;v_courtesy_end timestamptz;
begin
  if p_kind='event_ticket' then
    perform pg_advisory_xact_lock(hashtextextended('kx-event-ticket-courtesy:'||p_reference_id::text,0));
    perform 1 from public.kombax_eventos_publicos where id=p_reference_id for share;
  end if;
  select * into v_attempt from kombax_payments.payment_attempts where actor_user_id=p_actor_id and request_id=p_request_id;
  if found then
    if v_attempt.kind<>p_kind
      or (p_kind='club_fee' and v_attempt.cuota_id is distinct from p_reference_id)
      or (p_kind='showcase_order' and nullif(v_attempt.metadata->>'product_id','')::uuid is distinct from p_reference_id)
      or (p_kind='event_ticket' and nullif(v_attempt.metadata->>'event_id','')::uuid is distinct from p_reference_id) then raise exception 'CHECKOUT_REQUEST_ID_REUSED'; end if;
    if p_kind='event_ticket' then
      v_courtesy:=kx_owner_ticket_courtesy_review.checkout_guard(p_reference_id,p_actor_id,0);
      if v_courtesy is not null and not exists(select 1 from kx_owner_ticket_courtesy_review.attempts x where x.attempt_id=v_attempt.id and x.event_id=p_reference_id and x.actor=p_actor_id and x.grant_id=v_courtesy) then raise exception 'TICKET_COURTESY_EXISTING_ATTEMPT_REVIEW_REQUIRED';end if;
    end if;
    select * into strict v_account from kombax_payments.connected_accounts where id=v_attempt.connected_account_id;
    if v_attempt.cuota_id is not null then select q.concepto into v_name from public.cuotas q where q.id=v_attempt.cuota_id;
    elsif v_attempt.order_id is not null then
      select o.seller_name,i.product_name,(e.fulfillment in('seller_shipping','seller_shipping_or_pickup')) into v_seller_name,v_name,v_collect_shipping
      from kombax_payments.showcase_orders o left join kombax_payments.showcase_order_items i on i.order_id=o.id left join public.kombax_showcase_elementos e on e.id=i.product_id where o.id=v_attempt.order_id limit 1;
    elsif v_attempt.event_ticket_order_id is not null then
      select o.seller_name,e.nombre into v_seller_name,v_name from kombax_payments.event_ticket_orders o join public.kombax_eventos_publicos e on e.id=o.event_id where o.id=v_attempt.event_ticket_order_id;
    end if;
    return jsonb_build_object('attempt_id',v_attempt.id,'order_id',v_attempt.order_id,'event_ticket_order_id',v_attempt.event_ticket_order_id,'kind',v_attempt.kind,'status',v_attempt.status,
      'stripe_checkout_session_id',v_attempt.stripe_checkout_session_id,'stripe_account_id',v_account.stripe_account_id,
      'amount_minor',v_attempt.amount_minor,'seller_amount_minor',v_attempt.seller_amount_minor,'buyer_service_fee_minor',v_attempt.buyer_service_fee_minor,
      'platform_percentage_fee_minor',v_attempt.platform_percentage_fee_minor,'platform_fee_minor',v_attempt.platform_fee_minor,'currency',lower(v_attempt.currency),
      'ticket_quantity',coalesce(nullif(v_attempt.metadata->>'quantity','')::integer,1),'ticket_unit_amount_minor',nullif(v_attempt.metadata->>'ticket_unit_amount_minor','')::integer,
      'name',coalesce(v_name,'Pago KOMBAX'),'seller_name',v_seller_name,'collect_shipping',v_collect_shipping);
  end if;

  if p_kind='club_fee' then
    if not kombax_payments.can_pay_fee(p_actor_id,p_reference_id) then raise exception 'FEE_PAYMENT_DENIED'; end if;
    select * into strict v_fee from public.cuotas where id=p_reference_id for update;
    if v_fee.estado in('pagada','reembolsada','cancelada','anulada','exenta') then raise exception 'FEE_NOT_PAYABLE'; end if;
    select * into strict v_account from kombax_payments.connected_accounts where subject_type='club' and subject_id=v_fee.club_id and status='active' and charges_enabled and payouts_enabled and configuration_compatible and charge_model='direct';
    v_face:=round(v_fee.importe*100)::int;v_platform_pct:=kombax_payments.resolve_fee_minor('club_fee',v_face,'club',v_fee.club_id);v_amount:=v_face;v_total_platform:=v_platform_pct;
    insert into kombax_payments.payment_attempts(request_id,kind,actor_user_id,connected_account_id,club_id,cuota_id,amount_minor,seller_amount_minor,buyer_service_fee_minor,platform_percentage_fee_minor,platform_fee_minor,currency,metadata)
    values(p_request_id,p_kind,p_actor_id,v_account.id,v_fee.club_id,v_fee.id,v_amount,v_face,0,v_platform_pct,v_total_platform,'EUR',jsonb_build_object('concept',v_fee.concepto)) returning * into v_attempt;
    update public.cuotas set estado='procesando',metodo_pago='stripe_checkout',actualizado_en=now() where id=v_fee.id;
    return jsonb_build_object('attempt_id',v_attempt.id,'kind',p_kind,'amount_minor',v_amount,'seller_amount_minor',v_face,'buyer_service_fee_minor',0,'platform_percentage_fee_minor',v_platform_pct,'platform_fee_minor',v_total_platform,'currency','eur','name',v_fee.concepto,'stripe_account_id',v_account.stripe_account_id,'collect_shipping',false);

  elsif p_kind='showcase_order' then
    v_qty:=greatest(1,least(coalesce(p_quantity,1),100));
    select * into strict v_item from public.kombax_showcase_elementos where id=p_reference_id and estado='publicado' and commerce_enabled for update;
    if not kombax_commercial.provider_commerce_allowed_r64(v_item.marca_id) then raise exception 'SHOWCASE_COMMERCE_PLAN_OR_ACTIVATION_REQUIRED'; end if;
    if v_item.precio_venta is null or v_item.precio_venta<=0 or (v_item.stock is not null and v_item.stock<v_qty) then raise exception 'PRODUCT_NOT_AVAILABLE'; end if;
    select * into strict v_provider from public.kombax_showcase_marcas where id=v_item.marca_id and estado='publicada';
    select * into strict v_account from kombax_payments.connected_accounts where subject_type='showcase_provider' and subject_id=v_provider.id and status='active' and charges_enabled and payouts_enabled and configuration_compatible and charge_model='direct';
    v_face:=round(v_item.precio_venta*100)::int*v_qty;v_platform_pct:=kombax_payments.resolve_fee_minor('showcase',v_face,'showcase_provider',v_provider.id);v_amount:=v_face;v_total_platform:=v_platform_pct;
    insert into kombax_payments.showcase_orders(order_number,buyer_user_id,seller_provider_id,seller_name,buyer_email,amount_total_minor,currency)
    values('KX-'||to_char(clock_timestamp(),'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),p_actor_id,v_provider.id,v_provider.nombre,(select u.email from auth.users u where u.id=p_actor_id),v_face,'EUR') returning * into v_order;
    insert into kombax_payments.showcase_order_items(order_id,product_id,product_name,quantity,unit_amount_minor) values(v_order.id,v_item.id,v_item.nombre,v_qty,round(v_item.precio_venta*100)::int);
    insert into kombax_payments.showcase_order_history(order_id,to_status,actor_user_id,source) values(v_order.id,'received',p_actor_id,'buyer');
    insert into kombax_payments.payment_attempts(request_id,kind,actor_user_id,connected_account_id,order_id,amount_minor,seller_amount_minor,buyer_service_fee_minor,platform_percentage_fee_minor,platform_fee_minor,currency,metadata)
    values(p_request_id,p_kind,p_actor_id,v_account.id,v_order.id,v_amount,v_face,0,v_platform_pct,v_total_platform,'EUR',jsonb_build_object('product_id',v_item.id,'seller',v_provider.nombre)) returning * into v_attempt;
    v_collect_shipping:=v_item.fulfillment in('seller_shipping','seller_shipping_or_pickup');
    return jsonb_build_object('attempt_id',v_attempt.id,'order_id',v_order.id,'kind',p_kind,'amount_minor',v_amount,'seller_amount_minor',v_face,'buyer_service_fee_minor',0,'platform_percentage_fee_minor',v_platform_pct,'platform_fee_minor',v_total_platform,'currency','eur','name',v_item.nombre,'seller_name',v_provider.nombre,'stripe_account_id',v_account.stripe_account_id,'collect_shipping',v_collect_shipping);

  elsif p_kind='event_ticket' then
    select * into strict v_event from public.kombax_eventos_publicos where id=p_reference_id for update;
    v_courtesy:=kx_owner_ticket_courtesy_review.checkout_guard(p_reference_id,p_actor_id,2100);
    if not v_event.ticketing_enabled or v_event.ticketing_mode<>'kombax' then raise exception 'EVENT_TICKETING_NOT_ENABLED'; end if;
    if v_event.estado in('borrador','cancelado','finalizado') then raise exception 'EVENT_TICKET_NOT_ON_SALE'; end if;
    if v_event.tickets_abren_en is not null and now()<v_event.tickets_abren_en then raise exception 'EVENT_TICKET_SALE_NOT_OPEN'; end if;
    if v_event.tickets_cierran_en is not null and now()>v_event.tickets_cierran_en then raise exception 'EVENT_TICKET_SALE_CLOSED'; end if;
    if v_event.ticket_price_minor is null or v_event.ticket_capacity is null then raise exception 'EVENT_TICKETING_CONFIGURATION_REQUIRED'; end if;
    if v_event.ticket_capacity>coalesce((select (value#>>'{}')::integer from kombax_commercial.runtime_config_r64 where config_key='large_event_threshold'),1000) then raise exception 'EVENT_LARGE_EVENT_TERMS_REQUIRED'; end if;
    v_qty:=greatest(1,least(coalesce(p_quantity,1),v_event.ticket_limit_per_order,20));
    select coalesce(sum(o.quantity),0)::int into v_reserved from kombax_payments.event_ticket_orders o where o.event_id=v_event.id and (o.status='paid' or (o.status='pending_payment' and o.expires_at>now()));
    if v_reserved+v_qty>v_event.ticket_capacity then raise exception 'EVENT_TICKETS_SOLD_OUT'; end if;
    v_seller:=kombax_payments.event_seller_r625(v_event.id);
    select * into strict v_account from kombax_payments.connected_accounts a where a.subject_type=v_seller->>'subject_type' and a.subject_id=(v_seller->>'subject_id')::uuid and a.status='active' and a.charges_enabled and a.payouts_enabled and a.configuration_compatible and a.charge_model='direct';
    v_face:=v_event.ticket_price_minor*v_qty;v_buyer_fee:=kombax_commercial.ticket_buyer_fee_minor_r64()*v_qty;
    v_platform_pct:=kombax_payments.resolve_fee_minor('event_ticket',v_face,v_seller->>'subject_type',(v_seller->>'subject_id')::uuid);
    v_amount:=v_face+v_buyer_fee;v_total_platform:=v_buyer_fee+v_platform_pct;v_seller_name:=v_seller->>'seller_name';
    insert into kombax_payments.event_ticket_orders(order_number,buyer_user_id,event_id,seller_subject_type,seller_subject_id,seller_name,quantity,unit_amount_minor,amount_total_minor,buyer_service_fee_minor,checkout_total_minor,currency,buyer_email)
    values('KXT-'||to_char(clock_timestamp(),'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),p_actor_id,v_event.id,v_seller->>'subject_type',(v_seller->>'subject_id')::uuid,v_seller_name,v_qty,v_event.ticket_price_minor,v_face,v_buyer_fee,v_amount,v_event.ticket_currency,(select u.email from auth.users u where u.id=p_actor_id)) returning * into v_ticket_order;
    insert into kombax_payments.event_ticket_order_history(order_id,to_status,actor_user_id,source) values(v_ticket_order.id,'pending_payment',p_actor_id,'buyer');
    insert into kombax_payments.payment_attempts(request_id,kind,actor_user_id,connected_account_id,event_ticket_order_id,amount_minor,seller_amount_minor,buyer_service_fee_minor,platform_percentage_fee_minor,platform_fee_minor,currency,metadata)
    values(p_request_id,p_kind,p_actor_id,v_account.id,v_ticket_order.id,v_amount,v_face,v_buyer_fee,v_platform_pct,v_total_platform,v_event.ticket_currency,
      jsonb_build_object('event_id',v_event.id,'ticket_order_id',v_ticket_order.id,'quantity',v_qty,'ticket_unit_amount_minor',v_event.ticket_price_minor,'seller',v_seller_name)) returning * into v_attempt;
    if v_courtesy is not null then
      select least(q.ends_at,coalesce(v_event.fecha_fin,v_event.fecha_inicio+interval '1 day')) into strict v_courtesy_end from kx_owner_ticket_courtesy_review.grants q where q.id=v_courtesy;
      if v_ticket_order.expires_at>v_courtesy_end then raise exception 'TICKET_COURTESY_RESERVATION_EXCEEDS_GRANT';end if;
      insert into kx_owner_ticket_courtesy_review.attempts(attempt_id,event_id,actor,grant_id,authorized_until) values(v_attempt.id,p_reference_id,p_actor_id,v_courtesy,v_courtesy_end);
    end if;
    return jsonb_build_object('attempt_id',v_attempt.id,'event_ticket_order_id',v_ticket_order.id,'kind',p_kind,'amount_minor',v_amount,'seller_amount_minor',v_face,
      'buyer_service_fee_minor',v_buyer_fee,'platform_percentage_fee_minor',v_platform_pct,'platform_fee_minor',v_total_platform,'ticket_quantity',v_qty,
      'ticket_unit_amount_minor',v_event.ticket_price_minor,'currency',lower(v_event.ticket_currency),'name',v_event.nombre,'seller_name',v_seller_name,'stripe_account_id',v_account.stripe_account_id,'collect_shipping',false);
  else raise exception 'CHECKOUT_KIND_INVALID'; end if;
end $function$;
CREATE OR REPLACE FUNCTION public.app_stripe_checkout_prepare_ticket_category_r266(p_actor_id uuid, p_event_id uuid, p_category_id uuid, p_quantity integer, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_category public.kombax_event_ticket_categories_r265%ROWTYPE;
 v_existing kombax_payments.payment_attempts%ROWTYPE;
 v_order kombax_payments.event_ticket_orders%ROWTYPE;
 v_prepared jsonb;
 v_reserved int;v_qty int;v_face int;v_buyer_fee int;v_platform_percentage int;v_platform_total int;v_payment_total int;v_seller jsonb;
 v_name text;
BEGIN
 IF p_actor_id IS NULL OR p_event_id IS NULL OR p_category_id IS NULL OR p_request_id IS NULL OR p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'TIER_CHECKOUT_REQUEST_INVALID';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('kx-event-ticket-courtesy:'||p_event_id::text,0));
 PERFORM 1 FROM public.kombax_eventos_publicos WHERE id=p_event_id FOR SHARE;
 SELECT * INTO v_existing FROM kombax_payments.payment_attempts WHERE actor_user_id=p_actor_id AND request_id=p_request_id FOR UPDATE;
 IF FOUND THEN
  IF v_existing.kind<>'event_ticket' OR (v_existing.metadata->>'event_id')::uuid IS DISTINCT FROM p_event_id
    OR (v_existing.metadata->>'ticket_category_id')::uuid IS DISTINCT FROM p_category_id THEN RAISE EXCEPTION 'TIER_CHECKOUT_REQUEST_ID_REUSED';END IF;
  RETURN public.app_stripe_checkout_prepare_internal_v259(p_actor_id,'event_ticket',p_event_id,p_quantity,p_request_id)
   ||jsonb_build_object('ticket_category_id',p_category_id);
 END IF;
 -- Uses the existing authenticated-buyer gate in the Stripe Edge Function; all price/stock operations happen in this transaction.
 v_prepared:=public.app_stripe_checkout_prepare_internal_v259(p_actor_id,'event_ticket',p_event_id,p_quantity,p_request_id);
 SELECT * INTO v_order FROM kombax_payments.event_ticket_orders
  WHERE id=(v_prepared->>'event_ticket_order_id')::uuid AND buyer_user_id=p_actor_id FOR UPDATE;
 IF v_order.id IS NULL OR v_order.status<>'pending_payment' THEN RAISE EXCEPTION 'TIER_CHECKOUT_ORDER_NOT_PENDING';END IF;
 v_qty:=v_order.quantity;
 SELECT * INTO v_category FROM public.kombax_event_ticket_categories_r265 WHERE id=p_category_id AND event_id=p_event_id FOR UPDATE;
 IF v_category.id IS NULL OR v_category.is_active IS DISTINCT FROM true OR v_category.checkout_enabled IS DISTINCT FROM true THEN RAISE EXCEPTION 'TIER_CHECKOUT_CATEGORY_NOT_ON_SALE';END IF;
 IF v_category.unit_price_minor<50 THEN RAISE EXCEPTION 'TIER_CHECKOUT_FREE_TICKETS_NOT_SUPPORTED';END IF;
 SELECT coalesce(sum(o.quantity),0)::int INTO v_reserved FROM kombax_payments.event_ticket_orders o
 WHERE o.event_id=p_event_id AND o.ticket_category_id=p_category_id
 AND (o.status='paid' OR (o.status='pending_payment' AND o.expires_at>now()));
 IF v_reserved+v_qty>v_category.capacity THEN RAISE EXCEPTION 'TIER_CHECKOUT_CATEGORY_SOLD_OUT';END IF;
 v_face:=v_category.unit_price_minor*v_qty;
 v_buyer_fee:=kombax_commercial.ticket_buyer_fee_minor_r64()*v_qty;
 v_seller:=kombax_payments.event_seller_r625(p_event_id);
 v_platform_percentage:=kombax_payments.resolve_fee_minor('event_ticket',v_face,v_seller->>'subject_type',(v_seller->>'subject_id')::uuid);
 v_platform_total:=v_buyer_fee+v_platform_percentage;
 v_payment_total:=v_face+v_buyer_fee;
 SELECT nombre INTO v_name FROM public.kombax_eventos_publicos WHERE id=p_event_id;
 UPDATE kombax_payments.event_ticket_orders SET
  ticket_category_id=v_category.id,ticket_tier_name=v_category.label,
  ticket_tier_color=v_category.color,ticket_tier_entry_point=v_category.entry_point,
  ticket_tier_instructions=v_category.instructions,ticket_tier_description=v_category.description,
  unit_amount_minor=v_category.unit_price_minor,amount_total_minor=v_face,
  buyer_service_fee_minor=v_buyer_fee,checkout_total_minor=v_payment_total,updated_at=now()
 WHERE id=v_order.id;
 UPDATE kombax_payments.payment_attempts SET
  amount_minor=v_payment_total,seller_amount_minor=v_face,buyer_service_fee_minor=v_buyer_fee,
  platform_percentage_fee_minor=v_platform_percentage,platform_fee_minor=v_platform_total,
  metadata=metadata||jsonb_build_object('ticket_category_id',v_category.id,'ticket_category_label',v_category.label,'ticket_unit_amount_minor',v_category.unit_price_minor),
  updated_at=now()
 WHERE id=(v_prepared->>'attempt_id')::uuid;
 RETURN v_prepared||jsonb_build_object(
  'ticket_category_id',v_category.id,'ticket_category_label',v_category.label,
  'ticket_quantity',v_qty,'ticket_unit_amount_minor',v_category.unit_price_minor,
  'seller_amount_minor',v_face,'buyer_service_fee_minor',v_buyer_fee,
  'platform_percentage_fee_minor',v_platform_percentage,'platform_fee_minor',v_platform_total,
  'amount_minor',v_payment_total,'name',coalesce(v_name,'KOMBAX Events')||' · '||v_category.label);
END $function$;
CREATE OR REPLACE FUNCTION public.app_kx_event_bind_attempt_mode_v1(p_attempt_id uuid, p_actor_id uuid, p_event_id uuid, p_category_id uuid, p_quantity integer, p_stripe_account text, p_livemode boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a kombax_payments.payment_attempts; o kombax_payments.event_ticket_orders; expiry bigint;g uuid;lease kx_owner_ticket_courtesy_review.attempts;
begin
 if p_livemode is null or p_actor_id is null or p_attempt_id is null or p_event_id is null or p_quantity is null or p_quantity not between 1 and 20 or coalesce(p_stripe_account,'') !~ '^acct_[A-Za-z0-9]+$' then raise exception 'EVENT_MODE_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended('kx-event-ticket-courtesy:'||p_event_id::text,0));
 perform 1 from public.kombax_eventos_publicos where id=p_event_id for share;
 select * into a from kombax_payments.payment_attempts where id=p_attempt_id and kind='event_ticket' and actor_user_id=p_actor_id for update;
 if not found or a.event_ticket_order_id is null or a.cuota_id is not null or a.order_id is not null then raise exception 'EVENT_MODE_ATTEMPT_MISMATCH';end if;
 select * into o from kombax_payments.event_ticket_orders where id=a.event_ticket_order_id for update;
 if not found or o.event_id is distinct from p_event_id or o.buyer_user_id is distinct from p_actor_id or o.ticket_category_id is distinct from p_category_id or o.quantity is distinct from p_quantity
   or a.currency is distinct from o.currency or upper(a.currency)<>'EUR' or a.amount_minor is distinct from o.checkout_total_minor or a.amount_minor<=0
   or a.seller_amount_minor is distinct from o.amount_total_minor or a.buyer_service_fee_minor is distinct from o.buyer_service_fee_minor
   or o.amount_total_minor<>o.unit_amount_minor::bigint*o.quantity or o.checkout_total_minor<>o.amount_total_minor::bigint+o.buyer_service_fee_minor
   or not exists(select 1 from kombax_payments.connected_accounts c where c.id=a.connected_account_id and c.subject_type=o.seller_subject_type and c.subject_id=o.seller_subject_id and c.stripe_account_id=p_stripe_account and c.charge_model='direct') then raise exception 'EVENT_MODE_ATTEMPT_MISMATCH';end if;
 g:=kx_owner_ticket_courtesy_review.checkout_guard(p_event_id,p_actor_id,0);
 select * into lease from kx_owner_ticket_courtesy_review.attempts where attempt_id=a.id for update;
 if g is not null and (lease.attempt_id is null or lease.grant_id is distinct from g or lease.event_id is distinct from p_event_id or lease.actor is distinct from p_actor_id or not exists(select 1 from public.kombax_eventos_publicos e where e.id=p_event_id and o.expires_at<=coalesce(e.fecha_fin,e.fecha_inicio+interval '1 day'))) then raise exception 'TICKET_COURTESY_BIND_SCOPE';end if;
 if lease.attempt_id is not null and (lease.event_id is distinct from p_event_id or lease.actor is distinct from p_actor_id or o.expires_at>lease.authorized_until) then raise exception 'TICKET_COURTESY_BIND_SCOPE';end if;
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
 if lease.attempt_id is not null then update kx_owner_ticket_courtesy_review.attempts set bound_at=coalesce(bound_at,clock_timestamp()) where attempt_id=a.id;end if;
 return jsonb_build_object('ok',true,'expires_at',expiry,'session_id',a.stripe_checkout_session_id);
end $function$;
CREATE OR REPLACE FUNCTION public.app_kx_event_attach_attempt_v1(p_attempt_id uuid, p_actor_id uuid, p_stripe_account text, p_livemode boolean, p_session_id text, p_payment_intent_id text, p_expires_at bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a kombax_payments.payment_attempts; o kombax_payments.event_ticket_orders;v_event uuid;lease kx_owner_ticket_courtesy_review.attempts;deliver boolean:=true;g uuid;
begin
 if p_livemode is null or p_actor_id is null or p_expires_at is null or coalesce(p_session_id,'') !~ '^cs_[A-Za-z0-9_]+$' or (p_payment_intent_id is not null and p_payment_intent_id !~ '^pi_[A-Za-z0-9_]+$') then raise exception 'EVENT_ATTACH_INVALID';end if;
 select x.event_id into v_event from kombax_payments.payment_attempts q join kombax_payments.event_ticket_orders x on x.id=q.event_ticket_order_id where q.id=p_attempt_id and q.actor_user_id=p_actor_id and q.kind='event_ticket';
 if v_event is null then raise exception 'EVENT_ATTACH_MODE_MISMATCH';end if;
 perform pg_advisory_xact_lock(hashtextextended('kx-event-ticket-courtesy:'||v_event::text,0));
 perform 1 from public.kombax_eventos_publicos where id=v_event for share;
 select * into a from kombax_payments.payment_attempts where id=p_attempt_id and kind='event_ticket' and actor_user_id=p_actor_id for update;
 if not found or a.stripe_livemode is distinct from p_livemode then raise exception 'EVENT_ATTACH_MODE_MISMATCH';end if;
 select * into strict o from kombax_payments.event_ticket_orders where id=a.event_ticket_order_id for update;
 if o.buyer_user_id is distinct from p_actor_id or not exists(select 1 from kombax_payments.connected_accounts c where c.id=a.connected_account_id and c.stripe_account_id=p_stripe_account and c.subject_type=o.seller_subject_type and c.subject_id=o.seller_subject_id and c.charge_model='direct') then raise exception 'EVENT_ATTACH_ACCOUNT_MISMATCH';end if;
 if o.event_id is distinct from v_event then raise exception 'EVENT_ATTACH_ACCOUNT_MISMATCH';end if;
 select * into lease from kx_owner_ticket_courtesy_review.attempts where attempt_id=a.id for update;
 if lease.attempt_id is not null then
  if lease.event_id is distinct from v_event or lease.actor is distinct from p_actor_id or lease.bound_at is null or o.expires_at>lease.authorized_until or p_expires_at>floor(extract(epoch from lease.authorized_until))::bigint then raise exception 'TICKET_COURTESY_ATTACH_SCOPE';end if;
  -- An externally created session from a previously bound attempt must be recorded even if subsequent grant revocation prevents delivery.
  begin
   g:=kx_owner_ticket_courtesy_review.checkout_guard(v_event,p_actor_id,0);
   deliver:=g is null OR (g=lease.grant_id and exists(select 1 from public.kombax_eventos_publicos e where e.id=v_event and o.expires_at<=coalesce(e.fecha_fin,e.fecha_inicio+interval '1 day')));
  exception when raise_exception or no_data_found then deliver:=false;end;
 elsif exists(select 1 from kx_owner_ticket_courtesy_review.grants where event_id=v_event) and not kx_owner_ticket_courtesy_review.legacy_active(v_event) then
  raise exception 'TICKET_COURTESY_ATTACH_SCOPE';
 end if;
 if a.stripe_checkout_session_id is not null then
   if a.stripe_checkout_session_id is distinct from p_session_id or o.stripe_checkout_session_id is distinct from p_session_id or a.stripe_checkout_expires_at is distinct from p_expires_at or
    (p_payment_intent_id is not null and a.stripe_payment_intent_id is not null and p_payment_intent_id<>a.stripe_payment_intent_id) or o.stripe_payment_intent_id is distinct from a.stripe_payment_intent_id then raise exception 'EVENT_ATTACH_REFERENCE_CONFLICT';end if;
   -- Existing session lookup never replaces, clears, or reopens settlement.
   return deliver;
 end if;
 if a.status<>'created' or o.status<>'pending_payment' or o.stripe_checkout_session_id is not null or a.stripe_payment_intent_id is not null or o.stripe_payment_intent_id is not null or p_expires_at<>floor(extract(epoch from o.expires_at))::bigint then raise exception 'EVENT_ATTACH_RESERVATION_MISMATCH';end if;
 update kombax_payments.payment_attempts set stripe_checkout_session_id=p_session_id,stripe_payment_intent_id=p_payment_intent_id,stripe_checkout_expires_at=p_expires_at,status='checkout_created',updated_at=now() where id=a.id;
 update kombax_payments.event_ticket_orders set stripe_checkout_session_id=p_session_id,stripe_payment_intent_id=p_payment_intent_id,updated_at=now() where id=o.id;
 if lease.attempt_id is not null then update kx_owner_ticket_courtesy_review.attempts set attached_at=coalesce(attached_at,clock_timestamp()),delivery_allowed=deliver where attempt_id=a.id;end if;
 return deliver;
end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_event_commercial_status_r628(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid();v_access kombax_commercial.service_access;v_seller jsonb;v_contracts jsonb;v_account kombax_payments.connected_accounts;v_plan text;v_plan_row kombax_commercial.plan_pricing_r64;v_active boolean:=false;v_included boolean:=false;v_status text;v_capacity integer;v_quote jsonb;v_tiers jsonb;v_courtesy uuid;v_courtesy_end timestamptz;
begin
  if v_uid is null or not public.app_kombax_evento_puede_gestionar_v160(p_event_id) then raise exception 'EVENT_MANAGE_REQUIRED'; end if;
  select ticket_capacity into v_capacity from public.kombax_eventos_publicos where id=p_event_id;
  select * into v_access from kombax_commercial.service_access where subject_type='event' and subject_id=p_event_id and service_code='events_ticketing';
  v_seller:=kombax_payments.event_seller_r625(p_event_id);
  v_plan:=kombax_commercial.seller_plan_r64(v_seller->>'subject_type',(v_seller->>'subject_id')::uuid);
  select * into v_plan_row from kombax_commercial.plan_pricing_r64 p where p.plan_code=v_plan and p.active;
  v_included:=v_plan in('enterprise','brand_enterprise');
  v_active:=kombax_commercial.event_ticketing_active_r628(p_event_id);
  if not kx_owner_ticket_courtesy_review.legacy_active(p_event_id) then v_courtesy:=kx_owner_ticket_courtesy_review.current_grant(p_event_id,statement_timestamp());end if;
  if v_courtesy is not null then select ends_at into v_courtesy_end from kx_owner_ticket_courtesy_review.grants where id=v_courtesy;end if;
  v_status:=case when v_active then 'active' else coalesce(v_access.status,'not_requested') end;
  v_quote:=kombax_commercial.ticketing_activation_quote_r643(v_capacity);
  select value into v_tiers from kombax_commercial.runtime_config_r64 where config_key='ticketing_activation_tiers';
  select * into v_account from kombax_payments.connected_accounts a where a.subject_type=v_seller->>'subject_type' and a.subject_id=(v_seller->>'subject_id')::uuid;
  select coalesce(jsonb_agg(jsonb_build_object('code',p.policy_code,'version',p.version,'title',p.title,'body',p.body,'legal_review_status',p.legal_review_status,'accepted',exists(select 1 from kombax_commercial.event_contract_acceptances a where a.event_id=p_event_id and a.organizer_subject_type=v_seller->>'subject_type' and a.organizer_subject_id=(v_seller->>'subject_id')::uuid and a.policy_code=p.policy_code and a.policy_version=p.version)) order by p.policy_code),'[]'::jsonb) into v_contracts from kombax_commercial.event_contract_documents p where p.status='active' and p.required_for_ticketing;
  return jsonb_build_object('events_publish',jsonb_build_object('status','active','service_class','core','pricing_status','included'),'events_ticketing',jsonb_build_object('status',v_status,'service_class','addon','pricing_status','capacity_activation','buyer_fee_minor',0,'buyer_fee_payer',null,'included_by_plan',v_included,'courtesy_active',v_courtesy is not null,'courtesy_expires_at',v_courtesy_end,'courtesy_activation_charge_minor',case when v_courtesy is not null then 0 else null end,'activation_tiers',coalesce(v_tiers,'{}'::jsonb),'activation_quote',v_quote,'platform_fee_percent',coalesce(v_plan_row.platform_fee_percent,case when v_plan in('enterprise','brand_enterprise') then 0 else 1.5 end),'plan_code',v_plan,'request_id',v_access.id,'review_note',v_access.review_note),'contracts',v_contracts,'contracts_ready',kombax_commercial.event_contracts_ready_r628(p_event_id),'seller_subject_type',v_seller->>'subject_type','seller_subject_id',v_seller->>'subject_id','stripe_ready',coalesce(v_account.status='active' and v_account.charges_enabled and v_account.payouts_enabled,false));
end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_event_ticketing_mutate_r6253(p_event_id uuid, p_payload jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_mode text:=lower(coalesce(nullif(p_payload->>'mode',''),'none'));v_result jsonb;v_org jsonb;
begin
  if auth.uid() is null or not public.app_kombax_evento_puede_gestionar_v160(p_event_id) then raise exception 'EVENT_MANAGE_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kx-event-ticket-courtesy:'||p_event_id::text,0));
  perform 1 from public.kombax_eventos_publicos where id=p_event_id for update;
  if v_mode='kombax' then
    if not kombax_commercial.event_ticketing_active_r628(p_event_id) then raise exception 'EVENT_TICKETING_ADDON_REQUIRED'; end if;
    if not kombax_commercial.event_contracts_ready_r628(p_event_id) then raise exception 'EVENT_TICKETING_CONTRACTS_REQUIRED'; end if;
    v_org:=kombax_compliance.organizer_status_r630(p_event_id); if not coalesce((v_org->>'verified')::boolean,false) then raise exception 'EVENT_ORGANIZER_VERIFICATION_REQUIRED'; end if;
    if not kombax_compliance.event_compliance_ready_r630(p_event_id) then raise exception 'EVENT_COMPLIANCE_REQUIRED'; end if;
  end if;
  v_result:=public.app_kombax_event_ticketing_mutate_r6253_pre_commercial_r628(p_event_id,p_payload,p_request_id);
  return v_result||jsonb_build_object('commercial',public.app_kombax_event_commercial_status_r628(p_event_id));
end $function$;
create function kx_owner_ticket_courtesy_review.snapshot(p_event uuid,p_type text,p_subject uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare rowv public.kombax_eventos_publicos;hist jsonb;g uuid;legacy boolean;elig boolean;contracts boolean;compliance boolean;organizer boolean;stripe_ready boolean;vs jsonb;reserved_count integer;delivered_count integer;free_block boolean;
begin
 if not kx_owner_ticket_courtesy_review.scope_ok(p_event,p_type,p_subject) then return null;end if;
 select * into strict rowv from public.kombax_eventos_publicos where id=p_event;
 elig:=kx_owner_ticket_courtesy_review.eligible(p_event,p_type,p_subject,statement_timestamp());g:=kx_owner_ticket_courtesy_review.current_grant(p_event,statement_timestamp());
 free_block:=exists(select 1 from kx_free_event_private.settings where event_id=p_event and enabled) or exists(select 1 from kx_free_event_private.admissions where event_id=p_event and status in('active','used'));
 begin
  legacy:=kx_owner_ticket_courtesy_review.legacy_active(p_event);
  organizer:=coalesce((kombax_compliance.organizer_status_r630(p_event)->>'verified')::boolean,false);
  contracts:=kombax_commercial.event_contracts_ready_r628(p_event);
  compliance:=kombax_compliance.event_compliance_ready_r630(p_event);
  vs:=kombax_payments.event_seller_r625(p_event);
  stripe_ready:=exists(select 1 from kombax_payments.connected_accounts c where c.subject_type=vs->>'subject_type' and c.subject_id=(vs->>'subject_id')::uuid and c.status='active' and c.charges_enabled and c.payouts_enabled and c.configuration_compatible and c.charge_model='direct');
 exception when no_data_found then legacy:=null;organizer:=false;contracts:=null;compliance:=null;stripe_ready:=null;
 when raise_exception then if sqlerrm in('EVENT_BRAND_SHOWCASE_PROVIDER_REQUIRED','EVENT_SELLER_PROFILE_NOT_SUPPORTED','EVENT_SELLER_NOT_RESOLVED') then legacy:=null;organizer:=false;contracts:=null;compliance:=null;stripe_ready:=null;else raise;end if;
 end;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.starts_at desc,x.id),'[]'::jsonb) into hist from
 (select q.id,q.starts_at,q.ends_at,q.max_capacity,q.revoked_at,q.reason from kx_owner_ticket_courtesy_review.grants q where q.event_id=p_event and q.subject_type=p_type and q.subject_id=p_subject order by (q.revoked_at is null and q.ends_at>now()) desc,q.starts_at desc,q.id limit 50)x;
 select count(*) filter(where o.status='pending_payment' and o.expires_at>now())::integer,count(*) filter(where o.status='pending_payment' and o.expires_at>now() and a.delivery_allowed is true)::integer
 into reserved_count,delivered_count from kx_owner_ticket_courtesy_review.attempts a join kombax_payments.payment_attempts pa on pa.id=a.attempt_id join kombax_payments.event_ticket_orders o on o.id=pa.event_ticket_order_id and o.event_id=a.event_id
 where a.event_id=p_event;
 return jsonb_build_object('event_id',p_event,'subject_type',p_type,'subject_id',p_subject,'title',rowv.nombre,'event_state',rowv.estado,'event_start',rowv.fecha_inicio,'event_end',coalesce(rowv.fecha_fin,rowv.fecha_inicio+interval '1 day'),
 'ticket_capacity',rowv.ticket_capacity,'ticketing_configured',rowv.ticketing_enabled,'ticketing_mode',rowv.ticketing_mode,'gate_enabled',coalesce((select enabled from kx_owner_ticket_courtesy_review.gate where singleton),false),
 'eligible',coalesce(elig and legacy=false,false),'legacy_access',legacy,'courtesy_current',g is not null,'effective_commercial_access',case when legacy is null then null else legacy OR g is not null end,
 'free_admission_conflict',free_block,'organizer_verified',organizer,'contracts_ready',contracts,'compliance_ready',compliance,'connected_ready',stripe_ready,'checkout_tested',false,
 'pending_courtesy_reservations',reserved_count,'delivered_courtesy_sessions',delivered_count,'courtesies',hist,'courtesy_activation_charge_minor',0,'payment_status','unconfirmed','existing_sessions_cancelled',false);
end $f$;
revoke all on function kx_owner_ticket_courtesy_review.legacy_active(uuid),kx_owner_ticket_courtesy_review.scope_ok(uuid,text,uuid),kx_owner_ticket_courtesy_review.eligible(uuid,text,uuid,timestamptz),kx_owner_ticket_courtesy_review.current_grant(uuid,timestamptz),kx_owner_ticket_courtesy_review.checkout_guard(uuid,uuid,integer),kx_owner_ticket_courtesy_review.snapshot(uuid,text,uuid) from public,anon,authenticated;
create function public.app_kx_owner_ticket_courtesy_read_review(p_type text,p_subject uuid,p_event uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare x jsonb;
begin
 if not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 x:=kx_owner_ticket_courtesy_review.snapshot(p_event,p_type,p_subject);if x is null then raise exception 'TICKET_COURTESY_SCOPE';end if;
 return x||jsonb_build_object('ok',true,'review_only',true,'revision',md5(x::text),'charge_performed',false);
end $f$;
create function public.app_kx_owner_ticket_courtesy_decide_review(p_type text,p_subject uuid,p_event uuid,p_action text,p_grant uuid,p_start timestamptz,p_end timestamptz,p_reason text,p_revision text,p_request uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare actor uuid:=auth.uid();e boolean;prior kx_owner_ticket_courtesy_review.audit;f jsonb;x jsonb;fresh jsonb;g kx_owner_ticket_courtesy_review.grants;start_at timestamptz:=greatest(now(),p_start);
begin
 if actor is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_type not in('club','direct_profile') or p_type is null or p_subject is null or p_event is null or p_request is null or p_action not in('grant','revoke') or p_action is null or p_confirm is distinct from true or char_length(btrim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'TICKET_COURTESY_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended('kx-ticket-courtesy-request:'||p_request::text,0));
 perform pg_advisory_xact_lock(hashtextextended('kx-event-ticket-courtesy:'||p_event::text,0));
 select enabled into e from kx_owner_ticket_courtesy_review.gate where singleton for share;
 if e is distinct from true then raise exception 'TICKET_COURTESY_REVIEW_OFF' using errcode='42501';end if;
 f:=jsonb_build_object('type',p_type,'subject',p_subject,'event',p_event,'action',p_action,'grant',p_grant,'start',p_start,'end',p_end,'reason',btrim(p_reason),'revision',p_revision);
 select * into prior from kx_owner_ticket_courtesy_review.audit where request_id=p_request;
 if found and(prior.actor<>actor or prior.fingerprint<>f) then raise exception 'TICKET_COURTESY_REQUEST_CONFLICT';end if;
 perform 1 from public.kombax_eventos_publicos where id=p_event for share;
 if not found or not coalesce(kx_owner_ticket_courtesy_review.scope_ok(p_event,p_type,p_subject),false) or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'TICKET_COURTESY_SCOPE';end if;
 x:=kx_owner_ticket_courtesy_review.snapshot(p_event,p_type,p_subject);
 if x is null then raise exception 'TICKET_COURTESY_SCOPE';end if;
 if prior.request_id is not null then return x||jsonb_build_object('ok',true,'review_only',true,'reused',true,'request_id',p_request,'operation',prior.decision,'revision',md5(x::text),'charge_performed',false);end if;
 if p_revision is distinct from md5(x::text) then raise exception 'TICKET_COURTESY_STALE';end if;
 if p_action='grant' then
  if p_grant is not null or p_start is null or p_end is null or p_start<now()-interval '5 minutes' or p_start>now()+interval '90 days' or p_end<=start_at or p_end>start_at+interval '90 days'
   or p_end>(x->>'event_end')::timestamptz or coalesce((x->>'eligible')::boolean,false)=false then raise exception 'TICKET_COURTESY_INELIGIBLE_OR_PERIOD';end if;
  if exists(select 1 from kx_owner_ticket_courtesy_review.grants q where q.event_id=p_event and q.revoked_at is null and q.starts_at<p_end and q.ends_at>start_at) then raise exception 'TICKET_COURTESY_OVERLAP';end if;
  insert into kx_owner_ticket_courtesy_review.grants(event_id,subject_type,subject_id,max_capacity,starts_at,ends_at,created_by,reason) values(p_event,p_type,p_subject,(x->>'ticket_capacity')::integer,start_at,p_end,actor,btrim(p_reason)) returning * into g;
 else
  if p_grant is null or p_start is not null or p_end is not null then raise exception 'TICKET_COURTESY_INVALID';end if;
  select * into g from kx_owner_ticket_courtesy_review.grants where id=p_grant and event_id=p_event and subject_type=p_type and subject_id=p_subject and revoked_at is null for update;
  if not found then raise exception 'TICKET_COURTESY_NOT_REVOCABLE';end if;
  update kx_owner_ticket_courtesy_review.grants set revoked_at=now(),revoked_by=actor,revoke_reason=btrim(p_reason) where id=g.id returning * into g;
 end if;
 fresh:=kx_owner_ticket_courtesy_review.snapshot(p_event,p_type,p_subject);
 if fresh is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'TICKET_COURTESY_SCOPE';end if;
 insert into kx_owner_ticket_courtesy_review.audit(request_id,actor,event_id,subject_type,subject_id,decision,fingerprint,before_state,after_state) values(p_request,actor,p_event,p_type,p_subject,p_action,f,x,fresh);
 return fresh||jsonb_build_object('ok',true,'review_only',true,'reused',false,'request_id',p_request,'operation',p_action,'revision',md5(fresh::text),'charge_performed',false);
end $f$;
revoke all on function public.app_kx_owner_ticket_courtesy_read_review(text,uuid,uuid),public.app_kx_owner_ticket_courtesy_decide_review(text,uuid,uuid,text,uuid,timestamptz,timestamptz,text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_owner_ticket_courtesy_read_review(text,uuid,uuid),public.app_kx_owner_ticket_courtesy_decide_review(text,uuid,uuid,text,uuid,timestamptz,timestamptz,text,text,uuid,boolean) to authenticated;
commit;
