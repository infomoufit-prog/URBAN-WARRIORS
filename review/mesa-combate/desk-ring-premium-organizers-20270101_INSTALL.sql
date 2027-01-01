-- REVIEW ONLY. Successor to desk-ring-assignment-review.sql; install instead, not in addition.
-- Requires premium organizer desk fix and explicit mode change; main gate remains OFF.
-- Existing event_fight_registry remains the parent entitlement, never created here.
BEGIN;
DO $preflight$
BEGIN
 IF (SELECT enabled FROM kx_mesa_review.gate WHERE id FOR UPDATE) IS DISTINCT FROM false THEN RAISE EXCEPTION 'MESA_GATE_NOT_OFF'; END IF;
 IF md5(pg_get_functiondef(to_regprocedure('public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb)'))) IS DISTINCT FROM 'a508d1559405134e45e7075c1655b149' OR md5(pg_get_functiondef(to_regprocedure('kx_mesa_review.allowed(text,uuid,uuid,uuid)'))) IS DISTINCT FROM 'e81e5a1fbe1b7f46fb9986a5c27b0d2a' OR md5(pg_get_functiondef(to_regprocedure('kx_mesa_review.record(text,uuid,uuid,uuid,text,integer,text,uuid)'))) IS DISTINCT FROM '0e554f36b5ac55bea77ab54f04fffac3' THEN RAISE EXCEPTION 'MESA_BASE_CHANGED'; END IF;
 IF to_regnamespace('kx_mesa_ring_review') IS NOT NULL OR to_regprocedure('public.app_kx_fight_desk_assignments_review(uuid,uuid,text,jsonb)') IS NOT NULL THEN RAISE EXCEPTION 'MESA_RING_ALREADY_PRESENT'; END IF;
END $preflight$;
CREATE SCHEMA kx_mesa_ring_review;
REVOKE ALL ON SCHEMA kx_mesa_ring_review FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_mesa_ring_review.config(singleton boolean PRIMARY KEY CHECK(singleton),mode text NOT NULL CHECK(mode IN('legacy','assigned','locked')),activated boolean NOT NULL CHECK(mode='legacy' AND NOT activated OR mode<>'legacy' AND activated));
INSERT INTO kx_mesa_ring_review.config VALUES(true,'legacy',false);
CREATE FUNCTION kx_mesa_ring_review.no_broad_fallback() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF OLD.activated AND (NOT NEW.activated OR NEW.mode='legacy') THEN RAISE EXCEPTION 'RING_NO_LEGACY_FALLBACK'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER no_broad_fallback BEFORE UPDATE ON kx_mesa_ring_review.config FOR EACH ROW EXECUTE FUNCTION kx_mesa_ring_review.no_broad_fallback();
CREATE TABLE kx_mesa_ring_review.assignments(
 event uuid NOT NULL, club uuid NOT NULL, actor uuid NOT NULL, ring_key text NOT NULL CHECK(length(ring_key) BETWEEN 1 AND 120), duty text NOT NULL CHECK(duty IN('referee','judge','ring_manager')),
 grant_invite uuid NOT NULL,grant_at timestamptz NOT NULL,revision int NOT NULL CHECK(revision>0),active boolean NOT NULL,
 PRIMARY KEY(event,club,actor,ring_key,duty));
CREATE TABLE kx_mesa_ring_review.audit(event uuid NOT NULL,club uuid NOT NULL,actor uuid NOT NULL,ring_key text NOT NULL,duty text NOT NULL,revision int NOT NULL,issuer uuid NOT NULL,active boolean NOT NULL,changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(event,club,actor,ring_key,duty,revision));
CREATE TABLE kx_mesa_ring_review.receipts(actor uuid NOT NULL,request uuid NOT NULL,digest text NOT NULL,response jsonb NOT NULL,PRIMARY KEY(actor,request));
ALTER TABLE kx_mesa_ring_review.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_mesa_ring_review.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_mesa_ring_review.audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_mesa_ring_review.receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_mesa_ring_review FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_mesa_ring_review.ring(v text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$SELECT lower(btrim(coalesce(v,'')))$$;
CREATE FUNCTION kx_mesa_ring_review.assigned(c uuid,e uuid,a uuid,ring text DEFAULT NULL,is_write boolean DEFAULT false) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce('event_fight_registry'=ANY(kx_event_staff_20235.roles(e,a)),false) AND EXISTS(
 SELECT 1 FROM kx_mesa_ring_review.assignments x JOIN kx_event_staff_20235.grants g
 ON g.event_id=x.event AND g.actor=x.actor AND g.role_code='event_fight_registry' AND g.revoked_at IS NULL AND g.invite_id=x.grant_invite AND g.granted_at=x.grant_at
 WHERE x.event=e AND x.club=c AND x.actor=a AND x.active AND (ring IS NULL OR x.ring_key=ring)
 AND (NOT is_write OR x.duty='ring_manager') AND EXISTS(SELECT 1 FROM public.kombax_evento_combates_publicos b WHERE b.evento_id=e AND b.estado<>'cancelado' AND kx_mesa_ring_review.ring(b.tatami_ring)=x.ring_key))
$$;
CREATE FUNCTION kx_mesa_ring_review.filtered_card(c uuid,e uuid,a uuid,m text,requested text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE sheet jsonb; rows jsonb; counts jsonb; active_turns jsonb; organizer boolean; title text; visible bigint; page_total bigint;
BEGIN
 organizer:=coalesce(kx_event_ops_20235.organizer(e,a),false);
 IF NOT organizer AND (m='locked' OR (m='assigned' AND NOT kx_mesa_ring_review.assigned(c,e,a))) THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
 IF m='legacy' THEN
  IF requested IS NOT NULL THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
  RETURN kx_mesa_review.card('events',c,e);
 END IF;
 IF requested IS NOT NULL AND NOT organizer AND NOT kx_mesa_ring_review.assigned(c,e,a,requested) THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
 SELECT v.nombre INTO title FROM public.kombax_eventos_publicos v WHERE v.id=e;
 -- Apply ring scope BEFORE page limit. Counters cover complete eligible visible
 -- scope; rows are a bounded page for the chosen ring. Never count from the page.
 WITH visible_rows AS MATERIALIZED(
 SELECT f.id,f.orden,f.categoria AS category,f.tatami_ring AS ring,ra.name AS red,rb.name AS blue,
   CASE WHEN m0.revision IS NULL THEN CASE WHEN f.estado IN('confirmado','programado') AND f.resultado_estado='pendiente' AND f.ganador_participante_id IS NULL AND nullif(btrim(f.resultado),'') IS NULL THEN 'wait' ELSE 'unavailable' END
   WHEN f.estado NOT IN('confirmado','programado') OR f.resultado_estado<>'pendiente' OR f.ganador_participante_id IS NOT NULL OR nullif(btrim(f.resultado),'') IS NOT NULL OR m0.red<>f.participante_a_id OR m0.blue<>f.participante_b_id OR m0.ring_key<>kx_mesa_ring_review.ring(f.tatami_ring) THEN 'unavailable' ELSE m0.state END AS state,
   coalesce(m0.revision,0) AS revision,m0.decision,organizer OR kx_mesa_ring_review.assigned(c,e,a,kx_mesa_ring_review.ring(f.tatami_ring),true) AS can_operate
 FROM public.kombax_evento_combates_publicos f JOIN kx_event_ops_20235.registrations(e) ra ON ra.id=f.participante_a_id JOIN kx_event_ops_20235.registrations(e) rb ON rb.id=f.participante_b_id
 LEFT JOIN kx_mesa_review.marks m0 ON m0.source='events' AND m0.club=c AND m0.event=e AND m0.fight=f.id
 WHERE f.evento_id=e AND f.estado<>'cancelado' AND (organizer OR kx_mesa_ring_review.assigned(c,e,a,kx_mesa_ring_review.ring(f.tatami_ring),false))
 ), counters AS(
 SELECT kx_mesa_ring_review.ring(ring) ring,count(*) FILTER(WHERE state='wait') AS wait,count(*) FILTER(WHERE state='live') AS live,count(*) FILTER(WHERE state='done') AS done,count(*) FILTER(WHERE state='unavailable') AS unavailable FROM visible_rows GROUP BY kx_mesa_ring_review.ring(ring)
 ), selected AS(
 SELECT * FROM visible_rows WHERE requested IS NULL OR kx_mesa_ring_review.ring(ring)=requested
 ), page AS(
 SELECT * FROM selected ORDER BY orden NULLS LAST,id LIMIT 250
 )
 SELECT (SELECT coalesce(jsonb_agg(to_jsonb(page) ORDER BY orden NULLS LAST,id),'[]') FROM page),(SELECT coalesce(jsonb_agg(to_jsonb(counters) ORDER BY ring),'[]') FROM counters),(SELECT count(*) FROM visible_rows),(SELECT count(*) FROM selected),(SELECT coalesce(jsonb_agg(jsonb_build_object('orden',orden) ORDER BY orden NULLS LAST,id),'[]') FROM visible_rows WHERE state='live' AND organizer) INTO rows,counts,visible,page_total,active_turns;
 IF NOT kx_mesa_review.allowed('events',c,e,a) OR (NOT organizer AND NOT kx_mesa_ring_review.assigned(c,e,a,requested)) THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
 RETURN jsonb_build_object('source','events','club',c,'event',e,'title',title,'rows',rows,'official',false,'ring_mode',m,'can_present',organizer,'can_assign',organizer AND m='assigned','ring_counts',counts,'active_turns',active_turns,'total_visible',visible,'selected_ring',requested,'rows_limited',page_total>250);
END $$;

-- Existing public Desk RPC replaced, not supplemented, so legacy call paths
-- cannot bypass ring assignment once the new mode is active.
CREATE OR REPLACE FUNCTION public.app_kx_fight_desk_review(p_source text,p_event uuid,p_club uuid,p_action text,p jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); result jsonb; gate_enabled boolean; mode text; organizer boolean; ring text; f uuid;
BEGIN
 IF NOT coalesce(kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a),false) OR jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 SELECT enabled INTO gate_enabled FROM kx_mesa_review.gate WHERE id FOR SHARE;
 IF gate_enabled IS DISTINCT FROM true THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 SELECT x.mode INTO mode FROM kx_mesa_ring_review.config x WHERE singleton FOR SHARE;
 IF mode IS NULL THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
 IF p_action='index' AND p_source='events' AND p_event IS NULL AND p_club IS NULL AND p='{}'::jsonb THEN
 RETURN jsonb_build_object('events',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT e.id,CASE WHEN e.creador_tipo='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END AS club,e.nombre AS title FROM public.kombax_eventos_publicos e
 WHERE e.creador_tipo IN ('club','perfil_directo') AND kx_mesa_review.allowed('events',CASE WHEN e.creador_tipo='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END,e.id,a) AND (mode='legacy' OR kx_event_ops_20235.organizer(e.id,a) OR mode='assigned' AND kx_mesa_ring_review.assigned(CASE WHEN e.creador_tipo='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END,e.id,a)) ORDER BY e.id LIMIT 100)x));
 END IF;
 IF NOT kx_mesa_review.allowed(p_source,p_club,p_event,a) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF p_source='events' AND mode<>'legacy' THEN
  -- Same event lock as organizer grant changes, card reads and mutation. Distinct rings
  -- can proceed simultaneously in the UI; short DB transactions serialize safely.
  PERFORM 1 FROM public.kombax_eventos_publicos e WHERE e.id=p_event AND ((e.creador_tipo='club' AND e.creador_club_id=p_club) OR (e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=p_club)) FOR UPDATE;
  IF NOT FOUND OR NOT kx_mesa_review.allowed(p_source,p_club,p_event,a) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501';END IF;
  organizer:=coalesce(kx_event_ops_20235.organizer(p_event,a),false);
  IF NOT organizer AND (mode='locked' OR NOT kx_mesa_ring_review.assigned(p_club,p_event,a)) THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
 END IF;
 IF p_action='list' AND (p='{}'::jsonb OR (p_source='events' AND mode<>'legacy' AND jsonb_typeof(p->'ring')='string' AND length(p->>'ring')<=120 AND NOT EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k<>'ring'))) THEN
  IF p_source='events' THEN RETURN kx_mesa_ring_review.filtered_card(p_club,p_event,a,mode,CASE WHEN p ? 'ring' THEN kx_mesa_ring_review.ring(p->>'ring') ELSE NULL END);END IF;
  RETURN kx_mesa_review.card(p_source,p_club,p_event);
 END IF;
 IF p_action IS NULL OR p_action NOT IN('start','finish','record') OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN('fight','revision','decision','request')) THEN RAISE EXCEPTION 'MESA_INVALID'; END IF;
 f:=(p->>'fight')::uuid;
 IF p_source='events' AND mode<>'legacy' AND NOT organizer THEN
  SELECT kx_mesa_ring_review.ring(b.tatami_ring) INTO ring FROM public.kombax_evento_combates_publicos b WHERE b.id=f AND b.evento_id=p_event FOR SHARE;
  IF NOT FOUND OR ring='' OR NOT kx_mesa_ring_review.assigned(p_club,p_event,a,ring,true) THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
 END IF;
 result:=kx_mesa_review.record(p_source,p_club,p_event,f,p_action,(p->>'revision')::int,p->>'decision',(p->>'request')::uuid);
 IF p_source='events' THEN RETURN jsonb_build_object('confirmed',result,'sheet',kx_mesa_ring_review.filtered_card(p_club,p_event,a,mode));END IF;
 RETURN jsonb_build_object('confirmed',result,'sheet',kx_mesa_review.card(p_source,p_club,p_event));
END $$;
REVOKE ALL ON FUNCTION public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb) TO authenticated;

CREATE FUNCTION public.app_kx_fight_desk_assignments_review(p_event uuid,p_club uuid,p_action text,p jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); gate boolean; mode text; target uuid; ring text; v_duty text; v int; v_request uuid; inv uuid; at timestamptz; old kx_mesa_ring_review.assignments; receipt kx_mesa_ring_review.receipts; digest text; out jsonb; grants jsonb; rings jsonb; entries jsonb;
BEGIN
 IF a IS NULL OR NOT coalesce(kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a),false) OR jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
 SELECT enabled INTO gate FROM kx_mesa_review.gate WHERE id FOR SHARE;
 SELECT x.mode INTO mode FROM kx_mesa_ring_review.config x WHERE singleton FOR SHARE;
 IF gate IS DISTINCT FROM true OR mode IS DISTINCT FROM 'assigned' OR NOT kx_mesa_review.allowed('events',p_club,p_event,a) OR NOT coalesce(kx_event_ops_20235.organizer(p_event,a),false) THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.kombax_eventos_publicos e WHERE e.id=p_event AND ((e.creador_tipo='club' AND e.creador_club_id=p_club) OR (e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=p_club)) FOR UPDATE;
 IF NOT FOUND OR NOT kx_mesa_review.allowed('events',p_club,p_event,a) OR NOT coalesce(kx_event_ops_20235.organizer(p_event,a),false) THEN RAISE EXCEPTION 'RING_DENIED' USING ERRCODE='42501';END IF;
 IF p_action='list' AND p='{}'::jsonb THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('actor',g.actor,'name',btrim(concat_ws(' ',u.nombre,u.apellidos)))),'[]') INTO grants FROM (SELECT x.actor FROM kx_event_staff_20235.grants x WHERE x.event_id=p_event AND x.role_code='event_fight_registry' AND x.revoked_at IS NULL AND 'event_fight_registry'=ANY(kx_event_staff_20235.roles(p_event,x.actor)) ORDER BY x.actor LIMIT 250)g JOIN public.perfiles u ON u.id=g.actor;
  SELECT coalesce(jsonb_agg(q.ring),'[]') INTO rings FROM (SELECT DISTINCT kx_mesa_ring_review.ring(b.tatami_ring) ring FROM public.kombax_evento_combates_publicos b WHERE b.evento_id=p_event AND b.estado<>'cancelado' AND length(kx_mesa_ring_review.ring(b.tatami_ring)) BETWEEN 1 AND 120 ORDER BY ring LIMIT 100)q;
  SELECT coalesce(jsonb_agg(jsonb_build_object('actor',x.actor,'ring',x.ring_key,'duty',x.duty,'revision',x.revision,'active',x.active,'effective',x.active AND EXISTS(SELECT 1 FROM kx_event_staff_20235.grants g WHERE g.event_id=x.event AND g.actor=x.actor AND g.role_code='event_fight_registry' AND g.revoked_at IS NULL AND g.invite_id=x.grant_invite AND g.granted_at=x.grant_at) AND kx_mesa_ring_review.assigned(p_club,p_event,x.actor,x.ring_key,x.duty='ring_manager'))),'[]') INTO entries FROM (SELECT * FROM kx_mesa_ring_review.assignments z WHERE z.event=p_event AND z.club=p_club ORDER BY z.actor,z.ring_key,z.duty LIMIT 750)x;
  RETURN jsonb_build_object('event',p_event,'club',p_club,'grants',grants,'rings',rings,'assignments',entries,'official',false);
 END IF;
 IF p_action IS NULL OR p_action NOT IN('assign','revoke') OR p->'confirm' IS DISTINCT FROM 'true'::jsonb OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN('actor','ring','duty','revision','request','confirm')) THEN RAISE EXCEPTION 'RING_INVALID';END IF;
 target:=(p->>'actor')::uuid;ring:=kx_mesa_ring_review.ring(p->>'ring');v_duty:=p->>'duty';v:=(p->>'revision')::int;v_request:=(p->>'request')::uuid;
 IF target IS NULL OR length(ring) NOT BETWEEN 1 AND 120 OR v_duty IS NULL OR v_duty NOT IN('referee','judge','ring_manager') OR v IS NULL OR v<0 OR v_request IS NULL THEN RAISE EXCEPTION 'RING_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text||v_request::text,850));
 digest:=encode(sha256(convert_to(jsonb_build_array(p_event,p_club,p_action,target,ring,v_duty,v)::text,'UTF8')),'hex');
 SELECT * INTO receipt FROM kx_mesa_ring_review.receipts x WHERE x.actor=a AND x.request=v_request;
 IF FOUND THEN IF receipt.digest<>digest THEN RAISE EXCEPTION 'RING_CONFLICT';END IF;RETURN receipt.response||jsonb_build_object('replayed',true);END IF;
 SELECT * INTO old FROM kx_mesa_ring_review.assignments x WHERE x.event=p_event AND x.club=p_club AND x.actor=target AND x.ring_key=ring AND x.duty=v_duty FOR UPDATE;
 IF coalesce(old.revision,0)<>v THEN RAISE EXCEPTION 'RING_STALE'; END IF;
 IF p_action='assign' THEN
  SELECT g.invite_id,g.granted_at INTO inv,at FROM kx_event_staff_20235.grants g WHERE g.event_id=p_event AND g.actor=target AND g.role_code='event_fight_registry' AND g.revoked_at IS NULL FOR SHARE;
  IF inv IS NULL OR at IS NULL OR NOT coalesce('event_fight_registry'=ANY(kx_event_staff_20235.roles(p_event,target)),false) OR NOT EXISTS(SELECT 1 FROM public.kombax_evento_combates_publicos b WHERE b.evento_id=p_event AND b.estado<>'cancelado' AND kx_mesa_ring_review.ring(b.tatami_ring)=ring) THEN RAISE EXCEPTION 'RING_ASSIGNMENT_DENIED' USING ERRCODE='42501';END IF;
  IF old.revision IS NULL AND (SELECT count(*) FROM kx_mesa_ring_review.assignments z WHERE z.event=p_event AND z.club=p_club)>=750 THEN RAISE EXCEPTION 'RING_LIMIT';END IF;
  IF old.active AND ROW(old.grant_invite,old.grant_at) IS NOT DISTINCT FROM ROW(inv,at) THEN RAISE EXCEPTION 'RING_STALE';END IF;
  INSERT INTO kx_mesa_ring_review.assignments AS x VALUES(p_event,p_club,target,ring,v_duty,inv,at,v+1,true)
  ON CONFLICT ON CONSTRAINT assignments_pkey DO UPDATE SET grant_invite=EXCLUDED.grant_invite,grant_at=EXCLUDED.grant_at,revision=EXCLUDED.revision,active=true;
 ELSE
  IF old.active IS DISTINCT FROM true THEN RAISE EXCEPTION 'RING_STALE';END IF;
  UPDATE kx_mesa_ring_review.assignments x SET revision=v+1,active=false WHERE x.event=p_event AND x.club=p_club AND x.actor=target AND x.ring_key=ring AND x.duty=v_duty;
 END IF;
 INSERT INTO kx_mesa_ring_review.audit(event,club,actor,ring_key,duty,revision,issuer,active) VALUES(p_event,p_club,target,ring,v_duty,v+1,a,p_action='assign');
 out:=jsonb_build_object('revision',v+1,'active',p_action='assign','official',false);
 INSERT INTO kx_mesa_ring_review.receipts VALUES(a,v_request,digest,out);RETURN out;
END $$;
REVOKE ALL ON FUNCTION public.app_kx_fight_desk_assignments_review(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_fight_desk_assignments_review(uuid,uuid,text,jsonb) TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_mesa_ring_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
