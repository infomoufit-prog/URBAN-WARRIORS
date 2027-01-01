-- REVIEW ONLY: exact public linked album association; no live execution.
-- No generic album/cover publication inferred from athlete status. Already issued
-- URLs remain valid until expiry and unrelated generic photos cannot be identified.
do $guard$
declare r record;p record;
begin
 if to_regprocedure('kx_event_publication_private.media_assoc_public_20256(uuid,uuid,uuid,text,uuid)') is not null or to_regprocedure('kx_event_publication_private.media_link_manager_20256(uuid)') is not null or to_regprocedure('kx_event_publication_private.media_path_visible_20256(text,boolean)') is not null or to_regprocedure('kx_event_publication_private.media_row_paths_20256(text,text,jsonb,boolean)') is not null then raise exception 'EVENT_MEDIA_REVIEW_INSTALL_COLLISION';end if;
 if not exists(select 1 from pg_attribute where attrelid='public.kombax_evento_media'::regclass and attname='source_kind' and atttypid='text'::regtype and not attisdropped) or not exists(select 1 from pg_attribute where attrelid='public.kombax_evento_media'::regclass and attname='source_id' and atttypid='uuid'::regtype and not attisdropped) then raise exception 'EVENT_MEDIA_REFERENCE_COLUMNS_DRIFT';end if;
 for r in select * from (values
('public.app_kombax_evento_media_v165_20212_base(uuid)','73f19833f6477ea1613c28bbc288ba95','{postgres=X/postgres}'),
('public.app_kombax_evento_media_v175_20212_base(uuid,uuid)','049daa904d78c973e8f4b350c1cf41f4','{postgres=X/postgres}'),
('public.app_kombax_evento_media_asset_v165_20212_base(uuid)','d5115c9642d1d4e15d9126bd79b9db05','{postgres=X/postgres,service_role=X/postgres}'),
('public.app_kombax_evento_media_asset_v251_20212_base(uuid,text)','d9c8746ee4438615a29aa93c5f7621fc','{postgres=X/postgres,service_role=X/postgres}'),
('public.app_kombax_evento_media_asset_v252(uuid,text)','6ab75a1f4dcfdc1454e50f5211cbea1b','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
('public.app_kombax_evento_media_asset_v253_20212_base(uuid,text)','1b495723c43f716dc6437a1675269272','{postgres=X/postgres}'),
('public.app_kombax_evento_media_public_path_v165_20212_base(text)','22fd19c148a1a8ec4d0af5264014dd57','{postgres=X/postgres}'),
('public.app_kx_event_fed_storage_guard_v1(text,boolean)','d153ccba91135a1fd64bb9a073218062','{postgres=X/postgres,authenticated=X/postgres}')
 ) x(signature,expected_hash,expected_acl) loop
 select oid,md5(pg_get_functiondef(oid)) as body_hash,proacl::text acl,pg_get_userbyid(proowner) owner,prosecdef into p from pg_proc where oid=to_regprocedure(r.signature);
 if not found or p.body_hash is distinct from r.expected_hash or p.acl is distinct from r.expected_acl or p.owner<>'postgres' or not p.prosecdef then raise exception 'EVENT_MEDIA_LINK_VISIBILITY_SOURCE_DRIFT: %',r.signature;end if;
 end loop;
end $guard$;
