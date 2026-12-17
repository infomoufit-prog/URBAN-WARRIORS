begin;

create table kombax_payments.club_counter_sales_r282(
  id uuid primary key default gen_random_uuid(),
  sale_number bigint generated always as identity unique,
  club_id uuid not null references public.clubes(id) on delete restrict,
  member_id uuid references public.socios(id) on delete restrict,
  buyer_name text not null check(length(buyer_name) between 2 and 120),
  concept text not null check(length(concept) between 2 and 180),
  amount_minor integer not null check(amount_minor between 1 and 10000000),
  method text not null check(method in('cash','bank_transfer')),
  status text not null check(status in('pending','paid')),
  bank_reference text,
  requested_by uuid not null,
  request_id uuid not null,
  paid_at timestamptz,
  verified_by uuid,
  created_at timestamptz not null default now(),
  unique(club_id,requested_by,request_id),
  check((paid_at is not null)=(status='paid')),
  check((verified_by is not null)=(status='paid'))
);
create unique index club_counter_unique_bank_r282 on kombax_payments.club_counter_sales_r282(club_id,lower(bank_reference)) where method='bank_transfer' and status='paid';
create index club_counter_sales_recent_r282 on kombax_payments.club_counter_sales_r282(club_id,created_at desc);
alter table kombax_payments.club_counter_sales_r282 enable row level security;
revoke all on kombax_payments.club_counter_sales_r282 from public,anon,authenticated;
grant all on kombax_payments.club_counter_sales_r282 to service_role;
create function kombax_payments.club_counter_view_r282(v kombax_payments.club_counter_sales_r282)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',v.id,'buyer_name',v.buyer_name,'concept',v.concept,'amount_minor',v.amount_minor,
 'method',v.method,'status',v.status,'reference','KX-'||v.sale_number,'receipt',case when v.status='paid' then 'VENTA-'||v.sale_number end,
 'paid_at',v.paid_at,'created_at',v.created_at)
$$;
revoke all on function kombax_payments.club_counter_view_r282(kombax_payments.club_counter_sales_r282) from public,anon,authenticated;

create function public.app_kx_counter_sale_create_r282(p_club_id uuid,p_request_id uuid,p_member_id uuid,p_buyer_name text,p_concept text,p_amount_minor integer,p_method text,p_cash_received boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_name text; v_concept text:=trim(coalesce(p_concept,'')); v kombax_payments.club_counter_sales_r282;
begin
  if v_actor is null or not coalesce(public.tiene_rol_club(p_club_id,'direccion','secretaria','economia'),false) then raise exception 'COUNTER_NOT_ALLOWED'; end if;
  if p_request_id is null or p_amount_minor is null or p_amount_minor not between 1 and 10000000
     or p_method is null or p_method not in('cash','bank_transfer') or length(v_concept) not between 2 and 180
  then raise exception 'COUNTER_INVALID'; end if;
  if p_method='cash' and p_cash_received is distinct from true then raise exception 'COUNTER_CONFIRM_CASH'; end if;
  if p_member_id is not null then
    select trim(concat_ws(' ',s.nombre,s.apellidos)) into v_name from public.socios s where s.club_id=p_club_id and s.id=p_member_id and s.estado='activo';
    if not found then raise exception 'COUNTER_MEMBER_NOT_FOUND'; end if;
  else v_name:=trim(coalesce(p_buyer_name,'')); end if;
  if coalesce(length(v_name),0) not between 2 and 120 then raise exception 'COUNTER_BUYER_REQUIRED'; end if;
  insert into kombax_payments.club_counter_sales_r282(club_id,member_id,buyer_name,concept,amount_minor,method,status,requested_by,request_id,paid_at,verified_by)
  values(p_club_id,p_member_id,v_name,v_concept,p_amount_minor,p_method,case when p_method='cash' then 'paid' else 'pending' end,v_actor,p_request_id,
    case when p_method='cash' then now() end,case when p_method='cash' then v_actor end)
  on conflict(club_id,requested_by,request_id) do nothing returning * into v;
  if v.id is null then
    select * into v from kombax_payments.club_counter_sales_r282 where club_id=p_club_id and requested_by=v_actor and request_id=p_request_id;
    if row(v.member_id,v.buyer_name,v.concept,v.amount_minor,v.method)
       is distinct from row(p_member_id,v_name,v_concept,p_amount_minor,p_method)
    then raise exception 'COUNTER_REQUEST_CHANGED'; end if;
  end if;
  return kombax_payments.club_counter_view_r282(v);
end $$;

create function public.app_kx_counter_transfer_verify_r282(p_club_id uuid,p_sale_id uuid,p_bank_reference text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_ref text:=trim(coalesce(p_bank_reference,'')); v kombax_payments.club_counter_sales_r282;
begin
  if v_actor is null or not coalesce(public.tiene_rol_club(p_club_id,'direccion','secretaria','economia'),false) then raise exception 'COUNTER_NOT_ALLOWED'; end if;
  if length(v_ref) not between 3 and 120 then raise exception 'COUNTER_REFERENCE_REQUIRED'; end if;
  select * into v from kombax_payments.club_counter_sales_r282 where club_id=p_club_id and id=p_sale_id and method='bank_transfer' for update;
  if not found then raise exception 'COUNTER_TRANSFER_NOT_FOUND'; end if;
  if v.status='paid' then
    if v.bank_reference is distinct from v_ref then raise exception 'COUNTER_ALREADY_VERIFIED'; end if;
    return kombax_payments.club_counter_view_r282(v);
  end if;
  update kombax_payments.club_counter_sales_r282 set status='paid',paid_at=now(),verified_by=v_actor,bank_reference=v_ref where id=v.id returning * into v;
  return kombax_payments.club_counter_view_r282(v);
end $$;

create function public.app_kx_counter_sales_list_r282(p_club_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not coalesce(public.tiene_rol_club(p_club_id,'direccion','secretaria','economia'),false) then raise exception 'COUNTER_NOT_ALLOWED'; end if;
  return (select coalesce(jsonb_agg(kombax_payments.club_counter_view_r282(v.sale) order by (v.sale).created_at desc),'[]'::jsonb)
    from (select s as sale from kombax_payments.club_counter_sales_r282 s where club_id=p_club_id order by created_at desc limit 60) v);
end $$;
revoke all on function public.app_kx_counter_sale_create_r282(uuid,uuid,uuid,text,text,integer,text,boolean),
 public.app_kx_counter_transfer_verify_r282(uuid,uuid,text),public.app_kx_counter_sales_list_r282(uuid) from public,anon;
grant execute on function public.app_kx_counter_sale_create_r282(uuid,uuid,uuid,text,text,integer,text,boolean),
 public.app_kx_counter_transfer_verify_r282(uuid,uuid,text),public.app_kx_counter_sales_list_r282(uuid) to authenticated;
commit;
