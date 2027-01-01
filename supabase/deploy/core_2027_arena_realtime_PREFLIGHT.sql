-- Read-only. ALL rows must be true before applying reviewed foundation.
select 'fresh schema/table' as check_name,to_regnamespace('kx_arena_realtime_private') is null and to_regclass('public.kx_arena_refresh_signal') is null as ok
union all select 'publication exists, explicit membership',exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables and pubinsert and pubupdate)
union all select 'public slug exact',md5(pg_get_functiondef('public.app_kombax_evento_slug_v253(text)'::regprocedure))='1342bae338dd04e394c3f816638de884'
union all select 'public can view exact',md5(pg_get_functiondef('public.app_kombax_event_can_view_v236(uuid)'::regprocedure))='2851b0854964b1236f6205a86d326e46'
union all select 'public discoverable exact',md5(pg_get_functiondef('kx_event_publication_private.discoverable(uuid)'::regprocedure))='2c71e36d5cc357f535b40562fd1e1bf2'
union all select 'session live exact',md5(pg_get_functiondef('kx_event_publication_private.session_live()'::regprocedure))='b7753b1c5ca8b35119740802accc6e71'
union all select 'internal fights exact',md5(pg_get_functiondef('public.app_evento_combates_visibles_v033(uuid,uuid)'::regprocedure))='f86f38d75038613517e92ff616d24064'
union all select 'internal roster exact',md5(pg_get_functiondef('public.app_evento_participantes_visibles_v033(uuid,uuid)'::regprocedure))='a63946c84dcfa7627502177a939fd367'
union all select 'membership exact',md5(pg_get_functiondef('public.es_miembro_club(uuid)'::regprocedure))='301ed39e9b9b55501381d6d66f27af16'
union all select 'manager exact',md5(pg_get_functiondef('public.app_puede_gestionar_eventos_v033(uuid)'::regprocedure))='baa2a6d9df2866788f1bf36e5b35742e';
