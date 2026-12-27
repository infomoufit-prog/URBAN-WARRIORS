-- Additive read model only. No activation, checkout mutation, seller/account detail or payment instruction.
begin;
do $$ begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kx_public_showcase_browse_v2(uuid,text,text,timestamptz,uuid,integer)') and md5(prosrc)='4243d9fbb871153227ddc20b3072e2d9') then raise exception 'SHOWCASE_MODE_BASE_DRIFT';end if;
end $$;
create function public.app_kx_public_showcase_browse_v3(p_id uuid default null,p_query text default '',p_categoria text default null,p_cursor timestamptz default null,p_cursor_id uuid default null,p_limit integer default 24)
returns table(id uuid,slug text,nombre text,resumen text,descripcion text,imagen_url text,precio_orientativo numeric,moneda text,marca_nombre text,categoria_nombre text,categoria_slug text,sujeto_tipo text,publicado_en timestamptz,demo boolean,can_continue boolean,commercial_mode text,commercial_pending_reason text)
language sql stable security definer set search_path='' as $$
 select r.id,r.slug,r.nombre,r.resumen,r.descripcion,r.imagen_url,r.precio_orientativo,r.moneda,r.marca_nombre,r.categoria_nombre,r.categoria_slug,r.sujeto_tipo,r.publicado_en,r.demo,r.can_continue,
 case when r.commercial_mode in('sale','sale_pending') and verdict.reason is not null then 'sale_pending' else r.commercial_mode end,verdict.reason
 from public.app_kx_public_showcase_browse_v2(p_id,p_query,p_categoria,p_cursor,p_cursor_id,p_limit) r
 join public.kombax_showcase_elementos e on e.id=r.id
 cross join lateral (select case when jsonb_typeof(e.variantes)='array' then e.variantes else '[]'::jsonb end as data) variants
 cross join lateral (select case
  when r.commercial_mode not in('sale','sale_pending') then null
  when e.precio_venta is null or e.precio_venta<=0 or upper(coalesce(e.moneda,''))<>'EUR' then 'salePendingPrice'
  when e.stock is not null and e.stock<=coalesce((select sum(i.quantity) from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 h on h.id=i.hold_id where i.product_id=e.id and h.state='held' and (h.provider_started_at is not null or h.expires_at>now())),0) then 'salePendingStock'
  when jsonb_array_length(variants.data)>0 and not exists(
      select 1 from jsonb_array_elements(variants.data) v(value)
      where jsonb_typeof(v.value)='object' and v.value-'stock'<>'{}'::jsonb
      and (select count(*) from jsonb_array_elements(variants.data) x(value) where x.value-'stock'=v.value-'stock')=1
      and case when v.value?'stock' then case when coalesce(v.value->>'stock','') ~ '^[0-9]{1,9}$' then (v.value->>'stock')::bigint>coalesce((select sum(i.quantity) from kombax_payments.showcase_stock_hold_items_v1 i join kombax_payments.showcase_stock_holds_v1 h on h.id=i.hold_id where i.product_id=e.id and i.variant_key=v.value-'stock' and h.state='held' and (h.provider_started_at is not null or h.expires_at>now())),0) else false end else e.stock is not null or e.fulfillment='digital' end
  ) then 'salePendingStock'
  when e.stock is null and e.fulfillment is distinct from 'digital' and jsonb_array_length(variants.data)=0 then 'salePendingStock'
  when not coalesce(kombax_commercial.provider_commerce_allowed_r64(e.marca_id),false) then 'salePendingPlan'
  when not coalesce(kombax_marketplace.seller_ready_r627(e.marca_id),false) or not exists(select 1 from kombax_payments.connected_accounts a left join kombax_payments.payment_method_preferences_r80 p on p.subject_type=a.subject_type and p.subject_id=a.subject_id where a.subject_type='showcase_provider' and a.subject_id=e.marca_id and a.status='active' and a.charges_enabled and a.payouts_enabled and a.configuration_compatible and a.charge_model='direct' and coalesce(p.card_enabled,true) and coalesce(a.card_payments_status,case when a.charges_enabled then 'active' end,'inactive')='active') then 'salePendingPayment'
  when r.commercial_mode='sale_pending' then 'salePendingPayment'
  else null end reason) verdict
 order by r.publicado_en desc,r.id desc;
$$;
revoke all on function public.app_kx_public_showcase_browse_v3(uuid,text,text,timestamptz,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_showcase_browse_v3(uuid,text,text,timestamptz,uuid,integer) to anon,authenticated;
commit;
