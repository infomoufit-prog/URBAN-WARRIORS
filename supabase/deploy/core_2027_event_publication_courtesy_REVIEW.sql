-- REVIEW only; exact one-event publication courtesy. Gate remains OFF.
-- Do not apply across upstream event mutation/visibility changes without fresh review.
BEGIN;
DO $preflight$
DECLARE x record;
BEGIN
 FOR x IN SELECT * FROM (VALUES
 ('public.app_kombax_eventos_mutate_v160(text,jsonb,uuid)','65bd45e1bec8ff137fd18ec5e5ffa8b1'),
 ('public.app_kombax_eventos_mutate_v161(text,jsonb,uuid)','47dee5c17b0adf36067375bdc8af6964'),
 ('public.app_kombax_eventos_mutate_v162(text,jsonb,uuid)','a1733e5d92884ba92eaa2f409223a4ac'),
 ('public.app_kombax_eventos_mutate_v164(text,jsonb,uuid)','f6d61cd4e270f396699a3c323f918b97'),
 ('public.app_kombax_eventos_mutate_v165(text,jsonb,uuid)','ac9cce5678d3a49730c90ca622d7694a'),
 ('public.app_kombax_eventos_mutate_v166(text,jsonb,uuid)','85f2cf4936345e200223a6ddf00e3de0'),
 ('public.app_kombax_eventos_mutate_v171(text,jsonb,uuid)','c3c8afea8ee074640811a2360221c1c1'),
 ('public.app_kombax_eventos_mutate_v173(text,jsonb,uuid)','1a1041ae15b2c99349ff7524b6e93052'),
 ('public.app_kombax_eventos_mutate_v175(text,jsonb,uuid)','8bb206931a0e510cfb5a14704a092345'),
 ('public.app_kombax_eventos_mutate_v178(text,jsonb,uuid)','d22a8cb96d677f7a7b5c9e45f5ae8d88'),
 ('public.app_kombax_eventos_mutate_v181(text,jsonb,uuid)','5b3663e8c645e5d6637eec9236424800'),
 ('public.app_kombax_eventos_mutate_v189(text,jsonb,uuid)','dd2f7d78a5db72c9fbe1a4be7b47d099'),
 ('public.app_kombax_eventos_mutate_v191(text,jsonb,uuid)','c8fd418a06e7872a89a3e869dc806389'),
 ('public.app_kombax_eventos_mutate_v252(text,jsonb,uuid)','f46aebf6971f884f8354f623626f4367'),
 ('public.app_kombax_eventos_mutate_v253(text,jsonb,uuid)','86af22bbc2f1598293ba225b08154485'),
 ('kombax_commercial.assert_event_publication_allowed_r64(text,uuid,uuid,text)','6850168b75c5247a61f168b38625937f'),
 ('kombax_commercial.unconsumed_event_publication_entitlement_r64(text,uuid)','0eeced4a759db0112b47050c2693fb3f'),
 ('kombax_commercial.active_plan_r64(text,uuid)','54a28f95d26df4924b93de653a88f712'),
 ('public.app_kombax_event_visibility_mutate_v236(uuid,jsonb)','41edf968a14a08b9746c47d5ddf2eb37'),
 ('public.app_kombax_event_visibility_mode_v236(uuid)','55c66f31a4bb6e86cd3892c3dd1146a4'),
 ('public.app_kombax_eventos_sujeto_puede_organizar_v160(text,uuid)','b0ce69220e7a0c1c7672b86eae2ad807'),
 ('public.app_kombax_evento_puede_gestionar_v160(uuid)','70cf6ffa6588a9d02a939b492df226f4'),
 ('kx_event_lifecycle_private.assert_save_actor(uuid,text,uuid)','ce5c7d5c0450f3f873f99a4e48c8ea1c'),
 ('kx_event_lifecycle_private.guard_event()','cd64cb12161452e2aaf8d787cb71425f'),
 ('kx_event_fed_coord_private.guard_publication()','423a5ce39c27a44201ead7736b7da5df'),
 ('kx_event_model_private.guard_open_audience()','d8fde4f29765c3c858005840f4b28a58'),
 ('kx_free_event_private.guard_event()','43f2350c01ef41ed209924003eec7fc8'),
 ('kombax_payments.event_seller_r625(uuid)','285d8f408bac86d1e418b2993507de61'),
 ('kombax_compliance.organizer_status_r630(uuid)','fc0b8b95f83c6b32990f559ff04cf3dd'),
 ('kx_club_card_private.owner_actor()','22f97cd5052561fdc081fe30094a8f82'),
 ('public.app_kombax_eventos_sujeto_legacy_r118(text,uuid)','927075d4e5170d29308530d4b50e5cd4'),
 ('public.app_kx_event_model_v1(uuid,text,uuid,text,jsonb)','7b7aa6c397b0c44d5408272e52369dc8'),
 ('public.app_kx_event_publication_v1(uuid,text,uuid,text,jsonb)','84e222f66103c87519982da4d84055a5'),
 ('public.app_kx_event_matchmaking_propose_v1(uuid,text,uuid,uuid,uuid,jsonb,uuid,boolean)','218bbf72f5375415f88f9ed5c18ca0cd'),
 ('kx_event_work_r321.event_owner(uuid,uuid)','33d7e5bf654423b2d24891254cec3439'),
 ('kx_event_staff_20235.issuer_ok(uuid,uuid,text,uuid)','aeb42b45b08c46f79f1bc0080804b1fd')
 ) AS t(signature,fingerprint)
 LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(x.signature) AND md5(p.prosrc)=x.fingerprint) THEN
   RAISE EXCEPTION 'EVENT_COURTESY_PREDECESSOR_CHANGED: %',x.signature;
  END IF;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='kombax_commercial.event_publication_usage_r64'::regclass AND contype='p' AND pg_get_constraintdef(oid)='PRIMARY KEY (event_id)')
 OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='kombax_commercial.event_publication_usage_r64'::regclass AND conname='event_publication_usage_r64_source_check'
 AND pg_get_constraintdef(oid) LIKE '%plan_quota%punctual_entitlement%legacy_compat%') THEN RAISE EXCEPTION 'EVENT_COURTESY_USAGE_CONTRACT_CHANGED'; END IF;
END $preflight$;
CREATE SCHEMA kx_event_courtesy_private;
REVOKE ALL ON SCHEMA kx_event_courtesy_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_event_courtesy_private.settings(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_event_courtesy_private.settings VALUES(true,false);
CREATE TABLE kx_event_courtesy_private.grants(
 event_id uuid PRIMARY KEY REFERENCES public.kombax_eventos_publicos(id) ON DELETE RESTRICT,
 subject_type text NOT NULL CHECK(subject_type IN ('club','direct_profile')),
 subject_id uuid NOT NULL, plan_code text NOT NULL CHECK(plan_code IN ('premium','brand_growth')),
 grant_request uuid NOT NULL UNIQUE, grant_actor uuid NOT NULL, granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 days integer NOT NULL CHECK(days BETWEEN 1 AND 90), expires_at timestamptz NOT NULL,
 revoked_at timestamptz, revoke_request uuid UNIQUE, revoke_actor uuid,
 consumed_at timestamptz,
 CHECK(expires_at>granted_at AND expires_at<=granted_at+interval '90 days'),
 CHECK((revoked_at IS NULL AND revoke_request IS NULL AND revoke_actor IS NULL) OR (revoked_at IS NOT NULL AND revoke_request IS NOT NULL AND revoke_actor IS NOT NULL AND consumed_at IS NULL))
);
-- Existing R64 uses publication timestamp as the historical accounting marker.
-- Snapshot only when an independently authorized activation is performed, never at installation.
CREATE TABLE kx_event_courtesy_private.existing_publications(
 event_id uuid PRIMARY KEY,subject_type text NOT NULL CHECK(subject_type IN ('club','direct_profile')),
 subject_id uuid NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE kx_event_courtesy_private.existing_publications ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION kx_event_courtesy_private.enable_after_review() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 LOCK TABLE public.kombax_eventos_publicos IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE public.kombax_event_visibility_v236 IN SHARE ROW EXCLUSIVE MODE;
 IF kx_event_courtesy_private.enabled() THEN RETURN;END IF;
 INSERT INTO kx_event_courtesy_private.existing_publications(event_id,subject_type,subject_id)
 SELECT e.id,CASE e.creador_tipo WHEN 'club' THEN 'club' ELSE 'direct_profile' END,coalesce(e.creador_club_id,e.creador_perfil_directo_id)
 FROM public.kombax_eventos_publicos e WHERE e.publicado_en IS NOT NULL ON CONFLICT(event_id) DO NOTHING;
 UPDATE kx_event_courtesy_private.settings SET enabled=true WHERE singleton;
END $$;
CREATE FUNCTION kx_event_courtesy_private.disable_after_review() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 LOCK TABLE public.kombax_eventos_publicos IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE public.kombax_event_visibility_v236 IN SHARE ROW EXCLUSIVE MODE;
 UPDATE kx_event_courtesy_private.settings SET enabled=false WHERE singleton;
END $$;
ALTER TABLE kx_event_courtesy_private.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_courtesy_private.grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_event_courtesy_private.settings,kx_event_courtesy_private.grants,kx_event_courtesy_private.existing_publications FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE kombax_commercial.event_publication_usage_r64 DROP CONSTRAINT event_publication_usage_r64_source_check;
ALTER TABLE kombax_commercial.event_publication_usage_r64 ADD CONSTRAINT event_publication_usage_r64_source_check CHECK(source IN ('plan_quota','punctual_entitlement','legacy_compat','owner_courtesy'));
CREATE FUNCTION kx_event_courtesy_private.enabled() RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT enabled FROM kx_event_courtesy_private.settings WHERE singleton),false)
$$;
CREATE FUNCTION kx_event_courtesy_private.subject_lock(t text,s uuid) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT pg_advisory_xact_lock(hashtextextended(t||':'||s::text,20700102))
$$;
CREATE FUNCTION kx_event_courtesy_private.quota_used(t text,s uuid) RETURNS integer LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT count(*)::integer FROM kombax_commercial.event_publication_usage_r64 u WHERE u.organizer_subject_type=t AND u.organizer_subject_id=s AND u.usage_month=date_trunc('month',current_date)::date AND u.source='plan_quota'
$$;
CREATE FUNCTION kx_event_courtesy_private.verified(e uuid,t text,s uuid,p text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT
 CASE WHEN t='club' AND p='premium' THEN
  EXISTS(SELECT 1 FROM public.clubes c WHERE c.id=s AND c.activo) AND
  EXISTS(SELECT 1 FROM public.kombax_solicitudes_alta a WHERE a.club_id=s AND a.tipo='club' AND a.estado='verified')
 WHEN t='direct_profile' AND p='brand_growth' THEN
  EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=s AND d.tipo='marca' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.workflow_estado IN ('verified','limited'))
 ELSE false END
 AND coalesce((kombax_compliance.organizer_status_r630(e)->>'verified')::boolean,false)
$$;
CREATE FUNCTION kx_event_courtesy_private.grant_ready(e uuid,t text,s uuid,p text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_event_courtesy_private.enabled() AND kx_event_courtesy_private.verified(e,t,s,p)
 AND EXISTS(SELECT 1 FROM kx_event_courtesy_private.grants g WHERE g.event_id=e AND g.subject_type=t AND g.subject_id=s AND g.plan_code=p AND g.revoked_at IS NULL AND g.consumed_at IS NULL AND g.expires_at>clock_timestamp())
$$;
-- Owner grant/revoke: exact primary organizer and draft, no commercial entitlement or payment.
CREATE FUNCTION public.kx_event_publication_courtesy_owner_v1(p_event uuid,p_subject_type text,p_subject uuid,p_action text,p_days integer,p_request uuid,p_confirm boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE e public.kombax_eventos_publicos;g kx_event_courtesy_private.grants;t text;s uuid;p text;clock_at timestamptz;
BEGIN
 IF NOT coalesce(kx_club_card_private.owner_actor(),false) THEN RAISE EXCEPTION 'OWNER_AAL2_REQUIRED'; END IF;
 IF p_event IS NULL OR p_subject IS NULL OR (p_subject_type IS NULL OR p_subject_type NOT IN ('club','direct_profile')) OR p_confirm IS DISTINCT FROM true OR p_request IS NULL OR (p_action IS NULL OR p_action NOT IN ('grant','revoke')) THEN RAISE EXCEPTION 'EVENT_COURTESY_INPUT_INVALID'; END IF;
 IF NOT kx_event_courtesy_private.enabled() THEN RAISE EXCEPTION 'EVENT_COURTESY_DISABLED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text,20700103));
 IF EXISTS(SELECT 1 FROM kx_event_courtesy_private.grants x WHERE (x.grant_request=p_request AND (x.event_id IS DISTINCT FROM p_event OR p_action<>'grant')) OR (x.revoke_request=p_request AND (x.event_id IS DISTINCT FROM p_event OR p_action<>'revoke'))) THEN RAISE EXCEPTION 'EVENT_COURTESY_REQUEST_CONFLICT';END IF;
 SELECT * INTO e FROM public.kombax_eventos_publicos WHERE id=p_event FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'EVENT_COURTESY_EVENT_REQUIRED';END IF;
 t:=CASE e.creador_tipo WHEN 'club' THEN 'club' ELSE 'direct_profile' END;s:=coalesce(e.creador_club_id,e.creador_perfil_directo_id);
 IF t IS DISTINCT FROM p_subject_type OR s IS DISTINCT FROM p_subject THEN RAISE EXCEPTION 'EVENT_COURTESY_SCOPE_MISMATCH'; END IF;
 PERFORM kx_event_courtesy_private.subject_lock(t,s);
 SELECT * INTO g FROM kx_event_courtesy_private.grants WHERE event_id=p_event FOR UPDATE;
 IF p_action='grant' THEN
  IF p_days IS NULL OR p_days NOT BETWEEN 1 AND 90 THEN RAISE EXCEPTION 'EVENT_COURTESY_DURATION_INVALID';END IF;
  IF g.event_id IS NOT NULL THEN
   IF g.grant_request IS DISTINCT FROM p_request OR g.grant_actor IS DISTINCT FROM auth.uid() OR g.days IS DISTINCT FROM p_days THEN RAISE EXCEPTION 'EVENT_COURTESY_ALREADY_RECORDED';END IF;
  ELSE
   p:=kombax_commercial.active_plan_r64(t,s);
   IF e.estado<>'borrador' OR e.publicado_en IS NOT NULL OR e.visibilidad<>'publico' OR public.app_kombax_event_visibility_mode_v236(e.id)<>'public'
   OR EXISTS(SELECT 1 FROM kombax_commercial.event_publication_usage_r64 u WHERE u.event_id=e.id) THEN RAISE EXCEPTION 'EVENT_COURTESY_PUBLIC_DRAFT_REQUIRED';END IF;
   IF p IS NULL OR p NOT IN ('premium','brand_growth') OR NOT kx_event_courtesy_private.verified(e.id,t,s,p) THEN RAISE EXCEPTION 'EVENT_COURTESY_PLAN_OR_VERIFICATION_REQUIRED';END IF;
   IF kx_event_courtesy_private.quota_used(t,s)<2 THEN RAISE EXCEPTION 'EVENT_COURTESY_QUOTA_AVAILABLE';END IF;
   clock_at:=clock_timestamp();
   INSERT INTO kx_event_courtesy_private.grants(event_id,subject_type,subject_id,plan_code,grant_request,grant_actor,granted_at,days,expires_at)
    VALUES(e.id,t,s,p,p_request,auth.uid(),clock_at,p_days,clock_at+make_interval(days=>p_days)) RETURNING * INTO g;
  END IF;
 ELSE
  IF p_days IS NOT NULL THEN RAISE EXCEPTION 'EVENT_COURTESY_INPUT_INVALID';END IF;
  IF g.event_id IS NULL OR g.consumed_at IS NOT NULL THEN RAISE EXCEPTION 'EVENT_COURTESY_NOT_REVOCABLE';END IF;
  IF g.revoked_at IS NOT NULL THEN
   IF g.revoke_request IS DISTINCT FROM p_request OR g.revoke_actor IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'EVENT_COURTESY_NOT_REVOCABLE';END IF;
  ELSE
   UPDATE kx_event_courtesy_private.grants SET revoked_at=clock_timestamp(),revoke_request=p_request,revoke_actor=auth.uid() WHERE event_id=e.id RETURNING * INTO g;
  END IF;
 END IF;
 RETURN jsonb_build_object('ok',true,'event_id',e.id,'subject_type',t,'subject_id',s,'request_id',p_request,'expires_at',g.expires_at,'status',CASE WHEN g.consumed_at IS NOT NULL THEN 'consumed' WHEN g.revoked_at IS NOT NULL THEN 'revoked' WHEN g.expires_at<=clock_timestamp() THEN 'expired' ELSE 'available' END,'payment_activation_performed',false);
END $$;
CREATE FUNCTION kx_event_courtesy_private.charge_public(eid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE e public.kombax_eventos_publicos;t text;s uuid;p text;n integer;g kx_event_courtesy_private.grants;
BEGIN
 IF NOT kx_event_courtesy_private.enabled() THEN RETURN;END IF;
 SELECT * INTO e FROM public.kombax_eventos_publicos WHERE id=eid FOR UPDATE;
 IF NOT FOUND OR e.estado IN ('borrador','cancelado') OR e.publicado_en IS NULL OR e.visibilidad<>'publico' OR public.app_kombax_event_visibility_mode_v236(eid)<>'public' THEN RETURN;END IF;
 t:=CASE e.creador_tipo WHEN 'club' THEN 'club' ELSE 'direct_profile' END;s:=coalesce(e.creador_club_id,e.creador_perfil_directo_id);
 PERFORM kx_event_courtesy_private.subject_lock(t,s);
 IF EXISTS(SELECT 1 FROM kombax_commercial.event_publication_usage_r64 u WHERE u.event_id=eid) OR EXISTS(SELECT 1 FROM kx_event_courtesy_private.existing_publications x WHERE x.event_id=eid AND x.subject_type=t AND x.subject_id=s) THEN RETURN;END IF;
 p:=kombax_commercial.active_plan_r64(t,s);
 -- Only the established two-publication plans are in the new accounting path. Legacy/paid/included plans unchanged.
 IF p IS NULL OR p NOT IN ('premium','brand_growth') THEN RETURN;END IF;
 IF auth.uid() IS NULL OR NOT coalesce(public.app_kombax_evento_puede_gestionar_v160(eid),false) THEN RAISE EXCEPTION 'EVENTS_MANAGE_DENIED';END IF;
 n:=kx_event_courtesy_private.quota_used(t,s);
 IF n<2 THEN
  INSERT INTO kombax_commercial.event_publication_usage_r64(event_id,organizer_subject_type,organizer_subject_id,plan_code,usage_month,source,entitlement_id)
   VALUES(eid,t,s,p,date_trunc('month',current_date)::date,'plan_quota',NULL);
  RETURN;
 END IF;
 SELECT * INTO g FROM kx_event_courtesy_private.grants WHERE event_id=eid FOR UPDATE;
 IF g.event_id IS NULL OR NOT kx_event_courtesy_private.grant_ready(eid,t,s,p) THEN RAISE EXCEPTION 'EVENT_MONTHLY_PUBLICATION_LIMIT_REACHED';END IF;
 INSERT INTO kombax_commercial.event_publication_usage_r64(event_id,organizer_subject_type,organizer_subject_id,plan_code,usage_month,source,entitlement_id)
  VALUES(eid,t,s,p,date_trunc('month',current_date)::date,'owner_courtesy',NULL);
 UPDATE kx_event_courtesy_private.grants SET consumed_at=clock_timestamp() WHERE event_id=eid;
END $$;
CREATE FUNCTION kx_event_courtesy_private.on_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT kx_event_courtesy_private.enabled() OR NEW.estado IN ('borrador','cancelado') OR NEW.visibilidad<>'publico' OR NEW.publicado_en IS NULL THEN RETURN NEW;END IF;
 IF TG_OP='UPDATE' AND OLD.estado NOT IN ('borrador','cancelado') AND OLD.visibilidad='publico' AND OLD.publicado_en IS NOT NULL THEN RETURN NEW;END IF;
 PERFORM kx_event_courtesy_private.charge_public(NEW.id);RETURN NEW;
END $$;
CREATE TRIGGER kx_event_courtesy_account_public AFTER INSERT OR UPDATE OF estado,visibilidad,publicado_en ON public.kombax_eventos_publicos FOR EACH ROW EXECUTE FUNCTION kx_event_courtesy_private.on_event();
CREATE FUNCTION kx_event_courtesy_private.on_mode() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT kx_event_courtesy_private.enabled() OR NEW.mode<>'public' THEN RETURN NEW;END IF;
 -- No retroactive charge when a previously public event creates its first explicit public visibility row.
 IF TG_OP='INSERT' OR OLD.mode='public' THEN RETURN NEW; END IF;
 PERFORM kx_event_courtesy_private.charge_public(NEW.event_id);RETURN NEW;
END $$;
CREATE TRIGGER kx_event_courtesy_account_mode AFTER INSERT OR UPDATE OF mode ON public.kombax_event_visibility_v236 FOR EACH ROW EXECUTE FUNCTION kx_event_courtesy_private.on_mode();
-- Exact v253 successor is appended below; all legacy non-event paths preserved.
CREATE OR REPLACE FUNCTION public.app_kombax_eventos_mutate_v253(p_operation text, p_payload jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid:=auth.uid();v_payload jsonb:=coalesce(p_payload,'{}'::jsonb);v_event uuid;v_existing public.app_mutation_requests;v_count integer:=0;
  v_subject_type text;v_subject_id uuid;v_new_state text;v_new_visibility text;v_existing_id uuid;v_courtesy_gate boolean:=kx_event_courtesy_private.enabled();v_gate jsonb;v_result jsonb;v_usage_event uuid;v_ent uuid;v_source text;v_plan text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_request_id is null then raise exception 'MUTATION_REQUEST_ID_REQUIRED'; end if;
  select * into v_existing from public.app_mutation_requests where request_id=p_request_id;
  if v_existing.request_id is not null and v_existing.result is not null then
    if v_existing.user_id<>v_uid or v_existing.operation<>p_operation then raise exception 'MUTATION_REQUEST_ID_REUSED'; end if;
    if v_courtesy_gate AND p_operation='event.save' THEN
      v_existing_id:=nullif(v_existing.result#>>'{data,id}','')::uuid;
      IF v_existing_id IS NULL OR (nullif(v_payload->>'id','') IS NOT NULL AND (v_payload->>'id')::uuid IS DISTINCT FROM v_existing_id) THEN RAISE EXCEPTION 'MUTATION_REQUEST_ID_REUSED';END IF;
      PERFORM kx_event_lifecycle_private.assert_save_actor(v_existing_id,nullif(v_payload->>'sujeto_tipo',''),nullif(v_payload->>'sujeto_id','')::uuid);
    END IF;
    return v_existing.result;
  end if;

  if p_operation='event.save' then
    v_event:=nullif(v_payload->>'id','')::uuid;v_subject_type:=lower(nullif(v_payload->>'sujeto_tipo',''));v_subject_id:=nullif(v_payload->>'sujeto_id','')::uuid;
    if v_event is not null then
      IF v_courtesy_gate THEN PERFORM 1 FROM public.kombax_eventos_publicos WHERE id=v_event FOR UPDATE; END IF;
      select case e.creador_tipo when 'club' then 'club' else 'direct_profile' end,coalesce(e.creador_club_id,e.creador_perfil_directo_id),coalesce(nullif(v_payload->>'estado',''),e.estado),coalesce(nullif(v_payload->>'visibilidad',''),e.visibilidad)
        into v_subject_type,v_subject_id,v_new_state,v_new_visibility from public.kombax_eventos_publicos e where e.id=v_event;
    else
      if v_subject_type='perfil_directo' then v_subject_type:='direct_profile'; end if;
      v_new_state:=coalesce(nullif(v_payload->>'estado',''),'borrador');v_new_visibility:=coalesce(nullif(v_payload->>'visibilidad',''),'publico');
    end if;
    IF v_courtesy_gate AND v_subject_type IS NOT NULL AND v_subject_id IS NOT NULL AND v_new_state<>'borrador' THEN
      PERFORM kx_event_courtesy_private.subject_lock(v_subject_type,v_subject_id);
    END IF;
    IF v_courtesy_gate AND v_event IS NOT NULL AND v_new_state NOT IN ('borrador','cancelado') AND v_new_visibility='publico'
      AND public.app_kombax_event_visibility_mode_v236(v_event)='public'
      AND kx_event_courtesy_private.quota_used(v_subject_type,v_subject_id)>=2
      AND kx_event_courtesy_private.grant_ready(v_event,v_subject_type,v_subject_id,kombax_commercial.active_plan_r64(v_subject_type,v_subject_id)) THEN
      v_gate:=jsonb_build_object('consume',false,'owner_courtesy',true);
    ELSE
      v_gate:=kombax_commercial.assert_event_publication_allowed_r64(v_subject_type,v_subject_id,v_event,v_new_state);
    END IF;
  end if;

  if p_operation='event.media.register' and lower(coalesce(v_payload->>'tipo',''))='video_externo' then
    v_event:=nullif(v_payload->>'evento_id','')::uuid;
    if v_event is null then raise exception 'EVENT_MEDIA_ID_REQUIRED'; end if;
    if not public.app_kombax_evento_puede_gestionar_v160(v_event) then raise exception 'EVENT_WORKSPACE_MANAGEMENT_FORBIDDEN'; end if;
    perform pg_advisory_xact_lock(hashtextextended(v_event::text,2010156));
    select count(*)::integer into v_count from public.kombax_evento_media m where m.evento_id=v_event and m.estado<>'retirado' and m.tipo='video_externo';
    if v_count>=5 then raise exception 'EVENT_EXTERNAL_VIDEO_LIMIT_REACHED'; end if;
  end if;

  v_result:=public.app_kombax_eventos_mutate_v191(p_operation,v_payload,p_request_id);
  IF p_operation='event.save' AND coalesce((v_gate->>'owner_courtesy')::boolean,false) THEN
    IF nullif(v_result#>>'{data,id}','')::uuid IS DISTINCT FROM v_event
    OR NOT EXISTS(SELECT 1 FROM kombax_commercial.event_publication_usage_r64 u WHERE u.event_id=v_event AND u.organizer_subject_type=v_subject_type AND u.organizer_subject_id=v_subject_id AND u.source IN ('owner_courtesy','plan_quota')) THEN
      RAISE EXCEPTION 'EVENT_COURTESY_NOT_CONFIRMED';
    END IF;
  END IF;

  if p_operation='event.save' and coalesce((v_gate->>'consume')::boolean,false) then
    v_usage_event:=nullif(v_result#>>'{data,id}','')::uuid;v_source:=v_gate->>'source';v_plan:=nullif(v_gate->>'plan_code','');v_ent:=nullif(v_gate->>'entitlement_id','')::uuid;
    if v_usage_event is not null and not exists(select 1 from kombax_commercial.event_publication_usage_r64 where event_id=v_usage_event) then
      insert into kombax_commercial.event_publication_usage_r64(event_id,organizer_subject_type,organizer_subject_id,plan_code,usage_month,source,entitlement_id)
      values(v_usage_event,v_subject_type,v_subject_id,v_plan,date_trunc('month',current_date)::date,v_source,v_ent);
      if v_ent is not null then update kombax_commercial.entitlements_r64 set detail=detail||jsonb_build_object('consumed_event_id',v_usage_event,'consumed_at',now()),updated_at=now() where id=v_ent; end if;
    end if;
  end if;
  return v_result;
end $function$;

CREATE OR REPLACE FUNCTION public.app_kombax_event_visibility_mutate_v236(p_evento_id uuid, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_mode text:=lower(coalesce(nullif(p_payload->>'mode',''),'invitation'));v_club uuid;v_fed uuid;v_item text;v_id uuid;v_count integer:=0;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
  if not public.app_kombax_evento_puede_gestionar_v160(p_evento_id) then raise exception 'KOMBAX_EVENT_MANAGE_REQUIRED';end if;
  IF kx_event_courtesy_private.enabled() THEN PERFORM 1 FROM public.kombax_eventos_publicos WHERE id=p_evento_id FOR UPDATE; END IF;
  if v_mode not in ('public','kombax','network','club','federation','selected_clubs','invitation') then raise exception 'KOMBAX_EVENT_VISIBILITY_INVALID';end if;
  begin v_club:=nullif(p_payload->>'target_club_id','')::uuid;v_fed:=nullif(p_payload->>'target_federation_social_id','')::uuid;exception when others then raise exception 'KOMBAX_EVENT_VISIBILITY_TARGET_INVALID';end;
  if v_mode='club' and (v_club is null or not exists(select 1 from public.clubes c where c.id=v_club and c.activo)) then raise exception 'KOMBAX_EVENT_VISIBILITY_CLUB_REQUIRED';end if;
  if v_mode='federation' and (v_fed is null or not exists(select 1 from public.kombax_social_perfiles sp join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id where sp.id=v_fed and sp.visible and sp.estado='activo' and d.tipo='federacion')) then raise exception 'KOMBAX_EVENT_VISIBILITY_FEDERATION_REQUIRED';end if;
  if v_mode not in ('club') then v_club:=null;end if;if v_mode<>'federation' then v_fed:=null;end if;
  v_count:=jsonb_array_length(case when jsonb_typeof(p_payload->'club_ids')='array' then p_payload->'club_ids' else '[]'::jsonb end);
  if v_count>50 then raise exception 'KOMBAX_EVENT_VISIBILITY_CLUB_LIMIT_50';end if;
  if v_mode='selected_clubs' and v_count<1 then raise exception 'KOMBAX_EVENT_VISIBILITY_CLUB_REQUIRED';end if;

  insert into public.kombax_event_visibility_v236(event_id,mode,target_club_id,target_federation_social_id,updated_by,updated_at)
  values(p_evento_id,v_mode,v_club,v_fed,auth.uid(),now())
  on conflict(event_id) do update set mode=excluded.mode,target_club_id=excluded.target_club_id,target_federation_social_id=excluded.target_federation_social_id,updated_by=auth.uid(),updated_at=now();
  delete from public.kombax_event_visibility_clubs_v236 where event_id=p_evento_id;
  if v_mode='selected_clubs' then
    for v_item in select distinct value from jsonb_array_elements_text(case when jsonb_typeof(p_payload->'club_ids')='array' then p_payload->'club_ids' else '[]'::jsonb end) loop
      begin v_id:=v_item::uuid;exception when others then raise exception 'KOMBAX_EVENT_VISIBILITY_CLUB_INVALID';end;
      if not exists(select 1 from public.clubes c where c.id=v_id and c.activo) then raise exception 'KOMBAX_EVENT_VISIBILITY_CLUB_NOT_FOUND';end if;
      insert into public.kombax_event_visibility_clubs_v236(event_id,club_id,created_by) values(p_evento_id,v_id,auth.uid()) on conflict do nothing;
    end loop;
  end if;
  update public.kombax_eventos_publicos set visibilidad=case v_mode when 'public' then 'publico' when 'kombax' then 'kombax' else 'invitacion' end,actualizado_en=now() where id=p_evento_id;
  return public.app_kombax_event_visibility_v236(p_evento_id);
end $function$;

-- Public owner state/list controls can be mounted later; no seller or management grant is exposed.
CREATE FUNCTION public.kx_event_publication_courtesy_read_v1(p_event uuid,p_limit integer DEFAULT 40,p_query text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE is_owner boolean:=coalesce(kx_club_card_private.owner_actor(),false);r jsonb;
BEGIN
 IF NOT is_owner AND (p_event IS NULL OR NOT coalesce(public.app_kombax_evento_puede_gestionar_v160(p_event),false)) THEN RAISE EXCEPTION 'EVENTS_MANAGE_DENIED';END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_query IS NULL OR char_length(p_query)>80 OR (NOT is_owner AND p_query<>'') THEN RAISE EXCEPTION 'EVENT_COURTESY_INPUT_INVALID';END IF;
 IF NOT kx_event_courtesy_private.enabled() THEN RETURN jsonb_build_object('ok',true,'enabled',false,'items','[]'::jsonb);END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') INTO r FROM (
  SELECT e.id AS event_id,e.nombre AS event_name,CASE e.creador_tipo WHEN 'club' THEN 'club' ELSE 'direct_profile' END AS subject_type,coalesce(e.creador_club_id,e.creador_perfil_directo_id) AS subject_id,
   CASE WHEN g.consumed_at IS NOT NULL THEN 'consumed' WHEN g.revoked_at IS NOT NULL THEN 'revoked' WHEN g.expires_at<=clock_timestamp() THEN 'expired' WHEN g.event_id IS NOT NULL AND p.plan IS NOT NULL AND kx_event_courtesy_private.grant_ready(e.id,s.t,s.sid,p.plan) AND e.estado='borrador' AND e.publicado_en IS NULL AND e.visibilidad='publico' AND public.app_kombax_event_visibility_mode_v236(e.id)='public' AND kx_event_courtesy_private.quota_used(s.t,s.sid)>=2 THEN 'available' WHEN g.event_id IS NOT NULL THEN 'unavailable'
   WHEN p.plan IN ('federation','federation_partner','federacion_institucional','enterprise','brand_enterprise') THEN 'included'
   WHEN p.plan IN ('premium','brand_growth') AND e.estado='borrador' AND e.publicado_en IS NULL AND e.visibilidad='publico' AND public.app_kombax_event_visibility_mode_v236(e.id)='public'
    AND kx_event_courtesy_private.quota_used(s.t,s.sid)>=2 AND kx_event_courtesy_private.verified(e.id,s.t,s.sid,p.plan) THEN 'eligible'
   ELSE 'not_eligible' END AS status,g.expires_at,
   (is_owner AND g.event_id IS NOT NULL AND g.consumed_at IS NULL AND g.revoked_at IS NULL) AS can_revoke,
   kx_event_courtesy_private.quota_used(s.t,s.sid) AS plan_used
  FROM public.kombax_eventos_publicos e CROSS JOIN LATERAL(SELECT CASE e.creador_tipo WHEN 'club' THEN 'club' ELSE 'direct_profile' END AS t,coalesce(e.creador_club_id,e.creador_perfil_directo_id) AS sid) s
  CROSS JOIN LATERAL(SELECT kombax_commercial.active_plan_r64(s.t,s.sid) AS plan) p
  LEFT JOIN kx_event_courtesy_private.grants g ON g.event_id=e.id
  WHERE (p_event IS NULL OR e.id=p_event) AND (p_query='' OR position(lower(p_query) in lower(e.nombre))>0) AND (p_event IS NOT NULL OR g.event_id IS NOT NULL OR (e.estado='borrador' AND e.publicado_en IS NULL AND e.visibilidad='publico' AND p.plan IN ('premium','brand_growth') AND kx_event_courtesy_private.quota_used(s.t,s.sid)>=2))
  ORDER BY (g.event_id IS NOT NULL) DESC,e.id LIMIT p_limit
 ) x;
 RETURN jsonb_build_object('ok',true,'enabled',true,'items',r);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_event_courtesy_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.kx_event_publication_courtesy_owner_v1(uuid,text,uuid,text,integer,uuid,boolean),public.kx_event_publication_courtesy_read_v1(uuid,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_event_publication_courtesy_owner_v1(uuid,text,uuid,text,integer,uuid,boolean),public.kx_event_publication_courtesy_read_v1(uuid,integer,text) TO authenticated;
REVOKE ALL ON FUNCTION public.app_kombax_eventos_mutate_v253(text,jsonb,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.app_kombax_eventos_mutate_v253(text,jsonb,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.app_kombax_event_visibility_mutate_v236(uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.app_kombax_event_visibility_mutate_v236(uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
