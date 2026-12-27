-- Staging only. No configuration or seller enabled. No bank details, debits or financial records created.
begin;
create schema if not exists kx_showcase_transfer_private;
revoke all on schema kx_showcase_transfer_private from public,anon,authenticated,service_role;
create table kx_showcase_transfer_private.config(singleton boolean primary key default true check(singleton),requests_enabled boolean not null default false,payments_enabled boolean not null default false check(not payments_enabled));
insert into kx_showcase_transfer_private.config(singleton) values(true);
create table kx_showcase_transfer_private.provider_config(provider_id uuid primary key references public.kombax_showcase_marcas(id),enabled boolean not null default false,verified_at timestamptz not null,connected_account_id uuid not null references kombax_payments.connected_accounts(id),payment_configuration text not null check(payment_configuration ~ '^pmc_[A-Za-z0-9]+$'));
create table kx_showcase_transfer_private.requests(id uuid primary key default gen_random_uuid(),buyer_id uuid not null,provider_id uuid not null references public.kombax_showcase_marcas(id),request_key uuid not null unique,items jsonb not null,quote jsonb not null,amount_minor int not null check(amount_minor>0),fee_minor int not null check(fee_minor>=0 and fee_minor<amount_minor),currency text not null default 'EUR' check(currency='EUR'),status text not null default 'requested' check(status in('requested','accepted','declined','cancelled')),created_at timestamptz not null default clock_timestamp(),expires_at timestamptz not null,updated_at timestamptz not null default clock_timestamp(),accepted_by uuid,unique(id,buyer_id));
create table kx_showcase_transfer_private.history(id uuid primary key default gen_random_uuid(),request_id uuid not null references kx_showcase_transfer_private.requests(id),actor uuid not null,operation text not null check(operation in('requested','accepted','declined','cancelled')),at timestamptz not null default clock_timestamp());
create index on kx_showcase_transfer_private.requests(buyer_id,created_at desc);
create index on kx_showcase_transfer_private.requests(provider_id,created_at desc);
alter table kx_showcase_transfer_private.config enable row level security;
alter table kx_showcase_transfer_private.provider_config enable row level security;
alter table kx_showcase_transfer_private.requests enable row level security;
alter table kx_showcase_transfer_private.history enable row level security;
revoke all on all tables in schema kx_showcase_transfer_private from public,anon,authenticated,service_role;

create function kx_showcase_transfer_private.provider_ready(pid uuid) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from kx_showcase_transfer_private.config g join kx_showcase_transfer_private.provider_config c on c.provider_id=pid join kombax_payments.connected_accounts a on a.id=c.connected_account_id and a.subject_type='showcase_provider' and a.subject_id=pid and a.status='active' and a.charges_enabled and a.payouts_enabled and a.configuration_compatible and a.charge_model='direct' where g.singleton and g.requests_enabled and c.enabled and c.verified_at<=now() and c.verified_at>now()-interval '24 hours') and kombax_marketplace.seller_ready_r627(pid) and kombax_commercial.provider_commerce_allowed_r64(pid);
$$;
-- Match the existing private document/financial roles rather than the broader catalog-editor permission.
create function kx_showcase_transfer_private.can_manage(actor uuid,pid uuid) returns boolean language sql stable security definer set search_path='' as $$
select kombax_payments.can_manage_provider(actor,pid) and (exists(select 1 from public.kombax_showcase_gestores g where g.marca_id=pid and g.perfil_id=actor and g.activo and g.rol='responsable') or exists(select 1 from public.kombax_showcase_marcas m join public.miembros_club mc on mc.club_id=m.club_id where m.id=pid and mc.perfil_id=actor and mc.activo and mc.rol in('direccion','secretaria','economia')) or exists(select 1 from public.kombax_showcase_marcas m join public.perfiles_kombax_directos d on d.id=m.perfil_directo_id where m.id=pid and (d.perfil_id=actor or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=d.id and g.perfil_id=actor and g.estado='activo' and g.rol in('owner','admin')))));
$$;
-- Quote is not a hold; existing signed Stripe reservation lifecycle remains the only stock writer.
create function kx_showcase_transfer_private.quote(buyer uuid,items jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare line record;e public.kombax_showcase_elementos;pid uuid;v jsonb;variants int;remaining bigint;reserved bigint;unit int;total bigint:=0;fee int;result jsonb:='[]';count_lines int:=0;
begin
 if buyer is null or jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 20 or octet_length(items::text)>30000 then raise exception 'TRANSFER_REQUEST_INVALID';end if;
 perform public.app_kombax_checkout_adult_gate_r629(buyer,'showcase_order');
 if exists(select 1 from jsonb_array_elements(items) x where jsonb_typeof(x) is distinct from 'object' or coalesce(x->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(x->>'quantity','') !~ '^[1-9][0-9]{0,2}$' or (x ? 'variant' and jsonb_typeof(x->'variant') not in('object','null'))) then raise exception 'TRANSFER_REQUEST_INVALID';end if;
 for line in select (x->>'product_id')::uuid product_id,case when x->'variant' is null or x->'variant'='null'::jsonb then '{}'::jsonb else (x->'variant')-'stock' end variant_key,sum((x->>'quantity')::int) qty from jsonb_array_elements(items) x group by 1,2 order by 1,2 loop
  if line.qty not between 1 and 100 then raise exception 'TRANSFER_REQUEST_INVALID';end if;
  select p.* into e from public.kombax_showcase_elementos p where p.id=line.product_id for update;
  if not found or e.estado<>'publicado' or e.publicado_en is null or e.publicado_en>now() or e.safety_status is distinct from 'allowed' or e.listing_kind is distinct from 'product' or e.commerce_enabled is distinct from true or e.precio_venta is null or e.precio_venta<=0 or upper(e.moneda)<>'EUR' or not exists(select 1 from public.app_kx_public_showcase_browse_r335(e.id,'',null,null,null,1) b where b.can_continue and not b.demo) then raise exception 'TRANSFER_PRODUCT_UNAVAILABLE';end if;
  perform public.app_showcase_checkout_gate_r627(buyer,e.id);
  if pid is null then pid:=e.marca_id;elsif pid is distinct from e.marca_id then raise exception 'TRANSFER_SINGLE_PROVIDER_REQUIRED';end if;
  if not kx_showcase_transfer_private.provider_ready(pid) then raise exception 'TRANSFER_PROVIDER_UNAVAILABLE';end if;
  select coalesce(sum((x->>'quantity')::bigint),0) into remaining from jsonb_array_elements(items) x where (x->>'product_id')::uuid=e.id;
  select coalesce(sum(i.quantity),0) into reserved from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 h on h.id=i.hold_id where i.product_id=e.id and h.state='held' and (h.provider_started_at is not null or h.expires_at>clock_timestamp());
  if remaining>100 or (e.stock is not null and e.stock<reserved+remaining) then raise exception 'TRANSFER_STOCK_UNAVAILABLE';end if;
  v:=null;
  if jsonb_typeof(e.variantes)='array' and jsonb_array_length(e.variantes)>0 then
   select count(*),jsonb_agg(x)->0 into variants,v from jsonb_array_elements(e.variantes) x where x-'stock'=line.variant_key;
   if line.variant_key='{}' or variants<>1 then raise exception 'TRANSFER_VARIANT_INVALID';end if;
   if v?'stock' then
    if coalesce(v->>'stock','') !~ '^[0-9]{1,9}$' then raise exception 'TRANSFER_VARIANT_INVALID';end if;
    select coalesce(sum(i.quantity),0) into reserved from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 h on h.id=i.hold_id where i.product_id=e.id and i.variant_key=line.variant_key and h.state='held' and (h.provider_started_at is not null or h.expires_at>clock_timestamp());
    if (v->>'stock')::bigint<reserved+line.qty then raise exception 'TRANSFER_STOCK_UNAVAILABLE';end if;
   end if;
  elsif line.variant_key<>'{}' then raise exception 'TRANSFER_VARIANT_INVALID';end if;
  if e.stock is null and not coalesce(v?'stock',false) and e.fulfillment is distinct from 'digital' then raise exception 'TRANSFER_STOCK_UNAVAILABLE';end if;
  unit:=round(e.precio_venta*100)::int;if unit<=0 then raise exception 'TRANSFER_PRODUCT_UNAVAILABLE';end if;
  total:=total+unit::bigint*line.qty;if total>100000000 then raise exception 'TRANSFER_AMOUNT_LIMIT';end if;
  result:=result||jsonb_build_array(jsonb_build_object('product_id',e.id,'name',e.nombre,'quantity',line.qty,'unit_amount_minor',unit,'variant',line.variant_key));count_lines:=count_lines+1;
 end loop;
 if count_lines<1 then raise exception 'TRANSFER_REQUEST_INVALID';end if;
 fee:=kombax_payments.resolve_fee_minor('showcase',total::int,'showcase_provider',pid);
 if fee is null or fee<0 or fee>=total then raise exception 'TRANSFER_FEE_UNAVAILABLE';end if;
 return jsonb_build_object('provider_id',pid,'amount_minor',total,'fee_minor',fee,'currency','EUR','lines',result);
end $$;
revoke all on all functions in schema kx_showcase_transfer_private from public,anon,authenticated,service_role;
create function public.app_kx_showcase_transfer_availability_v1(p_product_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('request_available',exists(select 1 from public.kombax_showcase_elementos e join public.app_kx_public_showcase_browse_r335(p_product_id,'',null,null,null,1) b on b.id=e.id and b.can_continue and not b.demo where e.id=p_product_id and e.listing_kind='product' and e.commerce_enabled and e.precio_venta>0 and kx_showcase_transfer_private.provider_ready(e.marca_id)),'payment_available',false);
$$;
create function kx_showcase_transfer_private.dto(r kx_showcase_transfer_private.requests) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('id',r.id,'provider_id',r.provider_id,'seller_name',(select m.nombre from public.kombax_showcase_marcas m where m.id=r.provider_id),'lines',r.quote->'lines','status',case when r.status in('accepted','requested') and r.expires_at<=clock_timestamp() then 'expired' else r.status end,'amount_minor',r.amount_minor,'currency',r.currency,'created_at',r.created_at,'expires_at',r.expires_at,'payment_available',false,'stock_reserved',false);
$$;
create function public.app_kx_showcase_transfer_request_v1(p_items jsonb,p_request_key uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();r kx_showcase_transfer_private.requests;q jsonb;
begin
 if actor is null or p_request_key is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'TRANSFER_REQUEST_FORBIDDEN';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_key::text,0));
 select * into r from kx_showcase_transfer_private.requests where request_key=p_request_key;
 if found then
  if r.buyer_id is distinct from actor or r.items is distinct from p_items then raise exception 'TRANSFER_REQUEST_KEY_REUSED';end if;
  return kx_showcase_transfer_private.dto(r);
 end if;
 q:=kx_showcase_transfer_private.quote(actor,p_items);
 if kombax_payments.can_manage_provider(actor,(q->>'provider_id')::uuid) then raise exception 'TRANSFER_SELF_PURCHASE';end if;
 -- Bound active requests per buyer; do not make a stock hold or order before certified payment flow.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,1));
 if (select count(*) from kx_showcase_transfer_private.requests where buyer_id=actor and status in('requested','accepted') and expires_at>clock_timestamp())>=10 then raise exception 'TRANSFER_REQUEST_LIMIT';end if;
 insert into kx_showcase_transfer_private.requests(buyer_id,provider_id,request_key,items,quote,amount_minor,fee_minor,expires_at) values(actor,(q->>'provider_id')::uuid,p_request_key,p_items,q,(q->>'amount_minor')::int,(q->>'fee_minor')::int,clock_timestamp()+interval '24 hours') returning * into r;
 insert into kx_showcase_transfer_private.history(request_id,actor,operation) values(r.id,actor,'requested');return kx_showcase_transfer_private.dto(r);
end $$;
create function public.app_kx_showcase_transfer_list_v1(p_provider_id uuid default null) returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'TRANSFER_REQUEST_FORBIDDEN';end if;
 if p_provider_id is not null and not kx_showcase_transfer_private.can_manage(actor,p_provider_id) then raise exception 'TRANSFER_REQUEST_FORBIDDEN';end if;
 return query select kx_showcase_transfer_private.dto(r) from kx_showcase_transfer_private.requests r where (p_provider_id is null and r.buyer_id=actor) or (p_provider_id is not null and r.provider_id=p_provider_id) order by r.created_at desc limit 100;
end $$;
create function public.app_kx_showcase_transfer_action_v1(p_id uuid,p_operation text,p_provider_id uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();r kx_showcase_transfer_private.requests;q jsonb;next_status text;
begin
 if actor is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or p_operation is null or p_operation not in('accept','decline','cancel') then raise exception 'TRANSFER_REQUEST_FORBIDDEN';end if;
 select * into r from kx_showcase_transfer_private.requests where id=p_id for update;if not found then raise exception 'TRANSFER_REQUEST_FORBIDDEN';end if;
 if p_operation='cancel' then
  if actor is distinct from r.buyer_id or p_provider_id is not null then raise exception 'TRANSFER_REQUEST_FORBIDDEN';end if;next_status:='cancelled';
 else
  if p_provider_id is distinct from r.provider_id or not kx_showcase_transfer_private.can_manage(actor,r.provider_id) or actor=r.buyer_id then raise exception 'TRANSFER_REQUEST_FORBIDDEN';end if;
  next_status:=case when p_operation='accept' then 'accepted' else 'declined' end;
 end if;
 if r.status=next_status then return kx_showcase_transfer_private.dto(r);end if;
 if r.expires_at<=clock_timestamp() or r.status not in('requested','accepted') or (r.status='accepted' and p_operation<>'cancel') then raise exception 'TRANSFER_STATE_INVALID';end if;
 if next_status='accepted' then
  q:=kx_showcase_transfer_private.quote(r.buyer_id,r.items);
  if q is distinct from r.quote then raise exception 'TRANSFER_QUOTE_CHANGED';end if;
 end if;
 update kx_showcase_transfer_private.requests set status=next_status,updated_at=clock_timestamp(),accepted_by=case when next_status='accepted' then actor else accepted_by end where id=r.id returning * into r;
 insert into kx_showcase_transfer_private.history(request_id,actor,operation) values(r.id,actor,next_status);return kx_showcase_transfer_private.dto(r);
end $$;
revoke all on all functions in schema kx_showcase_transfer_private from public,anon,authenticated,service_role;
revoke all on function public.app_kx_showcase_transfer_availability_v1(uuid),public.app_kx_showcase_transfer_request_v1(jsonb,uuid),public.app_kx_showcase_transfer_list_v1(uuid),public.app_kx_showcase_transfer_action_v1(uuid,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_showcase_transfer_availability_v1(uuid),public.app_kx_showcase_transfer_request_v1(jsonb,uuid),public.app_kx_showcase_transfer_list_v1(uuid),public.app_kx_showcase_transfer_action_v1(uuid,text,uuid) to authenticated;
commit;
