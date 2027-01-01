-- REVIEW only; operational Owner QA attestations, not verification, access grants or HQ dispatch.
-- Requires the existing strict kx_club_card_private.owner_actor() guard (live auth session, adult, Owner, AAL2).
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_owner_qa_private;
REVOKE ALL ON SCHEMA kx_owner_qa_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE IF NOT EXISTS kx_owner_qa_private.revisions(
 case_id uuid NOT NULL, revision integer NOT NULL CHECK(revision>=1), request_id uuid NOT NULL UNIQUE,
 actor_id uuid NOT NULL, route text NOT NULL, role_tested text NOT NULL, action text NOT NULL,
 build integer NOT NULL CHECK(build BETWEEN 20000 AND 999999), evidence text NOT NULL,
 expected text NOT NULL, observed text NOT NULL, result text NOT NULL CHECK(result IN ('PASS','FALLO','BLOQUEADO')),
 error_ref text NOT NULL, telemetry_id bigint, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(case_id,revision)
);
ALTER TABLE kx_owner_qa_private.revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_owner_qa_private.revisions FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX IF NOT EXISTS kx_owner_qa_recent ON kx_owner_qa_private.revisions(created_at DESC);
CREATE OR REPLACE FUNCTION kx_owner_qa_private.project(r kx_owner_qa_private.revisions)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('case_id',r.case_id,'revision',r.revision,'request_id',r.request_id,
 'route',r.route,'role_tested',r.role_tested,'action',r.action,'build',r.build,'evidence',r.evidence,
 'expected',r.expected,'observed',r.observed,'result',r.result,'error_ref',r.error_ref,'telemetry_id',r.telemetry_id,
 'created_at',r.created_at,'incident_state',CASE
 WHEN r.result='FALLO' THEN 'pending_review'
 WHEN r.result='PASS' AND EXISTS (SELECT 1 FROM kx_owner_qa_private.revisions x WHERE x.case_id=r.case_id AND x.revision<r.revision AND x.result='FALLO' AND NOT EXISTS(SELECT 1 FROM kx_owner_qa_private.revisions p WHERE p.case_id=x.case_id AND p.result='PASS' AND p.revision>x.revision AND p.revision<r.revision)) THEN 'closed_by_retest'
 WHEN EXISTS (SELECT 1 FROM kx_owner_qa_private.revisions x WHERE x.case_id=r.case_id AND x.revision<r.revision AND x.result='FALLO' AND NOT EXISTS(SELECT 1 FROM kx_owner_qa_private.revisions p WHERE p.case_id=x.case_id AND p.result='PASS' AND p.revision>x.revision AND p.revision<r.revision)) AND r.result='BLOQUEADO' THEN 'retest_blocked'
 ELSE 'none' END)
$$;
REVOKE ALL ON FUNCTION kx_owner_qa_private.project(kx_owner_qa_private.revisions) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.kx_owner_qa_review_read_v1(p_case uuid DEFAULT NULL,p_limit integer DEFAULT 40)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE out jsonb;
BEGIN
 IF NOT coalesce(kx_club_card_private.owner_actor(),false) THEN RAISE EXCEPTION 'OWNER_AAL2_REQUIRED'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'QA_INPUT_INVALID'; END IF;
 IF p_case IS NULL THEN
  SELECT coalesce(jsonb_agg(kx_owner_qa_private.project(t) ORDER BY t.created_at DESC),'[]') INTO out
   FROM (SELECT * FROM kx_owner_qa_private.revisions r WHERE NOT EXISTS(SELECT 1 FROM kx_owner_qa_private.revisions newer WHERE newer.case_id=r.case_id AND newer.revision>r.revision) ORDER BY created_at DESC LIMIT p_limit) t;
 ELSE
  SELECT coalesce(jsonb_agg(kx_owner_qa_private.project(t) ORDER BY t.revision DESC),'[]') INTO out
   FROM (SELECT * FROM kx_owner_qa_private.revisions WHERE case_id=p_case ORDER BY revision DESC LIMIT p_limit) t;
 END IF;
 RETURN jsonb_build_object('ok',true,'case_id',p_case,'rows',out);
END $$;
CREATE OR REPLACE FUNCTION public.kx_owner_qa_review_save_v1(p_case uuid,p_request uuid,p_revision integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_owner_qa_private.revisions; prior kx_owner_qa_private.revisions; outcome text; err text; b integer; telemetry bigint; route text; tested_role text; act text; exp text; obs text; evidence text;
BEGIN
 IF NOT coalesce(kx_club_card_private.owner_actor(),false) THEN RAISE EXCEPTION 'OWNER_AAL2_REQUIRED'; END IF;
 IF p_case IS NULL OR p_request IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 0 AND 499 OR jsonb_typeof(p_data) IS DISTINCT FROM 'object'
 OR (p_data - ARRAY['route','role_tested','action','build','evidence','expected','observed','error_ref','telemetry_id','attested']) <> '{}'::jsonb
 OR p_data->'attested' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_data->'build') IS DISTINCT FROM 'number'
 OR (p_data->>'build') !~ '^[0-9]{5,6}$' THEN RAISE EXCEPTION 'QA_INPUT_INVALID'; END IF;
 b:=(p_data->>'build')::integer; route:=p_data->>'route';tested_role:=p_data->>'role_tested';act:=p_data->>'action';exp:=p_data->>'expected';obs:=p_data->>'observed';evidence:=p_data->>'evidence';err:=p_data->>'error_ref';
 IF b NOT BETWEEN 20000 AND 999999 OR route IS NULL OR route NOT IN ('owner','people','enrollment','club_card','sports_fiche','federation','assist','finance','showcase','events','ticketing','messaging','classes','nutrition','pwa','qr','email')
 OR tested_role IS NULL OR tested_role NOT IN ('owner','manager','monitor','member','family','competitor','federation','organizer','brand','professional','media','spectator','guest')
 OR act IS NULL OR act NOT IN ('read','create','update','delete','upload','publish','message','invite','charge','reconcile','checkout','scan','install','login')
 OR exp IS NULL OR exp NOT IN ('visible','saved','sent','completed','denied')
 OR obs IS NULL OR obs NOT IN ('matched','technical_error','ui_error','legal_required','provider_required','auth_required','not_verified','no_readback')
 OR evidence IS NULL OR evidence NOT IN ('owner_direct','owner_readback','owner_telemetry')
 OR err IS NULL OR err NOT IN ('none','backend_rejected','server_error','network','ui_unresponsive','ui_incorrect','requirement','provider','authentication','no_confirmation')
 THEN RAISE EXCEPTION 'QA_INPUT_INVALID'; END IF;
 outcome:=CASE WHEN obs='matched' THEN 'PASS' WHEN obs IN ('technical_error','ui_error') THEN 'FALLO' ELSE 'BLOQUEADO' END;
 IF (obs='matched' AND err<>'none') OR (obs='technical_error' AND err NOT IN ('backend_rejected','server_error','network')) OR (obs='ui_error' AND err NOT IN ('ui_unresponsive','ui_incorrect')) OR
 (obs='legal_required' AND err<>'requirement') OR (obs='provider_required' AND err<>'provider') OR (obs='auth_required' AND err<>'authentication') OR (obs IN ('not_verified','no_readback') AND err<>'no_confirmation')
 THEN RAISE EXCEPTION 'QA_INPUT_INVALID'; END IF;
 IF evidence='owner_telemetry' THEN
  IF jsonb_typeof(p_data->'telemetry_id') IS DISTINCT FROM 'number' OR (p_data->>'telemetry_id') !~ '^[0-9]{1,15}$' THEN RAISE EXCEPTION 'QA_INPUT_INVALID'; END IF;
  telemetry:=(p_data->>'telemetry_id')::bigint;
  IF NOT EXISTS(SELECT 1 FROM public.kombax_client_incidents_v117 i WHERE i.id=telemetry AND i.build=b::text) OR outcome='PASS' THEN RAISE EXCEPTION 'QA_EVIDENCE_UNAVAILABLE'; END IF;
 ELSE
  IF p_data->'telemetry_id' IS NOT NULL AND p_data->'telemetry_id'<>'null'::jsonb THEN RAISE EXCEPTION 'QA_INPUT_INVALID'; END IF;
 END IF;
 -- Stable request lock and case lock serialize retries and concurrent edits.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text,812));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_case::text,813));
 SELECT * INTO r FROM kx_owner_qa_private.revisions WHERE request_id=p_request;
 IF FOUND THEN
  IF r.case_id<>p_case OR r.revision<>p_revision+1 OR r.actor_id<>auth.uid() OR
   (r.route,r.role_tested,r.action,r.build,r.evidence,r.expected,r.observed,r.error_ref,r.telemetry_id) IS DISTINCT FROM (route,tested_role,act,b,evidence,exp,obs,err,telemetry)
  THEN RAISE EXCEPTION 'QA_REQUEST_CONFLICT'; END IF;
  RETURN jsonb_build_object('ok',true,'row',kx_owner_qa_private.project(r));
 END IF;
 SELECT * INTO prior FROM kx_owner_qa_private.revisions WHERE case_id=p_case ORDER BY revision DESC LIMIT 1;
 IF coalesce(prior.revision,0)<>p_revision THEN RAISE EXCEPTION 'QA_STALE_REVISION'; END IF;
 IF prior.revision IS NOT NULL AND (prior.route,prior.role_tested,prior.action,prior.expected) IS DISTINCT FROM (route,tested_role,act,exp) THEN RAISE EXCEPTION 'QA_CASE_SCOPE_CHANGED'; END IF;
 INSERT INTO kx_owner_qa_private.revisions(case_id,revision,request_id,actor_id,route,role_tested,action,build,evidence,expected,observed,result,error_ref,telemetry_id)
 VALUES(p_case,p_revision+1,p_request,auth.uid(),route,tested_role,act,b,evidence,exp,obs,outcome,err,telemetry) RETURNING * INTO r;
 RETURN jsonb_build_object('ok',true,'row',kx_owner_qa_private.project(r));
END $$;
REVOKE ALL ON FUNCTION public.kx_owner_qa_review_read_v1(uuid,integer),public.kx_owner_qa_review_save_v1(uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_owner_qa_review_read_v1(uuid,integer),public.kx_owner_qa_review_save_v1(uuid,uuid,integer,jsonb) TO authenticated;
-- Server-only minimal handoff. No browser endpoint, no automatic dispatch, no actor or raw telemetry.
CREATE OR REPLACE FUNCTION kx_owner_qa_private.pending_handoff(p_limit integer DEFAULT 40)
RETURNS TABLE(incident_ref text,route text,build integer,action text,cause text,created_at timestamptz,status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'QA_INPUT_INVALID'; END IF;
 RETURN QUERY
 SELECT 'QA-'||last.case_id::text,failed.route,failed.build,failed.action,failed.error_ref,failed.created_at,
 CASE WHEN last.result='BLOQUEADO' THEN 'retest_blocked' ELSE 'pending_review' END
 FROM (SELECT DISTINCT ON (r.case_id) r.* FROM kx_owner_qa_private.revisions r ORDER BY r.case_id,r.revision DESC) last
 JOIN LATERAL(SELECT r.* FROM kx_owner_qa_private.revisions r WHERE r.case_id=last.case_id AND r.result='FALLO' ORDER BY r.revision DESC LIMIT 1) failed ON true
 WHERE last.result<>'PASS' AND NOT EXISTS(SELECT 1 FROM kx_owner_qa_private.revisions passed WHERE passed.case_id=last.case_id AND passed.result='PASS' AND passed.revision>failed.revision)
 ORDER BY failed.created_at LIMIT p_limit;
END $$;
REVOKE ALL ON FUNCTION kx_owner_qa_private.pending_handoff(integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA kx_owner_qa_private TO service_role;
GRANT EXECUTE ON FUNCTION kx_owner_qa_private.pending_handoff(integer) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
