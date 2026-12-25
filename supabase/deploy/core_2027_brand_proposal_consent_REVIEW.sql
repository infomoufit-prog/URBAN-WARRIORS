-- REVIEW only. Preserves production R120 API/legacy delegate, which must exist.
-- A brand invitation is accepted only by its recipient. An open campaign application
-- is accepted only by the brand. Terminal states cannot be reopened; no payment,
-- contract, entitlement, or public visibility is created by this RPC.
BEGIN;
DO $$BEGIN
 IF to_regprocedure('public.app_kombax_brand_mutate_v223(text,jsonb)') IS NULL OR
    to_regprocedure('public.app_kombax_brand_mutate_legacy_r120(text,jsonb)') IS NULL THEN
  RAISE EXCEPTION 'KX_BRAND_BASELINE_REQUIRED';
 END IF;
END$$;
CREATE OR REPLACE FUNCTION public.app_kombax_brand_mutate_v223(p_operation text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 pid uuid; a jsonb; st text; u uuid:=auth.uid();
 pr public.kombax_brand_proposals_v223%ROWTYPE;
 d public.perfiles_kombax_directos%ROWTYPE;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM auth.users au WHERE au.id=u AND au.deleted_at IS NULL
  AND (au.banned_until IS NULL OR au.banned_until<=now()) AND NOT coalesce(au.is_anonymous,false) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
 -- Original production R120 activation and edit gates, unchanged.
 IF p_operation IN ('campaign.save','campaign.status','proposal.send') THEN
  pid:=nullif(p_payload->>'brand_profile_id','')::uuid;
  IF p_operation='campaign.status' THEN SELECT c.brand_profile_id INTO pid FROM public.kombax_brand_campaigns_v223 c WHERE c.id=(p_payload->>'campaign_id')::uuid; END IF;
  a:=public.app_kombax_profile_operations_access_r120(pid);
  IF NOT coalesce(public.app_kombax_puede_gestionar_perfil_v070(pid,'edit'),false) THEN RAISE EXCEPTION 'PRIVATE_OPERATIONS_REQUIRED'; END IF;
  st:=coalesce(p_payload->>'status','draft');
  IF (p_operation='proposal.send' OR st='active') AND NOT coalesce((a->>'active_service')::boolean,false) THEN RAISE EXCEPTION 'VERIFIED_ACTIVE_SERVICE_REQUIRED';END IF;
  IF p_operation='campaign.save' AND nullif(p_payload->>'campaign_id','') IS NOT NULL AND NOT coalesce((a->>'active_service')::boolean,false) AND
   EXISTS(SELECT 1 FROM public.kombax_brand_campaigns_v223 c WHERE c.id=(p_payload->>'campaign_id')::uuid AND c.brand_profile_id=pid AND c.status='active') THEN RAISE EXCEPTION 'VERIFIED_ACTIVE_SERVICE_REQUIRED';END IF;
 END IF;
 IF p_operation IN ('proposal.brand_status','proposal.respond','proposal.withdraw') THEN
  SELECT * INTO pr FROM public.kombax_brand_proposals_v223 WHERE id=nullif(p_payload->>'proposal_id','')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
  st:=CASE WHEN p_operation='proposal.withdraw' THEN 'withdrawn' ELSE p_payload->>'status' END;
  IF p_operation IN ('proposal.brand_status','proposal.withdraw') THEN
   SELECT * INTO d FROM public.perfiles_kombax_directos WHERE id=pr.brand_profile_id AND tipo='marca' AND estado='activo' FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
   IF d.perfil_id IS DISTINCT FROM u THEN
    PERFORM 1 FROM public.kombax_perfil_gestores g WHERE g.perfil_directo_id=d.id AND g.perfil_id=u AND g.estado='activo' AND g.rol IN ('owner','admin','editor') FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
   END IF;
   IF NOT coalesce(public.app_kombax_puede_gestionar_perfil_v070(d.id,'edit'),false) THEN RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
  ELSE
   -- Bind the recipient to an actual active identity/membership. The historical
   -- club role helper also grants support sessions; support is not counterpart consent.
   IF pr.target_type='direct_profile' THEN
    SELECT * INTO d FROM public.perfiles_kombax_directos WHERE id=pr.target_direct_profile_id AND estado='activo' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
    IF d.perfil_id IS DISTINCT FROM u THEN
     PERFORM 1 FROM public.kombax_perfil_gestores g WHERE g.perfil_directo_id=d.id AND g.perfil_id=u AND g.estado='activo' AND g.rol IN ('owner','admin','editor') FOR SHARE;
     IF NOT FOUND THEN RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
    END IF;
    IF NOT coalesce(public.app_kombax_puede_gestionar_perfil_v070(d.id,'edit'),false) THEN RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
   ELSIF pr.target_type='club' THEN
    PERFORM 1 FROM public.miembros_club m WHERE m.club_id=pr.target_club_id AND m.perfil_id=u AND m.activo AND m.rol IN ('direccion','secretaria','comunicacion') FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
   ELSIF pr.target_type='event' THEN
    PERFORM 1 FROM public.kombax_eventos_publicos e WHERE e.id=pr.target_event_id FOR SHARE;
    IF NOT FOUND OR NOT coalesce(public.app_kombax_evento_puede_gestionar_v160(pr.target_event_id),false) THEN RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
   ELSE RAISE EXCEPTION 'KX_BRAND_PROPOSAL_UNAVAILABLE' USING ERRCODE='42501';END IF;
  END IF;
  IF pr.status IN ('declined','withdrawn','completed') OR st IS NULL THEN RAISE EXCEPTION 'KX_BRAND_TRANSITION_INVALID';END IF;
  IF pr.status='accepted' THEN
   IF st<>'completed' THEN RAISE EXCEPTION 'KX_BRAND_TRANSITION_INVALID';END IF;
  ELSIF pr.status IN ('pending','interested','in_review') THEN
   IF st='accepted' THEN
    IF NOT ((pr.source='brand_invite' AND p_operation='proposal.respond') OR
            (pr.source='open_campaign_application' AND p_operation='proposal.brand_status')) THEN
     RAISE EXCEPTION 'KX_BRAND_COUNTERPART_CONSENT_REQUIRED';
    END IF;
    IF pr.source='open_campaign_application' THEN
     a:=public.app_kombax_profile_operations_access_r120(pr.brand_profile_id);
     IF NOT coalesce((a->>'active_service')::boolean,false) THEN RAISE EXCEPTION 'VERIFIED_ACTIVE_SERVICE_REQUIRED';END IF;
    END IF;
   ELSIF st NOT IN ('interested','in_review','declined','withdrawn') OR
         (st='withdrawn' AND p_operation<>'proposal.withdraw') OR
         (st='interested' AND p_operation<>'proposal.respond') THEN RAISE EXCEPTION 'KX_BRAND_TRANSITION_INVALID';
   END IF;
  ELSE RAISE EXCEPTION 'KX_BRAND_TRANSITION_INVALID';END IF;
 END IF;
 -- The private, existing delegate still checks the exact target, opt-in and audit.
 RETURN public.app_kombax_brand_mutate_legacy_r120(p_operation,p_payload);
END $$;
REVOKE ALL ON FUNCTION public.app_kombax_brand_mutate_v223(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.app_kombax_brand_mutate_v223(text,jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.app_kombax_brand_mutate_legacy_r120(text,jsonb) FROM PUBLIC,anon,authenticated;
COMMIT;
