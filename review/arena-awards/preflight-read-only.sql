-- Production operator dry-run ONLY. Run before any schema change. No data rows read.
BEGIN READ ONLY;
DO $preflight$
DECLARE r record; actual text;
BEGIN
 FOR r IN SELECT * FROM (VALUES
 ('kx_event_ops_20235.organizer(uuid,uuid)','d76bf00e8ca226bbe1a6b99be8762e81'),
 ('kx_event_publication_private.session_live()','b7753b1c5ca8b35119740802accc6e71'),
 ('kx_event_publication_private.authority(uuid)','f4e3115ae129b06f5440674c7d8e7910'),
 ('kx_fed_directory_private.authority(uuid,uuid)','d21ff9972cc6383673110260d1771ee0'),
 ('public.app_kombax_evento_puede_gestionar_v160(uuid)','5b3ae51a44abfc2a8e866044961b5734'),
 ('kx_event_ops_20235.registrations(uuid)','b0db0f98f6d9795ff354f386776215a3'),
 ('kx_fed_event_transfer_private.organizer_eligible(uuid)','209da2a9f25f82b264912b595582d446'),
 ('kx_fed_event_transfer_private.active_account(uuid)','b0aa8100f064ab15a7bab67552b303ce'),
 ('kx_fed_event_transfer_private.actor_allowed(text,uuid)','3b10a3486bd8604a6726f324f84795cf'),
 ('kx_event_club_reg_private.club_view_current(kx_event_club_reg_private.proposals)','9327e5fbcb6b2e3f9eaf951896f05ed0'),
 ('public.app_kx_fed_competitions_v1(uuid,text,uuid,integer,uuid,jsonb)','37a4b761a02948f634cd3bafa4bd39de'),
 ('public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid,uuid)','86f5b8732384d5da3f59e1126094d7e9'),
 ('public.app_kombax_event_visibility_mode_v236(uuid)','a69f01a4b4c0be7ddc4306dd8a55e8ea'),
 ('kx_fed_event_transfer_private.self_registrations(uuid,uuid)','48d1a187673c07269ce06d23d7e466fa')
 ) AS q(signature,hash)
 LOOP
 SELECT md5(pg_get_functiondef(to_regprocedure(r.signature))) INTO actual;
 IF actual IS DISTINCT FROM r.hash THEN RAISE EXCEPTION 'AWARD_PREFLIGHT_DRIFT: %',r.signature; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_namespace WHERE nspname IN('kx_arena_award_review','kx_fed_award_review','kx_fed_comp_scope_review')) OR to_regprocedure('public.app_kx_arena_award_review(uuid,text,jsonb)') IS NOT NULL THEN RAISE EXCEPTION 'AWARD_PREFLIGHT_EXISTING'; END IF;
 IF (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND ((table_name='kombax_eventos_publicos' AND column_name IN('id','estado','creador_tipo','creador_club_id','creador_perfil_directo_id')) OR (table_name='kombax_evento_participantes_publicos' AND column_name IN('id','evento_id','estado_inscripcion','origen','competidor_social_profile_id','disciplina','categoria','nombre_publico')) OR (table_name='kombax_evento_combates_publicos' AND column_name IN('id','evento_id','participante_a_id','participante_b_id','estado','resultado_estado','resultado_publicado_en','ganador_participante_id','disciplina','categoria','actualizado_en'))))<>24 THEN RAISE EXCEPTION 'AWARD_PREFLIGHT_COLUMNS'; END IF;
END
$preflight$;
ROLLBACK;
