-- REVIEW ONLY: private confirmation for both organizers. Club record proposals remain strictly scoped to explicit club grants.
-- No direct federation-to-club record writes. This combines auto-pair + final ring adapter, which creates the API if absent.
BEGIN;
DO $preflight$
BEGIN
 IF (SELECT enabled FROM kx_mesa_review.gate WHERE id FOR UPDATE) IS DISTINCT FROM false THEN RAISE EXCEPTION 'MESA_GATE_NOT_OFF'; END IF;
 IF md5(pg_get_functiondef(to_regprocedure('public.app_kx_fight_desk_review(text,uuid,uuid,text,jsonb)'))) IS DISTINCT FROM '8b2fc58887da8d71f08a03ddb559f0fc' OR md5(pg_get_functiondef(to_regprocedure('public.app_kx_fight_desk_assignments_review(uuid,uuid,text,jsonb)'))) IS DISTINCT FROM '4578897f9925ca0f67301069330866aa' OR md5(pg_get_functiondef(to_regprocedure('kx_mesa_review.allowed(text,uuid,uuid,uuid)'))) IS DISTINCT FROM 'e81e5a1fbe1b7f46fb9986a5c27b0d2a' THEN RAISE EXCEPTION 'MESA_BASE_CHANGED'; END IF;
 IF to_regnamespace('kx_mesa_proposal_review') IS NOT NULL OR to_regprocedure('public.app_kx_fight_desk_history_review(text,uuid,uuid,text,jsonb)') IS NOT NULL THEN RAISE EXCEPTION 'MESA_HISTORY_ALREADY_PRESENT'; END IF;
END $preflight$;
-- Review only. Depends ONLY on desk-connected-review.sql, not desk-review.sql.
-- Not a migration; no public RPC, no official result, no write to sporting histories.

CREATE SCHEMA kx_mesa_proposal_review;
REVOKE ALL ON SCHEMA kx_mesa_proposal_review FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_mesa_proposal_review.config(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_mesa_proposal_review.config VALUES(true,false);
CREATE TABLE kx_mesa_proposal_review.results(
 source text NOT NULL,club uuid NOT NULL,event uuid NOT NULL,fight uuid NOT NULL,
 revision int NOT NULL CHECK(revision>0),desk_revision int NOT NULL,red uuid NOT NULL,blue uuid NOT NULL CHECK(red<>blue),
 decision text NOT NULL CHECK(decision IN('red','blue','draw','no_decision')),details jsonb NOT NULL,status text NOT NULL CHECK(status IN('confirmed','revoked')),
 actor uuid NOT NULL, changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(source,club,event,fight));
CREATE TABLE kx_mesa_proposal_review.pairs(
 source text NOT NULL,club uuid NOT NULL,event uuid NOT NULL,fight uuid NOT NULL,
 revision int NOT NULL CHECK(revision>0),result_revision int NOT NULL,red_target jsonb NOT NULL,blue_target jsonb NOT NULL,
 status text NOT NULL CHECK(status IN('pending','revoked')),actor uuid NOT NULL,
 PRIMARY KEY(source,club,event,fight),
 FOREIGN KEY(source,club,event,fight) REFERENCES kx_mesa_proposal_review.results(source,club,event,fight));
CREATE TABLE kx_mesa_proposal_review.audit(
 source text NOT NULL,club uuid NOT NULL,event uuid NOT NULL,fight uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN('result','pair')),revision int NOT NULL,action text NOT NULL, actor uuid NOT NULL,
 evidence jsonb NOT NULL, logged_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(source,club,event,fight,kind,revision));
CREATE TABLE kx_mesa_proposal_review.requests(actor uuid NOT NULL,id uuid NOT NULL,digest text NOT NULL,response jsonb NOT NULL,PRIMARY KEY(actor,id));
ALTER TABLE kx_mesa_proposal_review.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_mesa_proposal_review.results ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_mesa_proposal_review.pairs ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_mesa_proposal_review.audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_mesa_proposal_review.requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_mesa_proposal_review FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_mesa_proposal_review.authorized(src text,c uuid,e uuid,a uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce((SELECT enabled FROM kx_mesa_proposal_review.config WHERE singleton) AND a=auth.uid() AND kx_mesa_review.allowed(src,c,e,a) AND
 CASE WHEN src='events' THEN kx_event_ops_20235.organizer(e,a)
 WHEN src='interclub' THEN kx_club_fighter_private.member_record_actor(c)
 ELSE false END,false)
$$;
-- Match an already existing adult canonical athlete to an exact and unique
-- active CLUB record scope. No grants, no inferred account, no global search.
CREATE FUNCTION kx_mesa_proposal_review.athlete_target(c uuid,a uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE WHEN count(*)=1 THEN jsonb_agg(x.v)->0 ELSE NULL END FROM (
 SELECT jsonb_build_object('kind','athlete','subject',r.id,'scope',g.id,'revision',(v.s->>'revision')::bigint) v
 FROM public.kx_sport_athletes_r280 r JOIN kx_sport_record_private.grants g ON g.athlete_id=r.id AND g.account_id=r.account_id
 JOIN kx_club_fighter_private.publication_grants pg ON pg.id=g.club_grant_id AND pg.club_id=c
 CROSS JOIN LATERAL(SELECT kx_club_record_validation_20247.source(c,r.id,'athlete',g.id) s)v
 WHERE r.id=a AND kx_sport_record_private.adult_card(r.id,r.account_id) AND (SELECT count(*) FROM public.kx_sport_athletes_r280 same_account WHERE same_account.account_id=r.account_id)=1
 AND kx_club_record_validation_20247.authorized(c,r.id,'athlete',g.id)
 AND v.s IS NOT NULL AND (v.s->>'revision') IS NOT NULL
 ) x
$$;
CREATE FUNCTION kx_mesa_proposal_review.target(src text,c uuid,e uuid,pid uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE a uuid; member uuid; adult boolean; link uuid; v jsonb; n int;
BEGIN
 IF NOT kx_club_record_validation_20247.enabled() THEN RETURN NULL; END IF;
 IF src='events' THEN
 -- A federation organizer UUID never confers a club's athlete-record authority.
 IF NOT EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND v.creador_tipo='club' AND v.creador_club_id=c) THEN RETURN NULL; END IF;
 SELECT CASE WHEN count(*)=1 THEN (array_agg(r.id))[1] ELSE NULL END INTO a FROM public.kombax_evento_participantes_publicos p
 JOIN public.kombax_social_perfiles sp ON sp.id=p.competidor_social_profile_id
 JOIN public.kx_sport_athletes_r280 r ON r.competitor_id=sp.perfil_directo_id
 WHERE p.id=pid AND p.evento_id=e AND p.origen='kombax' AND p.estado_inscripcion='aceptada'
 AND EXISTS(SELECT 1 FROM kx_event_ops_20235.registrations(e) rr WHERE rr.id=p.id);
 RETURN kx_mesa_proposal_review.athlete_target(c,a);
 ELSIF src='interclub' THEN
 SELECT s.id,s.perfil_id,s.fecha_nacimiento IS NOT NULL AND s.fecha_nacimiento<=(current_date-interval '18 years')::date INTO member,link,adult
 FROM public.evento_participantes p JOIN public.socios s ON s.id=p.socio_id AND s.club_id=c AND s.estado='activo'
 WHERE p.id=pid AND p.evento_id=e AND p.club_id=c AND NOT p.externo AND p.estado='confirmado';
 IF member IS NULL OR adult IS DISTINCT FROM true THEN RETURN NULL; END IF;
 IF link IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.kombax_account_private_r117 ap WHERE ap.perfil_id=link AND ap.fecha_nacimiento<=(current_date-interval '18 years')::date) THEN RETURN NULL; END IF;
  SELECT count(*),(array_agg(r.id))[1] INTO n,a FROM public.kx_sport_athletes_r280 r WHERE r.account_id=link;
  IF n>1 THEN RETURN NULL; ELSIF n=1 THEN RETURN kx_mesa_proposal_review.athlete_target(c,a); END IF;
 END IF;
 IF NOT coalesce(kx_club_record_validation_20247.authorized(c,member,'member',NULL),false) THEN RETURN NULL; END IF;
 v:=kx_club_record_validation_20247.source(c,member,'member',NULL);
 IF v IS NULL OR v->>'revision' IS NULL THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('kind','member','subject',member,'scope',NULL,'revision',(v->>'revision')::bigint);
 END IF;
 RETURN NULL;
END $$;
CREATE FUNCTION kx_mesa_proposal_review.snapshot(src text,c uuid,e uuid,f uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE m kx_mesa_review.marks; red uuid; blue uuid; day date; discipline text;
BEGIN
 SELECT * INTO m FROM kx_mesa_review.marks z WHERE z.source=src AND z.club=c AND z.event=e AND z.fight=f AND z.state='done';
 IF m.revision IS NULL THEN RETURN NULL; END IF;
 IF src='events' THEN
 SELECT x.participante_a_id,x.participante_b_id,(coalesce(x.hora_programada,v.fecha_inicio) AT TIME ZONE 'Europe/Madrid')::date,nullif(btrim(x.disciplina),'') INTO red,blue,day,discipline FROM public.kombax_evento_combates_publicos x JOIN public.kombax_eventos_publicos v ON v.id=x.evento_id WHERE x.id=f AND x.evento_id=e
 AND x.estado IN ('confirmado','programado') AND x.resultado_estado='pendiente' AND x.ganador_participante_id IS NULL AND nullif(btrim(x.resultado),'') IS NULL
 AND lower(btrim(coalesce(x.tatami_ring,'')))=m.ring_key
 AND (SELECT count(DISTINCT r.id) FROM kx_event_ops_20235.registrations(e) r WHERE r.id IN(x.participante_a_id,x.participante_b_id))=2;
 ELSE
 SELECT x.participante_a_id,x.participante_b_id,v.fecha,nullif(btrim(x.disciplina_texto),'') INTO red,blue,day,discipline FROM public.evento_combates x JOIN public.eventos_competicion v ON v.id=x.evento_id AND v.club_id=x.club_id WHERE x.id=f AND x.evento_id=e AND x.club_id=c
 AND x.estado='pendiente' AND x.ganador_participante_id IS NULL AND nullif(btrim(x.resultado),'') IS NULL
 AND lower(btrim(coalesce(x.tatami_ring,'')))=m.ring_key
 AND (SELECT count(DISTINCT r.id) FROM public.evento_participantes r WHERE r.club_id=c AND r.evento_id=e AND r.estado='confirmado' AND r.id IN(x.participante_a_id,x.participante_b_id))=2;
 END IF;
 IF ROW(red,blue) IS DISTINCT FROM ROW(m.red,m.blue) THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('red',red,'blue',blue,'desk_revision',m.revision,'decision',m.decision,'details',jsonb_build_object('date',day,'discipline',discipline));
END $$;
CREATE FUNCTION kx_mesa_proposal_review.current_pair(src text,c uuid,e uuid,f uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM kx_mesa_proposal_review.pairs p JOIN kx_mesa_proposal_review.results r USING(source,club,event,fight)
 WHERE p.source=src AND p.club=c AND p.event=e AND p.fight=f AND p.status='pending' AND r.status='confirmed'
 AND p.result_revision=r.revision AND kx_mesa_proposal_review.authorized(src,c,e,auth.uid()) AND NOT EXISTS(SELECT 1 FROM public.kombax_event_connections_v220 ce WHERE (src='events' AND ce.public_event_id=e) OR (src='interclub' AND ce.internal_event_id=e))
 AND kx_mesa_proposal_review.snapshot(src,c,e,f)=jsonb_build_object('red',r.red,'blue',r.blue,'desk_revision',r.desk_revision,'decision',r.decision,'details',r.details)
 AND p.red_target-'outcome'=kx_mesa_proposal_review.target(src,c,e,r.red)
 AND p.blue_target-'outcome'=kx_mesa_proposal_review.target(src,c,e,r.blue))
$$;
-- Coordinator-only, explicit revision, immutable audit, pair atomic. Separate
-- confirm (event) from propose (history); no public API or consumption.
CREATE FUNCTION kx_mesa_proposal_review.decide(src text,c uuid,e uuid,f uuid,op text,expected int,decision text,request uuid,confirm boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); r kx_mesa_proposal_review.results; p kx_mesa_proposal_review.pairs; s jsonb; rt jsonb; bt jsonb; key text; prior kx_mesa_proposal_review.requests; answer jsonb; v int; core_enabled boolean; phase_enabled boolean; prepare_status text:='not_requested';
BEGIN
 IF confirm IS DISTINCT FROM true OR NOT coalesce(kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a),false) THEN RAISE EXCEPTION 'PROPOSAL_DENIED' USING ERRCODE='42501'; END IF;
 -- Same lock order as emergency rollback: core gate, proposal gate, then event/record.
 SELECT enabled INTO core_enabled FROM kx_mesa_review.gate WHERE id FOR SHARE;
 IF core_enabled IS DISTINCT FROM true THEN RAISE EXCEPTION 'PROPOSAL_DENIED' USING ERRCODE='42501'; END IF;
 SELECT enabled INTO phase_enabled FROM kx_mesa_proposal_review.config WHERE singleton FOR SHARE;
 IF phase_enabled IS DISTINCT FROM true OR NOT kx_mesa_proposal_review.authorized(src,c,e,a) THEN RAISE EXCEPTION 'PROPOSAL_DENIED' USING ERRCODE='42501'; END IF;
 IF op IS NULL OR op NOT IN('confirm','confirm_prepare','propose','revoke','correct') OR request IS NULL OR expected IS NULL OR expected<0
 OR (op='correct' AND (decision IS NULL OR decision NOT IN('red','blue','draw','no_decision'))) OR (op<>'correct' AND decision IS NOT NULL) THEN RAISE EXCEPTION 'PROPOSAL_INVALID'; END IF;
 -- Same event row lock as Desk; lock the match while checking canonical identities.
 IF src='events' THEN
 PERFORM 1 FROM public.kombax_eventos_publicos WHERE id=e FOR UPDATE;
 PERFORM 1 FROM public.kombax_evento_combates_publicos WHERE id=f AND evento_id=e FOR SHARE;
 ELSE
 PERFORM 1 FROM public.eventos_competicion WHERE id=e AND club_id=c FOR UPDATE;
 PERFORM 1 FROM public.evento_combates WHERE id=f AND evento_id=e AND club_id=c FOR SHARE;
 END IF;
 IF NOT kx_mesa_proposal_review.authorized(src,c,e,a) THEN RAISE EXCEPTION 'PROPOSAL_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text||request::text,809));
 key:=encode(sha256(convert_to(jsonb_build_array(src,c,e,f,op,expected,decision)::text,'UTF8')),'hex');
 SELECT * INTO prior FROM kx_mesa_proposal_review.requests x WHERE actor=a AND id=request;
 IF prior.id IS NOT NULL THEN
 IF prior.digest<>key THEN RAISE EXCEPTION 'PROPOSAL_CONFLICT'; END IF;
 RETURN prior.response||jsonb_build_object('replayed',true,'current_pending_pair',kx_mesa_proposal_review.current_pair(src,c,e,f));
 END IF;
 SELECT * INTO r FROM kx_mesa_proposal_review.results x WHERE x.source=src AND x.club=c AND x.event=e AND x.fight=f FOR UPDATE;
 SELECT * INTO p FROM kx_mesa_proposal_review.pairs x WHERE x.source=src AND x.club=c AND x.event=e AND x.fight=f FOR UPDATE;
 IF r.revision IS NOT NULL AND r.revision<>expected OR r.revision IS NULL AND expected<>0 THEN RAISE EXCEPTION 'PROPOSAL_STALE'; END IF;
 s:=kx_mesa_proposal_review.snapshot(src,c,e,f);
 IF op<>'revoke' AND s IS NULL THEN RAISE EXCEPTION 'PROPOSAL_SOURCE_UNAVAILABLE'; END IF;
 IF op IN('confirm','confirm_prepare') THEN
 IF r.revision IS NOT NULL THEN RAISE EXCEPTION 'PROPOSAL_STALE'; END IF;
 INSERT INTO kx_mesa_proposal_review.results(source,club,event,fight,revision,desk_revision,red,blue,decision,details,status,actor)
 VALUES(src,c,e,f,1,(s->>'desk_revision')::int,(s->>'red')::uuid,(s->>'blue')::uuid,s->>'decision',s->'details','confirmed',a) RETURNING * INTO r;
 ELSIF op IN('correct','revoke') THEN
 IF r.revision IS NULL OR r.status<>'confirmed' THEN RAISE EXCEPTION 'PROPOSAL_STALE'; END IF;
 IF op='correct' THEN
 -- Correction changes only provisional desk state; no update to canonical result.
 IF s IS DISTINCT FROM jsonb_build_object('red',r.red,'blue',r.blue,'desk_revision',r.desk_revision,'decision',r.decision,'details',r.details) THEN RAISE EXCEPTION 'PROPOSAL_STALE'; END IF;
 UPDATE kx_mesa_review.marks z SET decision=decide.decision,revision=z.revision+1 WHERE z.source=src AND z.club=c AND z.event=e AND z.fight=f AND z.revision=r.desk_revision;
 IF NOT FOUND THEN RAISE EXCEPTION 'PROPOSAL_STALE'; END IF;
 UPDATE kx_mesa_proposal_review.results x SET decision=decide.decision,desk_revision=desk_revision+1,revision=revision+1,actor=a,changed_at=clock_timestamp()
 WHERE x.source=src AND x.club=c AND x.event=e AND x.fight=f RETURNING * INTO r;
 ELSE
 UPDATE kx_mesa_proposal_review.results x SET status='revoked',revision=revision+1,actor=a,changed_at=clock_timestamp()
 WHERE x.source=src AND x.club=c AND x.event=e AND x.fight=f RETURNING * INTO r;
 END IF;
 IF p.revision IS NOT NULL AND p.status='pending' THEN
 UPDATE kx_mesa_proposal_review.pairs x SET status='revoked',revision=revision+1,actor=a WHERE x.source=src AND x.club=c AND x.event=e AND x.fight=f RETURNING * INTO p;
 INSERT INTO kx_mesa_proposal_review.audit VALUES(src,c,e,f,'pair',p.revision,'revoked',a,jsonb_build_object('result_revision',p.result_revision),clock_timestamp());
 END IF;
 END IF;
 -- Combined confirmation invokes the same proposal logic in a subtransaction:
 -- expected eligibility/canonical-source conflicts roll back the pair only.
 IF op IN('confirm_prepare','propose') THEN
 BEGIN
 IF r.revision IS NULL OR r.status<>'confirmed' OR s IS DISTINCT FROM jsonb_build_object('red',r.red,'blue',r.blue,'desk_revision',r.desk_revision,'decision',r.decision,'details',r.details) THEN RAISE EXCEPTION 'PROPOSAL_STALE'; END IF;
 -- If an internal/public counterpart exists, never assume that the two bout IDs refer to different encounters.
 IF EXISTS(SELECT 1 FROM public.kombax_event_connections_v220 ce WHERE (src='events' AND ce.public_event_id=e) OR (src='interclub' AND ce.internal_event_id=e)) THEN RAISE EXCEPTION 'PROPOSAL_LINKED_EVENT_RECONCILIATION_REQUIRED'; END IF;
 rt:=kx_mesa_proposal_review.target(src,c,e,r.red);bt:=kx_mesa_proposal_review.target(src,c,e,r.blue);
 IF s->'details'->>'date' IS NULL OR s->'details'->>'discipline' IS NULL OR rt IS NULL OR bt IS NULL OR rt->>'subject'=bt->>'subject' THEN RAISE EXCEPTION 'PROPOSAL_BOTH_LINKS_REQUIRED'; END IF;
 rt:=rt||jsonb_build_object('outcome',CASE r.decision WHEN 'red' THEN 'win' WHEN 'blue' THEN 'loss' ELSE r.decision END);
 bt:=bt||jsonb_build_object('outcome',CASE r.decision WHEN 'red' THEN 'loss' WHEN 'blue' THEN 'win' ELSE r.decision END);
 IF p.revision IS NOT NULL AND p.status='pending' THEN RAISE EXCEPTION 'PROPOSAL_ALREADY_PENDING'; END IF;
 INSERT INTO kx_mesa_proposal_review.pairs AS x(source,club,event,fight,revision,result_revision,red_target,blue_target,status,actor)
 VALUES(src,c,e,f,coalesce(p.revision,0)+1,r.revision,rt,bt,'pending',a)
 ON CONFLICT(source,club,event,fight) DO UPDATE SET revision=EXCLUDED.revision,result_revision=EXCLUDED.result_revision,red_target=EXCLUDED.red_target,blue_target=EXCLUDED.blue_target,status='pending',actor=a RETURNING * INTO p;
 INSERT INTO kx_mesa_proposal_review.audit VALUES(src,c,e,f,'pair',p.revision,'proposed',a,jsonb_build_object('result_revision',p.result_revision,'red',rt,'blue',bt,'details',r.details),clock_timestamp());
 IF NOT kx_mesa_proposal_review.current_pair(src,c,e,f) THEN RAISE EXCEPTION 'PROPOSAL_STALE'; END IF;
 prepare_status:='pending_review';
 EXCEPTION WHEN raise_exception THEN
  -- Do not hide unexpected SQL/constraint/permission errors or certify a partial proposal.
  IF op<>'confirm_prepare' OR SQLERRM NOT IN('PROPOSAL_BOTH_LINKS_REQUIRED','PROPOSAL_LINKED_EVENT_RECONCILIATION_REQUIRED','PROPOSAL_STALE') THEN RAISE; END IF;
  prepare_status:=CASE SQLERRM WHEN 'PROPOSAL_BOTH_LINKS_REQUIRED' THEN 'awaiting_eligible_links' WHEN 'PROPOSAL_LINKED_EVENT_RECONCILIATION_REQUIRED' THEN 'awaiting_event_reconciliation' ELSE 'source_changed' END;
  p:=NULL;
 END;
 END IF;
 IF op<>'propose' THEN
 INSERT INTO kx_mesa_proposal_review.audit VALUES(src,c,e,f,'result',r.revision,op,a,jsonb_build_object('desk_revision',r.desk_revision,'decision',r.decision,'status',r.status,'history_preparation',prepare_status),clock_timestamp());
 END IF;
 answer:=jsonb_build_object('official',false,'record_written',false,'event_revision',r.revision,'event_status',r.status,'pair_revision',coalesce(p.revision,0),'pending_pair',coalesce(p.status='pending',false),'history_preparation',prepare_status);
 INSERT INTO kx_mesa_proposal_review.requests VALUES(a,request,key,answer);
 RETURN answer;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_mesa_proposal_review FROM PUBLIC,anon,authenticated,service_role;


-- REVIEW ONLY. Install only after private history API and ring assignment migration. Keep all gates OFF.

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
    'can_prepare',coalesce(r.status='confirmed' AND (pair.status IS NULL OR pair.status='revoked') AND (q.row->>'state')='done' AND (p_source='interclub' OR (p_source='events' AND EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=p_event AND v.creador_tipo='club' AND v.creador_club_id=p_club))),false))),'[]'::jsonb) INTO out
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
