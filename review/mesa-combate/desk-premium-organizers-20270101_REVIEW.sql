-- REVIEW ONLY: not an automatic migration. Keep the existing server gate OFF.
-- The legacy parameter/response "club" is the canonical organizer UUID for Events;
-- for interclub it remains the club UUID. No schema, ACL, RLS or result publication change.
BEGIN;
DO $preflight$
BEGIN
  IF md5(pg_get_functiondef(to_regprocedure('kx_mesa_review.record(text,uuid,uuid,uuid,text,integer,text,uuid)'))) IS DISTINCT FROM '9bc692dc56b19c593e8d0eb7c473a1b0' THEN RAISE EXCEPTION 'MESA_BASE_CHANGED: record'; END IF;
  IF md5(pg_get_functiondef(to_regprocedure('public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb)'))) IS DISTINCT FROM '83b7fae919ed032a3f10a9c2bc4257b1' THEN RAISE EXCEPTION 'MESA_BASE_CHANGED: app_kx_fight_desk_review'; END IF;
  IF md5(pg_get_functiondef(to_regprocedure('kx_mesa_review.allowed(text,uuid,uuid,uuid)'))) IS DISTINCT FROM 'fb684d5572757ef26ee4b893cd2eb05c' THEN RAISE EXCEPTION 'MESA_BASE_CHANGED: allowed'; END IF;
  IF md5(pg_get_functiondef(to_regprocedure('kx_mesa_review.card(text,uuid,uuid)'))) IS DISTINCT FROM '91e0e9d54eeeb1bd0ca8acbc904dd360' THEN RAISE EXCEPTION 'MESA_BASE_CHANGED: card'; END IF;
  IF (SELECT enabled FROM kx_mesa_review.gate WHERE id FOR UPDATE) IS DISTINCT FROM false THEN RAISE EXCEPTION 'MESA_GATE_NOT_OFF'; END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION kx_mesa_review.allowed(src text, c uuid, e uuid, a uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(a=auth.uid() AND kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a)
 AND (SELECT enabled FROM kx_mesa_review.gate WHERE id)
 AND CASE WHEN src='events' THEN EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND ((v.creador_tipo='club' AND v.creador_club_id=c AND kombax_commercial.active_plan_r64('club',c) IN ('premium','enterprise')) OR (v.creador_tipo='perfil_directo' AND v.creador_perfil_directo_id=c AND EXISTS (SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=c AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal' AND d.workflow_estado IN ('verified','limited')) AND kombax_commercial.active_plan_r64('direct_profile',c) IN ('federacion_institucional','federation','premium','enterprise'))) AND v.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso'))
 AND (kx_event_ops_20235.organizer(e,a) OR 'event_fight_registry'=ANY(kx_event_staff_20235.roles(e,a)))
 WHEN src='interclub' THEN kombax_commercial.active_plan_r64('club',c) IN ('premium','enterprise') AND EXISTS(SELECT 1 FROM public.eventos_competicion v WHERE v.id=e AND v.club_id=c AND v.ciclo_estado='activo' AND v.estado NOT IN('cancelado','finalizado'))
 AND public.app_puede_gestionar_eventos_v033(c) AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=c AND m.perfil_id=a AND m.activo AND (m.rol IN('direccion','secretaria') OR m.coordinacion IS TRUE))
 ELSE false END,false)
$function$;

CREATE OR REPLACE FUNCTION kx_mesa_review.record(p_source text, p_club uuid, p_event uuid, p_fight uuid, p_action text, p_base integer, p_decision text, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a uuid:=auth.uid(); red uuid; blue uuid; ring_key text; source_state text;
 old kx_mesa_review.marks; receipt kx_mesa_review.receipts; new_rev int; valid boolean; canon_live boolean;
BEGIN
 IF a IS NULL OR NOT coalesce(kx_event_publication_private.session_live(),false) OR
 NOT coalesce(kx_event_staff_20235.account_ok(a),false) OR p_source IS NULL OR p_source NOT IN('events','interclub')
 OR p_club IS NULL OR p_event IS NULL OR p_fight IS NULL THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN('start','finish','record') OR p_request IS NULL OR p_base IS NULL OR p_base<0
 OR (p_action='start' AND p_decision IS NOT NULL) OR (p_action IN('finish','record') AND (p_decision IS NULL OR p_decision NOT IN('red','blue','draw','no_decision'))) THEN RAISE EXCEPTION 'MESA_INVALID'; END IF;
 -- No inference from user-supplied plan, role or public catalogue availability.
 IF NOT kx_mesa_review.allowed(p_source,p_club,p_event,a) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF p_source='events' THEN
   IF NOT (coalesce(kx_event_ops_20235.organizer(p_event,a),false) OR coalesce('event_fight_registry'=ANY(kx_event_staff_20235.roles(p_event,a)),false)) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
   PERFORM 1 FROM public.kombax_eventos_publicos e WHERE e.id=p_event AND ((e.creador_tipo='club' AND e.creador_club_id=p_club) OR (e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=p_club)) AND e.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') FOR UPDATE;
   IF NOT FOUND OR NOT kx_mesa_review.allowed(p_source,p_club,p_event,a) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
   SELECT f.participante_a_id,f.participante_b_id,lower(btrim(coalesce(f.tatami_ring,''))),f.estado INTO red,blue,ring_key,source_state
     FROM public.kombax_evento_combates_publicos f WHERE f.evento_id=p_event AND f.id=p_fight AND f.resultado_estado='pendiente' AND f.ganador_participante_id IS NULL AND nullif(btrim(f.resultado),'') IS NULL FOR SHARE;
   valid:=FOUND AND source_state IN ('confirmado','programado') AND
      (SELECT count(DISTINCT r.id)=2 FROM kx_event_ops_20235.registrations(p_event) r WHERE r.id IN(red,blue));
   SELECT EXISTS(SELECT 1 FROM public.kombax_evento_combates_publicos f WHERE f.evento_id=p_event AND lower(btrim(coalesce(f.tatami_ring,'')))=ring_key AND f.estado='en_curso') INTO canon_live;
 ELSE
   -- Restrictive subset of the existing gate: no implicit monitor or platform-support access.
   IF NOT coalesce(public.app_puede_gestionar_eventos_v033(p_club),false) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
   PERFORM 1 FROM public.eventos_competicion e WHERE e.id=p_event AND e.club_id=p_club AND e.ciclo_estado='activo' AND e.estado NOT IN('cancelado','finalizado') FOR UPDATE;
   IF NOT FOUND OR NOT kx_mesa_review.allowed(p_source,p_club,p_event,a) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.app_kx_fight_desk_review(p_source text, p_event uuid, p_club uuid, p_action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a uuid:=auth.uid(); result jsonb; gate_enabled boolean;
BEGIN
 IF NOT coalesce(kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a),false) OR jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 -- A shutdown UPDATE must serialize with every accepted call (including reads).
 SELECT enabled INTO gate_enabled FROM kx_mesa_review.gate WHERE id FOR SHARE;
 IF gate_enabled IS DISTINCT FROM true THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action='index' AND p_source='events' AND p_event IS NULL AND p_club IS NULL AND p='{}'::jsonb THEN
 RETURN jsonb_build_object('events',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT e.id,CASE WHEN e.creador_tipo='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END AS club,e.nombre AS title FROM public.kombax_eventos_publicos e
 WHERE e.creador_tipo IN ('club','perfil_directo') AND kx_mesa_review.allowed('events',CASE WHEN e.creador_tipo='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END,e.id,a) ORDER BY e.id LIMIT 100)x));
 END IF;
 IF NOT kx_mesa_review.allowed(p_source,p_club,p_event,a) THEN RAISE EXCEPTION 'MESA_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action='list' AND p='{}'::jsonb THEN RETURN kx_mesa_review.card(p_source,p_club,p_event); END IF;
 IF p_action NOT IN('start','finish','record') OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN('fight','revision','decision','request')) THEN RAISE EXCEPTION 'MESA_INVALID'; END IF;
 result:=kx_mesa_review.record(p_source,p_club,p_event,(p->>'fight')::uuid,p_action,(p->>'revision')::int,p->>'decision',(p->>'request')::uuid);
 RETURN jsonb_build_object('confirmed',result,'sheet',kx_mesa_review.card(p_source,p_club,p_event));
END $function$;

-- Do not enable the server gate here. Activation requires authenticated end-to-end QA.
COMMIT;
