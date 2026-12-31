-- REVIEW ONLY. Install only after private history API and ring assignment migration. Keep all gates OFF.
BEGIN;
CREATE OR REPLACE FUNCTION public.app_kx_fight_desk_history_review(p_source text,p_event uuid,p_club uuid,p_action text,p jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); gate boolean; phase boolean; ring_mode text; sheet jsonb; out jsonb;
BEGIN
 IF a IS NULL OR NOT coalesce(kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a),false)
 OR jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'PROPOSAL_DENIED' USING ERRCODE='42501'; END IF;
 SELECT enabled INTO gate FROM kx_mesa_review.gate WHERE id FOR SHARE;
 IF gate IS DISTINCT FROM true THEN RAISE EXCEPTION 'PROPOSAL_DENIED' USING ERRCODE='42501'; END IF;
 SELECT x.mode INTO ring_mode FROM kx_mesa_ring_review.config x WHERE singleton FOR SHARE;
 SELECT enabled INTO phase FROM kx_mesa_proposal_review.config WHERE singleton FOR SHARE;
 IF phase IS DISTINCT FROM true OR NOT kx_mesa_proposal_review.authorized(p_source,p_club,p_event,a) THEN RAISE EXCEPTION 'PROPOSAL_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action='list' AND (p='{}'::jsonb OR (p_source='events' AND ring_mode<>'legacy' AND jsonb_typeof(p->'ring')='string' AND length(p->>'ring')<=120 AND NOT EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k<>'ring'))) THEN
  -- Same canonical event/registration scope as the desk, never a global history.
  sheet:=CASE WHEN p_source='events' AND ring_mode<>'legacy' THEN kx_mesa_ring_review.filtered_card(p_club,p_event,a,ring_mode,CASE WHEN p ? 'ring' THEN kx_mesa_ring_review.ring(p->>'ring') ELSE NULL END) ELSE kx_mesa_review.card(p_source,p_club,p_event) END;
  SELECT coalesce(jsonb_agg(jsonb_build_object('fight',q.row->>'id','event_revision',coalesce(r.revision,0),
    'event_status',coalesce(r.status,'unconfirmed'),'pair_status',CASE WHEN pair.status='pending' THEN CASE WHEN kx_mesa_proposal_review.current_pair(p_source,p_club,p_event,r.fight) THEN 'pending_review' ELSE 'source_changed' END WHEN pair.status='revoked' THEN 'revoked' ELSE 'none' END,
    'can_confirm',r.revision IS NULL AND (q.row->>'state')='done' AND kx_mesa_proposal_review.snapshot(p_source,p_club,p_event,(q.row->>'id')::uuid) IS NOT NULL,
    'can_correct',coalesce(r.status='confirmed' AND (q.row->>'state')='done' AND kx_mesa_proposal_review.snapshot(p_source,p_club,p_event,r.fight)=jsonb_build_object('red',r.red,'blue',r.blue,'desk_revision',r.desk_revision,'decision',r.decision,'details',r.details),false),
    'can_revoke',coalesce(r.status='confirmed',false),
    'can_prepare',coalesce(r.status='confirmed' AND (pair.status IS NULL OR pair.status='revoked') AND (q.row->>'state')='done',false))),'[]'::jsonb) INTO out
  FROM jsonb_array_elements(sheet->'rows') q(row)
  LEFT JOIN kx_mesa_proposal_review.results r ON r.source=p_source AND r.club=p_club AND r.event=p_event AND r.fight=(q.row->>'id')::uuid
  LEFT JOIN kx_mesa_proposal_review.pairs pair ON pair.source=p_source AND pair.club=p_club AND pair.event=p_event AND pair.fight=r.fight;
  IF NOT kx_mesa_proposal_review.authorized(p_source,p_club,p_event,a) THEN RAISE EXCEPTION 'PROPOSAL_DENIED' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('source',p_source,'club',p_club,'event',p_event,'official',false,'record_written',false,'rows',out);
 END IF;
 IF p_action IS NULL OR p_action NOT IN('confirm_prepare','propose','correct','revoke')
 OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN('fight','revision','decision','request','confirm'))
 OR p->'confirm' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'PROPOSAL_INVALID'; END IF;
 RETURN kx_mesa_proposal_review.decide(p_source,p_club,p_event,(p->>'fight')::uuid,p_action,(p->>'revision')::int,p->>'decision',(p->>'request')::uuid,true);
END $$;
REVOKE ALL ON FUNCTION public.app_kx_fight_desk_history_review(text,uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_fight_desk_history_review(text,uuid,uuid,text,jsonb) TO authenticated;
COMMIT;
