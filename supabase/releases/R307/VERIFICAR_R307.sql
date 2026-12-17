-- SOLO LECTURA. Backend instalado: no reaplicar el histórico ni ejecutar db push/reset.
begin read only;
select jsonb_build_object(
 'native_register',to_regprocedure('public.app_kombax_push_device_register_r306(uuid,text)') is not null,
 'native_release',to_regprocedure('public.app_kombax_push_device_release_r291(text)') is not null,
 'student_invites',to_regprocedure('public.app_kombax_student_invites_list_r280(uuid)') is not null,
 'student_claim',to_regprocedure('public.app_kombax_student_invite_claim_email_r280(uuid,boolean)') is not null,
 'terminal_ledger',to_regclass('kombax_payments.terminal_reconciliation_r282') is not null,
 'counter_sales',to_regclass('kombax_payments.club_counter_sales_r282') is not null,
 'card_proposals',to_regclass('public.kx_sport_card_proposals_r287') is not null,
 'membership_version',to_regprocedure('public.app_kombax_club_link_resolve_r307(uuid,boolean,uuid)') is not null,
 'discovery_version',to_regprocedure('public.app_kombax_discovery_people_r307(jsonb)') is not null,
 'legacy_membership_preserved',to_regprocedure('public.app_kombax_club_link_resolve_r117(uuid,boolean,uuid)') is not null,
 'legacy_discovery_preserved',to_regprocedure('public.app_kombax_discovery_search_r626(jsonb)') is not null,
 'legacy_terminal_preserved',to_regprocedure('public.app_stripe_event_apply_pre_r307(jsonb)') is not null,
 'private_bucket',(select public=false and file_size_limit=524288 from storage.buckets where id='kx-sport-carnet'),
 'anonymous_directory_absent',to_regnamespace('kx_directory') is null,
 'new_anon_rpcs',(select coalesce(jsonb_agg(p.proname),'[]')from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'kx_sport_%'or p.proname like '%r307' or p.proname like 'app_kombax_student_invite_%' or p.proname like 'app_kombax_push_device_%')and has_function_privilege('anon',p.oid,'execute'))
) as r307_preflight;
rollback;
