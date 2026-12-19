-- Pre/post-install read-only metadata. Do not select private rows or invoke mutations.
select (select count(*) from pg_namespace where nspname in ('kx_directory','kx_public_explorer_r316')) as explorer_new_schemas,
 (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('app_kx_public_social_explorer_r316','app_kx_public_events_explorer_r316','app_kx_public_media_lookup_r316','kx_directory_search_v1','kx_directory_profile_v1')) as explorer_new_rpcs,
 (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('app_kx_public_showcase_detail_r330','app_kx_showcase_account_detail_r330')) as showcase_r330_rpcs,
 (select count(*) from storage.buckets where id='kx-public-explorer-r316') as new_bucket,
 (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and policyname='kx_public_explorer_r316_no_client') as new_policy,
 has_table_privilege('anon','public.kombax_eventos_publicos','SELECT') event_anon_direct,
 has_function_privilege('anon','public.app_kombax_showcase_list_v054(text,text,timestamptz,uuid,integer)','EXECUTE') showcase_legacy_anon;
select p.proname,pg_get_function_identity_arguments(p.oid) args,pg_get_function_result(p.oid) result,p.prosecdef,p.proconfig,
 has_function_privilege('anon',p.oid,'EXECUTE') anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') service_execute
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('app_kx_public_showcase_detail_r330','app_kx_showcase_account_detail_r330','app_kombax_showcase_list_v054') order by p.proname;
select table_name,count(*) as present_columns,string_agg(column_name||':'||data_type,', ' order by column_name) as columns
from information_schema.columns where
(table_schema='public' and table_name='kombax_showcase_elementos' and column_name=any(array['id','slug','nombre','resumen','descripcion','imagen_url','galeria','precio_orientativo','moneda','visitar_url','donde_encontrar_url','contacto_url','marca_id','categoria_id','cta_tipo','cta_label','estado','publicado_en']))
or (table_schema='public' and table_name='kombax_showcase_marcas' and column_name=any(array['id','nombre','estado','verificada','sujeto_tipo','club_id','perfil_directo_id']))
or (table_schema='public' and table_name='kombax_showcase_categorias' and column_name=any(array['id','slug','nombre']))
or (table_schema='public' and table_name='kombax_showcase_guardados' and column_name=any(array['perfil_id','elemento_id']))
or (table_schema='public' and table_name='kombax_social_perfiles' and column_name=any(array['id','sujeto_tipo','club_id','perfil_directo_id','estado']))
or (table_schema='kombax_moderation' and table_name='content_state' and column_name=any(array['channel','content_id','state']))
group by table_name order by table_name;
