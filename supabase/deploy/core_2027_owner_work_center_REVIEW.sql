-- REVIEW only; read-only Owner product/team work board, after Owner QA review ledger.
-- Neither module checks nor access-grant counts imply CI, health, security certification or actual team assignment.
BEGIN;
CREATE INDEX IF NOT EXISTS kx_owner_work_build_route ON kx_owner_qa_private.revisions(build,route,created_at DESC);
CREATE INDEX IF NOT EXISTS kx_owner_work_case_outcome ON kx_owner_qa_private.revisions(case_id,result,revision DESC);
CREATE OR REPLACE FUNCTION public.kx_owner_work_center_v1(p_build integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE modules jsonb; workers jsonb;
BEGIN
 IF NOT coalesce(kx_club_card_private.owner_actor(),false) THEN RAISE EXCEPTION 'OWNER_AAL2_REQUIRED'; END IF;
 IF p_build IS NULL OR p_build NOT BETWEEN 20000 AND 999999 THEN RAISE EXCEPTION 'QA_INPUT_INVALID'; END IF;
 WITH routes(route,ord) AS (VALUES ('owner',1),('people',2),('enrollment',3),('club_card',4),('sports_fiche',5),('federation',6),('assist',7),('finance',8),('showcase',9),('events',10),('ticketing',11),('messaging',12),('classes',13),('nutrition',14),('pwa',15),('qr',16),('email',17)),
 last_case AS (SELECT DISTINCT ON (r.case_id) r.* FROM kx_owner_qa_private.revisions r ORDER BY r.case_id,r.revision DESC),
 counts AS (SELECT r.route,count(*) AS incidents FROM last_case r
  WHERE r.result<>'PASS' AND EXISTS(SELECT 1 FROM kx_owner_qa_private.revisions f WHERE f.case_id=r.case_id AND f.result='FALLO' AND NOT EXISTS(SELECT 1 FROM kx_owner_qa_private.revisions p WHERE p.case_id=f.case_id AND p.result='PASS' AND p.revision>f.revision))
  GROUP BY r.route),
 current_checks AS (SELECT r.* FROM kx_owner_qa_private.revisions r WHERE r.build=p_build),
 categorised AS (
  SELECT r.*,v.aspect FROM current_checks r CROSS JOIN LATERAL (
   VALUES
    ('qa',true),
    ('frontend',r.expected<>'denied' AND (r.observed='ui_error' OR (r.expected='visible' AND r.observed IN ('matched','no_readback','not_verified')))),
    ('backend',r.expected<>'denied' AND ((r.observed='technical_error' AND r.error_ref IN ('backend_rejected','server_error')) OR (r.expected IN ('saved','sent','completed') AND r.evidence='owner_readback' AND r.observed IN ('matched','no_readback','not_verified')))),
    ('protection',r.expected='denied')
  ) v(aspect,eligible) WHERE v.eligible
 ),
 latest_current AS (SELECT DISTINCT ON (route,aspect) route,aspect,jsonb_build_object('result',result,'build',build,'action',action,'expected',expected,'observed',observed,'evidence',evidence,'at',created_at) AS evidence FROM categorised ORDER BY route,aspect,created_at DESC,revision DESC,case_id),
 last_any AS (SELECT DISTINCT ON (route) route,jsonb_build_object('result',result,'build',build,'action',action,'expected',expected,'observed',observed,'evidence',evidence,'at',created_at) AS evidence FROM last_case ORDER BY route,created_at DESC,revision DESC,case_id)
 SELECT jsonb_agg(jsonb_build_object('route',d.route,
   'frontend',f.evidence,'backend',b.evidence,'protection',p.evidence,'qa',q.evidence,
   'last_qa',a.evidence,'open_incidents',coalesce(c.incidents,0)) ORDER BY d.ord) INTO modules
 FROM routes d
 LEFT JOIN latest_current f ON f.route=d.route AND f.aspect='frontend'
 LEFT JOIN latest_current b ON b.route=d.route AND b.aspect='backend'
 LEFT JOIN latest_current p ON p.route=d.route AND p.aspect='protection'
 LEFT JOIN latest_current q ON q.route=d.route AND q.aspect='qa'
 LEFT JOIN last_any a ON a.route=d.route
 LEFT JOIN counts c ON c.route=d.route;
 -- R306 grants are distinct from moderation, other HQ integrations and external actor identities.
 SELECT jsonb_agg(jsonb_build_object('agent',n.agent,'registered',(
   SELECT count(*) FROM public.kx_hq_agent_grants_r306 g WHERE g.owner_id=auth.uid() AND g.agent=n.agent),
   'active',(
   SELECT count(*) FROM public.kx_hq_agent_grants_r306 g WHERE g.owner_id=auth.uid() AND g.agent=n.agent AND g.revoked_at IS NULL AND g.expires_at>now())
 ) ORDER BY n.agent) INTO workers FROM (VALUES('dot'),('chus'),('codex')) n(agent);
 RETURN jsonb_build_object('ok',true,'observed_build',p_build,'as_of',statement_timestamp(),'modules',modules,'hq_r306_workers',workers);
END $$;
REVOKE ALL ON FUNCTION public.kx_owner_work_center_v1(integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_owner_work_center_v1(integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
