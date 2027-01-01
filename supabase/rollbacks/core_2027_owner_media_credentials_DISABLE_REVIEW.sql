-- REVIEW disable, preserves legacy routes, audit and all recorded holder rights.
begin;
update kx_owner_media_credentials_review.gate set enabled=false where singleton;
revoke execute on function public.app_kx_owner_media_credentials_read_review(text,uuid),public.app_kx_owner_media_credentials_decide_review(text,uuid,text,uuid,text,text,text,uuid,boolean) from authenticated;
commit;
