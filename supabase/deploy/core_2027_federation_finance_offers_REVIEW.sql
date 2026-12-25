-- Stage only. Federation fees are proposals, never completed payments, debts, fiscal invoices or Stripe attempts.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_fed_fin_private;
REVOKE ALL ON SCHEMA kx_fed_fin_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS kx_fed_fin_private.tariffs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_key uuid NOT NULL UNIQUE,
 federation_profile_id uuid NOT NULL, actor uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('affiliation','license','competition')), label text NOT NULL CHECK(char_length(label) BETWEEN 1 AND 160),
 season text NOT NULL CHECK(char_length(season) BETWEEN 1 AND 40), discipline text NOT NULL DEFAULT '' CHECK(char_length(discipline)<=120),
 category text NOT NULL DEFAULT '' CHECK(char_length(category)<=120), amount_minor bigint NOT NULL CHECK(amount_minor BETWEEN 1 AND 100000000),
 currency text NOT NULL DEFAULT 'EUR' CHECK(currency='EUR'), active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(), retired_at timestamptz, CHECK(active=(retired_at IS NULL))
);
CREATE INDEX IF NOT EXISTS kx_fed_fin_tariffs_subject_idx ON kx_fed_fin_private.tariffs(federation_profile_id,active,created_at DESC);
CREATE TABLE IF NOT EXISTS kx_fed_fin_private.offers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_key uuid NOT NULL UNIQUE,
 tariff_id uuid NOT NULL REFERENCES kx_fed_fin_private.tariffs(id), federation_profile_id uuid NOT NULL, club_id uuid NOT NULL, relationship_id uuid NOT NULL, relationship_version timestamptz NOT NULL,
 actor uuid NOT NULL, label text NOT NULL, kind text NOT NULL, season text NOT NULL, discipline text NOT NULL, category text NOT NULL,
 unit_minor bigint NOT NULL CHECK(unit_minor>0), quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 10000), amount_minor bigint NOT NULL CHECK(amount_minor=unit_minor*quantity AND amount_minor BETWEEN 1 AND 1000000000), currency text NOT NULL CHECK(currency='EUR'),
 due_on date NOT NULL, status text NOT NULL DEFAULT 'offered' CHECK(status IN ('offered','accepted','declined','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(), responded_at timestamptz, response_actor uuid, cancelled_at timestamptz, cancelled_by uuid,
 CHECK((responded_at IS NULL)=(response_actor IS NULL)), CHECK(cancelled_by IS NULL OR cancelled_at IS NOT NULL), CHECK((status='cancelled')=(cancelled_at IS NOT NULL)),
 CHECK(status NOT IN ('accepted','declined') OR responded_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS kx_fed_fin_offers_fed_idx ON kx_fed_fin_private.offers(federation_profile_id,created_at DESC);
CREATE INDEX IF NOT EXISTS kx_fed_fin_offers_club_idx ON kx_fed_fin_private.offers(club_id,created_at DESC);
CREATE TABLE IF NOT EXISTS kx_fed_fin_private.audit(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor uuid,side text NOT NULL,action text NOT NULL,subject_id uuid NOT NULL,item_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE kx_fed_fin_private.tariffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_fin_private.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_fin_private.audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_fed_fin_private FROM PUBLIC,anon,authenticated;
-- Pending proposals expire permanently if the source relationship changes; accepted
-- historical proposals remain untouched. System cancellation is not a payment/refund.
CREATE OR REPLACE FUNCTION kx_fed_fin_private.invalidate_relationship_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $invalidate$
BEGIN
 IF TG_OP='UPDATE' AND NEW.id IS NOT DISTINCT FROM OLD.id AND NEW.federation_profile_id IS NOT DISTINCT FROM OLD.federation_profile_id AND NEW.club_id IS NOT DISTINCT FROM OLD.club_id AND NEW.status IS NOT DISTINCT FROM OLD.status AND NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at THEN RETURN NEW; END IF;
 WITH invalidated AS (
   UPDATE kx_fed_fin_private.offers x SET status='cancelled',cancelled_at=now(),cancelled_by=NULL
   WHERE x.relationship_id=OLD.id AND x.status='offered' RETURNING x.id,x.federation_profile_id
 )
 INSERT INTO kx_fed_fin_private.audit(actor,side,action,subject_id,item_id)
 SELECT NULL,'system','relationship_invalidated',federation_profile_id,id FROM invalidated;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $invalidate$;
REVOKE ALL ON FUNCTION kx_fed_fin_private.invalidate_relationship_v1() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS kx_fed_fin_invalidate_relationship_v1 ON public.kombax_federation_club_relationships_v200;
CREATE TRIGGER kx_fed_fin_invalidate_relationship_v1 AFTER UPDATE OR DELETE ON public.kombax_federation_club_relationships_v200 FOR EACH ROW EXECUTE FUNCTION kx_fed_fin_private.invalidate_relationship_v1();
CREATE OR REPLACE FUNCTION public.app_kx_fed_finance_v1(p_subject_id uuid,p_side text,p_action text DEFAULT 'list',p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE
 u uuid:=auth.uid(); t kx_fed_fin_private.tariffs%ROWTYPE; o kx_fed_fin_private.offers%ROWTYPE; r public.kombax_federation_club_relationships_v200%ROWTYPE;
 v_owner uuid; v_key uuid;v_kind text;v_label text;v_season text;v_discipline text;v_category text;v_amount bigint;v_qty integer;v_due date;v_id uuid;v_changed boolean:=false;v_tariffs jsonb:='[]'::jsonb;v_clubs jsonb:='[]'::jsonb;v_offers jsonb:='[]'::jsonb;v_total bigint:=0;v_tariffs_total bigint:=0;v_clubs_total bigint:=0;
BEGIN
 PERFORM 1 FROM auth.users a WHERE a.id=u AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND NOT coalesce(a.is_anonymous,false) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_FED_FIN_AUTH' USING ERRCODE='42501'; END IF;
 IF p_subject_id IS NULL OR p_side IS NULL OR p_side NOT IN ('federation','club') OR p_action IS NULL OR p_action NOT IN ('list','tariff_create','tariff_retire','offer','accept','decline','cancel') THEN RAISE EXCEPTION 'KX_FED_FIN_INVALID'; END IF;
 IF p_side='federation' THEN
   SELECT f.perfil_id INTO v_owner FROM public.perfiles_kombax_directos f WHERE f.id=p_subject_id AND f.tipo='federacion' AND f.estado='activo' AND f.verificacion_estado='verificado' AND f.moderacion_estado='normal' AND f.workflow_estado IN ('verified','limited') FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'KX_FED_FIN_FORBIDDEN' USING ERRCODE='42501'; END IF;
   IF v_owner IS DISTINCT FROM u THEN
     PERFORM 1 FROM public.kombax_federation_team_v200 team JOIN public.kombax_federation_role_capabilities_v200 cap ON cap.role_code=team.role_code AND cap.capability_key='federation.team.finance'
       WHERE team.federation_profile_id=p_subject_id AND team.perfil_id=u AND team.status='active' AND team.accepted_at IS NOT NULL AND team.revoked_at IS NULL FOR SHARE OF team,cap;
     IF NOT FOUND THEN RAISE EXCEPTION 'KX_FED_FIN_FORBIDDEN' USING ERRCODE='42501'; END IF;
   END IF;
   IF p_action IN ('accept','decline') THEN RAISE EXCEPTION 'KX_FED_FIN_FORBIDDEN' USING ERRCODE='42501'; END IF;
 ELSE
   -- Do not use tiene_rol_club here: it also permits support sessions. Finance offers require an actual active club role.
   PERFORM 1 FROM public.clubes c JOIN public.miembros_club m ON m.club_id=c.id WHERE c.id=p_subject_id AND c.activo AND m.perfil_id=u AND m.activo AND m.rol::text IN ('direccion','economia') FOR SHARE OF c,m;
   IF NOT FOUND THEN RAISE EXCEPTION 'KX_FED_FIN_FORBIDDEN' USING ERRCODE='42501'; END IF;
   IF p_action NOT IN ('list','accept','decline') THEN RAISE EXCEPTION 'KX_FED_FIN_FORBIDDEN' USING ERRCODE='42501'; END IF;
 END IF;
 IF p_action='tariff_create' THEN
   v_key:=nullif(p_payload->>'request_key','')::uuid;v_kind:=p_payload->>'kind';v_label:=btrim(coalesce(p_payload->>'label',''));v_season:=btrim(coalesce(p_payload->>'season',''));v_discipline:=btrim(coalesce(p_payload->>'discipline',''));v_category:=btrim(coalesce(p_payload->>'category',''));v_amount:=nullif(p_payload->>'amount_minor','')::bigint;
   IF v_key IS NULL OR v_kind IS NULL OR v_kind NOT IN ('affiliation','license','competition') OR char_length(v_label) NOT BETWEEN 1 AND 160 OR char_length(v_season) NOT BETWEEN 1 AND 40 OR char_length(v_discipline)>120 OR char_length(v_category)>120 OR v_amount IS NULL OR v_amount NOT BETWEEN 1 AND 100000000 THEN RAISE EXCEPTION 'KX_FED_FIN_INVALID_TARIFF'; END IF;
   INSERT INTO kx_fed_fin_private.tariffs(request_key,federation_profile_id,actor,kind,label,season,discipline,category,amount_minor) VALUES(v_key,p_subject_id,u,v_kind,v_label,v_season,v_discipline,v_category,v_amount) ON CONFLICT(request_key) DO NOTHING RETURNING * INTO t;
   IF t.id IS NULL THEN SELECT * INTO t FROM kx_fed_fin_private.tariffs WHERE request_key=v_key;IF t.actor IS DISTINCT FROM u OR t.federation_profile_id IS DISTINCT FROM p_subject_id OR t.kind IS DISTINCT FROM v_kind OR t.label IS DISTINCT FROM v_label OR t.season IS DISTINCT FROM v_season OR t.discipline IS DISTINCT FROM v_discipline OR t.category IS DISTINCT FROM v_category OR t.amount_minor IS DISTINCT FROM v_amount THEN RAISE EXCEPTION 'KX_FED_FIN_CONFLICT' USING ERRCODE='42501'; END IF;ELSE v_changed:=true;END IF;v_id:=t.id;
 ELSIF p_action='tariff_retire' THEN
   SELECT * INTO t FROM kx_fed_fin_private.tariffs WHERE id=nullif(p_payload->>'id','')::uuid AND federation_profile_id=p_subject_id FOR UPDATE;
   IF t.id IS NULL THEN RAISE EXCEPTION 'KX_FED_FIN_FORBIDDEN' USING ERRCODE='42501';END IF;
   IF t.active THEN UPDATE kx_fed_fin_private.tariffs SET active=false,retired_at=now() WHERE id=t.id;v_changed:=true;END IF;v_id:=t.id;
 ELSIF p_action='offer' THEN
   v_key:=nullif(p_payload->>'request_key','')::uuid;v_qty:=nullif(p_payload->>'quantity','')::integer;v_due:=nullif(p_payload->>'due_on','')::date;
   IF v_key IS NULL OR v_qty IS NULL OR v_qty NOT BETWEEN 1 AND 10000 OR v_due IS NULL OR NOT isfinite(v_due) OR v_due<current_date OR v_due>DATE '2099-12-31' THEN RAISE EXCEPTION 'KX_FED_FIN_INVALID_OFFER';END IF;
   SELECT rr.* INTO r FROM public.kombax_federation_club_relationships_v200 rr JOIN public.clubes c ON c.id=rr.club_id WHERE rr.id=nullif(p_payload->>'relationship_id','')::uuid AND rr.federation_profile_id=p_subject_id AND rr.status='active' AND c.activo FOR SHARE OF rr,c;
   SELECT * INTO t FROM kx_fed_fin_private.tariffs WHERE id=nullif(p_payload->>'tariff_id','')::uuid AND federation_profile_id=p_subject_id FOR SHARE;
   IF r.id IS NULL OR t.id IS NULL THEN RAISE EXCEPTION 'KX_FED_FIN_FORBIDDEN' USING ERRCODE='42501';END IF;
   SELECT * INTO o FROM kx_fed_fin_private.offers WHERE request_key=v_key;
   IF o.id IS NULL THEN
     IF NOT t.active OR t.amount_minor*v_qty>1000000000 THEN RAISE EXCEPTION 'KX_FED_FIN_INVALID_OFFER';END IF;
     INSERT INTO kx_fed_fin_private.offers(request_key,tariff_id,federation_profile_id,club_id,relationship_id,relationship_version,actor,label,kind,season,discipline,category,unit_minor,quantity,amount_minor,currency,due_on) VALUES(v_key,t.id,p_subject_id,r.club_id,r.id,r.updated_at,u,t.label,t.kind,t.season,t.discipline,t.category,t.amount_minor,v_qty,t.amount_minor*v_qty,'EUR',v_due) ON CONFLICT(request_key) DO NOTHING RETURNING * INTO o;
     IF o.id IS NULL THEN SELECT * INTO o FROM kx_fed_fin_private.offers WHERE request_key=v_key;ELSE v_changed:=true;END IF;
   END IF;
   IF o.actor IS DISTINCT FROM u OR o.federation_profile_id IS DISTINCT FROM p_subject_id OR o.relationship_id IS DISTINCT FROM r.id OR o.club_id IS DISTINCT FROM r.club_id OR o.relationship_version IS DISTINCT FROM r.updated_at OR o.tariff_id IS DISTINCT FROM t.id OR o.quantity IS DISTINCT FROM v_qty OR o.due_on IS DISTINCT FROM v_due THEN RAISE EXCEPTION 'KX_FED_FIN_CONFLICT' USING ERRCODE='42501';END IF;v_id:=o.id;
 ELSIF p_action IN ('accept','decline','cancel') THEN
   SELECT * INTO o FROM kx_fed_fin_private.offers WHERE id=nullif(p_payload->>'id','')::uuid AND CASE WHEN p_side='federation' THEN federation_profile_id=p_subject_id ELSE club_id=p_subject_id END;
   IF o.id IS NULL THEN RAISE EXCEPTION 'KX_FED_FIN_FORBIDDEN' USING ERRCODE='42501';END IF;v_id:=o.id;
   -- Source relationship first, then offer: same lock order as source invalidation.
   IF p_action='accept' THEN
     SELECT rr.* INTO r FROM public.kombax_federation_club_relationships_v200 rr JOIN public.perfiles_kombax_directos f ON f.id=rr.federation_profile_id WHERE rr.id=o.relationship_id AND rr.federation_profile_id=o.federation_profile_id AND rr.club_id=o.club_id AND rr.status='active' AND f.tipo='federacion' AND f.estado='activo' AND f.verificacion_estado='verificado' AND f.moderacion_estado='normal' AND f.workflow_estado IN('verified','limited') FOR SHARE OF rr,f;
   END IF;
   SELECT * INTO o FROM kx_fed_fin_private.offers WHERE id=v_id AND CASE WHEN p_side='federation' THEN federation_profile_id=p_subject_id ELSE club_id=p_subject_id END FOR UPDATE;
   IF o.id IS NULL THEN RAISE EXCEPTION 'KX_FED_FIN_FORBIDDEN' USING ERRCODE='42501';END IF;
   IF p_action='cancel' THEN
     IF o.status IN ('offered','accepted') THEN UPDATE kx_fed_fin_private.offers SET status='cancelled',cancelled_at=now(),cancelled_by=u WHERE id=o.id;v_changed:=true;ELSIF o.status<>'cancelled' THEN RAISE EXCEPTION 'KX_FED_FIN_STATE';END IF;
   ELSE
     IF o.status=(CASE WHEN p_action='accept' THEN 'accepted' ELSE 'declined' END) THEN NULL;
     ELSIF o.status='offered' THEN
       IF p_action='accept' AND (r.id IS NULL OR r.updated_at IS DISTINCT FROM o.relationship_version OR o.due_on<current_date) THEN RAISE EXCEPTION 'KX_FED_FIN_OFFER_UNAVAILABLE'; END IF;
       UPDATE kx_fed_fin_private.offers SET status=CASE WHEN p_action='accept' THEN 'accepted' ELSE 'declined' END,responded_at=now(),response_actor=u WHERE id=o.id;v_changed:=true;
     ELSE RAISE EXCEPTION 'KX_FED_FIN_STATE';END IF;
   END IF;
 END IF;
 IF v_changed THEN INSERT INTO kx_fed_fin_private.audit(actor,side,action,subject_id,item_id) VALUES(u,p_side,p_action,p_subject_id,v_id);END IF;
 IF p_side='federation' THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'kind',x.kind,'label',x.label,'season',x.season,'discipline',x.discipline,'category',x.category,'amount_minor',x.amount_minor,'currency',x.currency,'active',x.active) ORDER BY x.active DESC,x.created_at DESC,x.id),'[]') INTO v_tariffs FROM (SELECT * FROM kx_fed_fin_private.tariffs y WHERE y.federation_profile_id=p_subject_id ORDER BY y.active DESC,y.created_at DESC,y.id LIMIT 250) x;
   SELECT count(*) INTO v_tariffs_total FROM kx_fed_fin_private.tariffs y WHERE y.federation_profile_id=p_subject_id;
   SELECT count(*) INTO v_clubs_total FROM public.kombax_federation_club_relationships_v200 rr JOIN public.clubes c ON c.id=rr.club_id WHERE rr.federation_profile_id=p_subject_id AND rr.status='active' AND c.activo;
   SELECT coalesce(jsonb_agg(jsonb_build_object('relationship_id',x.id,'club_id',x.club_id,'club_name',x.nombre) ORDER BY x.nombre,x.id),'[]') INTO v_clubs FROM (SELECT rr.id,rr.club_id,c.nombre FROM public.kombax_federation_club_relationships_v200 rr JOIN public.clubes c ON c.id=rr.club_id WHERE rr.federation_profile_id=p_subject_id AND rr.status='active' AND c.activo ORDER BY c.nombre,rr.id LIMIT 250) x;
 END IF;
 SELECT count(*) INTO v_total FROM kx_fed_fin_private.offers x WHERE CASE WHEN p_side='federation' THEN x.federation_profile_id=p_subject_id ELSE x.club_id=p_subject_id END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'federation_name',f.nombre_publico,'club_name',c.nombre,'kind',x.kind,'label',x.label,'season',x.season,'discipline',x.discipline,'category',x.category,'unit_minor',x.unit_minor,'quantity',x.quantity,'amount_minor',x.amount_minor,'currency',x.currency,'due_on',x.due_on,'status',x.status,'created_at',x.created_at,'responded_at',x.responded_at) ORDER BY x.created_at DESC,x.id),'[]') INTO v_offers FROM (SELECT * FROM kx_fed_fin_private.offers y WHERE CASE WHEN p_side='federation' THEN y.federation_profile_id=p_subject_id ELSE y.club_id=p_subject_id END ORDER BY y.created_at DESC,y.id LIMIT 250) x LEFT JOIN public.perfiles_kombax_directos f ON f.id=x.federation_profile_id LEFT JOIN public.clubes c ON c.id=x.club_id;
 RETURN jsonb_build_object('subject_id',p_subject_id,'side',p_side,'tariffs',v_tariffs,'clubs',v_clubs,'offers',v_offers,'total',v_total,'tariffs_total',v_tariffs_total,'clubs_total',v_clubs_total,'changed_id',v_id,'payment_executed',false);
END $function$;
REVOKE ALL ON FUNCTION public.app_kx_fed_finance_v1(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_fed_finance_v1(uuid,text,text,jsonb) TO authenticated;
COMMIT;
