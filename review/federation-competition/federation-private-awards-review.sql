-- Review only. Private declarations, explicit title-at-stake and award proposals.
-- No public routes, no grants, no official title or record writes.
BEGIN;
CREATE SCHEMA kx_fed_award_review;
REVOKE ALL ON SCHEMA kx_fed_award_review FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_fed_award_review.config(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_fed_award_review.config VALUES(true,false);
CREATE TABLE kx_fed_award_review.entries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), federation uuid NOT NULL,event uuid NOT NULL,fight uuid,recipient_registration uuid,holder_registration uuid,
 kind text NOT NULL CHECK(kind IN('championship_belt','championship_title','medal','trophy','award')),
 label text NOT NULL CHECK(length(btrim(label)) BETWEEN 1 AND 100 AND label !~ '[[:cntrl:]]'), discipline text NOT NULL,category text NOT NULL,
 -- Stable source snapshot. Label and recipient are never matched by human names.
 red uuid,blue uuid,official_snapshot jsonb, status text NOT NULL CHECK(status IN('declared','pending_review','revoked')),
 revision int NOT NULL CHECK(revision>0),actor uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((kind IN('championship_belt','championship_title'))=(fight IS NOT NULL)),
 CHECK((fight IS NULL AND recipient_registration IS NOT NULL AND red IS NULL AND blue IS NULL AND holder_registration IS NULL) OR (fight IS NOT NULL AND red IS NOT NULL AND blue IS NOT NULL AND red<>blue AND (holder_registration IS NULL OR holder_registration IN(red,blue)) AND (recipient_registration IS NULL OR recipient_registration IN(red,blue)))),
 CHECK((status<>'pending_review' OR fight IS NULL OR (recipient_registration IS NOT NULL AND official_snapshot IS NOT NULL))));
-- A slot is one declared title kind on a specific bout; multiple title belts on
-- one bout need an explicit later ruleset, never accidental duplicates.
CREATE UNIQUE INDEX one_title_bout ON kx_fed_award_review.entries(federation,event,fight) WHERE fight IS NOT NULL;
CREATE UNIQUE INDEX one_award_slot ON kx_fed_award_review.entries(federation,event,recipient_registration,kind,lower(btrim(label)),lower(btrim(discipline)),lower(btrim(category))) WHERE fight IS NULL;
CREATE TABLE kx_fed_award_review.audit(entry uuid NOT NULL REFERENCES kx_fed_award_review.entries(id),revision int NOT NULL,actor uuid NOT NULL,action text NOT NULL,evidence jsonb NOT NULL,logged_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(entry,revision));
CREATE TABLE kx_fed_award_review.receipts(actor uuid NOT NULL,request uuid NOT NULL,digest text NOT NULL,response jsonb NOT NULL,PRIMARY KEY(actor,request));
ALTER TABLE kx_fed_award_review.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_award_review.entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_award_review.audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_award_review.receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_fed_award_review FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_fed_award_review.actor_ok(f uuid,e uuid,a uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(a=auth.uid() AND kx_event_publication_private.session_live() AND kx_fed_directory_private.authority(f,a)
 AND kx_fed_event_transfer_private.organizer_eligible(f)
 AND public.app_kombax_evento_puede_gestionar_v160(e)
 AND EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND v.creador_tipo='perfil_directo' AND v.creador_perfil_directo_id=f
 AND v.estado IN('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') AND NOT EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions x WHERE x.event_id=e))
 AND EXISTS(SELECT 1 FROM kx_event_publication_private.authority(e) t WHERE t.federation_id=f),false)
$$;
-- Revocation only can use a historical event: same real federation owner/role,
-- exact direct-organizer event and canonical manage authority, never a new award.
CREATE FUNCTION kx_fed_award_review.revoke_actor_ok(f uuid,e uuid,a uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(a=auth.uid() AND kx_event_publication_private.session_live() AND kx_fed_directory_private.authority(f,a)
 AND public.app_kombax_evento_puede_gestionar_v160(e) AND EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND v.creador_tipo='perfil_directo' AND v.creador_perfil_directo_id=f),false)
$$;
CREATE FUNCTION kx_fed_award_review.bout(e uuid,b uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('red',x.participante_a_id,'blue',x.participante_b_id,'discipline',nullif(btrim(x.disciplina),''),'category',nullif(btrim(x.categoria),''),
 'state',x.estado,'result_state',x.resultado_estado,'winner',x.ganador_participante_id,'published_at',x.resultado_publicado_en,'updated_at',x.actualizado_en)
 FROM public.kombax_evento_combates_publicos x
 WHERE x.id=b AND x.evento_id=e AND (SELECT count(DISTINCT r.id) FROM kx_event_ops_20235.registrations(e) r WHERE r.id IN(x.participante_a_id,x.participante_b_id))=2
$$;
CREATE FUNCTION kx_fed_award_review.change(f uuid,e uuid,b uuid,entry uuid,op text,kind text,label text,holder uuid,recipient uuid,expected int,request uuid,confirm boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); gate boolean; rec kx_fed_award_review.entries; prior kx_fed_award_review.receipts; v jsonb; out jsonb; key text; is_title boolean; d text; cat text;
BEGIN
 IF confirm IS DISTINCT FROM true OR a IS NULL OR NOT coalesce(kx_event_publication_private.session_live(),false) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 SELECT enabled INTO gate FROM kx_fed_award_review.config WHERE singleton FOR SHARE;
 IF gate IS DISTINCT FROM true OR NOT (CASE WHEN op='revoke' THEN kx_fed_award_review.revoke_actor_ok(f,e,a) ELSE kx_fed_award_review.actor_ok(f,e,a) END) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 IF op IS NULL OR op NOT IN('declare','correct','prepare_result','revoke') OR expected IS NULL OR expected<0 OR request IS NULL
 OR (op='declare' AND entry IS NOT NULL) OR (op<>'declare' AND entry IS NULL)
 OR (op='declare' AND (kind IS NULL OR kind NOT IN('championship_belt','championship_title','medal','trophy','award')))
 OR (op IN('declare','correct') AND (label IS NULL OR length(btrim(label)) NOT BETWEEN 1 AND 100 OR label ~ '[[:cntrl:]]'))
 OR (op<>'declare' AND kind IS NOT NULL) OR (op NOT IN('declare','correct') AND (label IS NOT NULL OR holder IS NOT NULL OR recipient IS NOT NULL))
 THEN RAISE EXCEPTION 'AWARD_INVALID'; END IF;
 PERFORM 1 FROM public.kombax_eventos_publicos v WHERE v.id=e FOR UPDATE;
 IF NOT (CASE WHEN op='revoke' THEN kx_fed_award_review.revoke_actor_ok(f,e,a) ELSE kx_fed_award_review.actor_ok(f,e,a) END) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text||request::text,812));
 key:=encode(sha256(convert_to(jsonb_build_array(f,e,b,entry,op,kind,label,holder,recipient,expected)::text,'UTF8')),'hex');
 SELECT * INTO prior FROM kx_fed_award_review.receipts x WHERE x.actor=a AND x.request=change.request;
 IF FOUND THEN IF prior.digest<>key THEN RAISE EXCEPTION 'AWARD_CONFLICT'; END IF; RETURN prior.response||jsonb_build_object('replayed',true); END IF;
 IF op='declare' THEN
  IF expected<>0 THEN RAISE EXCEPTION 'AWARD_STALE'; END IF;
  is_title:=kind IN('championship_belt','championship_title');
  IF is_title IS DISTINCT FROM (b IS NOT NULL) OR (is_title AND recipient IS NOT NULL) OR (NOT is_title AND (holder IS NOT NULL OR recipient IS NULL)) THEN RAISE EXCEPTION 'AWARD_INVALID'; END IF;
  IF is_title THEN
   PERFORM 1 FROM public.kombax_evento_combates_publicos x WHERE x.id=b AND x.evento_id=e FOR SHARE;
   v:=kx_fed_award_review.bout(e,b);
   IF v IS NULL OR v->>'state' NOT IN('confirmado','programado') OR v->>'winner' IS NOT NULL OR v->>'result_state'<>'pendiente' OR (holder IS NOT NULL AND holder NOT IN((v->>'red')::uuid,(v->>'blue')::uuid)) THEN RAISE EXCEPTION 'AWARD_SOURCE_REQUIRED'; END IF;
   d:=v->>'discipline';cat:=v->>'category';
  ELSE
   SELECT nullif(btrim(r.discipline),''),nullif(btrim(r.category),'') INTO d,cat FROM kx_event_ops_20235.registrations(e) r WHERE r.id=recipient;
  END IF;
  IF d IS NULL OR cat IS NULL THEN RAISE EXCEPTION 'AWARD_SOURCE_REQUIRED'; END IF;
  INSERT INTO kx_fed_award_review.entries(federation,event,fight,recipient_registration,holder_registration,kind,label,discipline,category,red,blue,status,revision,actor)
  VALUES(f,e,b,recipient,holder,kind,btrim(label),d,cat,(v->>'red')::uuid,(v->>'blue')::uuid,'declared',1,a) RETURNING * INTO rec;
 ELSE
  SELECT * INTO rec FROM kx_fed_award_review.entries x WHERE x.id=entry AND x.federation=f AND x.event=e AND x.fight IS NOT DISTINCT FROM b FOR UPDATE;
  IF rec.revision IS DISTINCT FROM expected OR rec.status='revoked' THEN RAISE EXCEPTION 'AWARD_STALE'; END IF;
  is_title:=rec.fight IS NOT NULL;
  IF is_title THEN PERFORM 1 FROM public.kombax_evento_combates_publicos x WHERE x.id=b AND x.evento_id=e FOR SHARE;v:=kx_fed_award_review.bout(e,b); END IF;
  IF op='correct' THEN
   IF rec.status<>'declared' OR recipient IS NOT NULL THEN RAISE EXCEPTION 'AWARD_STALE'; END IF;
   IF is_title THEN
    IF v IS NULL OR v->>'state' NOT IN('confirmado','programado') OR v->>'winner' IS NOT NULL OR v->>'result_state'<>'pendiente'
    OR ROW(rec.red,rec.blue,rec.discipline,rec.category) IS DISTINCT FROM ROW((v->>'red')::uuid,(v->>'blue')::uuid,v->>'discipline',v->>'category') OR (holder IS NOT NULL AND holder NOT IN(rec.red,rec.blue))
    THEN RAISE EXCEPTION 'AWARD_STALE'; END IF;
   ELSE
    IF holder IS NOT NULL OR NOT EXISTS(SELECT 1 FROM kx_event_ops_20235.registrations(e) rr WHERE rr.id=rec.recipient_registration AND btrim(rr.discipline)=rec.discipline AND btrim(rr.category)=rec.category) THEN RAISE EXCEPTION 'AWARD_STALE'; END IF;
   END IF;
   UPDATE kx_fed_award_review.entries x SET label=btrim(change.label),holder_registration=holder,revision=revision+1,actor=a WHERE x.id=entry RETURNING * INTO rec;
  ELSIF op='prepare_result' THEN
   IF NOT is_title OR rec.status NOT IN('declared','pending_review') OR (rec.status='pending_review' AND rec.official_snapshot=v) OR v IS NULL OR v->>'state'<>'finalizado' OR v->>'result_state'<>'oficial' OR v->>'published_at' IS NULL OR (v->>'published_at')::timestamptz>now()
   OR (v->>'winner')::uuid IS NULL OR (v->>'winner')::uuid NOT IN(rec.red,rec.blue)
   OR ROW(rec.red,rec.blue,rec.discipline,rec.category) IS DISTINCT FROM ROW((v->>'red')::uuid,(v->>'blue')::uuid,v->>'discipline',v->>'category') THEN RAISE EXCEPTION 'AWARD_SOURCE_REQUIRED'; END IF;
   -- An official bout alone cannot confer a title. Store a pending title
   -- proposal only after explicit title-at-stake existed; never a verified title.
   UPDATE kx_fed_award_review.entries x SET recipient_registration=(v->>'winner')::uuid,official_snapshot=v,status='pending_review',revision=revision+1,actor=a WHERE x.id=entry RETURNING * INTO rec;
  ELSE
   UPDATE kx_fed_award_review.entries x SET status='revoked',revision=revision+1,actor=a WHERE x.id=entry RETURNING * INTO rec;
  END IF;
 END IF;
 IF NOT (CASE WHEN op='revoke' THEN kx_fed_award_review.revoke_actor_ok(f,e,a) ELSE kx_fed_award_review.actor_ok(f,e,a) END) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 INSERT INTO kx_fed_award_review.audit VALUES(rec.id,rec.revision,a,op,jsonb_build_object('status',rec.status,'source',rec.official_snapshot,'label',rec.label,'holder',rec.holder_registration,'recipient',rec.recipient_registration),clock_timestamp());
 out:=jsonb_build_object('entry',rec.id,'revision',rec.revision,'status',rec.status,'verified',false,'record_written',false,'published',false);
 INSERT INTO kx_fed_award_review.receipts VALUES(a,request,key,out);RETURN out;
END $$;
CREATE FUNCTION kx_fed_award_review.current_source(entry uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM kx_fed_award_review.entries x WHERE x.id=entry AND x.status='pending_review' AND x.fight IS NOT NULL AND x.official_snapshot=kx_fed_award_review.bout(x.event,x.fight) AND EXISTS(SELECT 1 FROM kx_event_publication_private.authority(x.event) aa WHERE aa.federation_id=x.federation))
$$;
-- Internal-only summary: direct federation organizer or exact linked club, own
-- recipient only. Uses previous affiliate snapshot guard and no details from
-- another club. Never return private evidence, holder or other registration IDs.
CREATE FUNCTION kx_fed_award_review.history(f uuid,c uuid,side text,year int) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE gate boolean; scope jsonb; rows jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(kx_event_publication_private.session_live(),false) THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501';END IF;
 SELECT enabled INTO gate FROM kx_fed_award_review.config WHERE singleton FOR SHARE;
 IF gate IS DISTINCT FROM true THEN RAISE EXCEPTION 'AWARD_DENIED' USING ERRCODE='42501'; END IF;
 scope:=kx_fed_comp_scope_review.snapshot(f,c,side,year);
 SELECT coalesce(jsonb_agg(q.row),'[]') INTO rows FROM(
  SELECT jsonb_build_object('kind',a.kind,'label',a.label,'discipline',a.discipline,'category',a.category,'event',v.id,'event_name',v.nombre,
  'status',CASE WHEN a.status='pending_review' AND NOT kx_fed_award_review.current_source(a.id) THEN 'source_changed' ELSE a.status END,'verified',false,'published',false) row
  FROM kx_fed_award_review.entries a JOIN public.kombax_eventos_publicos v ON v.id=a.event
  WHERE a.federation=f AND a.status<>'revoked' AND EXISTS(SELECT 1 FROM jsonb_array_elements(scope->'events') x WHERE x->>'event'=v.id::text AND (side='club' OR x->>'role'='organized'))
  AND (side='federation' OR (a.recipient_registration IS NOT NULL AND EXISTS(SELECT 1 FROM kx_fed_comp_scope_review.own_regs(v.id,c,f) r WHERE r.registration=a.recipient_registration)))
  ORDER BY a.created_at DESC,a.id LIMIT 150
 )q;
 RETURN jsonb_build_object('side',side,'year',year,'coverage','visible_window_only','entries',rows,'public',false,'can_export',false);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_fed_award_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
