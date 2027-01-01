-- REVIEW ONLY. No public medal table or discovery profile writes. Requires exact event ops,
-- federation scope and private award review contracts. Apply only to disposable DB until GO.
BEGIN;
CREATE SCHEMA kx_arena_award_review;
REVOKE ALL ON SCHEMA kx_arena_award_review FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_arena_award_review.config(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_arena_award_review.config VALUES(true,false);
CREATE TABLE kx_arena_award_review.records(
 id uuid PRIMARY KEY,event uuid NOT NULL,bout uuid NOT NULL,recipient uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN('gold','silver','bronze','championship_title','championship_belt')),
 title_entry uuid,title_revision integer,title_label text,discipline text NOT NULL,category text NOT NULL,
 source jsonb NOT NULL,issuer_type text NOT NULL,issuer_id uuid NOT NULL,
 federation uuid,authority_version text,issued_by uuid NOT NULL,issued_at timestamptz NOT NULL,
 revision integer NOT NULL CHECK(revision>0),revoked boolean NOT NULL DEFAULT false,
 CHECK((kind IN('championship_title','championship_belt'))=(title_entry IS NOT NULL)),
 CHECK((federation IS NULL)=(authority_version IS NULL)),CHECK((title_entry IS NULL AND title_revision IS NULL AND title_label IS NULL) OR (title_entry IS NOT NULL AND title_revision>0 AND title_label IS NOT NULL)));
CREATE UNIQUE INDEX one_medal_per_division ON kx_arena_award_review.records(event,recipient,lower(btrim(discipline)),lower(btrim(category))) WHERE kind IN('gold','silver','bronze') AND NOT revoked;
CREATE UNIQUE INDEX one_title_award ON kx_arena_award_review.records(title_entry) WHERE title_entry IS NOT NULL AND NOT revoked;
CREATE TABLE kx_arena_award_review.audit(record_id uuid NOT NULL REFERENCES kx_arena_award_review.records(id),revision integer NOT NULL,actor uuid NOT NULL,action text NOT NULL,evidence jsonb NOT NULL,at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(record_id,revision));
CREATE TABLE kx_arena_award_review.receipts(actor uuid NOT NULL,request uuid NOT NULL,digest text NOT NULL,response jsonb NOT NULL,PRIMARY KEY(actor,request));
ALTER TABLE kx_arena_award_review.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_arena_award_review.records ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_arena_award_review.audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_arena_award_review.receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_arena_award_review FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_arena_award_review.source(e uuid,b uuid,r uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('bout',kx_fed_award_review.bout(e,b),'registration',r,'participant_identity',p.competidor_social_profile_id,'discipline',p.disciplina,'category',p.categoria)
 FROM public.kombax_evento_participantes_publicos p JOIN public.kombax_evento_combates_publicos x ON x.evento_id=p.evento_id
 WHERE x.id=b AND p.evento_id=e AND p.id=r AND p.id IN(x.participante_a_id,x.participante_b_id)
 AND p.estado_inscripcion='aceptada' AND p.origen='kombax' AND p.competidor_social_profile_id IS NOT NULL
 AND x.estado='finalizado' AND x.resultado_estado='oficial' AND x.resultado_publicado_en<=now()
 AND x.ganador_participante_id IN(x.participante_a_id,x.participante_b_id)
 AND kx_fed_award_review.bout(e,b) IS NOT NULL AND nullif(btrim(p.disciplina),'') IS NOT NULL AND nullif(btrim(p.categoria),'') IS NOT NULL
 AND btrim(p.disciplina)=btrim(x.disciplina) AND btrim(p.categoria)=btrim(x.categoria)
$$;
CREATE FUNCTION kx_arena_award_review.issuer_ok(e uuid,a uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(a=auth.uid() AND kx_event_publication_private.session_live() AND kx_event_ops_20235.organizer(e,a)
 AND public.app_kombax_evento_puede_gestionar_v160(e),false)
$$;
CREATE FUNCTION kx_arena_award_review.current_award(r kx_arena_award_review.records) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(NOT r.revoked AND r.source=kx_arena_award_review.source(r.event,r.bout,r.recipient)
 AND EXISTS(SELECT 1 FROM public.kombax_eventos_publicos e WHERE e.id=r.event AND e.estado NOT IN('cancelado','borrador')
 AND e.creador_tipo=r.issuer_type AND r.issuer_id=CASE WHEN e.creador_tipo='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END
 AND NOT EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions x WHERE x.event_id=e.id))
 AND (r.title_entry IS NULL OR EXISTS(SELECT 1 FROM kx_fed_award_review.entries t WHERE t.id=r.title_entry AND t.event=r.event AND t.fight=r.bout AND t.recipient_registration=r.recipient AND t.kind=r.kind AND t.revision=r.title_revision AND t.label=r.title_label AND t.status='pending_review' AND t.official_snapshot=r.source->'bout')),false)
$$;
CREATE FUNCTION public.app_kx_arena_award_review(p_event uuid,p_action text,p jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); gate boolean; ev public.kombax_eventos_publicos; rec kx_arena_award_review.records; request_id uuid; digest text; prior kx_arena_award_review.receipts; src jsonb; typ text; tit uuid; bid uuid; rid uuid; eid uuid; fed uuid; ver text; out jsonb; rows jsonb; scope jsonb; c uuid; f uuid; year int; own boolean; can_manage boolean; legacy_title_gate boolean; trev integer; tlabel text;
BEGIN
 IF a IS NULL OR NOT coalesce(kx_event_publication_private.session_live(),false) OR jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 SELECT enabled INTO gate FROM kx_arena_award_review.config WHERE singleton FOR SHARE;
 IF gate IS DISTINCT FROM true THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action IN('issue','correct') AND p->>'kind' IN('championship_title','championship_belt') THEN SELECT enabled INTO legacy_title_gate FROM kx_fed_award_review.config WHERE singleton FOR SHARE; END IF;
 -- Serialize with organizer, lifecycle and grant mutations on the exact event.
 IF p_action='list' THEN SELECT * INTO ev FROM public.kombax_eventos_publicos WHERE id=p_event;
 ELSE SELECT * INTO ev FROM public.kombax_eventos_publicos WHERE id=p_event FOR UPDATE; END IF;
 IF ev.id IS NULL THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 can_manage:=kx_arena_award_review.issuer_ok(p_event,a);
 IF p_action='list' THEN
  own:=p ? 'club';
  IF own THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN('club','federation','year')) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
   c:=(p->>'club')::uuid;f:=(p->>'federation')::uuid;year:=(p->>'year')::int;
   scope:=kx_fed_comp_scope_review.snapshot(f,c,'club',year);
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(scope->'events') x WHERE x->>'event'=p_event::text) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
  ELSIF p<>'{}'::jsonb OR NOT can_manage THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(q.row),'[]'::jsonb) INTO rows FROM(
   SELECT jsonb_build_object('id',r.id,'kind',r.kind,'discipline',r.discipline,'category',r.category,'recipient',r.recipient,
    'recipient_name',CASE WHEN kx_arena_award_review.current_award(r) THEN pr.nombre_publico ELSE NULL END,'bout',r.bout,'title_entry',r.title_entry,'title_label',r.title_label,'revision',r.revision,'current',kx_arena_award_review.current_award(r),
    'provenance',CASE WHEN r.federation IS NOT NULL THEN 'federation_at_issuance' ELSE 'organizer' END)
   FROM kx_arena_award_review.records r JOIN public.kombax_evento_participantes_publicos pr ON pr.id=r.recipient AND pr.evento_id=r.event
   WHERE r.event=p_event AND NOT r.revoked AND (NOT own OR (r.federation=f AND kx_arena_award_review.current_award(r) AND EXISTS(SELECT 1 FROM kx_fed_comp_scope_review.own_regs(p_event,c,f) x WHERE x.registration=r.recipient)))
   ORDER BY r.issued_at DESC,r.id
  )q(row);
  RETURN jsonb_build_object('event',p_event,'entries',rows,'private',true,'can_manage',NOT own AND can_manage,'can_issue',NOT own AND can_manage AND ev.estado IN('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso'),
   'bouts',CASE WHEN NOT own AND can_manage THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'a',b.participante_a_id,'b',b.participante_b_id,'a_name',pa.nombre_publico,'b_name',pb.nombre_publico,'discipline',b.disciplina,'category',b.categoria)),'[]') FROM public.kombax_evento_combates_publicos b JOIN public.kombax_evento_participantes_publicos pa ON pa.id=b.participante_a_id AND pa.evento_id=p_event JOIN public.kombax_evento_participantes_publicos pb ON pb.id=b.participante_b_id AND pb.evento_id=p_event WHERE b.evento_id=p_event AND (kx_arena_award_review.source(p_event,b.id,b.participante_a_id) IS NOT NULL OR kx_arena_award_review.source(p_event,b.id,b.participante_b_id) IS NOT NULL)) ELSE '[]' END,
   'titles',CASE WHEN NOT own AND can_manage THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'bout',t.fight,'recipient',t.recipient_registration,'label',t.label,'kind',t.kind)),'[]') FROM kx_fed_award_review.entries t WHERE t.event=p_event AND t.status='pending_review' AND kx_fed_award_review.current_source(t.id)) ELSE '[]' END);
 END IF;
 IF NOT can_manage OR p_action IS NULL OR p_action NOT IN('issue','correct','revoke') OR p->'confirm' IS DISTINCT FROM 'true'::jsonb
 OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN('request','entry','revision','bout','recipient','kind','title_entry','confirm')) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 request_id:=(p->>'request')::uuid;eid:=(p->>'entry')::uuid;typ:=p->>'kind';tit:=(p->>'title_entry')::uuid;bid:=(p->>'bout')::uuid;rid:=(p->>'recipient')::uuid;
 IF request_id IS NULL OR p->>'revision' IS NULL OR (p_action='issue') IS DISTINCT FROM (eid IS NULL) THEN RAISE EXCEPTION 'AWARD_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text||request_id::text,1472));
 digest:=encode(sha256(convert_to(jsonb_build_array(p_event,p_action,p)::text,'UTF8')),'hex');
 SELECT * INTO prior FROM kx_arena_award_review.receipts x WHERE x.actor=a AND x.request=request_id;
 IF FOUND THEN IF prior.digest<>digest THEN RAISE EXCEPTION 'AWARD_CONFLICT'; END IF; RETURN prior.response||jsonb_build_object('replayed',true); END IF;
 IF p_action<>'issue' THEN
  SELECT * INTO rec FROM kx_arena_award_review.records r WHERE r.id=eid AND r.event=p_event FOR UPDATE;
  IF rec.revision IS DISTINCT FROM (p->>'revision')::int OR rec.revoked THEN RAISE EXCEPTION 'AWARD_STALE'; END IF;
 ELSE IF (p->>'revision')::int<>0 THEN RAISE EXCEPTION 'AWARD_STALE'; END IF; END IF;
 IF p_action='revoke' THEN
  IF bid IS NOT NULL OR rid IS NOT NULL OR typ IS NOT NULL OR tit IS NOT NULL THEN RAISE EXCEPTION 'AWARD_INVALID'; END IF;
  UPDATE kx_arena_award_review.records SET revoked=true,revision=revision+1 WHERE id=eid RETURNING * INTO rec;
 ELSE
  IF ev.estado NOT IN('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') OR EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions x WHERE x.event_id=p_event) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
  IF typ IS NULL OR typ NOT IN('gold','silver','bronze','championship_belt','championship_title') OR bid IS NULL OR rid IS NULL OR (typ IN('championship_belt','championship_title')) IS DISTINCT FROM (tit IS NOT NULL) THEN RAISE EXCEPTION 'AWARD_INVALID'; END IF;
  PERFORM 1 FROM public.kombax_evento_combates_publicos x WHERE x.id=bid AND x.evento_id=p_event FOR SHARE;
  PERFORM 1 FROM public.kombax_evento_participantes_publicos x WHERE x.id=rid AND x.evento_id=p_event FOR SHARE;
  src:=kx_arena_award_review.source(p_event,bid,rid);
  IF src IS NULL OR (typ='gold' AND (src->'bout'->>'winner')::uuid<>rid) THEN RAISE EXCEPTION 'AWARD_SOURCE_REQUIRED'; END IF;
  IF ev.creador_tipo='perfil_directo' THEN SELECT x.federation_id,x.authority_version INTO fed,ver FROM kx_event_publication_private.authority(p_event)x WHERE x.federation_id=ev.creador_perfil_directo_id AND kx_fed_directory_private.authority(x.federation_id,a); END IF;
  IF tit IS NOT NULL THEN
   SELECT x.revision,x.label INTO trev,tlabel FROM kx_fed_award_review.entries x WHERE x.id=tit FOR SHARE;
   IF fed IS NULL OR legacy_title_gate IS DISTINCT FROM true OR NOT EXISTS(SELECT 1 FROM kx_fed_award_review.entries t WHERE t.id=tit AND t.federation=fed AND t.event=p_event AND t.fight=bid AND t.recipient_registration=rid AND t.kind=typ AND kx_fed_award_review.current_source(t.id)) THEN RAISE EXCEPTION 'AWARD_SOURCE_REQUIRED'; END IF;
  END IF;
  IF p_action='correct' THEN
   -- Keep original award identity. Preserve full prior version in immutable audit; no converting titles to medals.
   IF (rec.title_entry IS NULL) IS DISTINCT FROM (tit IS NULL) OR rec.title_entry IS DISTINCT FROM tit THEN RAISE EXCEPTION 'AWARD_INVALID'; END IF;
   UPDATE kx_arena_award_review.records SET bout=bid,recipient=rid,kind=typ,title_entry=tit,title_revision=trev,title_label=tlabel,discipline=src->>'discipline',category=src->>'category',source=src,issued_by=a,issued_at=clock_timestamp(),federation=fed,authority_version=ver,revision=revision+1 WHERE id=eid RETURNING * INTO rec;
  ELSE
   INSERT INTO kx_arena_award_review.records VALUES(gen_random_uuid(),p_event,bid,rid,typ,tit,trev,tlabel,src->>'discipline',src->>'category',src,ev.creador_tipo,CASE WHEN ev.creador_tipo='club' THEN ev.creador_club_id ELSE ev.creador_perfil_directo_id END,fed,ver,a,clock_timestamp(),1,false) RETURNING * INTO rec;
  END IF;
 END IF;
 IF NOT kx_arena_award_review.issuer_ok(p_event,a) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 INSERT INTO kx_arena_award_review.audit(record_id,revision,actor,action,evidence) VALUES(rec.id,rec.revision,a,p_action,to_jsonb(rec));
 out:=jsonb_build_object('event',p_event,'entry',rec.id,'revision',rec.revision,'revoked',rec.revoked,'private',true);
 INSERT INTO kx_arena_award_review.receipts VALUES(a,request_id,digest,out);
 RETURN out;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_arena_award_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.app_kx_arena_award_review(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_arena_award_review(uuid,text,jsonb) TO authenticated;
COMMIT;
