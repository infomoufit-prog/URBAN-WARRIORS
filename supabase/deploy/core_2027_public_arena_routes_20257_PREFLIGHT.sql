-- Read-only. ALL seven checks must be true before the reviewed function is created.
select 'fresh public resolver' as check_name,to_regprocedure('public.app_kx_public_arena_routes_20257(uuid[])') is null as ok
union all select 'exact public explorer',md5(pg_get_functiondef('public.app_kx_public_events_explorer_r316(uuid,text,text,integer,integer)'::regprocedure))='3e87027a9ed771469f78dca2f5046403'
union all select 'exact public slug detail',md5(pg_get_functiondef('public.app_kombax_evento_slug_v253(text)'::regprocedure))='1342bae338dd04e394c3f816638de884'
union all select 'exact public can view',md5(pg_get_functiondef('public.app_kombax_event_can_view_v236(uuid)'::regprocedure))='2851b0854964b1236f6205a86d326e46'
union all select 'exact public visibility mode',md5(pg_get_functiondef('public.app_kombax_event_visibility_mode_v236(uuid)'::regprocedure))='a69f01a4b4c0be7ddc4306dd8a55e8ea'
union all select 'exact public discoverable',md5(pg_get_functiondef('kx_event_publication_private.discoverable(uuid)'::regprocedure))='2c71e36d5cc357f535b40562fd1e1bf2'
union all select 'exact session live',md5(pg_get_functiondef('kx_event_publication_private.session_live()'::regprocedure))='b7753b1c5ca8b35119740802accc6e71';
