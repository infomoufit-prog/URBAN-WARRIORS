-- Additive read-only organizer inbox, no new room, member or notification records.
-- Exact active subject + canonical organizer rights. The personal account keeps its existing authorized indexes.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.app_kx_event_information_v1(uuid,text,jsonb)') AND md5(prosrc)='e2a3bedc719d1141d994eedd72a23b0f')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('kx_event_lifecycle_private.principal(uuid,text,uuid)') AND md5(prosrc)='972e8cb4047e21de20e3e8677061489a')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('kx_event_work_r321.event_owner(uuid,uuid)') AND md5(prosrc)='d3b54c8cd6e385d593aec5d58c87b088')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('kx_event_work_r321.eligible_creator_20233(uuid,uuid,text,uuid)') AND md5(prosrc)='8b045afadc0890fb2aa1f94539c6dc8a')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.app_kombax_eventos_sujeto_puede_organizar_v160(text,uuid)') AND md5(prosrc)='b0ce69220e7a0c1c7672b86eae2ad807')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.app_kombax_eventos_sujeto_legacy_r118(text,uuid)') AND md5(prosrc)='927075d4e5170d29308530d4b50e5cd4')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('kombax_commercial.active_plan_r64(text,uuid)') AND md5(prosrc)='54a28f95d26df4924b93de653a88f712')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('kombax_commercial.unconsumed_event_publication_entitlement_r64(text,uuid)') AND md5(prosrc)='0eeced4a759db0112b47050c2693fb3f')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('kombax_commercial.effective_benefit_r97(text,uuid,timestamp with time zone)') AND md5(prosrc)='ded7b72327bc20f005dc2d7db56c5f64')
 THEN RAISE EXCEPTION 'EVENT_INBOX_CONTRACT_CHANGED'; END IF;
END $$;
-- Current organizer authorization is required even on historically Owner-enabled
-- workspaces. No room/member/post is changed; invited members retain their own ACL.
-- An invitation may verify the issuer (actor != auth.uid()); that path still
-- checks the creator's current role, verified identity, age and exact event,
-- and the same club entitlement/plan/approved registration rules as v160/r118.
-- Never impersonate the issuer through auth.uid() or JWT session settings.
CREATE OR REPLACE FUNCTION kx_event_work_r321.event_owner(e uuid,a uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=''
AS $$
 SELECT kx_event_work_r321.adult(a) AND kx_event_work_r321.event_open(e)
 AND EXISTS(
 SELECT 1 FROM public.kombax_eventos_publicos v
 CROSS JOIN LATERAL (SELECT CASE WHEN v.creador_tipo='club' THEN v.creador_club_id ELSE v.creador_perfil_directo_id END subject_id) s
 WHERE v.id=e AND v.creado_por=a
 AND kx_event_work_r321.eligible_creator_20233(e,a,v.creador_tipo::text,s.subject_id)
 AND CASE
  WHEN auth.uid()=a THEN kx_event_lifecycle_private.principal(e,v.creador_tipo::text,s.subject_id)
  WHEN v.creador_tipo='perfil_directo' THEN true -- eligible_creator already enforces the exact v160 direct-profile gate
  WHEN v.creador_tipo='club' THEN
   EXISTS(SELECT 1 FROM public.kombax_solicitudes_alta x WHERE x.club_id=s.subject_id AND x.tipo='club' AND x.estado='verified')
   OR EXISTS(SELECT 1 FROM public.kombax_entitlements x WHERE x.sujeto_tipo='club' AND x.sujeto_id=s.subject_id AND x.capacidad_clave='events.public.organize' AND x.activa AND x.inicia_en<=now() AND (x.termina_en IS NULL OR x.termina_en>now()))
   OR kombax_commercial.active_plan_r64('club',s.subject_id) IN ('club','premium','enterprise','club_saas','club_pro')
   OR kombax_commercial.unconsumed_event_publication_entitlement_r64('club',s.subject_id) IS NOT NULL
  ELSE false
 END
 AND (NOT EXISTS(SELECT 1 FROM kx_event_work_r321.self_activated_events z WHERE z.event_id=e)
 OR EXISTS(SELECT 1 FROM kx_event_work_r321.self_activated_events z WHERE z.event_id=e AND z.creator=a
 AND z.subject_type=v.creador_tipo::text AND z.subject_id=s.subject_id))
 )
$$;
REVOKE ALL ON FUNCTION kx_event_work_r321.event_owner(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.app_kx_event_inbox_subject_20234(p_subject_type text,p_subject_id uuid)
RETURNS TABLE(event_id uuid,title text,work boolean,information boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT e.id,e.nombre,
  kx_event_work_r321.event_owner(e.id,auth.uid()),
  EXISTS(SELECT 1 FROM kx_event_information_private.rooms r WHERE r.event_id=e.id)
 FROM public.kombax_eventos_publicos e
 WHERE p_subject_type IN ('club','perfil_directo') AND p_subject_id IS NOT NULL
 AND e.creador_tipo::text=p_subject_type
 AND ((p_subject_type='club' AND e.creador_club_id=p_subject_id) OR (p_subject_type='perfil_directo' AND e.creador_perfil_directo_id=p_subject_id))
 AND kx_event_information_private.adult(auth.uid())
 AND kx_event_lifecycle_private.principal(e.id,p_subject_type,p_subject_id)
 AND e.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso')
 AND (kx_event_work_r321.event_owner(e.id,auth.uid()) OR EXISTS(SELECT 1 FROM kx_event_information_private.rooms r WHERE r.event_id=e.id))
 ORDER BY e.nombre,e.id LIMIT 60
$$;
REVOKE ALL ON FUNCTION public.app_kx_event_inbox_subject_20234(text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_inbox_subject_20234(text,uuid) TO authenticated;
COMMIT;
