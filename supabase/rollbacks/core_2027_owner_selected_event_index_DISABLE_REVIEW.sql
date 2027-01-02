-- Disable only the new read route; no event/data change.
begin;
revoke execute on function public.app_kx_owner_selected_event_index_review(text,uuid,text,integer) from authenticated;
commit;
