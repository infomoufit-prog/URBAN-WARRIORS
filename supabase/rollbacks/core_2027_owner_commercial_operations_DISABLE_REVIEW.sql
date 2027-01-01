-- Reviewed emergency disable; no DROP/DELETE; legacy actions and all audit untouched.
begin;
update kx_owner_commercial_operations_review.gate set enabled=false where singleton;
revoke execute on function public.app_kx_owner_commercial_operations_read_review(text,uuid),public.app_kx_owner_commercial_operations_decide_review(text,uuid,text,uuid,text,text,text,uuid,boolean,boolean) from authenticated;
commit;
