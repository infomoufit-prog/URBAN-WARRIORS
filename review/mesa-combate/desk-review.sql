-- REVIEW ONLY. Not in migrations, no public API grant. Requires migration/QA review.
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
 IF p_action IS NULL OR p_action NOT IN('start','finish') OR p_request IS NULL OR p_base IS NULL OR p_base<0
 OR (p_action='start' AND p_decision IS NOT NULL) OR (p_action='finish' AND (p_decision IS NULL OR p_decision NOT IN('red','blue','draw','no_decision'))) THEN RAISE EXCEPTION 'MESA_INVALID'; END IF;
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
 ELSE
   IF old.state IS DISTINCT FROM 'live' THEN RAISE EXCEPTION 'MESA_NOT_LIVE'; END IF;
   UPDATE kx_mesa_review.marks m SET state='done',revision=new_rev,decision=p_decision WHERE m.source=p_source AND m.club=p_club AND m.event=p_event AND m.fight=p_fight;
 END IF;
 INSERT INTO kx_mesa_review.receipts(actor,request,source,club,event,fight,action,base,decision,revision) VALUES(a,p_request,p_source,p_club,p_event,p_fight,p_action,p_base,p_decision,new_rev);
 RETURN jsonb_build_object('revision',new_rev,'operation',p_action,'official',false);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_mesa_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
