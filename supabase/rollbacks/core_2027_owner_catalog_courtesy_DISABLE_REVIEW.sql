-- Emergency disable only, preserve all recorded bonuses, paid rows, products, existing consumers and audit.
-- Existing overflow must be reconciled via original authorized seller capacity or reviewed Owner action before disable.
begin;
update kx_owner_catalog_courtesy_review.gate set enabled=false where singleton;
revoke execute on function public.app_kx_owner_catalog_courtesy_read_review(text,uuid,uuid),public.app_kx_owner_catalog_courtesy_decide_review(text,uuid,uuid,text,uuid,integer,timestamptz,timestamptz,text,text,uuid,boolean,boolean) from authenticated;
commit;
-- No DELETE/DROP and no automatic publication charge. Exact provider limits return to original paid/base use.
