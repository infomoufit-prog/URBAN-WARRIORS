-- REVIEW ONLY: free promotional non-cash giveaways; never ticketing, paid entry
-- or commerce. No enablement, policy, reviewers, approval or participant seeded.
-- Requires hardened P0 draft schema then Owner entitlement migration (entitled and manager_live).
BEGIN;
CREATE SCHEMA kx_event_giveaway_private;
REVOKE ALL ON SCHEMA kx_event_giveaway_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_event_giveaway_private.config(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),preview_enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_event_giveaway_private.config VALUES(true,false);
CREATE TABLE kx_event_giveaway_private.policies(version integer PRIMARY KEY CHECK(version>0),body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 12000),enabled boolean NOT NULL DEFAULT false);
CREATE TABLE kx_event_giveaway_private.reviewers(event_id uuid NOT NULL REFERENCES public.kombax_eventos_publicos(id) ON DELETE CASCADE,account_id uuid NOT NULL,active boolean NOT NULL DEFAULT false,PRIMARY KEY(event_id,account_id));
CREATE TABLE kx_event_giveaway_private.campaigns(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES public.kombax_eventos_publicos(id) ON DELETE RESTRICT,
 draft_id uuid NOT NULL UNIQUE REFERENCES kx_event_promotions_private.drafts(id) ON DELETE RESTRICT,
 draft_revision integer NOT NULL CHECK(draft_revision>0), policy_version integer NOT NULL REFERENCES kx_event_giveaway_private.policies(version) ON DELETE RESTRICT,
 policy_text text NOT NULL, title text NOT NULL, description text NOT NULL, instructions text NOT NULL, prize text NOT NULL,
 prize_count integer NOT NULL CHECK(prize_count BETWEEN 1 AND 100), prize_category text NOT NULL CHECK(prize_category IN ('physical_goods','noncash_experience')),
 sponsor_id uuid, media_id uuid,
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, draw_at timestamptz NOT NULL,
 status text NOT NULL CHECK(status IN ('review','approved','rejected','published','open','closed','drawn','delivered','cancelled')),
 submitted_by uuid NOT NULL, reviewed_by uuid, revision integer NOT NULL DEFAULT 1,
 seed bytea NOT NULL CHECK(octet_length(seed)=32), seed_commit text NOT NULL, snapshot_commit text,
 entry_count integer, eligible_count integer, winner_count integer, closed_at timestamptz, drawn_at timestamptz,
 CHECK(starts_at<ends_at AND ends_at<=draw_at)
);
CREATE TABLE kx_event_giveaway_private.entries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),campaign_id uuid NOT NULL REFERENCES kx_event_giveaway_private.campaigns(id) ON DELETE RESTRICT,
 account_id uuid NOT NULL, policy_version integer NOT NULL, entered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 withdrawn boolean NOT NULL DEFAULT false, withdrawn_at timestamptz, eligible_snapshot boolean, rank integer,
 claimed_at timestamptz, delivered_at timestamptz, UNIQUE(campaign_id,account_id),UNIQUE(campaign_id,rank)
);
CREATE TABLE kx_event_giveaway_private.audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,campaign_id uuid NOT NULL REFERENCES kx_event_giveaway_private.campaigns(id) ON DELETE RESTRICT,
 actor uuid NOT NULL, operation text NOT NULL, revision integer NOT NULL, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ON kx_event_giveaway_private.campaigns(event_id);
ALTER TABLE kx_event_giveaway_private.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_giveaway_private.policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_giveaway_private.reviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_giveaway_private.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_giveaway_private.entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_giveaway_private.audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_event_giveaway_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA kx_event_giveaway_private FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION kx_event_giveaway_private.adult(a uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT a IS NOT NULL AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=a AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false) AND (u.banned_until IS NULL OR u.banned_until<=now()))
 AND EXISTS(SELECT 1 FROM public.kombax_account_private_r117 g WHERE g.perfil_id=a AND g.fecha_nacimiento<=(current_date-interval '18 years')::date)
$$;
CREATE FUNCTION kx_event_giveaway_private.enabled_event(e uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM kx_event_giveaway_private.config WHERE singleton AND preview_enabled)
 AND coalesce(kx_event_promotions_private.entitled(e),false)
 AND EXISTS(SELECT 1 FROM kx_public_explorer_r316.modes WHERE kind='events' AND enabled)
 AND EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND v.visibilidad='publico' AND public.app_kombax_event_visibility_mode_v236(v.id)='public' AND v.publicado_en<=now() AND v.fecha_inicio IS NOT NULL AND v.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado'))
$$;
CREATE FUNCTION kx_event_giveaway_private.manager(a uuid,e uuid,p jsonb) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT kx_event_giveaway_private.adult(a) AND coalesce(kx_event_promotions_private.manager_live(e),false) AND coalesce(kombax_payments.can_manage_event_r65(a,e),false)
 AND CASE WHEN p->>'subject_type' IN ('club','perfil_directo') AND nullif(p->>'subject_id','') IS NOT NULL THEN coalesce(kx_event_lifecycle_private.principal(e,p->>'subject_type',(p->>'subject_id')::uuid),false) ELSE false END
$$;
CREATE FUNCTION kx_event_giveaway_private.projection(c kx_event_giveaway_private.campaigns) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',c.id,'event_id',c.event_id,'status',c.status,'revision',c.revision,'title',c.title,'description',c.description,'instructions',c.instructions,'prize',c.prize,'prize_count',c.prize_count,'prize_category',c.prize_category,'policy_version',c.policy_version,'policy_text',c.policy_text,'starts_at',c.starts_at,'ends_at',c.ends_at,'draw_at',c.draw_at,'seed_commit',c.seed_commit,'publicly_listed',EXISTS(SELECT 1 FROM kx_event_giveaway_private.audit x WHERE x.campaign_id=c.id AND x.operation='publish'),'snapshot_commit',c.snapshot_commit,'entry_count',c.entry_count,'eligible_count',c.eligible_count,'winner_count',c.winner_count,'drawn_at',c.drawn_at,'seed_reveal',CASE WHEN c.status IN ('drawn','delivered') THEN encode(c.seed,'hex') END)
$$;
CREATE FUNCTION public.app_kx_event_giveaway_public_v1(p_event uuid,p_campaign uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('event_id',p_event,'campaigns',coalesce((SELECT jsonb_agg(kx_event_giveaway_private.projection(c) ORDER BY c.starts_at,c.id) FROM kx_event_giveaway_private.campaigns c WHERE c.event_id=p_event AND (p_campaign IS NULL OR c.id=p_campaign) AND c.status IN ('published','open','closed','drawn','delivered','cancelled') AND EXISTS(SELECT 1 FROM kx_event_giveaway_private.audit x WHERE x.campaign_id=c.id AND x.operation='publish') AND kx_event_giveaway_private.enabled_event(p_event)),'[]'::jsonb))
$$;

CREATE FUNCTION public.app_kx_event_giveaway_v1(p_event uuid,p_action text,p jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); c kx_event_giveaway_private.campaigns; d kx_event_promotions_private.drafts; pol kx_event_giveaway_private.policies; own kx_event_giveaway_private.entries;
 cid uuid; is_manager boolean; is_reviewer boolean; t timestamptz:=clock_timestamp(); s bytea; eligible integer; entered integer; rv integer;
BEGIN
 IF p_event IS NULL OR p_action IS NULL OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT kx_event_giveaway_private.adult(a) OR NOT coalesce(kx_event_publication_private.session_live(),false) OR NOT kx_event_giveaway_private.enabled_event(p_event) THEN RAISE EXCEPTION 'GIVEAWAY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN ('subject_type','subject_id','id','revision','draft_id','draft_revision','policy_version','free_entry','noncash','prize_category','reviewed_non_cash','reviewed_policy','entry_id')) THEN RAISE EXCEPTION 'GIVEAWAY_INVALID';END IF;
 -- All writes use the same event -> entitlement -> reviewer -> campaign order
 -- as the Owner entitlement and P0 transitions; lock authoritative rows before
 -- evaluating mutable permissions and deadlines. Read-only list does not lock.
 IF p_action NOT IN ('manage_list','mine') THEN
  PERFORM 1 FROM kx_event_giveaway_private.config WHERE singleton AND preview_enabled FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GIVEAWAY_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM kx_public_explorer_r316.modes WHERE kind='events' AND enabled FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GIVEAWAY_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM public.kombax_eventos_publicos WHERE id=p_event FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GIVEAWAY_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM kx_event_promotions_private.entitlements WHERE event_id=p_event FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GIVEAWAY_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM kx_event_giveaway_private.reviewers WHERE event_id=p_event AND account_id=a FOR SHARE;
 END IF;
 t:=clock_timestamp();
 IF NOT kx_event_giveaway_private.adult(a) OR NOT coalesce(kx_event_publication_private.session_live(),false) OR NOT kx_event_giveaway_private.enabled_event(p_event) THEN RAISE EXCEPTION 'GIVEAWAY_UNAVAILABLE' USING ERRCODE='42501';END IF;
 is_manager:=kx_event_giveaway_private.manager(a,p_event,p);is_reviewer:=EXISTS(SELECT 1 FROM kx_event_giveaway_private.reviewers WHERE event_id=p_event AND account_id=a AND active);
 IF p_action='manage_list' THEN
  IF NOT is_manager AND NOT is_reviewer THEN RAISE EXCEPTION 'GIVEAWAY_MANAGE_REQUIRED' USING ERRCODE='42501';END IF;
  RETURN jsonb_build_object('event_id',p_event,'campaigns',coalesce((SELECT jsonb_agg(kx_event_giveaway_private.projection(x)||jsonb_build_object('draft_id',x.draft_id,'draft_revision',x.draft_revision) ORDER BY x.starts_at,x.id) FROM kx_event_giveaway_private.campaigns x WHERE x.event_id=p_event),'[]'::jsonb),'policies',coalesce((SELECT jsonb_agg(jsonb_build_object('version',p.version,'body',p.body) ORDER BY p.version DESC) FROM kx_event_giveaway_private.policies p WHERE enabled),'[]'::jsonb));
 END IF;
 IF p_action='submit' THEN
  IF NOT is_manager THEN RAISE EXCEPTION 'GIVEAWAY_MANAGE_REQUIRED' USING ERRCODE='42501';END IF;
  IF p->'free_entry' IS DISTINCT FROM 'true'::jsonb OR p->'noncash' IS DISTINCT FROM 'true'::jsonb OR coalesce(p->>'prize_category','') NOT IN ('physical_goods','noncash_experience') THEN RAISE EXCEPTION 'GIVEAWAY_FREE_NONCASH_REQUIRED';END IF;
  SELECT * INTO d FROM kx_event_promotions_private.drafts WHERE id=(p->>'draft_id')::uuid AND event_id=p_event AND kind='giveaway' AND status='draft' FOR UPDATE;
  t:=clock_timestamp();
  IF NOT kx_event_giveaway_private.manager(a,p_event,p) OR NOT kx_event_giveaway_private.enabled_event(p_event) THEN RAISE EXCEPTION 'GIVEAWAY_MANAGE_REQUIRED' USING ERRCODE='42501';END IF;
  IF d.id IS NULL OR d.revision IS DISTINCT FROM (p->>'draft_revision')::integer OR d.starts_at IS NULL OR d.ends_at IS NULL OR d.draw_at IS NULL OR d.starts_at<=t OR char_length(btrim(d.prize))=0 OR char_length(btrim(d.instructions))=0 THEN RAISE EXCEPTION 'GIVEAWAY_DRAFT_INVALID';END IF;
  SELECT * INTO pol FROM kx_event_giveaway_private.policies WHERE version=(p->>'policy_version')::integer AND enabled FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GIVEAWAY_POLICY_REQUIRED';END IF;
  s:=extensions.gen_random_bytes(32);
  INSERT INTO kx_event_giveaway_private.campaigns(event_id,draft_id,draft_revision,policy_version,policy_text,title,description,instructions,prize,prize_count,prize_category,sponsor_id,media_id,starts_at,ends_at,draw_at,status,submitted_by,seed,seed_commit)
   VALUES(p_event,d.id,d.revision,pol.version,pol.body,d.title,d.description,d.instructions,d.prize,d.prize_count,p->>'prize_category',d.sponsor_id,d.media_id,d.starts_at,d.ends_at,d.draw_at,'review',a,s,encode(extensions.digest(s,'sha256'),'hex')) RETURNING * INTO c;
 ELSE
  cid:=(p->>'id')::uuid;
  IF p_action='mine' THEN
   SELECT * INTO c FROM kx_event_giveaway_private.campaigns WHERE id=cid AND event_id=p_event;
  ELSE
   SELECT * INTO c FROM kx_event_giveaway_private.campaigns WHERE id=cid AND event_id=p_event FOR UPDATE;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'GIVEAWAY_UNAVAILABLE' USING ERRCODE='42501';END IF;
  t:=clock_timestamp();
  IF NOT kx_event_giveaway_private.adult(a) OR NOT coalesce(kx_event_publication_private.session_live(),false) OR NOT kx_event_giveaway_private.enabled_event(p_event) THEN RAISE EXCEPTION 'GIVEAWAY_UNAVAILABLE' USING ERRCODE='42501';END IF;
  -- Permission must still hold after any wait on the campaign row.
  is_manager:=kx_event_giveaway_private.manager(a,p_event,p);is_reviewer:=EXISTS(SELECT 1 FROM kx_event_giveaway_private.reviewers WHERE event_id=p_event AND account_id=a AND active);
  -- Participants see only their own status; non-public drafts cannot be discovered.
  IF p_action IN ('join','withdraw','mine','claim') THEN
   IF c.status NOT IN ('published','open','closed','drawn','delivered','cancelled') OR NOT EXISTS(SELECT 1 FROM kx_event_giveaway_private.audit x WHERE x.campaign_id=c.id AND x.operation='publish') THEN RAISE EXCEPTION 'GIVEAWAY_UNAVAILABLE' USING ERRCODE='42501';END IF;
   IF p_action='join' THEN
    IF c.status<>'open' OR EXISTS(SELECT 1 FROM public.kombax_eventos_publicos e WHERE e.id=p_event AND e.estado='finalizado') OR t<c.starts_at OR t>=c.ends_at OR coalesce(kombax_payments.can_manage_event_r65(a,p_event),false) OR is_reviewer OR p->>'policy_version' IS NULL OR c.policy_version<>(p->>'policy_version')::integer OR NOT EXISTS(SELECT 1 FROM kx_event_giveaway_private.policies WHERE version=c.policy_version AND enabled AND body=c.policy_text) OR p->'free_entry' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'GIVEAWAY_JOIN_UNAVAILABLE' USING ERRCODE='42501';END IF;
    INSERT INTO kx_event_giveaway_private.entries(campaign_id,account_id,policy_version) VALUES(c.id,a,c.policy_version) ON CONFLICT(campaign_id,account_id) DO NOTHING;
    IF FOUND THEN INSERT INTO kx_event_giveaway_private.audit(campaign_id,actor,operation,revision) VALUES(c.id,a,'join',c.revision);END IF;
   ELSIF p_action='withdraw' THEN
    IF c.status NOT IN ('published','open') OR t>=c.ends_at THEN RAISE EXCEPTION 'GIVEAWAY_WITHDRAW_CLOSED';END IF;
    UPDATE kx_event_giveaway_private.entries SET withdrawn=true,withdrawn_at=t WHERE campaign_id=c.id AND account_id=a AND NOT withdrawn;
    IF FOUND THEN INSERT INTO kx_event_giveaway_private.audit(campaign_id,actor,operation,revision) VALUES(c.id,a,'withdraw',c.revision);END IF;
   ELSIF p_action='claim' THEN
    IF c.status NOT IN ('drawn','delivered') THEN RAISE EXCEPTION 'GIVEAWAY_CLAIM_UNAVAILABLE';END IF;
    UPDATE kx_event_giveaway_private.entries SET claimed_at=t WHERE campaign_id=c.id AND account_id=a AND rank IS NOT NULL AND rank<=c.winner_count AND claimed_at IS NULL;
    IF FOUND THEN INSERT INTO kx_event_giveaway_private.audit(campaign_id,actor,operation,revision) VALUES(c.id,a,'claim',c.revision);
    ELSIF NOT EXISTS(SELECT 1 FROM kx_event_giveaway_private.entries e WHERE e.campaign_id=c.id AND e.account_id=a AND e.claimed_at IS NOT NULL) THEN RAISE EXCEPTION 'GIVEAWAY_CLAIM_UNAVAILABLE' USING ERRCODE='42501';END IF;
   END IF;
   SELECT * INTO own FROM kx_event_giveaway_private.entries WHERE campaign_id=c.id AND account_id=a;
   RETURN jsonb_build_object('id',c.id,'event_id',p_event,'joined',own.id IS NOT NULL,'withdrawn',coalesce(own.withdrawn,false),'winner',coalesce(own.rank<=c.winner_count,false) AND c.status IN ('drawn','delivered'),'claim_code',CASE WHEN own.claimed_at IS NOT NULL THEN own.id END,'claimed',own.claimed_at IS NOT NULL,'delivered',own.delivered_at IS NOT NULL,'status',c.status,'policy_version',c.policy_version);
  END IF;
  IF p_action IN ('approve','reject') THEN
   IF NOT is_reviewer OR a=c.submitted_by OR coalesce(kombax_payments.can_manage_event_r65(a,p_event),false) OR c.status<>'review' THEN RAISE EXCEPTION 'GIVEAWAY_REVIEW_REQUIRED' USING ERRCODE='42501';END IF;
  ELSIF NOT is_manager THEN RAISE EXCEPTION 'GIVEAWAY_MANAGE_REQUIRED' USING ERRCODE='42501';END IF;
  rv:=(p->>'revision')::integer;
  IF rv IS DISTINCT FROM c.revision THEN RAISE EXCEPTION 'GIVEAWAY_CONFLICT';END IF;
  IF p_action='approve' THEN
   IF p->'reviewed_non_cash' IS DISTINCT FROM 'true'::jsonb OR p->'reviewed_policy' IS DISTINCT FROM 'true'::jsonb OR NOT EXISTS(SELECT 1 FROM kx_event_giveaway_private.policies WHERE version=c.policy_version AND enabled AND body=c.policy_text) THEN RAISE EXCEPTION 'GIVEAWAY_REVIEW_REQUIRED';END IF;
   UPDATE kx_event_giveaway_private.campaigns SET status='approved',reviewed_by=a,revision=revision+1 WHERE id=c.id RETURNING * INTO c;
  ELSIF p_action='reject' THEN UPDATE kx_event_giveaway_private.campaigns SET status='rejected',reviewed_by=a,revision=revision+1 WHERE id=c.id RETURNING * INTO c;
  ELSIF p_action='publish' THEN
   IF c.status<>'approved' OR c.starts_at<=t OR NOT EXISTS(SELECT 1 FROM kx_event_giveaway_private.policies WHERE version=c.policy_version AND enabled AND body=c.policy_text) OR NOT EXISTS(SELECT 1 FROM kx_event_promotions_private.drafts x WHERE x.id=c.draft_id AND x.event_id=p_event AND x.revision=c.draft_revision AND x.status='draft') THEN RAISE EXCEPTION 'GIVEAWAY_NOT_APPROVED';END IF;
   IF c.sponsor_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.kombax_evento_entidades s WHERE s.id=c.sponsor_id AND s.evento_id=p_event AND s.estado='aceptada' AND s.rol IN ('patrocinador_principal','patrocinador_oficial','patrocinador')) THEN RAISE EXCEPTION 'GIVEAWAY_SPONSOR_INVALID';END IF;
   IF c.media_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.kombax_evento_media m WHERE m.id=c.media_id AND m.evento_id=p_event AND m.estado='visible' AND m.tipo IN ('foto','foto_referencia') AND (m.expires_at IS NULL OR m.expires_at>t)) THEN RAISE EXCEPTION 'GIVEAWAY_MEDIA_INVALID';END IF;
   UPDATE kx_event_giveaway_private.campaigns SET status='published',revision=revision+1 WHERE id=c.id RETURNING * INTO c;
  ELSIF p_action='open' THEN
   IF c.status<>'published' OR EXISTS(SELECT 1 FROM public.kombax_eventos_publicos e WHERE e.id=p_event AND e.estado='finalizado') OR t<c.starts_at OR t>=c.ends_at THEN RAISE EXCEPTION 'GIVEAWAY_OPEN_UNAVAILABLE';END IF;
   UPDATE kx_event_giveaway_private.campaigns SET status='open',revision=revision+1 WHERE id=c.id RETURNING * INTO c;
  ELSIF p_action='close' THEN
   IF c.status NOT IN ('published','open') OR t<c.ends_at THEN RAISE EXCEPTION 'GIVEAWAY_CLOSE_UNAVAILABLE';END IF;
   UPDATE kx_event_giveaway_private.entries e SET eligible_snapshot=NOT e.withdrawn AND kx_event_giveaway_private.adult(e.account_id) AND NOT coalesce(kombax_payments.can_manage_event_r65(e.account_id,p_event),false) AND NOT EXISTS(SELECT 1 FROM kx_event_giveaway_private.reviewers r WHERE r.event_id=p_event AND r.account_id=e.account_id AND r.active) AND e.policy_version=c.policy_version WHERE e.campaign_id=c.id;
   SELECT count(*),count(*) FILTER(WHERE eligible_snapshot) INTO entered,eligible FROM kx_event_giveaway_private.entries WHERE campaign_id=c.id;
   SELECT encode(extensions.digest(convert_to(coalesce(string_agg(e.id::text,',' ORDER BY e.id),'') ,'UTF8'),'sha256'),'hex') INTO c.snapshot_commit FROM kx_event_giveaway_private.entries e WHERE e.campaign_id=c.id AND e.eligible_snapshot;
   UPDATE kx_event_giveaway_private.campaigns SET status='closed',revision=revision+1,closed_at=t,entry_count=entered,eligible_count=eligible,snapshot_commit=c.snapshot_commit WHERE id=c.id RETURNING * INTO c;
  ELSIF p_action='draw' THEN
   IF c.status<>'closed' OR t<c.draw_at THEN RAISE EXCEPTION 'GIVEAWAY_DRAW_UNAVAILABLE';END IF;
   WITH ranked AS(SELECT e.id,row_number() OVER(ORDER BY extensions.digest(c.seed||convert_to(e.id::text,'UTF8'),'sha256'),e.id)::integer AS n FROM kx_event_giveaway_private.entries e WHERE e.campaign_id=c.id AND e.eligible_snapshot)
   UPDATE kx_event_giveaway_private.entries e SET rank=r.n FROM ranked r WHERE e.id=r.id AND r.n<=c.prize_count;
   UPDATE kx_event_giveaway_private.campaigns SET status='drawn',revision=revision+1,drawn_at=t,winner_count=least(eligible_count,prize_count) WHERE id=c.id RETURNING * INTO c;
  ELSIF p_action='deliver' THEN
   IF c.status<>'drawn' THEN RAISE EXCEPTION 'GIVEAWAY_DELIVERY_UNAVAILABLE';END IF;
   UPDATE kx_event_giveaway_private.entries SET delivered_at=t WHERE campaign_id=c.id AND id=(p->>'entry_id')::uuid AND rank IS NOT NULL AND claimed_at IS NOT NULL AND delivered_at IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION 'GIVEAWAY_DELIVERY_UNAVAILABLE';END IF;
   UPDATE kx_event_giveaway_private.campaigns SET status=CASE WHEN NOT EXISTS(SELECT 1 FROM kx_event_giveaway_private.entries WHERE campaign_id=c.id AND rank IS NOT NULL AND delivered_at IS NULL) THEN 'delivered' ELSE 'drawn' END,revision=revision+1 WHERE id=c.id RETURNING * INTO c;
  ELSIF p_action='cancel' THEN
   IF c.status NOT IN ('review','approved','published','open','closed') THEN RAISE EXCEPTION 'GIVEAWAY_CANCEL_UNAVAILABLE';END IF;
   UPDATE kx_event_giveaway_private.campaigns SET status='cancelled',revision=revision+1 WHERE id=c.id RETURNING * INTO c;
  ELSE RAISE EXCEPTION 'GIVEAWAY_INVALID';
  END IF;
 END IF;
 INSERT INTO kx_event_giveaway_private.audit(campaign_id,actor,operation,revision) VALUES(c.id,a,p_action,c.revision);
 RETURN kx_event_giveaway_private.projection(c)||jsonb_build_object('draft_id',c.draft_id,'draft_revision',c.draft_revision);
END;$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_event_giveaway_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.app_kx_event_giveaway_public_v1(uuid,uuid),public.app_kx_event_giveaway_v1(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_giveaway_public_v1(uuid,uuid) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_event_giveaway_v1(uuid,text,jsonb) TO authenticated;
COMMIT;
