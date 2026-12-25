-- REVIEW ONLY. Requires event reconciliation guard (stripe_livemode, session expiry).
-- Paid admission access is distinct from free-event admissions, which remain unchanged.
begin;
do $$ begin
 if md5(pg_get_functiondef('public.app_kombax_my_event_tickets_r6253(integer)'::regprocedure)) <> '4c881cd550dcf624e275dfd110ce27d8'
 or md5(pg_get_functiondef('public.app_kombax_event_ticket_checkin_r6252(uuid,text)'::regprocedure)) <> 'd6c53693622321a7e73b72bff06f4848'
 or md5(pg_get_functiondef('public.app_kombax_event_ticket_mutate_r625(text,jsonb,uuid)'::regprocedure)) <> 'a0250c2478a29f7998c284d2a4787afb' then raise exception 'EVENT_PAID_ACCESS_SCHEMA_DRIFT';end if;
end $$;

-- Mode is read from the exact original order/attempt plus processed signed evidence.
-- TRUE = live, FALSE = sandbox, NULL = unverified. Only TRUE can authorize real access.
create function kombax_payments.event_order_paid_mode_v1(o kombax_payments.event_ticket_orders)
returns boolean language sql stable security definer set search_path='' as $$
 select case when count(*)=1 then bool_and(a.stripe_livemode) else null end
 from kombax_payments.payment_attempts a join kombax_payments.connected_accounts c on c.id=a.connected_account_id
 where o.paid_at is not null and o.checkout_total_minor>0 and o.stripe_payment_intent_id is not null and o.stripe_checkout_session_id is not null
   and a.event_ticket_order_id=o.id and a.kind='event_ticket' and a.actor_user_id=o.buyer_user_id and a.order_id is null and a.cuota_id is null
   and a.status in('succeeded','refunded','disputed') and a.stripe_livemode is not null and a.stripe_checkout_expires_at is not null
   and a.stripe_checkout_session_id=o.stripe_checkout_session_id and a.stripe_payment_intent_id=o.stripe_payment_intent_id
   and a.currency=o.currency and a.amount_minor=o.checkout_total_minor and a.seller_amount_minor=o.amount_total_minor and a.buyer_service_fee_minor=o.buyer_service_fee_minor
   and c.subject_type=o.seller_subject_type and c.subject_id=o.seller_subject_id and c.charge_model='direct'
   and exists(select 1 from kombax_payments.webhook_events w
    where w.status='processed' and w.processed_at is not null and w.livemode=a.stripe_livemode
      and w.stripe_account_id=c.stripe_account_id and w.payload->>'account'=c.stripe_account_id
      and w.payload->>'id'=w.stripe_event_id and w.payload->>'type'=w.event_type
      and w.payload->'livemode'=to_jsonb(w.livemode) and w.payload#>'{data,object,livemode}'=to_jsonb(w.livemode)
      and lower(w.payload#>>'{data,object,currency}')=lower(o.currency)
      and ((w.event_type='payment_intent.succeeded' and w.payload#>>'{data,object,id}'=o.stripe_payment_intent_id and w.payload#>>'{data,object,status}'='succeeded'
        and w.payload#>'{data,object,amount}'=to_jsonb(o.checkout_total_minor) and w.payload#>'{data,object,amount_received}'=to_jsonb(o.checkout_total_minor))
       or (w.event_type in('checkout.session.completed','checkout.session.async_payment_succeeded') and w.payload#>>'{data,object,id}'=o.stripe_checkout_session_id
        and w.payload#>>'{data,object,payment_status}'='paid' and w.payload#>>'{data,object,status}'='complete' and w.payload#>>'{data,object,payment_intent}'=o.stripe_payment_intent_id
        and w.payload#>'{data,object,amount_total}'=to_jsonb(o.checkout_total_minor))) )
$$;
revoke all on function kombax_payments.event_order_paid_mode_v1(kombax_payments.event_ticket_orders) from public,anon,authenticated;

create function kombax_payments.event_order_live_access_v1(o kombax_payments.event_ticket_orders)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(o.status='paid' and o.refund_state in('not_required','partially_refunded') and kombax_payments.event_order_paid_mode_v1(o) is true,false)
$$;
revoke all on function kombax_payments.event_order_live_access_v1(kombax_payments.event_ticket_orders) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.app_kombax_my_event_tickets_r6253(p_limit integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'order_id',o.id,'order_number',o.order_number,'event_id',o.event_id,'event_name',e.nombre,'event_slug',e.slug,'event_date',e.fecha_inicio,'event_end',e.fecha_fin,
    'venue',e.lugar_nombre,'municipio',e.municipio,'province',e.provincia,'country',e.pais,'banner_url',e.banner_url,'poster_url',e.cartel_url,
    'organizer_name',coalesce(nullif(e.organizador_nombre,''),o.seller_name),'organizer_contact_email',e.ticket_contact_email,'organizer_contact_phone',e.ticket_contact_phone,
    'ticket_accent',e.ticket_accent,'ticket_use_event_banner',e.ticket_use_event_banner,'ticket_doors_open_text',e.ticket_doors_open_text,
    'ticket_access_point',e.ticket_access_point,'ticket_instructions',e.ticket_instructions,
    'ticket_logos',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'role',x.rol,'name',x.nombre,'logo_url',x.logo_url) order by array_position(e.ticket_logo_entity_ids,x.id))
      from public.app_kombax_evento_entidades_v160(e.id) x where x.id=any(e.ticket_logo_entity_ids) and x.estado='aceptada'),'[]'::jsonb),
    'quantity',o.quantity,'unit_amount',o.unit_amount_minor/100.0,'amount_total',o.amount_total_minor/100.0,'checkout_total',o.checkout_total_minor/100.0,'buyer_service_fee',o.buyer_service_fee_minor/100.0,'currency',o.currency,
    'test_mode',case when mode.livemode is not null then not mode.livemode end,'payment_verified',mode.livemode is not null,'access_allowed',mode.livemode is true and acc.allowed and e.estado<>'cancelado',
    'ticket_tier_name',o.ticket_tier_name,'ticket_tier_color',o.ticket_tier_color,'ticket_tier_entry_point',o.ticket_tier_entry_point,'ticket_tier_instructions',o.ticket_tier_instructions,
    'status',case when o.status='pending_payment' and o.expires_at<=now() then 'cancelled' else o.status end,'seller_name',o.seller_name,'created_at',o.created_at,'paid_at',o.paid_at,
    'event_cancelled',e.estado='cancelado','refund_state',o.refund_state,'tickets',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'ticket_code',case when mode.livemode is true then t.ticket_code else null end,'ticket_token',case when e.estado<>'cancelado' and mode.livemode is true and acc.allowed and t.status='active' then t.ticket_token end,'status',case when e.estado='cancelado' and t.status='active' then 'cancelled' else t.status end,'ticket_index',t.ticket_index,'used_at',t.used_at) order by t.ticket_index) from kombax_payments.event_tickets t where t.order_id=o.id and t.event_id=o.event_id and t.holder_user_id=o.buyer_user_id),'[]'::jsonb)
  ) order by o.created_at desc),'[]'::jsonb)
  from (select * from kombax_payments.event_ticket_orders where buyer_user_id=auth.uid() order by created_at desc limit least(greatest(p_limit,1),200)) o
  join public.kombax_eventos_publicos e on e.id=o.event_id
  left join lateral (select kombax_payments.event_order_paid_mode_v1(o) livemode) mode on true
  left join lateral (select (o.status='paid' and o.refund_state in('not_required','partially_refunded')) allowed) acc on true;
$function$;

CREATE OR REPLACE FUNCTION public.app_kombax_event_ticket_checkin_r6252(p_event_id uuid, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid();v_raw text:=trim(coalesce(p_code,''));v_token text;v_ticket kombax_payments.event_tickets;v_order kombax_payments.event_ticket_orders;v_outcome text;v_fp text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not kombax_payments.can_event_ticket_action_r6252(p_event_id,v_uid,'checkin') then raise exception 'EVENT_TICKET_CHECKIN_REQUIRED'; end if;
  perform 1 from public.kombax_eventos_publicos where id=p_event_id and estado<>'cancelado' for share;
  if not found then return jsonb_build_object('ok',false,'outcome','cancelled','message','Evento cancelado.');end if;
  if v_raw='' or char_length(v_raw)>160 then raise exception 'EVENT_TICKET_CODE_INVALID'; end if;
  v_token:=regexp_replace(v_raw,'^KXEVT:','','i');v_fp:=encode(extensions.digest(v_raw,'sha256'),'hex');
  begin
    select * into v_ticket from kombax_payments.event_tickets t
      where t.ticket_token::text=v_token or upper(t.ticket_code)=upper(v_raw);
  exception when invalid_text_representation then
    select * into v_ticket from kombax_payments.event_tickets t where upper(t.ticket_code)=upper(v_raw);
  end;
  if v_ticket.id is null then
    insert into kombax_payments.event_ticket_checkin_audit(event_id,actor_user_id,outcome,scan_fingerprint) values(p_event_id,v_uid,'invalid',v_fp);
    return jsonb_build_object('ok',false,'outcome','invalid','message','Entrada no válida.');
  end if;
  if v_ticket.event_id<>p_event_id then
    insert into kombax_payments.event_ticket_checkin_audit(event_id,ticket_id,actor_user_id,outcome,scan_fingerprint) values(p_event_id,v_ticket.id,v_uid,'wrong_event',v_fp);
    return jsonb_build_object('ok',false,'outcome','wrong_event','message','Esta entrada pertenece a otro evento.');
  end if;
  select * into v_order from kombax_payments.event_ticket_orders where id=v_ticket.order_id and event_id=p_event_id for share;
  select * into strict v_ticket from kombax_payments.event_tickets where id=v_ticket.id and event_id=p_event_id for update;
  if v_order.id is null or v_ticket.order_id is distinct from v_order.id or v_ticket.holder_user_id is distinct from v_order.buyer_user_id then
    v_outcome:='invalid';
  elsif v_ticket.status='active' and not kombax_payments.event_order_live_access_v1(v_order) then
    -- Disclose no payment details to scanning staff. Never consume a test/unverified ticket.
    v_outcome:='cancelled';
  elsif v_ticket.status='active' then
    update kombax_payments.event_tickets set status='used',used_at=now(),used_by=v_uid,updated_at=now() where id=v_ticket.id returning * into v_ticket;
    v_outcome:='valid';
  elsif v_ticket.status='used' then v_outcome:='already_used';
  elsif v_ticket.status='refunded' then v_outcome:='refunded';
  else v_outcome:='cancelled'; end if;
  insert into kombax_payments.event_ticket_checkin_audit(event_id,ticket_id,actor_user_id,outcome,scan_fingerprint,used_at)
    values(p_event_id,v_ticket.id,v_uid,v_outcome,v_fp,v_ticket.used_at);
  return jsonb_build_object('ok',v_outcome='valid','outcome',v_outcome,'ticket_id',v_ticket.id,'ticket_code',v_ticket.ticket_code,
    'status',v_ticket.status,'used_at',v_ticket.used_at,'message',case v_outcome when 'valid' then 'Entrada válida. Acceso registrado.' when 'already_used' then 'Esta entrada ya fue utilizada.' when 'refunded' then 'Entrada reembolsada.' else 'Entrada anulada.' end);
end $function$;

CREATE OR REPLACE FUNCTION public.app_kombax_event_ticket_mutate_r625(p_operation text, p_payload jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ticket kombax_payments.event_tickets;v_order kombax_payments.event_ticket_orders;v_event uuid;
begin
  if auth.uid() is null or p_request_id is null then raise exception 'AUTH_AND_REQUEST_REQUIRED'; end if;
  if p_operation<>'event.ticket.use' then raise exception 'EVENT_TICKET_OPERATION_INVALID'; end if;
  select * into strict v_ticket from kombax_payments.event_tickets where id=(p_payload->>'ticket_id')::uuid;
  v_event:=v_ticket.event_id;
  if not public.app_kombax_evento_puede_gestionar_v160(v_event) then raise exception 'EVENT_MANAGE_REQUIRED'; end if;
  perform 1 from public.kombax_eventos_publicos where id=v_event and estado<>'cancelado' for share;
  if not found then raise exception 'EVENT_TICKET_ACCESS_UNAVAILABLE';end if;
  select * into v_order from kombax_payments.event_ticket_orders where id=v_ticket.order_id and event_id=v_event for share;
  select * into strict v_ticket from kombax_payments.event_tickets where id=v_ticket.id and event_id=v_event for update;
  if v_ticket.status<>'active' then raise exception 'EVENT_TICKET_NOT_ACTIVE';end if;
  if v_order.id is null or v_ticket.order_id is distinct from v_order.id or v_ticket.holder_user_id is distinct from v_order.buyer_user_id or not kombax_payments.event_order_live_access_v1(v_order) then raise exception 'EVENT_TICKET_ACCESS_UNAVAILABLE';end if;
  update kombax_payments.event_tickets set status='used',used_at=now(),updated_at=now() where id=v_ticket.id;
  return jsonb_build_object('ok',true,'request_id',p_request_id,'data',jsonb_build_object('ticket_id',v_ticket.id,'status','used'));
end $function$;

revoke all on function public.app_kombax_my_event_tickets_r6253(integer),public.app_kombax_event_ticket_checkin_r6252(uuid,text),public.app_kombax_event_ticket_mutate_r625(text,jsonb,uuid) from public,anon;
grant execute on function public.app_kombax_my_event_tickets_r6253(integer),public.app_kombax_event_ticket_checkin_r6252(uuid,text),public.app_kombax_event_ticket_mutate_r625(text,jsonb,uuid) to authenticated;
commit;
