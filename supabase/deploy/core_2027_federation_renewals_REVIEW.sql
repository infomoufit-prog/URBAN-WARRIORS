-- Staged migration, REVIEW before applying; does not issue official licenses.
-- Federation staff may prepare new-season drafts from existing verified club-bound licenses.
-- Only the existing submit/review/approve workflow can issue an official credential.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_fed_renew_private;
REVOKE ALL ON SCHEMA kx_fed_renew_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS kx_fed_renew_private.previews(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL, federation_id uuid NOT NULL,
 source_ids uuid[] NOT NULL CHECK(cardinality(source_ids) BETWEEN 1 AND 100),
 season text NOT NULL CHECK(char_length(btrim(season)) BETWEEN 2 AND 40), valid_from date NOT NULL, expires_at date NOT NULL,
 source_digest text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), valid_until timestamptz NOT NULL DEFAULT (now()+interval '15 minutes'),
 result jsonb, confirmed_at timestamptz, CHECK((result IS NULL)=(confirmed_at IS NULL))
);
CREATE INDEX IF NOT EXISTS kx_fed_renew_preview_actor_idx ON kx_fed_renew_private.previews(actor,federation_id,valid_until);
CREATE TABLE IF NOT EXISTS kx_fed_renew_private.items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), preview_id uuid NOT NULL REFERENCES kx_fed_renew_private.previews(id) ON DELETE RESTRICT,
 federation_id uuid NOT NULL, source_id uuid NOT NULL, new_id uuid NOT NULL UNIQUE,
 club_id uuid NOT NULL, member_id uuid NOT NULL, discipline_key text NOT NULL, category_key text NOT NULL, season_key text NOT NULL,
 actor uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(federation_id,source_id,season_key), UNIQUE(federation_id,member_id,discipline_key,category_key,season_key)
);
ALTER TABLE kx_fed_renew_private.previews ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_renew_private.items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_fed_renew_private FROM PUBLIC,anon,authenticated;
-- Existing contexts may contain unlinked, inactive or non-verifiable holders. Exclude rather than fabricate these.
CREATE OR REPLACE FUNCTION kx_fed_renew_private.sources(p_federation uuid,p_ids uuid[],p_season text,p_from date,p_to date)
RETURNS TABLE(source_id uuid,club_id uuid,club_name text,member_id uuid,holder_identity uuid,holder_name text,holder_profile_id uuid,holder_direct_profile_id uuid,discipline text,category text,season text,valid_from date,expires_at date,status text,version_at timestamptz,blocked text)
LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT l.id,l.club_id,c.nombre,l.holder_club_member_id,coalesce(s.perfil_id,l.holder_profile_id,l.holder_direct_profile_id,l.holder_club_member_id),l.holder_name,l.holder_profile_id,l.holder_direct_profile_id,l.discipline,l.category,l.season,l.valid_from,l.expires_at,l.status,l.updated_at,
 CASE
   WHEN l.status NOT IN ('active','expired') OR l.verification_status<>'verified' THEN 'source_status'
   WHEN l.club_id IS NULL OR c.id IS NULL OR NOT coalesce(c.activo,false) THEN 'club_inactive'
   WHEN NOT EXISTS(SELECT 1 FROM public.kombax_federation_club_relationships_v200 r WHERE r.federation_profile_id=p_federation AND r.club_id=l.club_id AND r.status='active') THEN 'relationship_inactive'
   WHEN s.id IS NULL OR s.club_id IS DISTINCT FROM l.club_id OR s.estado<>'activo' OR s.fecha_baja IS NOT NULL THEN 'holder_inactive'
   WHEN l.holder_profile_id IS NOT NULL AND l.holder_profile_id IS DISTINCT FROM s.perfil_id THEN 'holder_mismatch'
   WHEN l.holder_direct_profile_id IS NOT NULL AND (d.id IS NULL OR d.perfil_id IS DISTINCT FROM s.perfil_id OR d.estado<>'activo' OR d.verificacion_estado<>'verificado') THEN 'holder_mismatch'
   WHEN l.expires_at IS NULL OR l.valid_from IS NULL OR l.valid_from>l.expires_at THEN 'source_dates'
   WHEN p_season IS NOT NULL AND lower(btrim(l.season))=lower(btrim(p_season)) THEN 'same_season'
   WHEN p_from IS NOT NULL AND p_from<=l.expires_at THEN 'date_overlap'
   WHEN p_season IS NOT NULL AND EXISTS(SELECT 1 FROM public.kombax_federation_licenses_v200 n WHERE n.federation_profile_id=p_federation AND (n.holder_club_member_id=l.holder_club_member_id OR (l.holder_profile_id IS NOT NULL AND n.holder_profile_id=l.holder_profile_id) OR (s.perfil_id IS NOT NULL AND (n.holder_profile_id=s.perfil_id OR EXISTS(SELECT 1 FROM public.socios m WHERE m.id=n.holder_club_member_id AND m.perfil_id=s.perfil_id) OR EXISTS(SELECT 1 FROM public.perfiles_kombax_directos dp WHERE dp.id=n.holder_direct_profile_id AND dp.perfil_id=s.perfil_id))) OR (l.holder_direct_profile_id IS NOT NULL AND n.holder_direct_profile_id=l.holder_direct_profile_id)) AND lower(btrim(n.discipline))=lower(btrim(l.discipline)) AND lower(btrim(n.category))=lower(btrim(l.category)) AND lower(btrim(n.season))=lower(btrim(p_season))) THEN 'duplicate'
   WHEN p_from IS NOT NULL AND p_to IS NOT NULL AND EXISTS(SELECT 1 FROM public.kombax_federation_licenses_v200 n WHERE n.federation_profile_id=p_federation AND n.id<>l.id AND (n.holder_club_member_id=l.holder_club_member_id OR (l.holder_profile_id IS NOT NULL AND n.holder_profile_id=l.holder_profile_id) OR (s.perfil_id IS NOT NULL AND (n.holder_profile_id=s.perfil_id OR EXISTS(SELECT 1 FROM public.socios m WHERE m.id=n.holder_club_member_id AND m.perfil_id=s.perfil_id) OR EXISTS(SELECT 1 FROM public.perfiles_kombax_directos dp WHERE dp.id=n.holder_direct_profile_id AND dp.perfil_id=s.perfil_id))) OR (l.holder_direct_profile_id IS NOT NULL AND n.holder_direct_profile_id=l.holder_direct_profile_id)) AND lower(btrim(n.discipline))=lower(btrim(l.discipline)) AND lower(btrim(n.category))=lower(btrim(l.category)) AND n.valid_from IS NOT NULL AND n.expires_at IS NOT NULL AND n.valid_from<=p_to AND n.expires_at>=p_from) THEN 'date_overlap'
   WHEN p_season IS NOT NULL AND EXISTS(SELECT 1 FROM kx_fed_renew_private.items x WHERE x.federation_id=p_federation AND (x.source_id=l.id OR (x.member_id=l.holder_club_member_id AND x.discipline_key=lower(btrim(l.discipline)) AND x.category_key=lower(btrim(l.category)))) AND x.season_key=lower(btrim(p_season))) THEN 'duplicate'
   ELSE NULL END
 FROM public.kombax_federation_licenses_v200 l
 LEFT JOIN public.clubes c ON c.id=l.club_id
 LEFT JOIN public.socios s ON s.id=l.holder_club_member_id
 LEFT JOIN public.perfiles_kombax_directos d ON d.id=l.holder_direct_profile_id
 WHERE l.federation_profile_id=p_federation AND (p_ids IS NULL OR l.id=ANY(p_ids));
$function$;
REVOKE ALL ON FUNCTION kx_fed_renew_private.sources(uuid,uuid[],text,date,date) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.app_kx_fed_renewals_v1(p_federation_profile_id uuid,p_action text DEFAULT 'list',p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE
 u uuid:=auth.uid(); f uuid:=p_federation_profile_id; p jsonb:=coalesce(p_payload,'{}'::jsonb);
 ids uuid[]; v_season text; d_from date; d_to date; pre kx_fed_renew_private.previews%ROWTYPE;
 v_token uuid; v_checked jsonb; v_display jsonb; v_digest text; v_count integer; v_blocked integer;
 v_offset integer; v_limit integer; v_query text; v_total bigint; v_new uuid; v_results jsonb:='[]'::jsonb; src record;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND coalesce(a.is_anonymous,false)=false) THEN RAISE EXCEPTION 'KX_RENEW_AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
 IF f IS NULL OR p_action IS NULL OR p_action NOT IN ('list','preview','confirm') OR jsonb_typeof(p)<>'object' THEN RAISE EXCEPTION 'KX_RENEW_INVALID' USING ERRCODE='22023'; END IF;
 IF NOT coalesce(public.app_kombax_federation_team_has_capability_v200(f,'federation.licenses.read'),false) OR NOT coalesce(public.app_kombax_federation_team_has_capability_v200(f,'federation.licenses.review'),false) THEN RAISE EXCEPTION 'KX_RENEW_FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=f AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal') THEN RAISE EXCEPTION 'KX_RENEW_FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_action='list' THEN
   v_offset:=least(10000,greatest(0,coalesce(nullif(p->>'offset','')::integer,0)));
   v_limit:=least(100,greatest(1,coalesce(nullif(p->>'limit','')::integer,60)));
   v_query:=left(btrim(coalesce(p->>'query','')),100);
   WITH found AS (SELECT s.* FROM kx_fed_renew_private.sources(f,NULL,NULL,NULL,NULL) s WHERE s.blocked IS NULL AND (v_query='' OR position(lower(v_query) in lower(concat_ws(' ',s.holder_name,s.club_name,s.season,s.discipline,s.category)))>0)),
        pg AS (SELECT * FROM found ORDER BY expires_at,source_id LIMIT v_limit OFFSET v_offset)
   SELECT (SELECT count(*) FROM found),coalesce((SELECT jsonb_agg(jsonb_build_object('source_id',s.source_id,'holder_name',s.holder_name,'club_name',s.club_name,'discipline',s.discipline,'category',s.category,'season',s.season,'expires_at',s.expires_at,'status',s.status) ORDER BY s.expires_at,s.source_id) FROM pg s),'[]'::jsonb) INTO v_total,v_display;
   RETURN jsonb_build_object('federation_profile_id',f,'rows',v_display,'total',v_total,'offset',v_offset,'limit',v_limit,'can_prepare',true);
 END IF;
 IF p_action='preview' THEN
   IF jsonb_typeof(p->'source_ids') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'source_ids') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'KX_RENEW_SELECTION' USING ERRCODE='22023'; END IF;
   SELECT array_agg(value::uuid ORDER BY value::uuid) INTO ids FROM jsonb_array_elements_text(p->'source_ids') x(value);
   IF cardinality(ids)<>(SELECT count(DISTINCT value) FROM unnest(ids) x(value)) THEN RAISE EXCEPTION 'KX_RENEW_SELECTION' USING ERRCODE='22023'; END IF;
   v_season:=btrim(coalesce(p->>'season','')); d_from:=nullif(p->>'valid_from','')::date; d_to:=nullif(p->>'expires_at','')::date;
   IF char_length(v_season) NOT BETWEEN 2 AND 40 OR d_from IS NULL OR d_to IS NULL OR NOT isfinite(d_from) OR NOT isfinite(d_to) OR d_from<current_date OR d_from>current_date+730 OR d_to<d_from OR d_to-d_from>730 THEN RAISE EXCEPTION 'KX_RENEW_DATES' USING ERRCODE='22023'; END IF;
 ELSE
   IF p->'confirmed' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'KX_RENEW_CONFIRM_REQUIRED' USING ERRCODE='22023'; END IF;
   v_token:=nullif(p->>'preview_id','')::uuid;
   SELECT * INTO pre FROM kx_fed_renew_private.previews WHERE id=v_token AND actor=u AND federation_id=f FOR UPDATE;
   IF pre.id IS NULL THEN RAISE EXCEPTION 'KX_RENEW_FORBIDDEN' USING ERRCODE='42501'; END IF;
   IF pre.result IS NOT NULL THEN RETURN pre.result; END IF;
   IF pre.valid_until<=now() THEN RAISE EXCEPTION 'KX_RENEW_PREVIEW_EXPIRED' USING ERRCODE='22023'; END IF;
   ids:=pre.source_ids; v_season:=pre.season; d_from:=pre.valid_from; d_to:=pre.expires_at;
   IF d_from<current_date THEN RAISE EXCEPTION 'KX_RENEW_PREVIEW_EXPIRED' USING ERRCODE='22023'; END IF;
   -- Same federation batches serialize; lock all source rows and active relationship dependencies before rechecking.
   PERFORM pg_advisory_xact_lock(hashtextextended('kx_fed_renew:'||f::text,0));
   PERFORM 1 FROM public.perfiles_kombax_directos d WHERE d.id=f FOR SHARE;
   PERFORM 1 FROM public.kombax_federation_licenses_v200 l WHERE l.federation_profile_id=f AND l.id=ANY(ids) ORDER BY l.id FOR UPDATE;
   PERFORM 1 FROM public.clubes c WHERE c.id IN (SELECT l.club_id FROM public.kombax_federation_licenses_v200 l WHERE l.federation_profile_id=f AND l.id=ANY(ids)) ORDER BY c.id FOR SHARE;
   PERFORM 1 FROM public.kombax_federation_club_relationships_v200 r WHERE r.federation_profile_id=f AND r.club_id IN (SELECT l.club_id FROM public.kombax_federation_licenses_v200 l WHERE l.federation_profile_id=f AND l.id=ANY(ids)) ORDER BY r.id FOR SHARE;
   PERFORM 1 FROM public.socios s WHERE s.id IN (SELECT l.holder_club_member_id FROM public.kombax_federation_licenses_v200 l WHERE l.federation_profile_id=f AND l.id=ANY(ids)) ORDER BY s.id FOR SHARE;
   PERFORM 1 FROM public.perfiles_kombax_directos d WHERE d.id IN (SELECT l.holder_direct_profile_id FROM public.kombax_federation_licenses_v200 l WHERE l.federation_profile_id=f AND l.id=ANY(ids)) ORDER BY d.id FOR SHARE;
   IF NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND coalesce(a.is_anonymous,false)=false) OR NOT coalesce(public.app_kombax_federation_team_has_capability_v200(f,'federation.licenses.read'),false) OR NOT coalesce(public.app_kombax_federation_team_has_capability_v200(f,'federation.licenses.review'),false) OR NOT EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=f AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal') THEN RAISE EXCEPTION 'KX_RENEW_FORBIDDEN' USING ERRCODE='42501'; END IF;
 END IF;
 WITH checked AS (SELECT s.*,CASE WHEN s.blocked IS NULL AND count(*) OVER(PARTITION BY s.holder_identity,lower(btrim(s.discipline)),lower(btrim(s.category)))>1 THEN 'duplicate_selection' ELSE s.blocked END AS reason FROM kx_fed_renew_private.sources(f,ids,v_season,d_from,d_to) s)
 SELECT count(*)::integer,count(*) FILTER(WHERE s.reason IS NOT NULL)::integer,coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.source_id),'[]'::jsonb),coalesce(jsonb_agg(jsonb_build_object('source_id',s.source_id,'holder_name',s.holder_name,'club_name',s.club_name,'discipline',s.discipline,'category',s.category,'season',s.season,'expires_at',s.expires_at,'status',s.status,'blocked',s.reason) ORDER BY s.source_id),'[]'::jsonb)
 INTO v_count,v_blocked,v_checked,v_display FROM checked s;
 IF v_count<>cardinality(ids) THEN RAISE EXCEPTION 'KX_RENEW_FORBIDDEN' USING ERRCODE='42501'; END IF;
 v_digest:=md5(v_checked::text);
 IF p_action='preview' THEN
   IF v_blocked=0 THEN
     DELETE FROM kx_fed_renew_private.previews z WHERE z.actor=u AND z.federation_id=f AND z.result IS NULL AND z.valid_until<=now();
     INSERT INTO kx_fed_renew_private.previews(actor,federation_id,source_ids,season,valid_from,expires_at,source_digest) VALUES(u,f,ids,v_season,d_from,d_to,v_digest) RETURNING * INTO pre;
   END IF;
   RETURN jsonb_build_object('federation_profile_id',f,'preview_id',pre.id,'valid_until',pre.valid_until,'season',v_season,'valid_from',d_from,'expires_at',d_to,'rows',v_display,'total',v_count,'blocked',v_blocked,'can_confirm',v_blocked=0,'status','draft','verification_status','pending');
 END IF;
 IF v_blocked>0 OR v_digest IS DISTINCT FROM pre.source_digest THEN RAISE EXCEPTION 'KX_RENEW_STALE_PREVIEW' USING ERRCODE='22023'; END IF;
 FOR src IN SELECT * FROM kx_fed_renew_private.sources(f,ids,v_season,d_from,d_to) ORDER BY source_id LOOP
   INSERT INTO public.kombax_federation_licenses_v200(federation_profile_id,club_id,holder_profile_id,holder_club_member_id,holder_direct_profile_id,holder_name,discipline,category,license_number,season,issue_date,valid_from,expires_at,status,verification_status,administrative_note,created_by)
   VALUES(f,src.club_id,src.holder_profile_id,src.member_id,src.holder_direct_profile_id,src.holder_name,src.discipline,src.category,NULL,v_season,NULL,d_from,d_to,'draft','pending','',u) RETURNING id INTO v_new;
   INSERT INTO kx_fed_renew_private.items(preview_id,federation_id,source_id,new_id,club_id,member_id,discipline_key,category_key,season_key,actor) VALUES(pre.id,f,src.source_id,v_new,src.club_id,src.member_id,lower(btrim(src.discipline)),lower(btrim(src.category)),lower(btrim(v_season)),u);
   INSERT INTO public.kombax_federation_license_audit_v200(federation_profile_id,license_id,actor_profile_id,action,entity_type,entity_id,previous_state,next_state,detail) VALUES(f,v_new,u,'license.renewal.draft','license',v_new,jsonb_build_object('source_license_id',src.source_id,'status',src.status),jsonb_build_object('status','draft','verification_status','pending','season',v_season),jsonb_build_object('renewal_preview_id',pre.id,'source_license_id',src.source_id));
   v_results:=v_results||jsonb_build_array(jsonb_build_object('source_id',src.source_id,'new_id',v_new,'status','draft','verification_status','pending'));
 END LOOP;
 UPDATE kx_fed_renew_private.previews SET confirmed_at=now(),result=jsonb_build_object('federation_profile_id',f,'preview_id',pre.id,'season',v_season,'valid_from',d_from,'expires_at',d_to,'total',v_count,'rows',v_results,'status','draft','verification_status','pending') WHERE id=pre.id RETURNING * INTO pre;
 RETURN pre.result;
END $function$;
REVOKE ALL ON FUNCTION public.app_kx_fed_renewals_v1(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_fed_renewals_v1(uuid,text,jsonb) TO authenticated;
COMMIT;
