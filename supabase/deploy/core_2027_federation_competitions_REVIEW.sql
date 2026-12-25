-- Staged add-on, not an Events mutation. Private operational drafts for the exact
-- verified federation principal organizer; canonical Events remains the only source
-- for registrations, official results and ticketing. No athlete or payment copies.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_fed_comp_private;
REVOKE ALL ON SCHEMA kx_fed_comp_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS kx_fed_comp_private.plans(
 federation_id uuid NOT NULL,event_id uuid NOT NULL,revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 draft jsonb NOT NULL CHECK(jsonb_typeof(draft)='object'),archived boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),updated_by uuid NOT NULL,
 PRIMARY KEY(federation_id,event_id)
);
CREATE TABLE IF NOT EXISTS kx_fed_comp_private.requests(
 request_key uuid PRIMARY KEY, actor uuid NOT NULL,federation_id uuid NOT NULL,event_id uuid NOT NULL,
 action text NOT NULL CHECK(action IN ('save','archive')),expected_revision integer NOT NULL,
 payload_digest text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),result_revision integer
);
ALTER TABLE kx_fed_comp_private.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_comp_private.requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_fed_comp_private FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION kx_fed_comp_private.normalize_draft(p jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path='' SET TimeZone='UTC' AS $f$
DECLARE
 cats jsonb; c jsonb; out_cats jsonb:='[]'; labels text[]:='{}'; label text; min_kg numeric; max_kg numeric; cap integer;
 fmt text; ws timestamptz; we timestamptz; review_at timestamptz; venue text; rings integer; officials integer; rule text;
BEGIN
 IF p IS NULL OR jsonb_typeof(p)<>'object' OR length(p::text)>24000 OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN ('format','categories','weigh_start','weigh_end','weigh_location','review_at','rings','official_slots','ranking_rule')) THEN RAISE EXCEPTION 'COMPETITION_DRAFT_INVALID' USING ERRCODE='22023'; END IF;
 fmt:=coalesce(p->>'format','');IF fmt NOT IN ('','bracket','round_robin','individual','custom') THEN RAISE EXCEPTION 'COMPETITION_FORMAT_INVALID' USING ERRCODE='22023';END IF;
 cats:=coalesce(p->'categories','[]'::jsonb);IF jsonb_typeof(cats)<>'array' OR jsonb_array_length(cats)>30 THEN RAISE EXCEPTION 'COMPETITION_CATEGORIES_INVALID' USING ERRCODE='22023';END IF;
 FOR c IN SELECT value FROM jsonb_array_elements(cats) LOOP
   IF jsonb_typeof(c)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(c) k WHERE k NOT IN ('label','min_kg','max_kg','capacity')) THEN RAISE EXCEPTION 'COMPETITION_CATEGORY_INVALID' USING ERRCODE='22023';END IF;
   label:=btrim(coalesce(c->>'label',''));IF char_length(label) NOT BETWEEN 1 AND 64 OR lower(label)=ANY(labels) THEN RAISE EXCEPTION 'COMPETITION_CATEGORY_LABEL_INVALID' USING ERRCODE='22023';END IF;labels:=array_append(labels,lower(label));
   IF nullif(c->>'min_kg','') IS NOT NULL AND (c->>'min_kg') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR nullif(c->>'max_kg','') IS NOT NULL AND (c->>'max_kg') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR nullif(c->>'capacity','') IS NOT NULL AND (c->>'capacity') !~ '^[0-9]{1,4}$' THEN RAISE EXCEPTION 'COMPETITION_CATEGORY_NUMBER_INVALID' USING ERRCODE='22023';END IF;
   min_kg:=nullif(c->>'min_kg','')::numeric;max_kg:=nullif(c->>'max_kg','')::numeric;cap:=nullif(c->>'capacity','')::integer;
   IF (min_kg IS NOT NULL AND (min_kg<=0 OR min_kg>300)) OR (max_kg IS NOT NULL AND (max_kg<=0 OR max_kg>300)) OR (min_kg IS NOT NULL AND max_kg IS NOT NULL AND min_kg>max_kg) OR (cap IS NOT NULL AND (cap<=0 OR cap>5000)) THEN RAISE EXCEPTION 'COMPETITION_CATEGORY_RANGE_INVALID' USING ERRCODE='22023';END IF;
   out_cats:=out_cats||jsonb_build_array(jsonb_build_object('label',label,'min_kg',min_kg,'max_kg',max_kg,'capacity',cap));
 END LOOP;
 IF EXISTS(SELECT 1 FROM (VALUES(p->>'weigh_start'),(p->>'weigh_end'),(p->>'review_at')) d(v) WHERE nullif(v,'') IS NOT NULL AND (length(v)>40 OR v !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$')) THEN RAISE EXCEPTION 'COMPETITION_DATE_INVALID' USING ERRCODE='22023';END IF;
 ws:=nullif(p->>'weigh_start','')::timestamptz;we:=nullif(p->>'weigh_end','')::timestamptz;review_at:=nullif(p->>'review_at','')::timestamptz;
 IF (ws IS NULL)<>(we IS NULL) OR (ws IS NOT NULL AND (we<=ws OR we-ws>interval '14 days')) THEN RAISE EXCEPTION 'COMPETITION_WEIGH_WINDOW_INVALID' USING ERRCODE='22023';END IF;
 venue:=btrim(coalesce(p->>'weigh_location',''));rule:=btrim(coalesce(p->>'ranking_rule',''));IF char_length(venue)>160 OR char_length(rule)>500 THEN RAISE EXCEPTION 'COMPETITION_TEXT_INVALID' USING ERRCODE='22023';END IF;
 IF (nullif(p->>'rings','') IS NOT NULL AND (p->>'rings')!~'^[0-9]{1,3}$') OR (nullif(p->>'official_slots','') IS NOT NULL AND (p->>'official_slots')!~'^[0-9]{1,3}$') THEN RAISE EXCEPTION 'COMPETITION_STAFF_NUMBER_INVALID' USING ERRCODE='22023';END IF;
 rings:=nullif(p->>'rings','')::integer;officials:=nullif(p->>'official_slots','')::integer;IF (rings IS NOT NULL AND (rings<1 OR rings>100)) OR (officials IS NOT NULL AND (officials<0 OR officials>500)) THEN RAISE EXCEPTION 'COMPETITION_STAFF_RANGE_INVALID' USING ERRCODE='22023';END IF;
 RETURN jsonb_build_object('format',fmt,'categories',out_cats,'weigh_start',ws,'weigh_end',we,'weigh_location',venue,'review_at',review_at,'rings',rings,'official_slots',officials,'ranking_rule',rule);
END $f$;
REVOKE ALL ON FUNCTION kx_fed_comp_private.normalize_draft(jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.app_kx_fed_competitions_v1(p_federation_id uuid,p_action text DEFAULT 'list',p_event_id uuid DEFAULT NULL,p_expected_revision integer DEFAULT NULL,p_request_key uuid DEFAULT NULL,p_payload jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE u uuid:=auth.uid();e public.kombax_eventos_publicos%ROWTYPE;pl kx_fed_comp_private.plans%ROWTYPE;req kx_fed_comp_private.requests%ROWTYPE;
 normalized jsonb;digest text;n integer; rows jsonb;total bigint;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND NOT coalesce(a.is_anonymous,false)) THEN RAISE EXCEPTION 'COMPETITION_AUTH_REQUIRED' USING ERRCODE='42501';END IF;
 IF p_action IS NULL OR p_action NOT IN ('list','save','archive') OR p_federation_id IS NULL THEN RAISE EXCEPTION 'COMPETITION_ACTION_INVALID' USING ERRCODE='22023';END IF;
 -- Existing organizer helper requires the verified direct profile owner; do not broaden it.
 IF NOT EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=p_federation_id AND d.perfil_id=u AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.workflow_estado IN ('verified','limited')) OR NOT coalesce(public.app_kombax_eventos_sujeto_puede_organizar_v160('perfil_directo',p_federation_id),false) THEN RAISE EXCEPTION 'COMPETITION_FORBIDDEN' USING ERRCODE='42501';END IF;
 IF p_action<>'list' THEN
   IF p_event_id IS NULL OR p_request_key IS NULL OR p_expected_revision IS NULL OR p_expected_revision<0 THEN RAISE EXCEPTION 'COMPETITION_REQUEST_INVALID' USING ERRCODE='22023';END IF;
   PERFORM 1 FROM public.perfiles_kombax_directos WHERE id=p_federation_id AND perfil_id=u AND tipo='federacion' AND estado='activo' AND verificacion_estado='verificado' AND workflow_estado IN('verified','limited') FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'COMPETITION_FORBIDDEN' USING ERRCODE='42501';END IF;
   SELECT * INTO e FROM public.kombax_eventos_publicos x WHERE x.id=p_event_id AND x.creador_tipo='perfil_directo' AND x.creador_perfil_directo_id=p_federation_id AND x.tipo IN ('open','interclub','velada','campeonato','torneo','federativo','exhibicion') FOR UPDATE;
   IF e.id IS NULL OR NOT coalesce(public.app_kombax_evento_puede_gestionar_v160(e.id),false) THEN RAISE EXCEPTION 'COMPETITION_EVENT_FORBIDDEN' USING ERRCODE='42501';END IF;
   -- Authorization is checked before idempotency, including after revocation.
   IF e.estado IN ('cancelado','finalizado') THEN RAISE EXCEPTION 'COMPETITION_EVENT_CLOSED';END IF;
   IF p_action='save' THEN normalized:=kx_fed_comp_private.normalize_draft(p_payload);IF (e.fecha_fin IS NOT NULL AND nullif(normalized->>'weigh_end','')::timestamptz>e.fecha_fin) OR (e.fecha_fin IS NOT NULL AND nullif(normalized->>'review_at','')::timestamptz>e.fecha_fin) THEN RAISE EXCEPTION 'COMPETITION_AFTER_EVENT_END' USING ERRCODE='22023';END IF;
   ELSE IF p_payload IS NOT NULL AND p_payload<>'{}'::jsonb THEN RAISE EXCEPTION 'COMPETITION_ARCHIVE_PAYLOAD_INVALID' USING ERRCODE='22023';END IF;normalized:='{}'::jsonb;END IF;
   -- Digest the normalized payload solely for idempotent conflict detection (no raw duplicated draft).
   digest:=encode(sha256(convert_to(normalized::text,'UTF8')),'hex');
   INSERT INTO kx_fed_comp_private.requests(request_key,actor,federation_id,event_id,action,expected_revision,payload_digest) VALUES(p_request_key,u,p_federation_id,p_event_id,p_action,p_expected_revision,digest) ON CONFLICT(request_key) DO NOTHING;
   SELECT * INTO req FROM kx_fed_comp_private.requests WHERE request_key=p_request_key FOR UPDATE;
   IF req.actor IS DISTINCT FROM u OR req.federation_id IS DISTINCT FROM p_federation_id OR req.event_id IS DISTINCT FROM p_event_id OR req.action IS DISTINCT FROM p_action OR req.expected_revision IS DISTINCT FROM p_expected_revision OR req.payload_digest IS DISTINCT FROM digest THEN RAISE EXCEPTION 'COMPETITION_REQUEST_REUSED' USING ERRCODE='42501';END IF;
   IF req.result_revision IS NULL THEN
     SELECT * INTO pl FROM kx_fed_comp_private.plans WHERE federation_id=p_federation_id AND event_id=p_event_id FOR UPDATE;
     IF coalesce(pl.revision,0)<>p_expected_revision THEN RAISE EXCEPTION 'COMPETITION_REVISION_CONFLICT';END IF;
     IF p_action='archive' AND (pl.event_id IS NULL OR pl.archived) THEN RAISE EXCEPTION 'COMPETITION_DRAFT_NOT_ACTIVE';END IF;
     n:=coalesce(pl.revision,0)+1;
     IF p_action='save' THEN INSERT INTO kx_fed_comp_private.plans(federation_id,event_id,revision,draft,archived,updated_at,updated_by) VALUES(p_federation_id,p_event_id,n,normalized,false,now(),u) ON CONFLICT(federation_id,event_id) DO UPDATE SET revision=excluded.revision,draft=excluded.draft,archived=false,updated_at=now(),updated_by=u;
     ELSE UPDATE kx_fed_comp_private.plans SET revision=n,archived=true,updated_at=now(),updated_by=u WHERE federation_id=p_federation_id AND event_id=p_event_id;END IF;
     UPDATE kx_fed_comp_private.requests SET result_revision=n WHERE request_key=p_request_key;
   END IF;
 END IF;
 -- Exact selected federation principal, no accepted coorganizer expansion; no personal identifiers or prices.
 SELECT count(*) INTO total FROM public.kombax_eventos_publicos x WHERE x.creador_tipo='perfil_directo' AND x.creador_perfil_directo_id=p_federation_id AND x.tipo IN ('open','interclub','velada','campeonato','torneo','federativo','exhibicion') AND public.app_kombax_evento_puede_gestionar_v160(x.id);
 SELECT coalesce(jsonb_agg(q.item ORDER BY q.bucket,q.future_date ASC NULLS LAST,q.past_date DESC NULLS LAST,q.id),'[]'::jsonb) INTO rows FROM (
   SELECT x.id,CASE WHEN x.fecha_inicio>=now() THEN 0 WHEN x.estado='borrador' AND x.fecha_inicio IS NULL THEN 1 ELSE 2 END bucket,CASE WHEN x.fecha_inicio>=now() THEN x.fecha_inicio END future_date,CASE WHEN x.fecha_inicio<now() THEN x.fecha_inicio END past_date,jsonb_build_object('id',x.id,'name',x.nombre,'type',x.tipo,'status',x.estado,'starts_at',x.fecha_inicio,'ends_at',x.fecha_fin,'city',x.municipio,'can_edit',x.estado NOT IN ('cancelado','finalizado'),
   'registration_pending',(SELECT count(*) FROM public.kombax_evento_participantes_publicos p WHERE p.evento_id=x.id AND p.estado_inscripcion='pendiente'),
   'registration_accepted',(SELECT count(*) FROM public.kombax_evento_participantes_publicos p WHERE p.evento_id=x.id AND p.estado_inscripcion='aceptada'),
   'scheduled_matches',(SELECT count(*) FROM public.kombax_evento_combates_publicos m WHERE m.evento_id=x.id AND m.estado IN ('confirmado','programado','en_curso')),
   'official_results',(SELECT count(*) FROM public.kombax_evento_combates_publicos m WHERE m.evento_id=x.id AND m.estado='finalizado' AND m.resultado_estado='oficial' AND m.resultado_publicado_en IS NOT NULL),
   'provisional_results',(SELECT count(*) FROM public.kombax_evento_combates_publicos m WHERE m.evento_id=x.id AND m.resultado_estado='provisional'),
   'plan',CASE WHEN p.event_id IS NULL THEN NULL ELSE jsonb_build_object('revision',p.revision,'archived',p.archived,'updated_at',p.updated_at,'draft',p.draft) END) item
   FROM public.kombax_eventos_publicos x LEFT JOIN kx_fed_comp_private.plans p ON p.event_id=x.id AND p.federation_id=p_federation_id
   WHERE x.creador_tipo='perfil_directo' AND x.creador_perfil_directo_id=p_federation_id AND x.tipo IN ('open','interclub','velada','campeonato','torneo','federativo','exhibicion') AND public.app_kombax_evento_puede_gestionar_v160(x.id)
   ORDER BY bucket,future_date ASC NULLS LAST,past_date DESC NULLS LAST,x.id LIMIT 150
 ) q;
 RETURN jsonb_build_object('federation_id',p_federation_id,'total',total,'events',rows,'request_id',p_request_key);
END $f$;
REVOKE ALL ON FUNCTION public.app_kx_fed_competitions_v1(uuid,text,uuid,integer,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_fed_competitions_v1(uuid,text,uuid,integer,uuid,jsonb) TO authenticated;
COMMIT;
