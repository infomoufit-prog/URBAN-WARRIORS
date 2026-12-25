-- Add-only: no modification of ticket, payment, refund or webhook routines.
-- Review and execute only after isolated regression and production drift checks.
begin;
create schema if not exists kx_event_payment_docs_private;
revoke all on schema kx_event_payment_docs_private from public,anon,authenticated;
create table kx_event_payment_docs_private.receipts (
 order_id uuid primary key references kombax_payments.event_ticket_orders(id) on delete restrict,
 reference text not null unique,
 snapshot jsonb not null,
 issued_by uuid not null,
 issued_at timestamptz not null default now()
);
alter table kx_event_payment_docs_private.receipts enable row level security;
revoke all on table kx_event_payment_docs_private.receipts from public,anon,authenticated;

-- Neither ticket scanning staff, support impersonation nor a platform administrator alone
-- authorizes a seller document. Use the actual seller on the original order, not a
-- freshly recomputed seller or arbitrary event/subject parameters from the browser.
create function kx_event_payment_docs_private.organizer_allowed(o kombax_payments.event_ticket_orders,p_uid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select p_uid is not null and case o.seller_subject_type
 when 'club' then exists(select 1 from public.miembros_club m where m.club_id=o.seller_subject_id and m.perfil_id=p_uid and m.activo and m.rol in('direccion','secretaria','economia'))
 when 'showcase_provider' then exists(select 1 from public.kombax_showcase_marcas m where m.id=o.seller_subject_id and (
   exists(select 1 from public.kombax_showcase_gestores g where g.marca_id=m.id and g.perfil_id=p_uid and g.activo)
   or exists(select 1 from public.miembros_club mc where mc.club_id=m.club_id and mc.perfil_id=p_uid and mc.activo and mc.rol in('direccion','secretaria','economia'))
   or exists(select 1 from public.perfiles_kombax_directos d where d.id=m.perfil_directo_id and d.tipo='marca' and d.estado='activo' and (d.perfil_id=p_uid or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=d.id and g.perfil_id=p_uid and g.estado='activo' and g.rol in('owner','admin'))))))
 when 'event_organizer' then exists(select 1 from public.perfiles_kombax_directos d where d.id=o.seller_subject_id and d.estado='activo' and d.tipo in('profesional','competidor') and (d.perfil_id=p_uid or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=d.id and g.perfil_id=p_uid and g.estado='activo' and g.rol in('owner','admin'))))
 when 'federation' then exists(select 1 from public.perfiles_kombax_directos d where d.id=o.seller_subject_id and d.tipo='federacion' and d.estado='activo' and (d.perfil_id=p_uid or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=d.id and g.perfil_id=p_uid and g.estado='activo' and g.rol in('owner','admin')) or exists(select 1 from public.kombax_federation_team_v200 t where t.federation_profile_id=d.id and t.perfil_id=p_uid and t.status='active' and t.role_code='presidencia')))
 else false end
$$;
revoke all on function kx_event_payment_docs_private.organizer_allowed(kombax_payments.event_ticket_orders,uuid) from public,anon,authenticated;

create function public.app_kx_event_payment_document_v1(p_order_id uuid,p_event_id uuid,p_role text,p_kind text,p_confirm boolean default false)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 o kombax_payments.event_ticket_orders;
 a kombax_payments.payment_attempts;
 u uuid:=auth.uid();
 d kx_event_payment_docs_private.receipts;
 s jsonb; v_status jsonb;
 v_count integer; v_refunds bigint; v_face_refunds bigint; v_fee_refunds bigint;
 v_event_name text;v_number text;v_modes integer;v_test_mode boolean; v_brand jsonb;v_logo text;v_banner text;v_logos jsonb;
begin
 if u is null or p_role is null or p_role not in('buyer','organizer') or p_kind is null or p_kind not in('receipt','invoice_draft') or p_confirm is null then raise exception 'EVENT_DOCUMENT_FORBIDDEN';end if;
 -- A row lock also serializes issue races and prevents a concurrent order-state update
 -- between validation and snapshot. Preview never inserts or changes any order.
 select * into o from kombax_payments.event_ticket_orders where id=p_order_id and event_id=p_event_id for update;
 if o.id is null or (p_role='buyer' and o.buyer_user_id is distinct from u)
   or (p_role='organizer' and not kx_event_payment_docs_private.organizer_allowed(o,u)) then raise exception 'EVENT_DOCUMENT_FORBIDDEN';end if;
 if o.paid_at is null or o.status not in('paid','refunded','disputed','cancelled') or o.checkout_total_minor<=0
   or o.currency is distinct from 'EUR' or o.stripe_payment_intent_id is null or o.quantity<1
   or o.amount_total_minor<>o.unit_amount_minor::bigint*o.quantity or o.checkout_total_minor<>o.amount_total_minor::bigint+o.buyer_service_fee_minor then
   raise exception 'EVENT_PAYMENT_NOT_CONFIRMED';end if;
 -- Match trusted, webhook-recorded settlement by original order, payer, connected account,
 -- amount, currency and payment intent. Refunded attempts are historical evidence of payment.
 select count(*) into v_count from kombax_payments.payment_attempts x join kombax_payments.connected_accounts c on c.id=x.connected_account_id
 where x.event_ticket_order_id=o.id and x.kind='event_ticket' and x.actor_user_id=o.buyer_user_id and x.status in('succeeded','refunded','disputed')
   and x.stripe_payment_intent_id=o.stripe_payment_intent_id and x.currency=o.currency
   and c.subject_type=o.seller_subject_type and c.subject_id=o.seller_subject_id and c.charge_model='direct'
   and x.amount_minor=o.checkout_total_minor and x.seller_amount_minor=o.amount_total_minor and x.buyer_service_fee_minor=o.buyer_service_fee_minor
   and x.platform_fee_minor>=o.buyer_service_fee_minor and x.platform_fee_minor<=x.amount_minor;
 if v_count<>1 then raise exception 'EVENT_PAYMENT_NOT_RECONCILED';end if;
 select x.* into strict a from kombax_payments.payment_attempts x where x.event_ticket_order_id=o.id and x.stripe_payment_intent_id=o.stripe_payment_intent_id and x.status in('succeeded','refunded','disputed');
 -- New checkouts bind mode before Stripe creation and attach exact session/expiry.
 if a.stripe_livemode is null or a.stripe_checkout_session_id is null or a.stripe_checkout_session_id is distinct from o.stripe_checkout_session_id or a.stripe_checkout_expires_at is null then raise exception 'EVENT_PAYMENT_MODE_UNBOUND';end if;
 -- Require at least one valid processed signed webhook, exact account, intent,
 -- amount, currency and live/test mode. Do not equate an admin/manual write to settlement.
 select count(distinct w.livemode),bool_and(not w.livemode) into v_modes,v_test_mode
 from kombax_payments.webhook_events w join kombax_payments.connected_accounts c on c.id=a.connected_account_id
 where w.status='processed' and w.livemode is not null and w.processed_at is not null
   and w.stripe_account_id=c.stripe_account_id and w.payload->>'account'=c.stripe_account_id
   and w.payload->>'id'=w.stripe_event_id and w.payload->>'type'=w.event_type
   and w.payload->'livemode'=to_jsonb(w.livemode) and w.payload#>'{data,object,livemode}'=to_jsonb(w.livemode)
   and lower(w.payload#>>'{data,object,currency}')=lower(o.currency)
   and ((w.event_type='payment_intent.succeeded' and w.payload#>>'{data,object,id}'=o.stripe_payment_intent_id
     and w.payload#>>'{data,object,status}'='succeeded' and w.payload#>'{data,object,amount_received}'=to_jsonb(o.checkout_total_minor)
     and w.payload#>'{data,object,amount}'=to_jsonb(o.checkout_total_minor))
     or (w.event_type in('checkout.session.completed','checkout.session.async_payment_succeeded')
     and w.payload#>>'{data,object,id}'=o.stripe_checkout_session_id
     and w.payload#>>'{data,object,payment_status}'='paid' and w.payload#>>'{data,object,status}'='complete'
     and w.payload#>>'{data,object,payment_intent}'=o.stripe_payment_intent_id
     and w.payload#>'{data,object,amount_total}'=to_jsonb(o.checkout_total_minor)));
 if v_modes<>1 or v_test_mode is null or v_test_mode is distinct from not a.stripe_livemode then raise exception 'EVENT_WEBHOOK_EVIDENCE_REQUIRED';end if;
 -- Totals are read from confirmed refunds, not untrusted customer reports or requests.
 select coalesce(sum(r.amount_succeeded_minor),0),coalesce(sum(r.seller_amount_refunded_minor),0),coalesce(sum(r.platform_fee_refunded_minor),0)
 into v_refunds,v_face_refunds,v_fee_refunds from kombax_payments.commerce_refunds_r65 r
 where r.event_ticket_order_id=o.id and r.status='succeeded' and r.currency=o.currency and r.connected_account_id=a.connected_account_id and r.stripe_payment_intent_id=o.stripe_payment_intent_id;
 if ((o.status='refunded' or o.refund_state='refunded') and v_refunds<>o.checkout_total_minor) or (o.refund_state='partially_refunded' and (v_refunds<=0 or v_refunds>=o.checkout_total_minor)) or v_refunds<0 or v_refunds>o.checkout_total_minor or v_face_refunds<0 or v_face_refunds>o.amount_total_minor or v_fee_refunds<0 or v_fee_refunds>a.platform_fee_minor then raise exception 'EVENT_REFUND_NOT_RECONCILED';end if;
 if exists(select 1 from kombax_payments.commerce_refunds_r65 r where r.event_ticket_order_id=o.id and r.status='succeeded' and (r.currency is distinct from o.currency or r.connected_account_id is distinct from a.connected_account_id or r.stripe_payment_intent_id is distinct from o.stripe_payment_intent_id)) then raise exception 'EVENT_REFUND_NOT_RECONCILED';end if;
 v_status:=jsonb_build_object('payment_status',o.status,'refund_state',o.refund_state,'refunded_minor',v_refunds,'balance_minor',o.checkout_total_minor-v_refunds,'observed_at',now());
 select nombre,coalesce(nullif(banner_url,''),nullif(cartel_url,'')) into v_event_name,v_banner from public.kombax_eventos_publicos where id=o.event_id;
 -- Branding comes only from the original seller and explicitly selected, accepted, visible event labels.
 if o.seller_subject_type='club' then
   select nullif(c.logo_url,'') into v_logo from public.clubes c where c.id=o.seller_subject_id;
 elsif o.seller_subject_type='showcase_provider' then
   select nullif(m.logo_url,'') into v_logo from public.kombax_showcase_marcas m where m.id=o.seller_subject_id;
 else
   select nullif(sp.avatar_url,'') into v_logo from public.kombax_social_perfiles sp
   where sp.perfil_directo_id=o.seller_subject_id and sp.visible and sp.estado='activo'
   order by sp.id limit 1;
 end if;
 select coalesce(jsonb_agg(q.item order by q.ordinal),'[]'::jsonb) into v_logos from (
  select jsonb_build_object('name',coalesce(nullif(sp.nombre_publico,''),nullif(e.nombre_externo,''),'Organizador'),'logo',coalesce(nullif(sp.avatar_url,''),case when e.social_profile_id is null then nullif(e.logo_url_externo,'') end),'role',e.rol) item,
     array_position(ev.ticket_logo_entity_ids,e.id) ordinal
  from public.kombax_eventos_publicos ev join public.kombax_evento_entidades e on e.evento_id=ev.id and e.id=any(ev.ticket_logo_entity_ids)
  left join public.kombax_social_perfiles sp on sp.id=e.social_profile_id and sp.visible and sp.estado='activo'
  where ev.id=o.event_id and e.estado='aceptada'
    and (nullif(sp.avatar_url,'') is not null or (e.social_profile_id is null and nullif(e.logo_url_externo,'') is not null))
  order by array_position(ev.ticket_logo_entity_ids,e.id),e.id limit 6
 ) q;
 v_brand:=jsonb_build_object('name',o.seller_name,'logo',v_logo,'banner',v_banner,'logos',v_logos);
 select * into d from kx_event_payment_docs_private.receipts where order_id=o.id;
 v_number:=case when v_test_mode then 'DEMO-' else '' end||'KXEVT-PAY-'||o.order_number;
 s:=jsonb_build_object('order_id',o.id,'order_number',o.order_number,'event_id',o.event_id,'event_name',coalesce(v_event_name,'Evento KOMBAX'),'seller_name',o.seller_name,'paid_at',o.paid_at,'quantity',o.quantity,'tier',o.ticket_tier_name,'currency',o.currency,'unit_amount_minor',o.unit_amount_minor,'face_minor',o.amount_total_minor,'buyer_service_fee_minor',o.buyer_service_fee_minor,'total_minor',o.checkout_total_minor,'platform_fee_minor',a.platform_fee_minor,'test_mode',v_test_mode,'branding',v_brand);
 if d.order_id is not null then
   -- Frozen original snapshot; refund and dispute information remains live, separately.
   if d.reference<>v_number or (d.snapshot-'event_name'-'branding') is distinct from (s-'event_name'-'branding') then raise exception 'EVENT_DOCUMENT_REVIEW_REQUIRED';end if;
   s:=d.snapshot;
 end if;
 if p_kind='invoice_draft' then
   if p_confirm then raise exception 'EVENT_FISCAL_ISSUANCE_UNAVAILABLE';end if;
   -- No tax number / tax rate / VAT invented; no fiscal number; platform fee not an organizer sale.
   if o.status<>'paid' or v_refunds<>0 or o.refund_state not in('none','not_requested','not_required') then raise exception 'EVENT_INVOICE_DRAFT_REVIEW_REQUIRED';end if;
   return jsonb_build_object('kind','invoice_draft','formal_available',false,'issued',false,'reference',null,'snapshot',s-'platform_fee_minor','current',v_status,'missing',jsonb_build_array('issuer_tax_identity','recipient_tax_identity','tax_treatment','sif_validation'));
 end if;
 if p_confirm and d.order_id is null then
   insert into kx_event_payment_docs_private.receipts(order_id,reference,snapshot,issued_by) values(o.id,v_number,s,u)
   on conflict(order_id) do nothing returning * into d;
   if d.order_id is null then select * into strict d from kx_event_payment_docs_private.receipts where order_id=o.id;end if;
   s:=d.snapshot;
 end if;
 if p_role='organizer' then
   v_status:=v_status||jsonb_build_object('face_refunds_minor',v_face_refunds,'platform_fee_refunds_minor',v_fee_refunds,'estimated_net_minor',greatest(0,o.checkout_total_minor::bigint-v_refunds-(a.platform_fee_minor::bigint-v_fee_refunds)));
 else s:=s-'platform_fee_minor';end if;
 return jsonb_build_object('kind','receipt','formal_available',false,'issued',d.order_id is not null,'reference',d.reference,'issued_at',d.issued_at,'snapshot',s,'current',v_status);
end $$;
revoke all on function public.app_kx_event_payment_document_v1(uuid,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_event_payment_document_v1(uuid,uuid,text,text,boolean) to authenticated;
commit;
