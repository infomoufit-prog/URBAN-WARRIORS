-- Emergency disable only. Preserves authorization/audit and all already-existing orders/provider sessions.
begin;
update kx_owner_ticket_courtesy_review.gate set enabled=false where singleton;
revoke execute on function public.app_kx_owner_ticket_courtesy_read_review(text,uuid,uuid),public.app_kx_owner_ticket_courtesy_decide_review(text,uuid,uuid,text,uuid,timestamptz,timestamptz,text,text,uuid,boolean) from authenticated;
commit;
-- No cancellation, refund, provider API call, DROP/DELETE, or paid-access change.
