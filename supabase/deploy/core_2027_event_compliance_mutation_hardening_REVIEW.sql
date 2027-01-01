-- REVIEW only; same audited R630 operation, no independent approval or activation.
BEGIN;
CREATE OR REPLACE FUNCTION public.app_kombax_event_compliance_mutate_r630(p_event_id uuid,p_payload jsonb,p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid();e public.kombax_eventos_publicos;p kombax_compliance.event_profiles;previous kombax_compliance.event_profiles;v_complete boolean; k text; v_status text;
BEGIN
 IF v_uid IS NULL OR p_request_id IS NULL THEN RAISE EXCEPTION 'AUTH_AND_REQUEST_REQUIRED';END IF;
 IF NOT coalesce(public.app_kombax_evento_puede_gestionar_v160(p_event_id),false) THEN RAISE EXCEPTION 'EVENT_MANAGE_REQUIRED';END IF;
 SELECT * INTO STRICT e FROM public.kombax_eventos_publicos WHERE id=p_event_id FOR UPDATE;
 SELECT * INTO previous FROM kombax_compliance.event_profiles WHERE event_id=p_event_id FOR UPDATE;
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR p_payload->'attestation' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'EVENT_DECLARATION_REQUIRED';END IF;
 FOREACH k IN ARRAY ARRAY['venue_confirmed','capacity_confirmed','permits_required','insurance_required'] LOOP
  IF jsonb_typeof(p_payload->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'EVENT_DECLARATION_REQUIRED';END IF;
 END LOOP;
 FOREACH k IN ARRAY ARRAY['cancellation_policy','refund_policy','age_restrictions','access_rules'] LOOP
  IF p_payload?k AND (jsonb_typeof(p_payload->k) IS DISTINCT FROM 'string' OR length(p_payload->>k)>CASE WHEN k='age_restrictions' THEN 2000 ELSE 5000 END) THEN RAISE EXCEPTION 'EVENT_COMPLIANCE_FIELDS_INVALID';END IF;
 END LOOP;
 FOREACH k IN ARRAY ARRAY['permits','insurance'] LOOP
  v_status:=p_payload->>(k||'_status');
  IF (p_payload->>(k||'_required'))::boolean THEN
   IF v_status IS NULL OR v_status NOT IN ('pending','provided','verified') THEN RAISE EXCEPTION 'EVENT_DOCUMENT_STATUS_INVALID';END IF;
   IF v_status='verified' AND NOT coalesce(CASE WHEN k='permits' THEN previous.permits_required AND previous.permits_status='verified' ELSE previous.insurance_required AND previous.insurance_status='verified' END,false) THEN RAISE EXCEPTION 'EVENT_VERIFICATION_REQUIRES_INDEPENDENT_REVIEW';END IF;
  ELSIF v_status IS DISTINCT FROM 'not_required' THEN RAISE EXCEPTION 'EVENT_DOCUMENT_STATUS_INVALID';
  END IF;
 END LOOP;
 v_complete:=char_length(btrim(coalesce(p_payload->>'cancellation_policy','')))>=8
 AND char_length(btrim(coalesce(p_payload->>'refund_policy','')))>=8
 AND (p_payload->>'venue_confirmed')::boolean AND (p_payload->>'capacity_confirmed')::boolean
 AND (NOT (p_payload->>'permits_required')::boolean OR p_payload->>'permits_status' IN ('provided','verified'))
 AND (NOT (p_payload->>'insurance_required')::boolean OR p_payload->>'insurance_status' IN ('provided','verified'));
 INSERT INTO kombax_compliance.event_profiles(event_id,cancellation_policy,refund_policy,age_restrictions,access_rules,permits_required,permits_status,insurance_required,insurance_status,venue_confirmed,capacity_confirmed,compliance_status,updated_by,updated_at)
 VALUES(p_event_id,nullif(btrim(p_payload->>'cancellation_policy'),''),nullif(btrim(p_payload->>'refund_policy'),''),nullif(btrim(p_payload->>'age_restrictions'),''),nullif(btrim(p_payload->>'access_rules'),''),(p_payload->>'permits_required')::boolean,p_payload->>'permits_status',(p_payload->>'insurance_required')::boolean,p_payload->>'insurance_status',(p_payload->>'venue_confirmed')::boolean,(p_payload->>'capacity_confirmed')::boolean,CASE WHEN v_complete THEN 'complete' ELSE 'incomplete' END,v_uid,now())
 ON CONFLICT(event_id) DO UPDATE SET cancellation_policy=excluded.cancellation_policy,refund_policy=excluded.refund_policy,age_restrictions=excluded.age_restrictions,access_rules=excluded.access_rules,permits_required=excluded.permits_required,permits_status=excluded.permits_status,insurance_required=excluded.insurance_required,insurance_status=excluded.insurance_status,venue_confirmed=excluded.venue_confirmed,capacity_confirmed=excluded.capacity_confirmed,compliance_status=excluded.compliance_status,updated_by=v_uid,updated_at=now() RETURNING * INTO p;
 RETURN jsonb_build_object('ok',true,'request_id',p_request_id,'data',to_jsonb(p),'ticketing_compliance_ready',kombax_compliance.event_compliance_ready_r630(p_event_id));
END $$;
REVOKE ALL ON FUNCTION public.app_kombax_event_compliance_mutate_r630(uuid,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kombax_event_compliance_mutate_r630(uuid,jsonb,uuid) TO authenticated;
COMMIT;
