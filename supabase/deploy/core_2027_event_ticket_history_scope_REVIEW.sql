begin;
set local lock_timeout='3s';
set local statement_timeout='60s';
-- Exact production history function observed 2026-12-25. Preserve existing
-- private audit rows; never project another event's ticket/order/buyer fields.
do $guard$
begin
 if to_regprocedure('public.app_kombax_event_checkin_history_r65(uuid,integer)') is null
 or md5(pg_get_functiondef('public.app_kombax_event_checkin_history_r65(uuid,integer)'::regprocedure)) <> '744a5246183e30c5f77843b35fcc4015'
 then raise exception 'EVENT_TICKET_HISTORY_SCHEMA_DRIFT'; end if;
end $guard$;
create or replace function public.app_kombax_event_checkin_history_r65(p_event_id uuid,p_limit integer default 200)
returns jsonb language plpgsql stable security definer set search_path='' as $function$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null or not kombax_payments.can_manage_event_r65(v_uid,p_event_id) then raise exception 'EVENT_MANAGE_REQUIRED'; end if;
 return (
   select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb)
   from (
     select a.id,t.id as ticket_id,a.actor_user_id,a.outcome,a.created_at,t.ticket_code,t.ticket_index,o.order_number,o.buyer_email
     from kombax_payments.event_ticket_checkin_audit a
     left join kombax_payments.event_tickets t on t.id=a.ticket_id and t.event_id=a.event_id and a.outcome<>'wrong_event'
     left join kombax_payments.event_ticket_orders o on o.id=t.order_id and o.event_id=a.event_id
     where a.event_id=p_event_id
     order by a.created_at desc
     limit least(greatest(coalesce(p_limit,200),1),500)
   ) x
 );
end $function$;
revoke all on function public.app_kombax_event_checkin_history_r65(uuid,integer) from public,anon;
grant execute on function public.app_kombax_event_checkin_history_r65(uuid,integer) to authenticated;
commit;
