-- Read-only preflight, no mutation. Exact current function identity/body/owner/ACL.
do $guard$
declare r record; p record;
begin
 for r in select * from (values
 ('public.app_kombax_evento_combates_v161_20212_base(uuid)','776566cadb7130d627ddcb22bc50f4b5','{postgres=X/postgres}'),
 ('public.app_kombax_evento_bundle_v252(uuid,uuid)','80b724c291cb0c999b9245a9956ddb76','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
 ('public.app_kombax_evento_publico_detalle_v173_20212_base(uuid)','9ffcce5ae8b190a8f14b8f1ed31c5984','{postgres=X/postgres}'),
 ('public.app_kombax_eventos_publicos_page_v191(text,text,text,text,integer,text,uuid,integer)','a0e7f9898950d251438dbd5996e6b462','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
 ('public.app_kombax_eventos_publicos_v173_20212_base(text,text,text,integer)','e27f37e5fbc5a41d6c71420baaad60e8','{postgres=X/postgres}')
 ) x(signature,expected_hash,expected_acl) loop
   select oid,md5(pg_get_functiondef(oid)) as body_hash,proacl::text acl,pg_get_userbyid(proowner) owner,prosecdef into p from pg_proc where oid=to_regprocedure(r.signature);
   if not found or p.body_hash is distinct from r.expected_hash or p.acl is distinct from r.expected_acl or p.owner<>'postgres' or not p.prosecdef then raise exception 'EVENT_PUBLIC_FIGHT_SOURCE_DRIFT: %',r.signature;end if;
 end loop;
end $guard$;
