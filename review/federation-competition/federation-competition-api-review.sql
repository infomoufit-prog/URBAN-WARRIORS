-- REVIEW ONLY. This is a separate capability: scope and awards remain OFF.
-- Requires annual-review.sql (not scope-review.sql) then private-awards-review.sql.
BEGIN;
CREATE FUNCTION public.app_kx_federation_competition_scope_review(p_fed uuid,p_club uuid,p_side text,p_year integer,p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_action='calendar' THEN RETURN kx_fed_comp_scope_review.snapshot(p_fed,p_club,p_side,p_year); END IF;
 IF p_action='annual' THEN RETURN kx_fed_comp_scope_review.annual(p_fed,p_club,p_side,p_year); END IF;
 RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501';
END $$;
CREATE FUNCTION public.app_kx_federation_awards_history_review(p_fed uuid,p_club uuid,p_side text,p_year integer)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_fed_award_review.history(p_fed,p_club,p_side,p_year)
$$;
CREATE FUNCTION public.app_kx_federation_awards_editor_review(p_fed uuid,p_event uuid,p_action text,p jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); gate boolean; entries jsonb; registrations jsonb:='[]'; bouts jsonb:='[]'; manage boolean; read_ok boolean;
BEGIN
 IF a IS NULL OR NOT coalesce(kx_event_publication_private.session_live(),false) OR jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501';END IF;
 SELECT enabled INTO gate FROM kx_fed_award_review.config WHERE singleton FOR SHARE;
 IF gate IS DISTINCT FROM true THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 manage:=kx_fed_award_review.actor_ok(p_fed,p_event,a);
 read_ok:=kx_fed_award_review.revoke_actor_ok(p_fed,p_event,a);
 IF NOT (manage OR read_ok) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501';END IF;
 IF p_action='list' AND p='{}'::jsonb THEN
  -- Only direct federative organizers can see exact registrations available to their own event.
  -- No addresses, account IDs, DOB, licenses, media, evidence or private unrelated rows returned.
  IF manage THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'discipline',r.discipline,'category',r.category)),'[]') INTO registrations
   FROM (SELECT * FROM kx_event_ops_20235.registrations(p_event) ORDER BY id LIMIT 250) r;
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'a',b.participante_a_id,'b',b.participante_b_id,'category',b.categoria,'discipline',b.disciplina)),'[]') INTO bouts
   FROM (SELECT x.* FROM public.kombax_evento_combates_publicos x WHERE x.evento_id=p_event AND x.estado IN('confirmado','programado') AND x.resultado_estado='pendiente' AND x.ganador_participante_id IS NULL AND (SELECT count(DISTINCT r.id) FROM kx_event_ops_20235.registrations(p_event) r WHERE r.id IN(x.participante_a_id,x.participante_b_id))=2 ORDER BY x.id LIMIT 250)b;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'fight',x.fight,'kind',x.kind,'label',x.label,'discipline',x.discipline,'category',x.category,'revision',x.revision,
   'status',CASE WHEN x.status='pending_review' AND NOT kx_fed_award_review.current_source(x.id) THEN 'source_changed' ELSE x.status END,
   'holder',CASE WHEN manage THEN x.holder_registration ELSE NULL END,
   'can_correct',coalesce(manage AND x.status='declared' AND (x.fight IS NULL OR (snap.v->>'state' IN('confirmado','programado') AND snap.v->>'result_state'='pendiente' AND snap.v->>'winner' IS NULL)),false),
   'can_prepare',coalesce(manage AND x.fight IS NOT NULL AND x.status IN('declared','pending_review') AND (x.status='declared' OR NOT kx_fed_award_review.current_source(x.id)) AND snap.v->>'state'='finalizado' AND snap.v->>'result_state'='oficial' AND snap.v->>'published_at' IS NOT NULL AND (snap.v->>'winner')::uuid IN(x.red,x.blue),false),
   'can_revoke',read_ok AND x.status<>'revoked')),'[]') INTO entries
  FROM (SELECT * FROM kx_fed_award_review.entries e WHERE e.federation=p_fed AND e.event=p_event AND e.status<>'revoked' ORDER BY e.created_at,e.id LIMIT 150)x CROSS JOIN LATERAL(SELECT kx_fed_award_review.bout(p_event,x.fight) v) snap;
  IF NOT kx_fed_award_review.revoke_actor_ok(p_fed,p_event,a) OR (manage AND NOT kx_fed_award_review.actor_ok(p_fed,p_event,a)) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501';END IF;
  RETURN jsonb_build_object('federation',p_fed,'event',p_event,'can_manage',manage,'entries',entries,'bouts',bouts,'registrations',registrations,'public',false,'official',false);
 END IF;
 IF p_action IS NULL OR p_action NOT IN('declare','correct','prepare_result','revoke')
 OR p->'confirm' IS DISTINCT FROM 'true'::jsonb
 OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN('fight','entry','kind','label','holder','recipient','revision','request','confirm')) THEN RAISE EXCEPTION 'AWARD_INVALID';END IF;
 RETURN kx_fed_award_review.change(p_fed,p_event,(p->>'fight')::uuid,(p->>'entry')::uuid,p_action,p->>'kind',p->>'label',(p->>'holder')::uuid,(p->>'recipient')::uuid,(p->>'revision')::int,(p->>'request')::uuid,true);
END $$;
REVOKE ALL ON FUNCTION public.app_kx_federation_competition_scope_review(uuid,uuid,text,integer,text),public.app_kx_federation_awards_history_review(uuid,uuid,text,integer),public.app_kx_federation_awards_editor_review(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_federation_competition_scope_review(uuid,uuid,text,integer,text),public.app_kx_federation_awards_history_review(uuid,uuid,text,integer),public.app_kx_federation_awards_editor_review(uuid,uuid,text,jsonb) TO authenticated;
COMMIT;
