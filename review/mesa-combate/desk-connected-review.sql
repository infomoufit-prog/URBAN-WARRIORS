-- REVIEW ONLY. Gate is OFF; do not apply without review and permission.
-- The scorekeeper's working sheet is never the official fight record.
BEGIN;
CREATE SCHEMA kx_mesa_review;
REVOKE ALL ON SCHEMA kx_mesa_review FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE kx_mesa_review.marks(
 source text NOT NULL CHECK(source IN ('events','interclub')), club uuid NOT NULL, event uuid NOT NULL,
 fight uuid NOT NULL, ring_key text NOT NULL, red uuid NOT NULL, blue uuid NOT NULL CHECK(blue<>red),
 state text NOT NULL CHECK(state IN ('live','done')), revision int NOT NULL CHECK(revision>0),
 decision text CHECK(decision IN ('red','blue','draw','no_decision')), PRIMARY KEY(source,club,event,fight),
 CHECK((state='live' AND decision IS NULL) OR (state='done' AND decision IS NOT NULL)));
CREATE UNIQUE INDEX one_live ON kx_mesa_review.marks(source,club,event,ring_key) WHERE state='live';
CREATE TABLE kx_mesa_review.receipts(actor uuid NOT NULL,request uuid NOT NULL,source text NOT NULL, club uuid NOT NULL, event uuid NOT NULL, fight uuid NOT NULL, action text NOT NULL, base integer NOT NULL, decision text, revision integer NOT NULL, obtained_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(actor,request));
ALTER TABLE kx_mesa_review.marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_mesa_review.receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_mesa_review FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION kx_mesa_review.record(p_source text,p_club uuid,p_event uuid,p_fight uuid,p_action text,p_base integer,p_decision text,p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); red uuid; blue uuid; ring_key text; source_state text;
 old kx_mesa_review.marks; receipt kx_mesa_review.receipts; new_rev int; valid boolean; canon_live boolean;
BEGIN
 IF a IS NULL OR NOT coalesce(kx_event_publication_private.session_live(),false) OR
 NOT coalesce(kx_event_staff_20235.account_ok(a),false) OR p_source IS NULL OR p_source NOT IN('events','interclub')
 OR p_club IS NULL OR p_event IS NULL OR p_fight IS NULL THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN('start','finish','record') OR p_request IS NULL OR p_base IS NULL OR p_base<0
 OR (p_action='start' AND p_decision IS NOT NULL) OR (p_action IN('finish','record') AND (p_decision IS NULL OR p_decision NOT IN('red','blue','draw','no_decision'))) THEN RAISE EXCEPTION 'MESA_INVALID'; END IF;
 -- No inference from user-supplied plan, role or public catalogue availability.
 IF NOT coalesce(kombax_commercial.active_plan_r64('club',p_club) IN ('premium','enterprise'),false) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF p_source='events' THEN
   IF NOT (coalesce(kx_event_ops_20235.organizer(p_event,a),false) OR coalesce('event_fight_registry'=ANY(kx_event_staff_20235.roles(p_event,a)),false)) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
   PERFORM 1 FROM public.kombax_eventos_publicos e WHERE e.id=p_event AND e.creador_tipo='club' AND e.creador_club_id=p_club AND e.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') FOR UPDATE;
   IF NOT FOUND OR NOT (coalesce(kx_event_ops_20235.organizer(p_event,a),false) OR coalesce('event_fight_registry'=ANY(kx_event_staff_20235.roles(p_event,a)),false)) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
   SELECT f.participante_a_id,f.participante_b_id,lower(btrim(coalesce(f.tatami_ring,''))),f.estado INTO red,blue,ring_key,source_state
     FROM public.kombax_evento_combates_publicos f WHERE f.evento_id=p_event AND f.id=p_fight AND f.resultado_estado='pendiente' AND f.ganador_participante_id IS NULL AND nullif(btrim(f.resultado),'') IS NULL FOR SHARE;
   valid:=FOUND AND source_state IN ('confirmado','programado') AND
      (SELECT count(DISTINCT r.id)=2 FROM kx_event_ops_20235.registrations(p_event) r WHERE r.id IN(red,blue));
   SELECT EXISTS(SELECT 1 FROM public.kombax_evento_combates_publicos f WHERE f.evento_id=p_event AND lower(btrim(coalesce(f.tatami_ring,'')))=ring_key AND f.estado='en_curso') INTO canon_live;
 ELSE
   -- Restrictive subset of the existing gate: no implicit monitor or platform-support access.
   IF NOT coalesce(public.app_puede_gestionar_eventos_v033(p_club),false) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
   PERFORM 1 FROM public.eventos_competicion e WHERE e.id=p_event AND e.club_id=p_club AND e.ciclo_estado='activo' AND e.estado NOT IN('cancelado','finalizado') FOR UPDATE;
   IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=p_club AND m.perfil_id=a AND m.activo AND (m.rol IN('direccion','secretaria') OR m.coordinacion IS TRUE)) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
   SELECT f.participante_a_id,f.participante_b_id,lower(btrim(coalesce(f.tatami_ring,''))),f.estado INTO red,blue,ring_key,source_state
     FROM public.evento_combates f WHERE f.club_id=p_club AND f.evento_id=p_event AND f.id=p_fight AND f.ganador_participante_id IS NULL AND nullif(btrim(f.resultado),'') IS NULL FOR SHARE;
   valid:=FOUND AND source_state='pendiente' AND (SELECT count(DISTINCT r.id)=2 FROM public.evento_participantes r WHERE r.club_id=p_club AND r.evento_id=p_event AND r.id IN(red,blue) AND r.estado='confirmado');
   SELECT EXISTS(SELECT 1 FROM public.evento_combates f WHERE f.club_id=p_club AND f.evento_id=p_event AND lower(btrim(coalesce(f.tatami_ring,'')))=ring_key AND f.estado='en_curso') INTO canon_live;
 END IF;
 IF valid IS NOT TRUE OR red IS NULL OR blue IS NULL OR red=blue THEN RAISE EXCEPTION 'MESA_INELIGIBLE'; END IF;
 SELECT * INTO receipt FROM kx_mesa_review.receipts r WHERE r.actor=a AND r.request=p_request;
 IF FOUND THEN
   IF ROW(receipt.source,receipt.club,receipt.event,receipt.fight,receipt.action,receipt.base,receipt.decision) IS DISTINCT FROM ROW(p_source,p_club,p_event,p_fight,p_action,p_base,p_decision) THEN RAISE EXCEPTION 'MESA_CONFLICT'; END IF;
   RETURN jsonb_build_object('revision',receipt.revision,'operation',receipt.action,'official',false);
 END IF;
 SELECT * INTO old FROM kx_mesa_review.marks m WHERE m.source=p_source AND m.club=p_club AND m.event=p_event AND m.fight=p_fight FOR UPDATE;
 IF coalesce(old.revision,0)<>p_base OR (old.revision IS NOT NULL AND ROW(old.red,old.blue,old.ring_key) IS DISTINCT FROM ROW(red,blue,ring_key)) THEN RAISE EXCEPTION 'MESA_STALE'; END IF;
 new_rev:=p_base+1;
 IF p_action='start' THEN
   IF old.revision IS NOT NULL OR canon_live THEN RAISE EXCEPTION 'MESA_BUSY';END IF;
   INSERT INTO kx_mesa_review.marks VALUES(p_source,p_club,p_event,p_fight,ring_key,red,blue,'live',new_rev,NULL);
 ELSIF p_action='record' THEN
   IF old.revision IS NOT NULL THEN RAISE EXCEPTION 'MESA_BUSY'; END IF;
   INSERT INTO kx_mesa_review.marks VALUES(p_source,p_club,p_event,p_fight,ring_key,red,blue,'done',new_rev,p_decision);
 ELSE
   IF old.state IS DISTINCT FROM 'live' THEN RAISE EXCEPTION 'MESA_NOT_LIVE'; END IF;
   UPDATE kx_mesa_review.marks m SET state='done',revision=new_rev,decision=p_decision WHERE m.source=p_source AND m.club=p_club AND m.event=p_event AND m.fight=p_fight;
 END IF;
 INSERT INTO kx_mesa_review.receipts(actor,request,source,club,event,fight,action,base,decision,revision) VALUES(a,p_request,p_source,p_club,p_event,p_fight,p_action,p_base,p_decision,new_rev);
 RETURN jsonb_build_object('revision',new_rev,'operation',p_action,'official',false);
END $$;
CREATE TABLE kx_mesa_review.gate(enabled boolean NOT NULL CHECK(enabled IN(true,false)),id boolean PRIMARY KEY CHECK(id));
INSERT INTO kx_mesa_review.gate VALUES(false,true);
ALTER TABLE kx_mesa_review.gate ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_mesa_review.gate FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION kx_mesa_review.allowed(src text,c uuid,e uuid,a uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(a=auth.uid() AND kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a)
 AND (SELECT enabled FROM kx_mesa_review.gate WHERE id)
 AND kombax_commercial.active_plan_r64('club',c) IN('premium','enterprise')
 AND CASE WHEN src='events' THEN EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND v.creador_tipo='club' AND v.creador_club_id=c AND v.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso'))
 AND (kx_event_ops_20235.organizer(e,a) OR 'event_fight_registry'=ANY(kx_event_staff_20235.roles(e,a)))
 WHEN src='interclub' THEN EXISTS(SELECT 1 FROM public.eventos_competicion v WHERE v.id=e AND v.club_id=c AND v.ciclo_estado='activo' AND v.estado NOT IN('cancelado','finalizado'))
 AND public.app_puede_gestionar_eventos_v033(c) AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=c AND m.perfil_id=a AND m.activo AND (m.rol IN('direccion','secretaria') OR m.coordinacion IS TRUE))
 ELSE false END,false)
$$;
CREATE FUNCTION kx_mesa_review.card(src text,c uuid,e uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb; title text; a uuid:=auth.uid();
BEGIN
 IF NOT kx_mesa_review.allowed(src,c,e,a) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF src='events' THEN
 SELECT v.nombre INTO title FROM public.kombax_eventos_publicos v WHERE v.id=e;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.orden NULLS LAST,x.id),'[]') INTO rows FROM(
  SELECT f.id,f.orden,f.categoria AS category,f.tatami_ring AS ring,ra.name AS red,rb.name AS blue,
   CASE WHEN m.revision IS NULL THEN CASE WHEN f.estado IN('confirmado','programado') AND f.resultado_estado='pendiente' AND f.ganador_participante_id IS NULL AND nullif(btrim(f.resultado),'') IS NULL THEN 'wait' ELSE 'unavailable' END
   WHEN f.estado NOT IN('confirmado','programado') OR f.resultado_estado<>'pendiente' OR f.ganador_participante_id IS NOT NULL OR nullif(btrim(f.resultado),'') IS NOT NULL OR m.red<>f.participante_a_id OR m.blue<>f.participante_b_id OR m.ring_key<>lower(btrim(coalesce(f.tatami_ring,''))) THEN 'unavailable' ELSE m.state END AS state,
   coalesce(m.revision,0) AS revision,m.decision
 FROM public.kombax_evento_combates_publicos f JOIN kx_event_ops_20235.registrations(e) ra ON ra.id=f.participante_a_id JOIN kx_event_ops_20235.registrations(e) rb ON rb.id=f.participante_b_id
 LEFT JOIN kx_mesa_review.marks m ON m.source=src AND m.club=c AND m.event=e AND m.fight=f.id
 WHERE f.evento_id=e AND f.estado<>'cancelado' ORDER BY f.orden NULLS LAST,f.id LIMIT 250) x;
 ELSE
 SELECT v.nombre INTO title FROM public.eventos_competicion v WHERE v.id=e AND v.club_id=c;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.orden NULLS LAST,x.id),'[]') INTO rows FROM(
  SELECT f.id,f.orden,f.categoria_texto AS category,f.tatami_ring AS ring,concat_ws(' ',ra.nombre,ra.apellidos) AS red,concat_ws(' ',rb.nombre,rb.apellidos) AS blue,
   CASE WHEN m.revision IS NULL THEN CASE WHEN f.estado='pendiente' AND f.ganador_participante_id IS NULL AND nullif(btrim(f.resultado),'') IS NULL THEN 'wait' ELSE 'unavailable' END
   WHEN f.estado<>'pendiente' OR f.ganador_participante_id IS NOT NULL OR nullif(btrim(f.resultado),'') IS NOT NULL OR m.red<>f.participante_a_id OR m.blue<>f.participante_b_id OR m.ring_key<>lower(btrim(coalesce(f.tatami_ring,''))) THEN 'unavailable' ELSE m.state END AS state,
   coalesce(m.revision,0) AS revision,m.decision
 FROM public.evento_combates f JOIN public.evento_participantes ra ON ra.id=f.participante_a_id AND ra.evento_id=e AND ra.club_id=c AND ra.estado='confirmado'
 JOIN public.evento_participantes rb ON rb.id=f.participante_b_id AND rb.evento_id=e AND rb.club_id=c AND rb.estado='confirmado'
 LEFT JOIN kx_mesa_review.marks m ON m.source=src AND m.club=c AND m.event=e AND m.fight=f.id
 WHERE f.club_id=c AND f.evento_id=e AND f.estado<>'cancelado' ORDER BY f.orden NULLS LAST,f.id LIMIT 250) x;
 END IF;
 IF NOT kx_mesa_review.allowed(src,c,e,a) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('source',src,'event',e,'club',c,'title',title,'rows',rows,'official',false,'can_present',src='interclub' OR coalesce(kx_event_ops_20235.organizer(e,a),false));
END $$;

CREATE FUNCTION public.app_kx_fight_desk_review(p_source text,p_event uuid,p_club uuid,p_action text,p jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); result jsonb; gate_enabled boolean;
BEGIN
 IF NOT coalesce(kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a),false) OR jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 -- A shutdown UPDATE must serialize with every accepted call (including reads).
 SELECT enabled INTO gate_enabled FROM kx_mesa_review.gate WHERE id FOR SHARE;
 IF gate_enabled IS DISTINCT FROM true THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action='index' AND p_source='events' AND p_event IS NULL AND p_club IS NULL AND p='{}'::jsonb THEN
 RETURN jsonb_build_object('events',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT e.id,e.creador_club_id AS club,e.nombre AS title FROM public.kombax_eventos_publicos e
 WHERE e.creador_tipo='club' AND (EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=e.creador_club_id AND m.perfil_id=a AND m.activo) OR EXISTS(SELECT 1 FROM kx_event_staff_20235.grants g WHERE g.event_id=e.id AND g.actor=a AND g.revoked_at IS NULL AND g.role_code='event_fight_registry'))
 AND kx_mesa_review.allowed('events',e.creador_club_id,e.id,a) ORDER BY e.id LIMIT 100)x));
 END IF;
 IF NOT kx_mesa_review.allowed(p_source,p_club,p_event,a) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action='list' AND p='{}'::jsonb THEN RETURN kx_mesa_review.card(p_source,p_club,p_event); END IF;
 IF p_action NOT IN('start','finish','record') OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN('fight','revision','decision','request')) THEN RAISE EXCEPTION 'MESA_INVALID'; END IF;
 result:=kx_mesa_review.record(p_source,p_club,p_event,(p->>'fight')::uuid,p_action,(p->>'revision')::int,p->>'decision',(p->>'request')::uuid);
 RETURN jsonb_build_object('confirmed',result,'sheet',kx_mesa_review.card(p_source,p_club,p_event));
END $$;
REVOKE ALL ON FUNCTION public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb) TO authenticated;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_mesa_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;